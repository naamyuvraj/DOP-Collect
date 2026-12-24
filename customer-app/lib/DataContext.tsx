"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { CustomerAccount, CollectionEntry, DepositLot, WebSession } from "@/lib/types";
import { timeAgo } from "@/lib/format";

interface DataContextType {
  loading: boolean;
  isSyncing: boolean;
  isLiveConnected: boolean;
  session: WebSession | null;
  isAuthenticated: boolean;
  expiredReason: string | null;
  sessionTimeRemaining: string;
  login: (session: WebSession) => void;
  logout: () => void;
  agent: {
    id: string;
    agent_id: string;
    agent_name: string;
    last_device: string;
    last_seen: string | null;
  };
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
  addCollection: (params: {
    account_number: string;
    amount: number;
    installments?: number;
    note?: string;
  }) => Promise<boolean>;
  deleteCollection: (uid: string) => Promise<boolean>;
  createLot: (params: {
    mode: string;
    items: any[];
    total_amount: number;
    reference_number?: string;
  }) => Promise<boolean>;
  submitLotReference: (uid: string, reference_number: string) => Promise<boolean>;
  deleteLot: (uid: string) => Promise<boolean>;
  portalPassword: string;
  updatePortalPassword: (pw: string) => void;
}

const defaultContext: DataContextType = {
  loading: true,
  isSyncing: false,
  isLiveConnected: true,
  session: null,
  isAuthenticated: false,
  expiredReason: null,
  sessionTimeRemaining: "",
  login: () => {},
  logout: () => {},
  portalPassword: "",
  updatePortalPassword: () => {},
  agent: {
    id: "df7837ef-f7d5-44f7-b378-047f4f53035a",
    agent_id: "DOP.MI8472350100005",
    agent_name: "Anjali",
    last_device: "Android App",
    last_seen: null,
  },
  summary: {
    total_accounts: 0,
    total_book_value: 0,
    collections_count: 0,
    lots_count: 0,
    last_write: new Date().toISOString(),
  },
  accounts: [],
  collections: [],
  lots: [],
  lastSyncedText: "just now",
  refresh: async () => {},
  addCollection: async () => false,
  deleteCollection: async () => false,
  createLot: async () => false,
  submitLotReference: async () => false,
  deleteLot: async () => false,
};

const DataContext = createContext<DataContextType>(defaultContext);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [data, setData] = useState<any>(defaultContext);
  const [lastSyncTime, setLastSyncTime] = useState<Date>(new Date());
  const [session, setSession] = useState<WebSession | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [expiredReason, setExpiredReason] = useState<string | null>(null);
  const [sessionTimeRemaining, setSessionTimeRemaining] = useState<string>("");
  const [portalPassword, setPortalPassword] = useState<string>("");

  // 1. Load session from localStorage on client mount
  useEffect(() => {
    try {
      const savedPw = localStorage.getItem("dop_portal_password") || "";
      if (savedPw) {
        setPortalPassword(savedPw);
        window.postMessage({
          type: "DOP_SAVE_CREDENTIALS",
          agentId: "DOP.MI8472350100005",
          password: savedPw,
        }, "*");
      }

      const raw = localStorage.getItem("dop_web_session");
      if (raw) {
        const parsed: WebSession = JSON.parse(raw);
        if (parsed.expiresAt && Date.now() < parsed.expiresAt) {
          setSession(parsed);
          setLoading(true);
        } else {
          localStorage.removeItem("dop_web_session");
          setExpiredReason("Your 24-hour laptop session expired. Please enter a fresh mobile code.");
        }
      }
    } catch {}
    setSessionChecked(true);
  }, []);

  const updatePortalPassword = (pw: string) => {
    const clean = pw.trim();
    setPortalPassword(clean);
    try {
      if (clean) {
        localStorage.setItem("dop_portal_password", clean);
      } else {
        localStorage.removeItem("dop_portal_password");
      }
      window.postMessage({
        type: "DOP_SAVE_CREDENTIALS",
        agentId: data?.agent?.agent_id || defaultContext.agent.agent_id,
        password: clean,
      }, "*");
    } catch {}
  };

  // 2. Format remaining session time & check 24-hr auto-logout every 10s
  useEffect(() => {
    if (!session) {
      setSessionTimeRemaining("");
      return;
    }

    const updateTimer = () => {
      const diffMs = session.expiresAt - Date.now();
      if (diffMs <= 0) {
        // 24 hours has elapsed! Force auto logout
        setSession(null);
        localStorage.removeItem("dop_web_session");
        setExpiredReason("Your 24-hour session expired. Please enter a fresh mobile code.");
        setSessionTimeRemaining("");
        return;
      }

      const totalMins = Math.floor(diffMs / 60000);
      const hours = Math.floor(totalMins / 60);
      const mins = totalMins % 60;
      if (hours > 0) {
        setSessionTimeRemaining(`${hours}h ${mins}m left`);
      } else {
        setSessionTimeRemaining(`${mins}m left`);
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 10000);
    return () => clearInterval(interval);
  }, [session]);

  // 3. Fetch data scoped to the active agent
  const fetchData = useCallback(
    async (silent = false, agentIdOverride?: string) => {
      const activeAgentId = agentIdOverride || session?.agentId;
      if (!activeAgentId) {
        setLoading(false);
        return;
      }

      try {
        if (!silent) setIsSyncing(true);
        const res = await fetch(
          `/api/data?agent_id=${encodeURIComponent(activeAgentId)}&_t=${Date.now()}`,
          {
            headers: {
              "x-agent-id": activeAgentId,
            },
            cache: "no-store",
          }
        );
        const json = await res.json();
        if (json.ok) {
          setData(json);
          setLastSyncTime(new Date());
        }
      } catch (e) {
        console.error("Failed to fetch cloud data:", e);
      } finally {
        setLoading(false);
        if (!silent) setIsSyncing(false);
      }
    },
    [session]
  );

  // 4. Initial hydration & background poll every 30s
  useEffect(() => {
    if (!sessionChecked) return;
    if (session?.agentId) {
      fetchData(false, session.agentId);
      const interval = setInterval(() => {
        fetchData(true, session.agentId);
      }, 30000);
      return () => clearInterval(interval);
    } else {
      setLoading(false);
    }
  }, [sessionChecked, session?.agentId, fetchData]);

  const login = (newSession: WebSession) => {
    setSession(newSession);
    setExpiredReason(null);
    try {
      localStorage.setItem("dop_web_session", JSON.stringify(newSession));
    } catch {}
    fetchData(false, newSession.agentId);
  };

  const logout = () => {
    setSession(null);
    try {
      localStorage.removeItem("dop_web_session");
    } catch {}
    setData(defaultContext);
  };

  const addCollection = async ({
    account_number,
    amount,
    installments = 1,
    note,
  }: {
    account_number: string;
    amount: number;
    installments?: number;
    note?: string;
  }) => {
    try {
      const now = new Date();
      const cycleYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
      const res = await fetch("/api/collections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          account_id: data.agent?.id || session?.accountId || "df7837ef-f7d5-44f7-b378-047f4f53035a",
          account_number,
          amount,
          installments,
          cycle_ym: cycleYm,
          note,
        }),
      });
      const j = await res.json();
      if (j.ok) {
        await fetchData(true);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const deleteCollection = async (uid: string) => {
    try {
      const res = await fetch(`/api/collections?uid=${encodeURIComponent(uid)}`, {
        method: "DELETE",
      });
      const j = await res.json();
      if (j.ok) {
        await fetchData(true);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const createLot = async ({
    mode,
    items,
    total_amount,
    reference_number,
  }: {
    mode: string;
    items: any[];
    total_amount: number;
    reference_number?: string;
  }) => {
    try {
      const res = await fetch("/api/lots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          account_id: data.agent?.id || session?.accountId || "df7837ef-f7d5-44f7-b378-047f4f53035a",
          mode,
          items,
          total_amount,
          reference_number,
        }),
      });
      const j = await res.json();
      if (j.ok && j.lot) {
        setData((prev: any) => ({
          ...prev,
          lots: [j.lot, ...(prev.lots || []).filter((l: any) => l.uid !== j.lot.uid)],
          summary: {
            ...prev.summary,
            lots_count: (prev.summary?.lots_count || 0) + 1,
          },
        }));
        fetchData(true);
        return true;
      }
      return false;
    } catch (e) {
      console.error("createLot error:", e);
      return false;
    }
  };

  const submitLotReference = async (uid: string, reference_number: string) => {
    try {
      const res = await fetch("/api/lots", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uid, reference_number }),
      });
      const j = await res.json();
      if (j.ok && j.lot) {
        setData((prev: any) => ({
          ...prev,
          lots: (prev.lots || []).map((l: any) => (l.uid === uid ? { ...l, ...j.lot } : l)),
        }));
        fetchData(true);
        return true;
      }
      return false;
    } catch (e) {
      console.error("submitLotReference error:", e);
      return false;
    }
  };

  const deleteLot = async (uid: string) => {
    try {
      setData((prev: any) => ({
        ...prev,
        lots: (prev.lots || []).filter((l: any) => l.uid !== uid),
        summary: {
          ...prev.summary,
          lots_count: Math.max(0, (prev.summary?.lots_count || 1) - 1),
        },
      }));
      const res = await fetch(`/api/lots?uid=${encodeURIComponent(uid)}`, {
        method: "DELETE",
      });
      const j = await res.json();
      if (j.ok) {
        fetchData(true);
        return true;
      }
      return false;
    } catch (e) {
      console.error("deleteLot error:", e);
      return false;
    }
  };

  return (
    <DataContext.Provider
      value={{
        loading: loading || !sessionChecked,
        isSyncing,
        isLiveConnected: true,
        session,
        isAuthenticated: Boolean(session && session.agentId && Date.now() < session.expiresAt),
        expiredReason,
        sessionTimeRemaining,
        login,
        logout,
        agent: data.agent || (session ? { id: session.accountId, agent_id: session.agentId, agent_name: session.agentName, last_device: session.deviceModel || "Android App", last_seen: null } : defaultContext.agent),
        summary: data.summary || defaultContext.summary,
        accounts: data.accounts || [],
        collections: data.collections || [],
        lots: data.lots || [],
        lastSyncedText: timeAgo(lastSyncTime.toISOString()),
        refresh: () => fetchData(false),
        addCollection,
        deleteCollection,
        createLot,
        submitLotReference,
        deleteLot,
        portalPassword,
        updatePortalPassword,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useData() {
  return useContext(DataContext);
}
