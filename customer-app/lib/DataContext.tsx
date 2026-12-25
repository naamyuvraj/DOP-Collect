"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { CollectionEntry, CustomerAccount, DepositLot, WebSession } from "@/lib/types";
import { timeAgo } from "@/lib/format";
import {
  Book, cycleOf, emptyOutbox, encodeLotItems, localIso, normalizeMode, syncStamp, TABLES, uuid,
  type LotItemInput, type Outbox, type Table,
} from "@/lib/sync/book";

// ---------------------------------------------------------------------------
// How the browser stays level with the phone
// ---------------------------------------------------------------------------
//
//   page ──write──▶ Book (memory) + outbox (localStorage)
//                     │
//                     ▼  single-flight, after every write, every 15 s while
//                  /api/sync  visible, on focus, on reconnect
//                     │  (cookie → device-session token)
//                     ▼
//                 `sync` edge function: push outbox, pull from cursor
//
// The browser is just another device to the server, exactly like a second
// phone: same function, same last-write-wins, same tombstones.

type SyncState = "idle" | "syncing" | "offline" | "error";

interface DataContextType {
  loading: boolean;
  isSyncing: boolean;
  isLiveConnected: boolean;
  syncState: SyncState;
  syncError: string | null;
  pendingCount: number;
  session: WebSession | null;
  isAuthenticated: boolean;
  expiredReason: string | null;
  sessionTimeRemaining: string;
  login: (session: WebSession) => void;
  logout: () => Promise<void>;
  agent: { id: string; agent_id: string; agent_name: string; last_device: string; last_seen: string | null };
  summary: {
    total_accounts: number;
    total_book_value: number;
    collections_count: number;
    lots_count: number;
    last_write: string;
  };
  accounts: CustomerAccount[];
  collections: CollectionEntry[];
  lots: DepositLot[];
  lastSyncedText: string;
  refresh: () => Promise<void>;
  addCollection: (p: { account_number: string; amount: number; installments?: number; note?: string }) => Promise<boolean>;
  deleteCollection: (uid: string) => Promise<boolean>;
  createLot: (p: { mode: string; items: any[]; total_amount?: number; reference_number?: string }) => Promise<boolean>;
  submitLotReference: (uid: string, reference_number: string) => Promise<boolean>;
  deleteLot: (uid: string) => Promise<boolean>;
  portalPassword: string;
  updatePortalPassword: (pw: string) => void;
}

const DataContext = createContext<DataContextType | null>(null);

const POLL_MS = 15_000;
const outboxKey = (agentId: string) => `dop_outbox:${agentId}`;

class SyncError extends Error {
  constructor(public code: string, public status: number, public reason?: string) {
    super(code);
  }
}

async function postSync(body: unknown): Promise<any> {
  let res: Response;
  try {
    res = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    throw new SyncError("offline", 0);
  }
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.ok) throw new SyncError(String(j.code || "error"), res.status, j.reason);
  return j;
}

/**
 * One sync: push the outbox, then pull pages until the server says there are
 * no more. With `full`, pull the whole book into a fresh copy and swap it in.
 */
async function syncRound(book: Book, full: boolean): Promise<{ lost: boolean }> {
  const target = full ? new Book(emptyOutbox()) : book;
  const sent = book.takePush();
  let lost = false;
  let first = true;
  for (let page = 0; page < 200; page++) {
    const j = await postSync({ cursor: target.cursor, push: first ? sent : {} });
    if (first) {
      lost = book.ackPush(sent, j.pushed ?? {});
      first = false;
    }
    for (const t of TABLES) target.apply(t, (j.pull?.[t] ?? []) as any[]);
    target.cursor = j.cursor ?? target.cursor;
    if (!j.more) break;
  }
  if (full) book.replaceWith(target);
  return { lost };
}

function loadOutbox(agentId: string): Outbox {
  try {
    const raw = localStorage.getItem(outboxKey(agentId));
    if (raw) {
      const o = JSON.parse(raw);
      return { accounts: o.accounts ?? {}, collections: o.collections ?? {}, lots: o.lots ?? {} };
    }
  } catch {}
  return emptyOutbox();
}

const sessionEndedText = (reason?: string) =>
  reason === "expired"
    ? "Your 24-hour laptop session has ended. Get a new code from your phone to continue."
    : reason === "logout" || reason === "web_limit"
    ? "This laptop was signed out. Get a new code from your phone to continue."
    : "This laptop session is no longer valid. Get a new code from your phone to continue.";

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<WebSession | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [expiredReason, setExpiredReason] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [syncState, setSyncState] = useState<SyncState>("idle");
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(null);
  const [version, setVersion] = useState(0); // bumps when the Book changes
  const [now, setNow] = useState(() => Date.now());
  const [portalPassword, setPortalPassword] = useState("");

  const bookRef = useRef<Book | null>(null);
  const running = useRef<Promise<void> | null>(null);
  const again = useRef(false);
  const backoffUntil = useRef(0);

  const bump = () => setVersion((v) => v + 1);

  const persistOutbox = useCallback(() => {
    const b = bookRef.current;
    if (!b || !session) return;
    try {
      if (b.pendingCount() === 0) localStorage.removeItem(outboxKey(session.agentId));
      else localStorage.setItem(outboxKey(session.agentId), JSON.stringify(b.outbox));
    } catch {}
  }, [session]);

  const endSession = useCallback((reason: string | null) => {
    if (session) {
      try { localStorage.removeItem(outboxKey(session.agentId)); } catch {}
    }
    bookRef.current = null;
    setSession(null);
    setHydrated(false);
    setLastSyncAt(null);
    setExpiredReason(reason);
    bump();
  }, [session]);

  // ---- 1. Who am I? The cookie says; the server reads it. ---------------
  useEffect(() => {
    try {
      // Sessions used to be kept here, in plain sight of any script.
      localStorage.removeItem("dop_web_session");
      setPortalPassword(sessionStorage.getItem("dop_portal_password") || "");
      localStorage.removeItem("dop_portal_password");
    } catch {}
    fetch("/api/auth/session", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => { if (j.ok) setSession(j.session); })
      .catch(() => {})
      .finally(() => setSessionChecked(true));
  }, []);

  // ---- 2. One Book per session -------------------------------------------
  useEffect(() => {
    if (!session) return;
    bookRef.current = new Book(loadOutbox(session.agentId));
    setHydrated(false);
    bump();
  }, [session?.agentId]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- 3. The sync loop ----------------------------------------------------
  const sync = useCallback(async (opts: { full?: boolean; quiet?: boolean } = {}) => {
    if (!bookRef.current) return;
    if (running.current) {
      again.current = true;
      return running.current;
    }
    if (Date.now() < backoffUntil.current && opts.quiet) return;

    const run = (async () => {
      const book = bookRef.current!;
      if (!opts.quiet) setSyncState("syncing");
      try {
        let full = !!opts.full;
        for (let i = 0; i < 3; i++) {
          const { lost } = await syncRound(book, full);
          if (!lost) break;
          full = true; // rule 3 in book.ts: another device won, rebuild
        }
        if (bookRef.current !== book) return; // signed out meanwhile
        persistOutbox();
        setHydrated(true);
        setLastSyncAt(Date.now());
        setSyncState("idle");
        setSyncError(null);
        backoffUntil.current = 0;
      } catch (e) {
        const err = e as SyncError;
        if (err.code === "no_session") return endSession(sessionEndedText(err.reason));
        if (err.code === "disabled") return endSession("This account has been disabled. Contact support.");
        persistOutbox();
        setHydrated((h) => h || book.pendingCount() > 0 || book.accounts().length > 0);
        if (err.code === "offline") {
          setSyncState("offline");
          setSyncError("No internet. Changes are saved here and will sync when you're back online.");
        } else {
          setSyncState("error");
          setSyncError(err.code === "rate" ? "Syncing too often. Will retry shortly." : "Sync failed. Will retry shortly.");
          backoffUntil.current = Date.now() + (err.code === "rate" ? 60_000 : 20_000);
        }
      } finally {
        bump();
      }
    })();
    running.current = run;
    try {
      await run;
    } finally {
      running.current = null;
      if (again.current) {
        again.current = false;
        void sync({ quiet: true });
      }
    }
  }, [endSession, persistOutbox]);

  useEffect(() => {
    if (!session) return;
    void sync();
    const tick = () => { if (document.visibilityState === "visible") void sync({ quiet: true }); };
    const iv = setInterval(tick, POLL_MS);
    const onVis = () => tick();
    const onOnline = () => void sync({ quiet: true });
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", onVis);
    window.addEventListener("online", onOnline);
    return () => {
      clearInterval(iv);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", onVis);
      window.removeEventListener("online", onOnline);
    };
  }, [session?.agentId]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- 4. Session clock ----------------------------------------------------
  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(iv);
  }, []);
  useEffect(() => {
    if (session && now >= session.expiresAt) endSession(sessionEndedText("expired"));
  }, [now, session, endSession]);

  // ---- 5. Writes: local first, then push ------------------------------------
  const write = useCallback((table: Table, row: any) => {
    const b = bookRef.current;
    if (!b) return false;
    b.write(table, row);
    persistOutbox();
    bump();
    void sync({ quiet: true });
    return true;
  }, [persistOutbox, sync]);

  const addCollection: DataContextType["addCollection"] = async ({ account_number, amount, installments = 1, note }) => {
    const amt = Math.round(Number(amount));
    const acc = String(account_number || "").trim();
    if (!acc || !Number.isFinite(amt) || amt <= 0) return false;
    const at = new Date();
    return write("collections", {
      uid: uuid(),
      account_number: acc,
      amount: amt,
      installments: Math.max(0, Math.round(Number(installments) || 1)),
      collected_at: localIso(at),
      cycle_ym: cycleOf(at),
      note: note ? String(note).slice(0, 200) : null,
      deleted: false,
      client_updated_at: syncStamp(),
    });
  };

  /** A tombstone must carry the whole row: the push RPC overwrites every column. */
  const tombstone = (table: Table, key: string) => {
    const cur = bookRef.current?.get(table, key);
    if (!cur) return false;
    return write(table, { ...cur, deleted: true, client_updated_at: syncStamp() });
  };

  const deleteCollection = async (uid: string) => tombstone("collections", uid);

  const createLot: DataContextType["createLot"] = async ({ mode, items, reference_number }) => {
    const list: LotItemInput[] = (items || []).map((it: any) => ({
      account_number: String(it.account_number ?? it.a ?? ""),
      customer_name: String(it.customer_name ?? it.n ?? ""),
      denomination: Number(it.denomination ?? it.d ?? it.amount ?? 0),
      installments: Number(it.installments ?? it.i ?? 1),
      aslaas: it.aslaas ?? it.as ?? null,
      cheque_number: it.cheque_number ?? it.cn ?? null,
      bank_account_number: it.bank_account_number ?? it.ba ?? null,
    })).filter((it) => it.account_number);
    if (list.length === 0 || list.length > 500) return false;
    const enc = encodeLotItems(list);
    const ref = reference_number ? String(reference_number).trim().slice(0, 50) : null;
    const nowLocal = localIso();
    return write("lots", {
      uid: uuid(),
      created_at: nowLocal,
      mode: normalizeMode(mode),
      items_json: enc.json,
      reference_number: ref,
      submitted_at: ref ? nowLocal : null,
      item_count: enc.count,
      total_amount: enc.total,
      deleted: false,
      client_updated_at: syncStamp(),
    });
  };

  const submitLotReference = async (uid: string, reference_number: string) => {
    const cur = bookRef.current?.get("lots", uid);
    const ref = String(reference_number || "").trim().slice(0, 50);
    if (!cur || !ref) return false;
    return write("lots", { ...cur, reference_number: ref, submitted_at: localIso(), client_updated_at: syncStamp() });
  };

  const deleteLot = async (uid: string) => tombstone("lots", uid);

  // ---- 6. Session in / out ---------------------------------------------------
  const login = (s: WebSession) => {
    setExpiredReason(null);
    setSession(s);
  };

  /** Waits for the server to revoke the session before showing signed-out. */
  const logout = async () => {
    try { await fetch("/api/auth/logout", { method: "POST" }); } catch {}
    try { sessionStorage.removeItem("dop_portal_password"); } catch {}
    setPortalPassword("");
    endSession(null);
  };

  /**
   * The portal password is for the browser extension's auto-fill only. It is
   * kept for this tab session, never in localStorage, never sent to our server,
   * and only posted to this same page (where the extension's bridge listens).
   */
  const updatePortalPassword = (pw: string) => {
    const clean = pw.trim();
    setPortalPassword(clean);
    try {
      if (clean) sessionStorage.setItem("dop_portal_password", clean);
      else sessionStorage.removeItem("dop_portal_password");
      window.postMessage(
        { type: "DOP_SAVE_CREDENTIALS", agentId: session?.agentId || "", password: clean },
        window.location.origin,
      );
    } catch {}
  };

  // ---- 7. What the pages see ---------------------------------------------------
  const book = bookRef.current;
  const accounts = book ? book.accounts() : [];
  const collections = book ? book.collections() : [];
  const lots = book ? book.lots() : [];
  void version;

  const lastWrite = [...accounts, ...collections, ...lots].reduce(
    (m, r: any) => (r.updated_at && r.updated_at > m ? r.updated_at : m), "");

  const remaining = session ? session.expiresAt - now : 0;
  const mins = Math.max(0, Math.floor(remaining / 60000));
  const sessionTimeRemaining = session
    ? (mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m left` : `${mins}m left`)
    : "";

  const value: DataContextType = {
    loading: !sessionChecked || (!!session && !hydrated),
    isSyncing: syncState === "syncing",
    isLiveConnected: syncState !== "offline" && syncState !== "error",
    syncState,
    syncError,
    pendingCount: book ? book.pendingCount() : 0,
    session,
    isAuthenticated: !!session && remaining > 0,
    expiredReason,
    sessionTimeRemaining,
    login,
    logout,
    agent: {
      id: "",
      agent_id: session?.agentId || "",
      agent_name: session?.agentName || "",
      last_device: "Phone",
      last_seen: null,
    },
    summary: {
      total_accounts: accounts.length,
      total_book_value: accounts.reduce((s, a) => s + (Number(a.denomination_amount) || 0), 0),
      collections_count: collections.length,
      lots_count: lots.length,
      last_write: lastWrite,
    },
    accounts,
    collections,
    lots,
    lastSyncedText: lastSyncAt ? timeAgo(new Date(lastSyncAt).toISOString()) : "not yet",
    refresh: () => sync(),
    addCollection,
    deleteCollection,
    createLot,
    submitLotReference,
    deleteLot,
    portalPassword,
    updatePortalPassword,
  };

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataContextType {
  const c = useContext(DataContext);
  if (!c) throw new Error("useData must be used inside <DataProvider>");
  return c;
}
