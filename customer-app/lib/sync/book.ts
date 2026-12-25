// The browser's copy of the agent's book, and the rules for keeping it level
// with the server. No React and no network in here, so it can be tested alone.
//
// MODEL
// -----
// The server (the `sync` edge function + book_* RPCs) is the truth. This holds:
//
//   rows     the last version of every row we know of, tombstones included
//   outbox   local edits not yet acknowledged by a push. Kept in localStorage
//            by the caller, so a collection typed in just before the laptop
//            lid closes is still sent next time.
//   cursor   the composite (updated_at, key) cursor per table, opaque to us.
//
// THREE RULES
// -----------
// 1. A local edit goes into `rows` and `outbox` at once. The UI never waits on
//    the network, and offline works.
// 2. A pulled row replaces ours unless the outbox holds a NEWER edit of the
//    same key (by client_updated_at, the conflict rule the server uses too).
// 3. If a push comes back with fewer rows written than sent, the server kept a
//    newer edit from another device. We can't tell which row lost, so we pull
//    the whole book again and rebuild. Rare, and always correct.

import type { CollectionEntry, CustomerAccount, DepositLot } from "@/lib/types";

export type Table = "accounts" | "collections" | "lots";
export const TABLES: Table[] = ["accounts", "collections", "lots"];

type AnyRow = Record<string, unknown> & { client_updated_at: string };
export type Cursor = Partial<Record<Table, { t: string; k: string }>>;
export type Outbox = Record<Table, Record<string, AnyRow>>;

export const keyOf = (table: Table, row: Record<string, unknown>): string =>
  String(table === "accounts" ? row.account_number : row.uid);

export const emptyOutbox = (): Outbox => ({ accounts: {}, collections: {}, lots: {} });

/** The columns the push RPCs read. Anything else is dropped, not sent. */
const PUSH_COLS: Record<Table, string[]> = {
  accounts: [
    "account_number", "customer_name", "denomination_amount", "next_due_date",
    "months_paid", "serial", "status", "aslaas", "opening_date", "total_deposit",
    "pending_installments", "default_installments", "last_deposit_date",
    "route_order", "daily_amount", "closed_at", "deleted", "client_updated_at",
  ],
  collections: [
    "uid", "account_number", "amount", "installments", "collected_at",
    "cycle_ym", "note", "deleted", "client_updated_at",
  ],
  lots: [
    "uid", "created_at", "mode", "items_json", "reference_number",
    "submitted_at", "item_count", "total_amount", "deleted", "client_updated_at",
  ],
};

const pick = (table: Table, row: AnyRow): AnyRow => {
  const out: Record<string, unknown> = {};
  for (const c of PUSH_COLS[table]) out[c] = row[c] ?? null;
  return out as AnyRow;
};

/** Compare two client_updated_at stamps. Both are ISO; parse, don't string-compare. */
const newer = (a: string, b: string) => Date.parse(a) > Date.parse(b);

export class Book {
  rows: Record<Table, Map<string, AnyRow>> = {
    accounts: new Map(), collections: new Map(), lots: new Map(),
  };
  cursor: Cursor = {};
  outbox: Outbox;

  constructor(outbox?: Outbox) {
    this.outbox = outbox ?? emptyOutbox();
    // Unsent edits from the last visit are part of what the agent sees.
    for (const t of TABLES) {
      for (const [k, r] of Object.entries(this.outbox[t])) this.rows[t].set(k, r);
    }
  }

  /** Rule 1. */
  write(table: Table, row: AnyRow) {
    const k = keyOf(table, row);
    this.rows[table].set(k, row);
    this.outbox[table][k] = pick(table, row);
  }

  /** Rule 2. Returns how many rows changed what the agent sees. */
  apply(table: Table, pulled: AnyRow[]): number {
    let n = 0;
    for (const r of pulled) {
      const k = keyOf(table, r);
      const pending = this.outbox[table][k];
      if (pending && newer(pending.client_updated_at, r.client_updated_at)) continue;
      this.rows[table].set(k, r);
      n++;
    }
    return n;
  }

  pendingCount(): number {
    return TABLES.reduce((s, t) => s + Object.keys(this.outbox[t]).length, 0);
  }

  /** A snapshot of the outbox to send. Max 2000 rows per table (server cap). */
  takePush(): Record<Table, AnyRow[]> {
    const p = {} as Record<Table, AnyRow[]>;
    for (const t of TABLES) p[t] = Object.values(this.outbox[t]).slice(0, 2000);
    return p;
  }

  /**
   * Drop what the server acknowledged. An entry edited again while the push
   * was in flight has a newer stamp than the one sent, and stays queued.
   * Returns true if the server wrote fewer rows than sent (rule 3).
   */
  ackPush(sent: Record<Table, AnyRow[]>, pushed: Partial<Record<Table, number>>): boolean {
    let lost = false;
    for (const t of TABLES) {
      for (const r of sent[t]) {
        const k = keyOf(t, r);
        if (this.outbox[t][k]?.client_updated_at === r.client_updated_at) delete this.outbox[t][k];
      }
      if (sent[t].length > 0 && (pushed[t] ?? 0) < sent[t].length) lost = true;
    }
    return lost;
  }

  /** Swap in a freshly pulled book (rule 3), keeping unsent edits on top. */
  replaceWith(fresh: Book) {
    for (const t of TABLES) {
      this.rows[t] = fresh.rows[t];
      for (const [k, r] of Object.entries(this.outbox[t])) {
        const got = this.rows[t].get(k);
        if (!got || !newer(got.client_updated_at, r.client_updated_at)) this.rows[t].set(k, r);
      }
    }
    this.cursor = fresh.cursor;
  }

  // ---- What the pages read: live rows only, in the order the phone shows ----

  accounts(): CustomerAccount[] {
    return Array.from(this.rows.accounts.values())
      .filter((r) => !r.deleted)
      .sort((a, b) => Number(a.serial ?? 0) - Number(b.serial ?? 0)) as unknown as CustomerAccount[];
  }

  collections(): CollectionEntry[] {
    return Array.from(this.rows.collections.values())
      .filter((r) => !r.deleted)
      .sort((a, b) => String(b.collected_at).localeCompare(String(a.collected_at))) as unknown as CollectionEntry[];
  }

  lots(): DepositLot[] {
    return Array.from(this.rows.lots.values())
      .filter((r) => !r.deleted)
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))) as unknown as DepositLot[];
  }

  get(table: Table, key: string): AnyRow | undefined {
    return this.rows[table].get(key);
  }
}

// ---------------------------------------------------------------------------
// Row builders. The PHONE decodes these, so they follow its formats exactly
// (app/lib/models/collection.dart, lot.dart, data/sync_ids.dart).
// ---------------------------------------------------------------------------

const pad = (n: number, w = 2) => String(n).padStart(w, "0");

/**
 * Local wall-clock time with no offset, as Dart's DateTime.toIso8601String()
 * writes it: `2026-12-25T14:03:22.123`. The phone finds "today's" collections by
 * comparing these strings against local day bounds, so a UTC `...Z` value (what
 * the web used to write) silently drops the entry out of the phone's day view.
 */
export function localIso(d = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;
}

/** Today's local date, `YYYY-MM-DD`: the prefix of a same-day `localIso`. */
export const localDay = (d = new Date()) => localIso(d).slice(0, 10);

/** Calendar month of the collection, as the phone stamps cycle_ym. */
export const cycleOf = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

/** The conflict stamp: UTC ISO, as the phone's syncStamp(). */
export const syncStamp = () => new Date().toISOString();

export function uuid(): string {
  return crypto.randomUUID();
}

/** The three portal schedule modes, spelled as the phone spells them. */
export type LotMode = "Cash" | "DOP Cheque" | "Non DOP Cheque";
export function normalizeMode(m: unknown): LotMode {
  const s = String(m ?? "").toLowerCase();
  if (s.includes("non")) return "Non DOP Cheque";
  if (s.includes("cheque")) return "DOP Cheque";
  return "Cash";
}

export interface LotItemInput {
  account_number: string;
  customer_name?: string;
  denomination: number;
  installments?: number;
  aslaas?: string | null;
  cheque_number?: string | null;
  bank_account_number?: string | null;
}

/**
 * `items_json` in the phone's own encoding ({a, n, d, i, as?, cn?, ba?}).
 * The phone casts `n` with `as String` and the numbers with `as num`, so the
 * types here are not a style choice: a null name throws on the phone.
 */
export function encodeLotItems(items: LotItemInput[]): { json: string; count: number; total: number } {
  const out = items.map((it) => {
    const o: Record<string, unknown> = {
      a: String(it.account_number),
      n: String(it.customer_name ?? ""),
      d: Math.round(Number(it.denomination) || 0),
      i: Math.max(1, Math.round(Number(it.installments) || 1)),
    };
    if (it.aslaas) o.as = String(it.aslaas);
    if (it.cheque_number) o.cn = String(it.cheque_number);
    if (it.bank_account_number) o.ba = String(it.bank_account_number);
    return o;
  });
  const total = out.reduce((s, o) => s + (o.d as number) * (o.i as number), 0);
  return { json: JSON.stringify(out), count: out.length, total };
}
