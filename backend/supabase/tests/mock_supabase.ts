// In-memory stand-in for @supabase/supabase-js, good enough to drive the edge
// functions' real code paths in a test. Swapped in by the import map in
// supabase/tests/deno.json, so index.ts is loaded UNMODIFIED — the code under
// test is the code that ships.
//
// Supports only the query shapes the functions actually use. If a function
// grows a new one, this throws rather than silently returning empty — a mock
// that quietly answers "no rows" would turn a broken query into a passing test.

type Row = Record<string, unknown>;

export interface Db {
  tables: Record<string, Row[]>;
  /** Unique constraints, e.g. { payments: ["ref"] } -> insert dup gives 23505. */
  unique: Record<string, string[]>;
  /**
   * Force the next write to `table` to fail with `error` (F5 / P3 coverage).
   * `op` narrows it to one kind of write; omitted, it matches the row-creating
   * ones (insert + upsert). Self-clears, so only the next matching write fails.
   */
  failWrite?: {
    table: string;
    op?: "insert" | "upsert" | "update" | "select";
    error: { code?: string; message: string };
  };
  /** Every rpc() call, and what it returned. */
  rpcCalls: { name: string; args: Row; returned: unknown }[];
  /**
   * Stand-ins for RPCs other than bump_rate, keyed by name — the `sync`
   * function's book_push_* / book_pull_*.
   *
   * These return whatever the test says and reimplement NOTHING. The rules
   * those RPCs enforce (last-write-wins, the composite pull cursor, in-batch
   * dedupe) live in PL/pgSQL and are tested against a real Postgres in
   * book_sql_test.sql. A TypeScript re-implementation here would only prove
   * that the re-implementation agrees with itself.
   *
   * What a test asserts on instead is what the FUNCTION owns: which account id
   * and device it passed down, whether it refused an oversized batch, and how
   * it turned the returned rows into the next cursor.
   */
  rpcHandlers?: Record<string, (args: Row) => unknown>;
  /** Counter values keyed by rate-limit bucket. */
  counters: Record<string, number>;
}

export function newDb(seed: Partial<Db["tables"]> = {}): Db {
  return {
    tables: {
      app_config: [], accounts: [], device_sessions: [], devices: [],
      otp_codes: [], otp_requests: [], orders: [], payments: [],
      plans: [], subscriptions: [], events: [], key_usage: [],
      ...seed,
    } as Record<string, Row[]>,
    unique: { payments: ["ref"] },
    rpcCalls: [],
    counters: {},
  };
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

class Query implements PromiseLike<{ data: unknown; error: unknown; count?: number }> {
  private filters: { col: string; val: unknown }[] = [];
  private negFilters: { col: string; val: unknown }[] = [];
  private inFilter: { col: string; vals: unknown[] } | null = null;
  private orderBy: { col: string; asc: boolean } | null = null;
  private gteFilters: { col: string; val: string }[] = [];
  private limitN: number | null = null;
  private mode: "many" | "maybeSingle" | "single" = "many";
  private returnRows = false;
  /** `select(cols, { count: "exact", head })` — PostgREST's row count. */
  private wantCount = false;
  private headOnly = false;

  constructor(
    private db: Db,
    private table: string,
    private op: "select" | "insert" | "update" | "upsert" | "delete",
    private payload?: Row | Row[],
    private onConflict?: string,
  ) {}

  select(_cols?: string, opts?: { count?: string; head?: boolean }) {
    // On a write, .select() means "give me the row back".
    if (this.op !== "select") this.returnRows = true;
    if (opts?.count) this.wantCount = true;
    if (opts?.head) this.headOnly = true;
    return this;
  }
  eq(col: string, val: unknown) { this.filters.push({ col, val }); return this; }
  neq(col: string, val: unknown) { this.negFilters.push({ col, val }); return this; }
  is(col: string, val: unknown) { this.filters.push({ col, val }); return this; }
  in(col: string, vals: unknown[]) { this.inFilter = { col, vals }; return this; }
  order(col: string, o?: { ascending?: boolean }) {
    this.orderBy = { col, asc: o?.ascending !== false };
    return this;
  }
  gte(col: string, val: string) { this.gteFilters.push({ col, val }); return this; }
  limit(n: number) { this.limitN = n; return this; }
  maybeSingle() { this.mode = "maybeSingle"; return this; }
  single() { this.mode = "single"; return this; }

  private rows(): Row[] {
    return this.db.tables[this.table] ??= [];
  }

  private matches(r: Row): boolean {
    for (const f of this.filters) {
      const got = r[f.col] ?? null;
      if ((f.val ?? null) !== got) return false;
    }
    // Postgres three-valued logic: `col <> v` evaluates to NULL — i.e. NOT a
    // match — when the column itself is NULL. A mock that let NULLs through here
    // would make the payments "claim" update look safer than it really is.
    for (const f of this.negFilters) {
      const got = r[f.col];
      if (got === null || got === undefined || got === f.val) return false;
    }
    for (const f of this.gteFilters) {
      const got = r[f.col];
      if (got === null || got === undefined || String(got) < f.val) return false;
    }
    if (this.inFilter && !this.inFilter.vals.includes(r[this.inFilter.col])) {
      return false;
    }
    return true;
  }

  private run(): { data: unknown; error: unknown; count?: number } {
    const all = this.rows();

    const fail = this.db.failWrite;
    if (
      fail && fail.table === this.table &&
      (fail.op
        ? fail.op === this.op
        : this.op === "insert" || this.op === "upsert")
    ) {
      this.db.failWrite = undefined;
      return { data: null, error: fail.error };
    }

    if (this.op === "insert" || this.op === "upsert") {
      const incoming = (Array.isArray(this.payload) ? this.payload : [this.payload!]);
      const written: Row[] = [];
      for (const raw of incoming) {
        const row = clone(raw);
        if (this.op === "insert") {
          const uniq = this.db.unique[this.table];
          if (uniq && all.some((r) => uniq.every((c) => r[c] === row[c]))) {
            return {
              data: null,
              error: { code: "23505", message: `duplicate key on ${uniq.join(",")}` },
            };
          }
          if (row.id === undefined) row.id = crypto.randomUUID();
          all.push(row);
          written.push(row);
        } else {
          const keys = (this.onConflict ?? "id").split(",").map((s) => s.trim());
          const hit = all.find((r) => keys.every((k) => r[k] === row[k]));
          if (hit) {
            Object.assign(hit, row);
            written.push(hit);
          } else {
            if (row.id === undefined) row.id = crypto.randomUUID();
            all.push(row);
            written.push(row);
          }
        }
      }
      if (!this.returnRows) return { data: null, error: null };
      return this.shape(written);
    }

    const hits = all.filter((r) => this.matches(r));

    if (this.op === "update") {
      for (const r of hits) Object.assign(r, clone(this.payload as Row));
      return this.returnRows ? this.shape(hits) : { data: null, error: null };
    }
    if (this.op === "delete") {
      this.db.tables[this.table] = all.filter((r) => !hits.includes(r));
      return { data: null, error: null };
    }

    let out = hits;
    if (this.orderBy) {
      const { col, asc } = this.orderBy;
      out = [...out].sort((a, b) => {
        const x = String(a[col] ?? ""), y = String(b[col] ?? "");
        return asc ? x.localeCompare(y) : y.localeCompare(x);
      });
    }
    if (this.limitN !== null) out = out.slice(0, this.limitN);
    if (this.wantCount) {
      const shaped = this.shape(out);
      return { ...shaped, data: this.headOnly ? null : shaped.data, count: hits.length };
    }
    return this.shape(out);
  }

  private shape(rows: Row[]): { data: unknown; error: unknown } {
    if (this.mode === "many") return { data: clone(rows), error: null };
    if (rows.length === 0) {
      return this.mode === "single"
        ? { data: null, error: { code: "PGRST116", message: "no rows" } }
        : { data: null, error: null };
    }
    return { data: clone(rows[0]), error: null };
  }

  then<A, B>(
    onOk?: ((v: { data: unknown; error: unknown; count?: number }) => A | PromiseLike<A>) | null,
    onErr?: ((e: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return Promise.resolve(this.run()).then(onOk, onErr);
  }
}

export function makeClient(db: Db) {
  return {
    from(table: string) {
      return {
        select: (cols?: string, o?: { count?: string; head?: boolean }) =>
          new Query(db, table, "select").select(cols, o),
        insert: (p: Row | Row[]) => new Query(db, table, "insert", p),
        upsert: (p: Row | Row[], o?: { onConflict?: string }) =>
          new Query(db, table, "upsert", p, o?.onConflict),
        update: (p: Row) => new Query(db, table, "update", p),
        delete: () => new Query(db, table, "delete"),
      };
    },
    // Mirrors the real bump_rate: increment the bucket, return the new count.
    // Anything else must be registered in db.rpcHandlers; an unknown name still
    // throws, so a function that grows a new RPC fails loudly instead of
    // quietly reading a null.
    rpc(name: string, args: Row) {
      if (name === "bump_rate") {
        const key = String(args.p_device);
        const n = (db.counters[key] = (db.counters[key] ?? 0) + 1);
        db.rpcCalls.push({ name, args: clone(args), returned: n });
        return Promise.resolve({ data: n, error: null });
      }
      const handler = db.rpcHandlers?.[name];
      if (!handler) throw new Error(`unmocked rpc: ${name}`);
      const out = handler(clone(args));
      db.rpcCalls.push({ name, args: clone(args), returned: clone(out) });
      // A handler may hand back an error shape to exercise the failure path.
      if (out && typeof out === "object" && "error" in (out as Row)) {
        return Promise.resolve({ data: null, error: (out as Row).error });
      }
      return Promise.resolve({ data: out, error: null });
    },
  };
}

/** Set by the harness before each function module is imported. */
export let activeDb: Db | null = null;
export function useDb(db: Db) { activeDb = db; }

export function createClient(_url: string, _key: string) {
  if (!activeDb) throw new Error("useDb() must be called before createClient");
  return makeClient(activeDb);
}
