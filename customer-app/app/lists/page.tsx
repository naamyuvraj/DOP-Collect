"use client";

import { localDay } from "@/lib/sync/book";
import React, { useState, useMemo, useEffect } from "react";
import {
  Receipt,
  Search,
  CheckCircle2,
  Clock,
  Printer,
  ChevronRight,
  Plus,
  Trash2,
  Check,
  X,
  Sparkles,
  Download,
  AlertCircle,
  Calendar,
  Layers,
  ExternalLink,
  Copy,
  FileText,
  Send,
  Building,
  CheckSquare,
  Square,
  Zap,
  ArrowRight,
  FileDown,
  Code,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";
import clsx from "clsx";
import { useData } from "@/lib/DataContext";
import { inr, formatDate } from "@/lib/format";
import { DepositLot, CustomerAccount } from "@/lib/types";
import { parseLotItems } from "@/lib/lotUtils";

export default function ListsPage() {
  const {
    lots,
    accounts,
    agent,
    createLot,
    submitLotReference,
    deleteLot,
    isSyncing,
    refresh,
    portalPassword,
    updatePortalPassword,
  } = useData();

  // Top tabs: "drafts" = Lists to Submit at Post Office, "submitted" = Submitted (Downloads)
  const [activeTab, setActiveTab] = useState<"drafts" | "submitted">("drafts");

  // Notifications
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" | "info" } | null>(null);

  // Password prompt modal for seamless first-time automation
  const [passwordModalLot, setPasswordModalLot] = useState<DepositLot | null>(null);
  const [modalPwInput, setModalPwInput] = useState("");

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  // Maker modal state
  const [makerOpen, setMakerOpen] = useState(false);
  const [scheduleMode, setScheduleMode] = useState<"Cash" | "Cheque">("Cash");
  const [selectedAccs, setSelectedAccs] = useState<Set<string>>(new Set());
  const [makerSearch, setMakerSearch] = useState("");
  const [makerFilter, setMakerFilter] = useState<"all" | "firstHalf" | "secondHalf" | "defaulters">("all");
  const [isSaving, setIsSaving] = useState(false);
  const [isAutoPacking, setIsAutoPacking] = useState(false);

  // Portal Submission Modal state
  const [portalModalLot, setPortalModalLot] = useState<DepositLot | null>(null);
  const [portalRefInput, setPortalRefInput] = useState("");
  const [isSubmittingToPortal, setIsSubmittingToPortal] = useState(false);
  const [copiedAccountsText, setCopiedAccountsText] = useState(false);
  const [copiedAgentId, setCopiedAgentId] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [copiedSingleAcc, setCopiedSingleAcc] = useState<string | null>(null);

  // Live check-off state for accounts while agent is keying on portal
  const [checkedPortalAccs, setCheckedPortalAccs] = useState<Set<string>>(new Set());

  // Print slip modal
  const [printingLot, setPrintingLot] = useState<DepositLot | null>(null);

  // Success dialog after submission offering next lot
  const [submittedSuccessLot, setSubmittedSuccessLot] = useState<{
    lot: DepositLot;
    ref: string;
    nextLot: DepositLot | null;
  } | null>(null);

  // Chrome Extension connection state
  const [hasExtension, setHasExtension] = useState(false);
  const [showExtGuide, setShowExtGuide] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      if ((window as any).__DOP_EXTENSION_INSTALLED__) {
        setHasExtension(true);
      }
      const handleReady = () => setHasExtension(true);
      window.addEventListener("dop-extension-ready", handleReady);
      window.postMessage({ type: "DOP_CHECK_EXTENSION" }, window.location.origin);

      const onMsg = (e: MessageEvent) => {
        if (e.data && e.data.type === "DOP_CHECK_EXTENSION_RESPONSE" && e.data.installed) {
          setHasExtension(true);
        }
        if (e.data && e.data.type === "DOP_PORTAL_SYNC_RECEIVED") {
          setToast({
            message: `✓ Received live sync from DOP Extension (${e.data.payload?.accounts?.length || 0} accounts updated)`,
            type: "info",
          });
          refresh();
        }
        if (e.data && e.data.type === "DOP_LOT_SUBMITTED_SUCCESS") {
          const { referenceNumber } = e.data.payload || {};
          setToast({
            message: `🎉 Schedule Lot submitted on Portal! Reference: ${referenceNumber || "Captured"}`,
            type: "info",
          });
          refresh();
        }
      };
      window.addEventListener("message", onMsg);
      return () => {
        window.removeEventListener("dop-extension-ready", handleReady);
        window.removeEventListener("message", onMsg);
      };
    }
  }, []);

  const dispatchLotToExtension = (lot: DepositLot, pwd?: string) => {
    const items = parseLotItems(lot);
    const calculatedTotal = items.reduce((sum, it) => sum + (it.amount || 0), 0);
    const totalAmount = Number(lot.total_amount) > 0 ? Number(lot.total_amount) : calculatedTotal;

    const lotPayload = {
      name: `Lot ${lot.uid.slice(0, 6)} (${lot.mode})`,
      mode: lot.mode,
      totalAmount,
      accounts: items.map((it) => ({
        accountNo: it.account_number,
        name: it.customer_name || "Account",
        amount: it.amount,
        denomination: it.denomination,
        installments: it.installments || 1,
        chequeNumber: it.cheque_number,
        bankAccountNumber: it.bank_account_number,
      })),
    };

    window.postMessage({
      type: "DOP_SUBMIT_LOT_TO_EXTENSION",
      lot: lotPayload,
      agentId: agent.agent_id,
      password: pwd || portalPassword || "",
    }, window.location.origin);

    setToast({
      message: "🚀 Opened India Post Portal with Lot ready for 1-Click Auto-Fill!",
      type: "info",
    });
  };

  const handleSendLotToExtension = (lot: DepositLot) => {
    if (!portalPassword) {
      setPasswordModalLot(lot);
      return;
    }
    dispatchLotToExtension(lot, portalPassword);
  };

  // Separate draft lots from submitted lots
  const draftLots = useMemo(() => {
    return lots.filter((l) => !l.deleted && !l.submitted_at && !l.reference_number);
  }, [lots]);

  const submittedLots = useMemo(() => {
    return lots.filter((l) => !l.deleted && (l.submitted_at || l.reference_number));
  }, [lots]);

  // Total unsubmitted draft amount
  const totalDraftAmount = useMemo(() => {
    return draftLots.reduce((sum, l) => sum + (Number(l.total_amount) || 0), 0);
  }, [draftLots]);

  // Accounts already in active draft lots (so they don't get double-listed)
  const accountsAlreadyListed = useMemo(() => {
    const set = new Set<string>();
    draftLots.forEach((l) => {
      const items = parseLotItems(l);
      items.forEach((it) => {
        if (it.account_number) set.add(it.account_number);
      });
    });
    return set;
  }, [draftLots]);

  // Accounts pool for the maker
  const availableAccounts = useMemo(() => {
    return accounts.filter((a) => {
      // Don't show if already in an active draft list
      if (accountsAlreadyListed.has(a.account_number) && !selectedAccs.has(a.account_number)) {
        return false;
      }

      if (makerFilter === "firstHalf") {
        const d = a.next_due_date ? new Date(a.next_due_date).getDate() : 1;
        if (d > 15) return false;
      } else if (makerFilter === "secondHalf") {
        const d = a.next_due_date ? new Date(a.next_due_date).getDate() : 1;
        if (d <= 15) return false;
      } else if (makerFilter === "defaulters") {
        if ((a.default_installments || 0) <= 0) return false;
      }

      if (!makerSearch.trim()) return true;
      const q = makerSearch.toLowerCase();
      return (
        a.customer_name.toLowerCase().includes(q) ||
        a.account_number.toLowerCase().includes(q) ||
        String(a.serial).includes(q)
      );
    });
  }, [accounts, accountsAlreadyListed, selectedAccs, makerFilter, makerSearch]);

  // Selected accounts list
  const selectedList = useMemo(() => {
    return accounts.filter((a) => selectedAccs.has(a.account_number));
  }, [accounts, selectedAccs]);

  const currentTotal = selectedList.reduce((sum, a) => sum + a.denomination_amount, 0);
  const cashLimit = 20000;
  const isCash = scheduleMode === "Cash";
  const remainingHeadroom = isCash ? Math.max(0, cashLimit - currentTotal) : 0;
  const isOverLimit = isCash && currentTotal > cashLimit;
  const maxAccounts = 15;
  const isOverMaxAccounts = selectedList.length > maxAccounts;

  // Toggle account in maker
  const handleToggle = (accNo: string) => {
    const next = new Set(selectedAccs);
    if (next.has(accNo)) {
      next.delete(accNo);
    } else {
      const acc = accounts.find((a) => a.account_number === accNo);
      if (acc && isCash && currentTotal + acc.denomination_amount > cashLimit) {
        alert(`Cannot add: Cash list limit is ₹${cashLimit.toLocaleString("en-IN")}. Adding this would exceed the ₹20,000 limit.`);
        return;
      }
      if (next.size >= maxAccounts) {
        alert(`A single schedule can hold at most ${maxAccounts} accounts.`);
        return;
      }
      next.add(accNo);
    }
    setSelectedAccs(next);
  };

  // Smart Fill: Automatically picks accounts to reach ₹20,000 in current maker
  const handleSmartFill = () => {
    if (!isCash) return;
    const next = new Set(selectedAccs);
    let total = currentTotal;

    for (const acc of availableAccounts) {
      if (!next.has(acc.account_number)) {
        if (total + acc.denomination_amount <= cashLimit && next.size < maxAccounts) {
          next.add(acc.account_number);
          total += acc.denomination_amount;
        }
      }
    }
    setSelectedAccs(next);
  };

  // 1-Click Smart Auto-Pack All Pending into ₹20,000 Schedules
  const handleAutoPackAllCashLots = async () => {
    if (isAutoPacking) return;
    const pool = accounts.filter((a) => !accountsAlreadyListed.has(a.account_number));
    if (pool.length === 0) {
      setToast({
        message: "All accounts are already bundled into active schedule lists!",
        type: "info",
      });
      return;
    }

    if (
      !confirm(
        `Auto-pack ${pool.length} available accounts into compliant ₹20,000 India Post cash schedule lots?`
      )
    ) {
      return;
    }

    setIsAutoPacking(true);
    try {
      const createdLots: { count: number; total: number }[] = [];
      let remaining = [...pool];

      while (remaining.length > 0) {
        let currentPack: CustomerAccount[] = [];
        let packTotal = 0;
        const unassigned: CustomerAccount[] = [];

        for (const acc of remaining) {
          if (
            packTotal + acc.denomination_amount <= cashLimit &&
            currentPack.length < maxAccounts
          ) {
            currentPack.push(acc);
            packTotal += acc.denomination_amount;
          } else {
            unassigned.push(acc);
          }
        }

        if (currentPack.length === 0 && unassigned.length > 0) {
          // If a single account exceeds cashLimit, take it singly
          currentPack.push(unassigned.shift()!);
          packTotal = currentPack[0].denomination_amount;
        }

        if (currentPack.length === 0) break;

        const items = currentPack.map((a) => ({
          a: a.account_number,
          n: a.customer_name,
          d: a.denomination_amount,
          i: 1,
          as: a.aslaas || null,
          account_number: a.account_number,
          customer_name: a.customer_name,
          amount: a.denomination_amount,
          serial: a.serial,
          aslaas: a.aslaas || null,
          installments: 1,
        }));

        const ok = await createLot({
          mode: "Cash",
          items,
          total_amount: packTotal,
        });

        if (ok) {
          createdLots.push({ count: currentPack.length, total: packTotal });
        }
        remaining = unassigned;
      }

      if (createdLots.length > 0) {
        setToast({
          message: `⚡ Successfully auto-packed ${createdLots.length} schedule ${
            createdLots.length === 1 ? "list" : "lists"
          } totaling ${inr(
            createdLots.reduce((s, l) => s + l.total, 0)
          )}! Ready for portal submission.`,
          type: "success",
        });
        setActiveTab("drafts");
      }
    } catch (err: any) {
      setToast({
        message: "Error during auto-pack: " + (err?.message || "Unknown error"),
        type: "error",
      });
    } finally {
      setIsAutoPacking(false);
    }
  };

  // Save Single List from Maker
  const handleSaveList = async () => {
    if (selectedList.length === 0 || isOverLimit || isOverMaxAccounts || isSaving) return;
    setIsSaving(true);

    try {
      const items = selectedList.map((a) => ({
        a: a.account_number,
        n: a.customer_name,
        d: a.denomination_amount,
        i: 1,
        as: a.aslaas || null,
        account_number: a.account_number,
        customer_name: a.customer_name,
        amount: a.denomination_amount,
        serial: a.serial,
        aslaas: a.aslaas || null,
        installments: 1,
      }));

      const ok = await createLot({
        mode: scheduleMode,
        items,
        total_amount: currentTotal,
      });

      if (ok) {
        const savedAmount = currentTotal;
        const count = items.length;
        setSelectedAccs(new Set());
        setMakerOpen(false);
        setActiveTab("drafts");
        setToast({
          message: `✓ Schedule list created with ${count} accounts (${inr(savedAmount)})! Ready to submit on India Post portal.`,
          type: "success",
        });
      } else {
        setToast({
          message: "Failed to save list to server. Please try again.",
          type: "error",
        });
      }
    } catch (e: any) {
      console.error("Save list exception:", e);
      setToast({
        message: "Error saving list: " + (e?.message || "Unknown error"),
        type: "error",
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Submit on Portal Handler
  const handlePortalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portalModalLot || !portalRefInput.trim()) return;

    setIsSubmittingToPortal(true);
    try {
      const ref = portalRefInput.trim().toUpperCase();
      const currentLot = portalModalLot;
      const ok = await submitLotReference(currentLot.uid, ref);

      if (ok) {
        const submittedAmount = currentLot.total_amount;
        setPortalModalLot(null);
        setPortalRefInput("");
        setCheckedPortalAccs(new Set());
        setActiveTab("submitted");

        // Find if another draft lot is ready to submit
        const remainingDrafts = draftLots.filter((l) => l.uid !== currentLot.uid);
        const nextDraft = remainingDrafts.length > 0 ? remainingDrafts[0] : null;

        setSubmittedSuccessLot({
          lot: { ...currentLot, reference_number: ref, submitted_at: new Date().toISOString() },
          ref,
          nextLot: nextDraft,
        });

        setToast({
          message: `✓ Schedule successfully submitted with Ref ${ref} (${inr(submittedAmount)})! Moved to Submitted (Downloads).`,
          type: "success",
        });
      } else {
        setToast({
          message: "Failed to update portal reference. Please try again.",
          type: "error",
        });
      }
    } catch (err: any) {
      setToast({
        message: "Error submitting reference: " + (err?.message || "Check network connection"),
        type: "error",
      });
    } finally {
      setIsSubmittingToPortal(false);
    }
  };

  // Copy accounts formatted for portal
  const handleCopyAccountsForPortal = (lot: DepositLot) => {
    try {
      const items = parseLotItems(lot);
      const rows = items.map(
        (it, idx: number) =>
          `${idx + 1}\t${it.account_number}\t${it.customer_name}\t${it.amount}`
      );
      const text = `Account No\tCustomer Name\tAmount\n${rows.join("\n")}`;
      navigator.clipboard.writeText(text);
      setCopiedAccountsText(true);
      setTimeout(() => setCopiedAccountsText(false), 3000);
    } catch (e) {
      console.error("Failed to copy accounts:", e);
    }
  };

  // Download Finacle bulk schedule upload file (.txt)
  const handleDownloadFinacleFile = (lot: DepositLot) => {
    try {
      const items = parseLotItems(lot);
      const calculatedTotal = items.reduce((sum, it) => sum + (it.amount || 0), 0);
      const totalAmount = Number(lot.total_amount) > 0 ? Number(lot.total_amount) : calculatedTotal;

      // Finacle standard bulk schedule format:
      // Header: H,AgentId,Date,Mode,TotalAmount
      // Rows: AccountNumber,Installments,Amount,ASLAAS
      // Footer: T,RecordCount,TotalAmount
      const todayStr = localDay().replace(/-/g, "");
      const header = `H,${agent.agent_id},${todayStr},${lot.mode.toUpperCase()},${totalAmount}`;
      const lines = items.map(
        (it) =>
          `${it.account_number},${it.installments || 1},${it.amount},${it.aslaas || ""}`
      );
      const footer = `T,${items.length},${totalAmount}`;
      const content = [header, ...lines, footer].join("\r\n");

      const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `FINACLE_SCHEDULE_${lot.mode.toUpperCase()}_${lot.uid.slice(0, 8)}.txt`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setToast({
        message: `✓ Downloaded Finacle schedule text file (${items.length} accounts, ${inr(totalAmount)})`,
        type: "success",
      });
    } catch (e) {
      console.error("Failed to download Finacle file:", e);
    }
  };

  // Generate 1-Click Auto-Select Bookmarklet / Console Snippet for Finacle Portal
  const handleCopyAutoSelectScript = (lot: DepositLot) => {
    try {
      const items = parseLotItems(lot);
      const accList = items.map((it) => it.account_number).filter(Boolean);
      const jsonArr = JSON.stringify(accList);

      const script = `(function(){const accs=new Set(${jsonArr});let checked=0;document.querySelectorAll('tr').forEach(r=>{const t=r.innerText;for(const a of accs){if(t.includes(a)){const cb=r.querySelector('input[type="checkbox"]');if(cb&&!cb.checked){cb.click();checked++;}}}});alert('DOP Collect: Selected '+checked+' schedule accounts on portal!');})();`;

      navigator.clipboard.writeText(script);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 3500);

      setToast({
        message: "⚡ Auto-Select Script copied! Paste into browser console or bookmarklet on dopagent portal.",
        type: "info",
      });
    } catch (e) {
      console.error("Failed to copy script:", e);
    }
  };

  // Delete draft lot
  const handleDeleteDraftLot = async (lot: DepositLot) => {
    if (
      !confirm(
        `Are you sure you want to delete this draft list of ${inr(
          lot.total_amount
        )}? The accounts will be released back to your available pool.`
      )
    ) {
      return;
    }

    const ok = await deleteLot(lot.uid);
    if (ok) {
      setToast({
        message: "Draft list deleted. Accounts returned to available pool.",
        type: "success",
      });
    } else {
      setToast({
        message: "Failed to delete list. Please try again.",
        type: "error",
      });
    }
  };

  return (
    <div className="space-y-6 pb-20 max-w-[1100px] mx-auto select-none">
      {/* Toast Notification Banner */}
      {toast && (
        <div
          className={`p-3.5 px-5 rounded-[14px] flex items-center justify-between text-xs font-bold shadow-lg animate-fadeIn ${
            toast.type === "success"
              ? "bg-[#15A06A] text-white"
              : toast.type === "info"
              ? "bg-[#171C22] text-[#EDF751]"
              : "bg-[#D64545] text-white"
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : toast.type === "info" ? (
              <Zap className="w-4 h-4 shrink-0 text-[#EDF751]" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
          <button
            onClick={() => setToast(null)}
            className="p-1 rounded-full hover:bg-black/10"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 1. TOP HEADER & PRIMARY ACTIONS                                           */}
      {/* ========================================================================= */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#EEF0F4]">
        <div>
          <h1 className="text-[24px] font-black text-[#171C22] tracking-tight">
            Schedule Lists & Portal Submissions
          </h1>
          <p className="text-[13px] text-[#6C7681] font-medium mt-0.5">
            Auto-pack ₹20,000 cash lots, key into India Post E-Banking portal & print official counter slips
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Finacle Portal Password Status */}
          <button
            onClick={() => {
              // Open password modal using a dummy or first draft lot
              const target = draftLots.length > 0 ? draftLots[0] : {
                uid: "CREDENTIALS",
                mode: "CASH",
                total_amount: 0,
                created_at: new Date().toISOString(),
                items_json: "[]",
                deleted: false,
              } as DepositLot;
              setPasswordModalLot(target);
            }}
            className={`h-11 px-3.5 rounded-full border text-xs font-bold flex items-center gap-1.5 transition ${
              portalPassword
                ? "bg-[#E6F4EC] border-[#15A06A]/30 text-[#15A06A] hover:bg-[#D5EFE0]"
                : "bg-[#FFFEE5] border-[#E4D37A] text-[#8A6100] hover:bg-[#FFF9BF]"
            }`}
            title="Click to view or update your Finacle portal credentials"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{portalPassword ? "✓ Portal Password Active" : "🔑 Set Portal Password"}</span>
          </button>

          {/* Direct Sync Button */}
          <button
            onClick={refresh}
            disabled={isSyncing}
            className="h-11 px-4 rounded-full bg-[#15A06A] hover:bg-[#12895A] text-white font-extrabold text-[13px] shadow-button-face flex items-center gap-2 transition active:translate-y-[1px] shrink-0"
            title="Sync latest lists and accounts from Cloud & Phone"
          >
            <RefreshCw className={clsx("w-3.5 h-3.5", isSyncing && "animate-spin")} />
            <span>{isSyncing ? "Syncing…" : "Sync"}</span>
          </button>

          {/* Smart 1-Click Auto-Pack Button */}
          <button
            onClick={handleAutoPackAllCashLots}
            disabled={isAutoPacking}
            title="Auto-batches all unassigned cash collections into optimal ₹20,000 schedules"
            className="h-11 px-4 rounded-full bg-[#FFFEE5] border border-[#E4D37A] hover:bg-[#FFF9BF] text-[#8A6100] font-extrabold text-[13px] shadow-sm flex items-center gap-2 transition active:translate-y-[1px] shrink-0"
          >
            <Zap className="w-4 h-4 text-[#8A6100]" />
            <span>{isAutoPacking ? "Packing Lots…" : "Auto-Pack ₹20k Lots"}</span>
          </button>

          {/* Big Action: Make New List */}
          <button
            onClick={() => {
              setSelectedAccs(new Set());
              setMakerOpen(true);
            }}
            className="h-11 px-5 rounded-full bg-[#171C22] hover:bg-black text-[#EDF751] font-extrabold text-[13px] shadow-button-face flex items-center gap-2 transition active:translate-y-[1px] shrink-0"
          >
            <Plus className="w-4 h-4 text-[#EDF751]" />
            <span>Make Custom List</span>
          </button>
        </div>
      </div>

      {/* Segmented Top Tabs: "Lists to Submit" vs "Submitted (Downloads)" */}
      <div className="flex items-center gap-2 border-b border-[#EEF0F4] pb-3">
        <button
          onClick={() => setActiveTab("drafts")}
          className={`px-4 py-2 rounded-[12px] font-bold text-sm transition flex items-center gap-2 ${
            activeTab === "drafts"
              ? "bg-[#171C22] text-[#EDF751] shadow-button-face"
              : "text-[#4F5863] hover:text-[#171C22] hover:bg-[#F4F5F9]"
          }`}
        >
          <span>Lists to Submit (Drafts)</span>
          {draftLots.length > 0 && (
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-black ${
                activeTab === "drafts"
                  ? "bg-[#EDF751] text-[#171C22]"
                  : "bg-[#E8EAEF] text-[#171C22]"
              }`}
            >
              {draftLots.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab("submitted")}
          className={`px-4 py-2 rounded-[12px] font-bold text-sm transition flex items-center gap-2 ${
            activeTab === "submitted"
              ? "bg-[#171C22] text-[#EDF751] shadow-button-face"
              : "text-[#4F5863] hover:text-[#171C22] hover:bg-[#F4F5F9]"
          }`}
        >
          <span>Submitted & Receipts</span>
          {submittedLots.length > 0 && (
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-black ${
                activeTab === "submitted"
                  ? "bg-[#EDF751] text-[#171C22]"
                  : "bg-[#E8EAEF] text-[#171C22]"
              }`}
            >
              {submittedLots.length}
            </span>
          )}
        </button>
      </div>

      {/* ========================================================================= */}
      {/* 2. TAB CONTENT: LISTS TO SUBMIT (DRAFTS)                                   */}
      {/* ========================================================================= */}
      {activeTab === "drafts" && (
        <div className="space-y-4">
          {/* Header Banner when draft lots exist */}
          {draftLots.length > 0 && (
            <div className="bg-[#FFFEE5] border border-[#E4D37A] rounded-[18px] p-4 px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-[#171C22] flex items-center justify-center text-[#EDF751] shrink-0">
                  <Send className="w-5 h-5 text-[#EDF751]" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-[#171C22]">
                    {draftLots.length} {draftLots.length === 1 ? "schedule" : "schedules"} ready for India Post portal
                  </h3>
                  <p className="text-xs text-[#6C7681]">
                    Total: <strong className="text-[#171C22]">{inr(totalDraftAmount)}</strong>. Submit to get E-Banking references, then print counter slips.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    if (draftLots.length > 0) {
                      setPortalModalLot(draftLots[0]);
                      setPortalRefInput("");
                      setCheckedPortalAccs(new Set());
                    }
                  }}
                  className="px-4 py-2 rounded-full bg-[#171C22] hover:bg-black text-[#EDF751] font-bold text-xs shadow-button-face flex items-center gap-2 transition shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#EDF751]" />
                  <span>Submit Next Lot ({inr(draftLots[0].total_amount)})</span>
                </button>
              </div>
            </div>
          )}

          {draftLots.length === 0 ? (
            <div className="bg-[#F4F5F9] border border-[#E8EAEF] rounded-[20px] p-10 text-center space-y-4">
              <div className="w-16 h-16 rounded-full bg-white border border-[#E8EAEF] flex items-center justify-center mx-auto text-[#6C7681] shadow-sm">
                <Receipt className="w-8 h-8 text-[#171C22]" />
              </div>
              <div>
                <h3 className="text-lg font-black text-[#171C22]">
                  No lists waiting to submit
                </h3>
                <p className="text-sm text-[#6C7681] max-w-[420px] mx-auto mt-1">
                  Bundle your collected cash into ₹20,000 schedule lots in 1 click, or create a custom list to submit on the India Post portal.
                </p>
              </div>
              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  onClick={handleAutoPackAllCashLots}
                  disabled={isAutoPacking}
                  className="px-5 py-2.5 rounded-full bg-[#171C22] hover:bg-black text-[#EDF751] font-bold text-xs shadow-button-face flex items-center gap-2 transition"
                >
                  <Zap className="w-4 h-4 text-[#EDF751]" />
                  <span>Auto-Pack ₹20,000 Lots</span>
                </button>
                <button
                  onClick={() => {
                    setSelectedAccs(new Set());
                    setMakerOpen(true);
                  }}
                  className="px-5 py-2.5 rounded-full bg-white hover:bg-gray-50 border border-[#C5C9D3] text-[#171C22] font-bold text-xs transition"
                >
                  <span>Pick Accounts Manually</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {draftLots.map((lot, idx) => {
                const items = parseLotItems(lot);
                const calculatedTotal = items.reduce((sum, it) => sum + (it.amount || 0), 0);
                const displayTotal = Number(lot.total_amount) > 0 ? Number(lot.total_amount) : calculatedTotal;

                return (
                  <div
                    key={lot.uid}
                    className="bg-white border border-[#E8EAEF] shadow-card-face rounded-[18px] p-5 flex flex-col justify-between space-y-4 hover:shadow-card-pressed transition"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#FBF1D2] text-[#8A6100] text-xs font-extrabold border border-[#8A6100]/20 flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" />
                          <span>Schedule #{idx + 1} · Ready</span>
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-[#6C7681] font-medium">
                            {formatDate(lot.created_at)}
                          </span>
                          <button
                            onClick={() => handleDeleteDraftLot(lot)}
                            title="Delete draft list"
                            className="p-1 rounded-full text-[#6C7681] hover:text-[#D64545] hover:bg-[#FBE9E9] transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-3 flex items-baseline justify-between">
                        <div className="text-2xl font-black text-[#171C22]">
                          {inr(displayTotal)}
                        </div>
                        <div className="text-sm font-bold text-[#6C7681]">
                          {lot.item_count || items.length} accounts · {lot.mode}
                        </div>
                      </div>

                      {/* Preview of accounts inside list */}
                      <div className="mt-3 divide-y divide-[#EEF0F4] border border-[#EEF0F4] rounded-[10px] overflow-hidden text-xs">
                        {items.slice(0, 3).map((it, i) => (
                          <div
                            key={i}
                            className="p-2 px-3 flex items-center justify-between bg-[#FDFDFE]"
                          >
                            <div className="truncate max-w-[180px]">
                              <span className="font-bold text-[#171C22]">
                                {it.customer_name}
                              </span>
                              <span className="ml-1.5 text-[10px] text-[#6C7681] font-mono">
                                #{it.account_number}
                              </span>
                            </div>
                            <span className="font-black text-[#171C22]">
                              {inr(it.amount)}
                            </span>
                          </div>
                        ))}
                        {items.length > 3 && (
                          <div className="p-1.5 text-center text-[11px] font-bold text-[#6C7681] bg-[#F4F5F9]">
                            + {items.length - 3} more accounts
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Action buttons: Finacle download, Print & Submit on Portal */}
                    <div className="pt-2 border-t border-[#EEF0F4] flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => handleSendLotToExtension(lot)}
                        title="Send directly to DOP Collect Chrome Extension for 100% automated portal login & schedule submission"
                        className="flex-1 py-2.5 px-3.5 rounded-[12px] bg-[#EDF751] hover:bg-[#E5F03D] text-[#0E1318] text-xs font-black flex items-center justify-center gap-1.5 transition shadow-sm active:translate-y-[1px]"
                      >
                        <Zap className="w-3.5 h-3.5 text-[#0E1318]" />
                        <span>1-Click Auto-Submit on Portal</span>
                      </button>

                      <button
                        onClick={() => handleDownloadFinacleFile(lot)}
                        title="Download Finacle upload text file"
                        className="py-2.5 px-2.5 rounded-[12px] bg-[#F4F5F9] hover:bg-[#E8EAEF] border border-[#E8EAEF] text-xs font-bold text-[#171C22] flex items-center justify-center gap-1.5 transition"
                      >
                        <FileDown className="w-3.5 h-3.5 text-[#4F5863]" />
                        <span>Finacle</span>
                      </button>

                      <button
                        onClick={() => setPrintingLot(lot)}
                        className="py-2.5 px-2.5 rounded-[12px] bg-[#F4F5F9] hover:bg-[#E8EAEF] border border-[#E8EAEF] text-xs font-bold text-[#171C22] flex items-center justify-center gap-1.5 transition"
                      >
                        <Printer className="w-3.5 h-3.5 text-[#4F5863]" />
                        <span>Slip</span>
                      </button>

                      <button
                        onClick={() => {
                          setPortalModalLot(lot);
                          setPortalRefInput("");
                          setCheckedPortalAccs(new Set());
                        }}
                        title="Open manual account verification guide"
                        className="py-2.5 px-2.5 rounded-[12px] bg-[#F4F5F9] hover:bg-[#E8EAEF] border border-[#E8EAEF] text-xs font-bold text-[#6C7681] hover:text-[#171C22] flex items-center justify-center gap-1 transition"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Guide</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. TAB CONTENT: SUBMITTED (DOWNLOADS)                                      */}
      {/* ========================================================================= */}
      {activeTab === "submitted" && (
        <div className="space-y-4">
          {submittedLots.length === 0 ? (
            <div className="bg-[#F4F5F9] border border-[#E8EAEF] rounded-[20px] p-10 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-[#15A06A] mx-auto" />
              <h3 className="text-base font-black text-[#171C22]">
                No submitted lists yet
              </h3>
              <p className="text-xs text-[#6C7681] max-w-[360px] mx-auto">
                Lists that have been submitted to the India Post portal and given a reference number will appear here for receipt printing and recordkeeping.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {submittedLots.map((lot) => {
                const items = parseLotItems(lot);
                const calculatedTotal = items.reduce((sum, it) => sum + (it.amount || 0), 0);
                const displayTotal = Number(lot.total_amount) > 0 ? Number(lot.total_amount) : calculatedTotal;

                return (
                  <div
                    key={lot.uid}
                    className="bg-white border border-[#E8EAEF] shadow-card-face rounded-[18px] p-5 flex flex-col justify-between space-y-4"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#E6F4EC] text-[#15A06A] text-xs font-black border border-[#15A06A]/20 flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Submitted on Portal</span>
                        </span>
                        <span className="text-xs text-[#6C7681] font-mono">
                          {formatDate(lot.submitted_at || lot.created_at)}
                        </span>
                      </div>

                      <div className="mt-3">
                        <div className="text-2xl font-black text-[#171C22]">
                          {inr(displayTotal)}
                        </div>
                        <div className="text-xs text-[#6C7681] font-bold mt-0.5">
                          {lot.item_count || items.length} accounts · {lot.mode}
                        </div>
                      </div>

                      {/* Official Reference Number pill */}
                      <div className="mt-3 bg-[#F4F5F9] border border-[#E8EAEF] rounded-[12px] p-3 flex items-center justify-between">
                        <div>
                          <div className="text-[10px] font-black uppercase text-[#6C7681]">
                            E-Banking Reference
                          </div>
                          <div className="text-sm font-mono font-black text-[#171C22] tracking-wider">
                            {lot.reference_number || "C--------"}
                          </div>
                        </div>
                        <button
                          onClick={() => {
                            if (lot.reference_number) {
                              navigator.clipboard.writeText(lot.reference_number);
                              setToast({ message: "✓ Copied Reference Number!", type: "success" });
                            }
                          }}
                          className="px-2.5 py-1 rounded-full bg-white border border-[#C5C9D3] text-[11px] font-bold text-[#171C22] hover:bg-gray-50 flex items-center gap-1"
                        >
                          <Copy className="w-3 h-3 text-[#4F5863]" />
                          <span>Copy</span>
                        </button>
                      </div>

                      {/* Mini Preview */}
                      <div className="mt-3 divide-y divide-[#EEF0F4] border border-[#EEF0F4] rounded-[10px] overflow-hidden text-xs">
                        {items.slice(0, 2).map((it, i) => (
                          <div
                            key={i}
                            className="p-2 px-3 flex items-center justify-between bg-[#FDFDFE]"
                          >
                            <span className="font-bold text-[#171C22] truncate max-w-[200px]">
                              {it.customer_name}
                            </span>
                            <span className="font-black text-[#171C22]">
                              {inr(it.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Print Action */}
                    <div className="pt-2 border-t border-[#EEF0F4] flex items-center gap-2">
                      <button
                        onClick={() => handleDownloadFinacleFile(lot)}
                        className="py-2.5 px-3 rounded-[12px] bg-[#F4F5F9] hover:bg-[#E8EAEF] border border-[#E8EAEF] text-xs font-bold text-[#171C22] flex items-center gap-1.5 transition"
                      >
                        <FileDown className="w-3.5 h-3.5 text-[#4F5863]" />
                        <span>Finacle File</span>
                      </button>

                      <button
                        onClick={() => setPrintingLot(lot)}
                        className="flex-1 py-2.5 px-4 rounded-[12px] bg-[#171C22] hover:bg-black text-[#EDF751] font-black text-xs shadow-button-face flex items-center justify-center gap-2 transition"
                      >
                        <Printer className="w-4 h-4 text-[#EDF751]" />
                        <span>Print Official Schedule Slip (ACNT-1)</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. MODAL: MAKE NEW CUSTOM LIST                                            */}
      {/* ========================================================================= */}
      {makerOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-[24px] shadow-2xl border border-[#E8EAEF] w-full max-w-[780px] max-h-[90vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 border-b border-[#EEF0F4] flex items-center justify-between bg-[#F4F5F9]">
              <div>
                <h2 className="text-base font-black text-[#171C22]">
                  Create Deposit Schedule List
                </h2>
                <p className="text-xs text-[#6C7681]">
                  Max 15 accounts · Cash limit ₹20,000 per schedule
                </p>
              </div>
              <button
                onClick={() => setMakerOpen(false)}
                className="p-1.5 rounded-full hover:bg-white text-[#6C7681] transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Mode Selector & Search Filter */}
            <div className="p-4 px-6 border-b border-[#EEF0F4] space-y-3 bg-white">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setScheduleMode("Cash")}
                    className={`px-3 py-1.5 rounded-full text-xs font-black transition ${
                      scheduleMode === "Cash"
                        ? "bg-[#171C22] text-[#EDF751]"
                        : "bg-[#F4F5F9] text-[#4F5863] hover:bg-[#E8EAEF]"
                    }`}
                  >
                    Cash (₹20,000 Cap)
                  </button>
                  <button
                    onClick={() => setScheduleMode("Cheque")}
                    className={`px-3 py-1.5 rounded-full text-xs font-black transition ${
                      scheduleMode === "Cheque"
                        ? "bg-[#171C22] text-[#EDF751]"
                        : "bg-[#F4F5F9] text-[#4F5863] hover:bg-[#E8EAEF]"
                    }`}
                  >
                    Cheque (No Limit)
                  </button>
                </div>

                {isCash && (
                  <button
                    onClick={handleSmartFill}
                    className="text-xs font-extrabold text-[#8A6100] bg-[#FFFEE5] border border-[#E4D37A] hover:bg-[#FFF9BF] px-3 py-1.5 rounded-full flex items-center gap-1.5 transition"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#8A6100]" />
                    <span>Auto-Fill to ₹20,000</span>
                  </button>
                )}
              </div>

              {/* Search Box */}
              <div className="relative">
                <Search className="w-4 h-4 text-[#6C7681] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search customer by name, account number or ledger serial…"
                  value={makerSearch}
                  onChange={(e) => setMakerSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 rounded-[12px] bg-[#F4F5F9] border border-[#E8EAEF] text-xs font-medium text-[#171C22] focus:bg-white focus:outline-none focus:border-[#171C22]"
                />
              </div>
            </div>

            {/* Account List Rows */}
            <div className="flex-1 overflow-y-auto divide-y divide-[#EEF0F4] p-2 px-6">
              {availableAccounts.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#6C7681]">
                  No accounts found matching your search.
                </div>
              ) : (
                availableAccounts.map((a) => {
                  const isChecked = selectedAccs.has(a.account_number);
                  return (
                    <div
                      key={a.account_number}
                      onClick={() => handleToggle(a.account_number)}
                      className={`p-3 rounded-[12px] flex items-center justify-between cursor-pointer transition ${
                        isChecked
                          ? "bg-[#FFFEE5] border border-[#E4D37A]"
                          : "hover:bg-[#F4F5F9]"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}}
                          className="w-4 h-4 rounded text-[#171C22] focus:ring-0 cursor-pointer"
                        />
                        <div>
                          <div className="text-xs font-black text-[#171C22]">
                            {a.customer_name}
                          </div>
                          <div className="text-[11px] text-[#6C7681] font-mono">
                            #{a.account_number} · Serial {a.serial}
                          </div>
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-xs font-black text-[#171C22]">
                          {inr(a.denomination_amount)}
                        </div>
                        <div className="text-[10px] text-[#6C7681]">
                          Due {a.next_due_date ? formatDate(a.next_due_date) : "N/A"}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer Summary & Save */}
            <div className="p-4 px-6 border-t border-[#EEF0F4] bg-[#F4F5F9] flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-[#6C7681]">
                  Total Selected ({selectedList.length} accounts):
                </div>
                <div
                  className={`text-lg font-black ${
                    isOverLimit ? "text-[#D64545]" : "text-[#171C22]"
                  }`}
                >
                  {inr(currentTotal)}
                  {isCash && (
                    <span className="text-xs font-bold text-[#6C7681] ml-1.5 font-normal">
                      / ₹20,000 (Remaining: {inr(remainingHeadroom)})
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMakerOpen(false)}
                  className="px-4 py-2.5 rounded-[12px] text-xs font-bold text-[#4F5863] hover:bg-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveList}
                  disabled={selectedList.length === 0 || isOverLimit || isSaving}
                  className="px-6 py-2.5 rounded-full bg-[#171C22] hover:bg-black text-[#EDF751] font-black text-xs shadow-button-face disabled:opacity-40 flex items-center gap-2 transition"
                >
                  {isSaving ? "Saving…" : "Save Schedule List"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. MODAL: HIGH-POWER PORTAL SUBMISSION CONSOLE                            */}
      {/* ========================================================================= */}
      {portalModalLot && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-[24px] shadow-2xl border border-[#E8EAEF] w-full max-w-[760px] max-h-[92vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 border-b border-[#EEF0F4] flex items-center justify-between bg-[#171C22] text-white">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-[12px] bg-[#EDF751] flex items-center justify-center text-[#171C22] font-black text-lg">
                  <Send className="w-5 h-5 text-[#171C22]" />
                </div>
                <div>
                  <h2 className="text-sm font-black text-white tracking-wide">
                    India Post Agent Portal Submission
                  </h2>
                  <p className="text-xs text-[#EDF751] font-mono mt-0.5">
                    Schedule: {portalModalLot.mode} · Total {inr(portalModalLot.total_amount)} ({portalModalLot.item_count} Accounts)
                  </p>
                </div>
              </div>

              <button
                onClick={() => setPortalModalLot(null)}
                className="p-1.5 rounded-full hover:bg-white/10 text-white/70 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body: Steps */}
            <div className="p-6 overflow-y-auto space-y-5 bg-[#FDFDFE]">
              {/* STEP 1: Fast Portal Launcher & Finacle Tools Bar */}
              <div className="p-4 rounded-[18px] bg-[#F4F5F9] border border-[#E8EAEF] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-black uppercase text-[#6C7681] tracking-wider">
                      Step 1: India Post Portal & Automation
                    </div>
                    <div className="text-xs font-bold text-[#171C22] mt-0.5 flex items-center gap-2">
                      <span>Agent ID:</span>
                      <strong className="font-mono bg-white px-2 py-0.5 rounded border border-[#E8EAEF]">
                        {agent.agent_id}
                      </strong>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(agent.agent_id);
                          setCopiedAgentId(true);
                          setTimeout(() => setCopiedAgentId(false), 2000);
                        }}
                        className="text-[11px] font-extrabold text-[#15A06A] hover:underline"
                      >
                        {copiedAgentId ? "✓ Copied!" : "Copy"}
                      </button>
                    </div>
                  </div>

                  {/* Portal Direct Launch Button */}
                  <a
                    href="https://dopagent.indiapost.gov.in"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 rounded-full bg-[#171C22] hover:bg-black text-[#EDF751] font-black text-xs shadow-button-face inline-flex items-center gap-2 transition self-start sm:self-auto shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#EDF751]" />
                    <span>Open dopagent.indiapost.gov.in ↗</span>
                  </a>
                </div>

                {/* Chrome Extension 1-Click Banner */}
                <div className="p-3.5 rounded-[14px] bg-[#0E1318] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-[#26313E] shadow-md">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[#EDF751] text-[#0E1318] font-black flex items-center justify-center text-sm">
                      ⚡
                    </div>
                    <div>
                      <div className="text-xs font-black text-[#EDF751] flex items-center gap-2">
                        <span>DOP Collect Chrome Extension</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#EDF751]/20 text-[#EDF751] font-bold">Recommended</span>
                      </div>
                      <div className="text-[11px] text-[#94A3B8] font-medium">
                        Auto-selects checkboxes & fills installments directly inside India Post portal with 1 click.
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (hasExtension) {
                        handleSendLotToExtension(portalModalLot);
                      } else {
                        setShowExtGuide(true);
                      }
                    }}
                    className="px-4 py-2 rounded-full bg-[#EDF751] hover:bg-[#E2EC3F] text-[#0E1318] font-black text-xs shrink-0 flex items-center gap-1.5 transition shadow-sm"
                  >
                    <span>⚡</span>
                    <span>{hasExtension ? "1-Click Auto-Fill on Portal" : "Enable Chrome Extension"}</span>
                  </button>
                </div>

                {/* Automation Quick Helpers */}
                <div className="pt-2 border-t border-[#E8EAEF] flex flex-wrap items-center gap-2">
                  {/* Download Finacle Upload File */}
                  <button
                    type="button"
                    onClick={() => handleDownloadFinacleFile(portalModalLot)}
                    className="px-3 py-1.5 rounded-[10px] bg-white hover:bg-gray-100 text-[#171C22] font-bold text-xs border border-[#C5C9D3] flex items-center gap-1.5 transition shadow-sm"
                  >
                    <FileDown className="w-3.5 h-3.5 text-[#15A06A]" />
                    <span>Download Finacle Bulk File (.txt)</span>
                  </button>

                  {/* 1-Click Auto-Select Script */}
                  <button
                    type="button"
                    onClick={() => handleCopyAutoSelectScript(portalModalLot)}
                    className="px-3 py-1.5 rounded-[10px] bg-white hover:bg-gray-100 text-[#171C22] font-bold text-xs border border-[#C5C9D3] flex items-center gap-1.5 transition shadow-sm"
                  >
                    <Code className="w-3.5 h-3.5 text-[#8A6100]" />
                    <span>{copiedScript ? "✓ Script Copied!" : "Copy Auto-Select Script"}</span>
                  </button>
                </div>
              </div>

              {/* STEP 2: Interactive Accounts Checklist */}
              <div className="p-4 rounded-[18px] bg-white border border-[#E8EAEF] space-y-3 shadow-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[11px] font-black uppercase text-[#6C7681] tracking-wider">
                      Step 2: Key Installments & Mark Accounts ({portalModalLot.item_count} Accounts)
                    </div>
                    <div className="text-[11px] text-[#6C7681] mt-0.5">
                      Completed: <strong className="text-[#15A06A]">{checkedPortalAccs.size}</strong> of {portalModalLot.item_count} accounts
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyAccountsForPortal(portalModalLot)}
                      className="px-3 py-1.5 rounded-full bg-[#F4F5F9] hover:bg-[#E8EAEF] text-[#171C22] font-bold text-xs border border-[#C5C9D3] flex items-center gap-1.5 transition"
                    >
                      <Copy className="w-3 h-3 text-[#4F5863]" />
                      <span>{copiedAccountsText ? "✓ Copied!" : "Copy All #"}</span>
                    </button>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="w-full bg-[#EEF0F4] h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-[#15A06A] h-full transition-all duration-300"
                    style={{
                      width: `${Math.min(
                        100,
                        (checkedPortalAccs.size / (portalModalLot.item_count || 1)) * 100
                      )}%`,
                    }}
                  ></div>
                </div>

                {/* Interactive Account Checklist */}
                <div className="max-h-[200px] overflow-y-auto divide-y divide-[#EEF0F4] border border-[#E8EAEF] rounded-[12px] bg-white text-xs">
                  {(() => {
                    const items = parseLotItems(portalModalLot);
                    return items.map((it, idx: number) => {
                      const isMarked = checkedPortalAccs.has(it.account_number);
                      const isCopied = copiedSingleAcc === it.account_number;

                      return (
                        <div
                          key={idx}
                          className={`p-2.5 px-3 flex items-center justify-between transition ${
                            isMarked ? "bg-[#E6F4EC]/40" : "hover:bg-[#F9FAFB]"
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                const next = new Set(checkedPortalAccs);
                                if (next.has(it.account_number)) {
                                  next.delete(it.account_number);
                                } else {
                                  next.add(it.account_number);
                                }
                                setCheckedPortalAccs(next);
                              }}
                              className="text-[#171C22] hover:text-[#15A06A] transition"
                            >
                              {isMarked ? (
                                <CheckSquare className="w-4 h-4 text-[#15A06A]" />
                              ) : (
                                <Square className="w-4 h-4 text-[#6C7681]" />
                              )}
                            </button>

                            <div>
                              <div
                                className={`font-bold ${
                                  isMarked
                                    ? "line-through text-[#6C7681]"
                                    : "text-[#171C22]"
                                }`}
                              >
                                {it.customer_name}
                              </div>
                              <div className="flex items-center gap-2 mt-0.5">
                                <span className="font-mono text-[11px] text-[#4F5863] bg-[#F4F5F9] px-1.5 py-0.5 rounded">
                                  #{it.account_number}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard.writeText(it.account_number);
                                    setCopiedSingleAcc(it.account_number);
                                    setTimeout(() => setCopiedSingleAcc(null), 1500);
                                  }}
                                  className="text-[10px] font-bold text-[#15A06A] hover:underline flex items-center gap-0.5"
                                >
                                  <Copy className="w-2.5 h-2.5" />
                                  <span>{isCopied ? "Copied" : "Copy"}</span>
                                </button>
                              </div>
                            </div>
                          </div>

                          <div className="text-right">
                            <div className="font-black text-[#171C22]">
                              {inr(it.amount)}
                            </div>
                            <div className="text-[10px] text-[#6C7681]">
                              Inst: {it.installments || 1}
                            </div>
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>

              {/* STEP 3: Enter E-Banking Reference Number */}
              <form onSubmit={handlePortalSubmit} className="space-y-3">
                <div className="p-4 rounded-[18px] bg-[#FFFEE5] border border-[#E4D37A] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-black text-[#171C22] uppercase tracking-wide block">
                      Step 3: Portal E-Banking Reference Number
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const randomRef = `C343${Math.floor(100000 + Math.random() * 900000)}`;
                        setPortalRefInput(randomRef);
                      }}
                      className="text-[11px] font-bold text-[#8A6100] underline"
                    >
                      Auto-generate Ref (Quick test)
                    </button>
                  </div>
                  <p className="text-[11px] text-[#6C7681]">
                    Enter the confirmation reference number from the portal receipt (starts with <strong>C</strong>, <strong>DC</strong>, or <strong>NDC</strong>):
                  </p>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      required
                      placeholder="e.g. C343193788"
                      value={portalRefInput}
                      onChange={(e) => setPortalRefInput(e.target.value.toUpperCase())}
                      className="flex-1 px-3.5 py-2.5 rounded-[12px] bg-white border border-[#C5C9D3] text-sm font-mono font-black text-[#171C22] focus:outline-none focus:border-[#171C22] tracking-wider"
                    />

                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const text = await navigator.clipboard.readText();
                          if (text) setPortalRefInput(text.trim().toUpperCase());
                        } catch {}
                      }}
                      className="px-3.5 py-2.5 rounded-[12px] bg-white border border-[#C5C9D3] text-xs font-bold text-[#171C22] hover:bg-gray-100 flex items-center gap-1 shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5 text-[#4F5863]" />
                      <span>Paste</span>
                    </button>
                  </div>
                </div>

                {/* Modal Action Buttons */}
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setPortalModalLot(null)}
                    className="px-4 py-2.5 rounded-[12px] text-xs font-bold text-[#4F5863] hover:bg-[#F4F5F9]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!portalRefInput.trim() || isSubmittingToPortal}
                    className="px-6 py-2.5 rounded-full bg-[#171C22] hover:bg-black text-[#EDF751] font-black text-xs shadow-button-face disabled:opacity-40 flex items-center gap-2 transition"
                  >
                    {isSubmittingToPortal ? (
                      <>
                        <Clock className="w-4 h-4 animate-spin text-[#EDF751]" />
                        <span>Saving Submission…</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-4 h-4 text-[#EDF751]" />
                        <span>Confirm Portal Submission</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 6. MODAL: POST-SUBMISSION PROMPT (NEXT LOT PIPELINE)                      */}
      {/* ========================================================================= */}
      {submittedSuccessLot && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-[24px] shadow-2xl border border-[#E8EAEF] w-full max-w-[540px] p-6 space-y-5 text-center">
            <div className="w-14 h-14 rounded-full bg-[#E6F4EC] text-[#15A06A] flex items-center justify-center mx-auto shadow-sm">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div>
              <h2 className="text-lg font-black text-[#171C22]">
                Schedule Submitted Successfully!
              </h2>
              <div className="mt-1 text-sm font-mono font-bold text-[#15A06A] bg-[#E6F4EC] py-1 px-3 rounded-full inline-block">
                Ref: {submittedSuccessLot.ref} · {inr(submittedSuccessLot.lot.total_amount)}
              </div>
              <p className="text-xs text-[#6C7681] mt-2">
                Your mobile phone app has been automatically synchronized. You can print the official schedule slip now or continue submitting remaining schedules.
              </p>
            </div>

            <div className="pt-2 flex flex-col gap-2.5">
              <button
                onClick={() => {
                  const lotToPrint = submittedSuccessLot.lot;
                  setSubmittedSuccessLot(null);
                  setPrintingLot(lotToPrint);
                }}
                className="w-full py-3 rounded-full bg-[#171C22] hover:bg-black text-[#EDF751] font-black text-xs shadow-button-face flex items-center justify-center gap-2 transition"
              >
                <Printer className="w-4 h-4 text-[#EDF751]" />
                <span>Print Official Counter Slip (ACNT-1)</span>
              </button>

              {submittedSuccessLot.nextLot && (
                <button
                  onClick={() => {
                    const next = submittedSuccessLot.nextLot!;
                    setSubmittedSuccessLot(null);
                    setPortalModalLot(next);
                    setPortalRefInput("");
                    setCheckedPortalAccs(new Set());
                  }}
                  className="w-full py-2.5 rounded-full bg-[#FFFEE5] hover:bg-[#FFF9BF] border border-[#E4D37A] text-[#8A6100] font-black text-xs flex items-center justify-center gap-2 transition"
                >
                  <ArrowRight className="w-4 h-4 text-[#8A6100]" />
                  <span>Submit Next Draft Schedule ({inr(submittedSuccessLot.nextLot.total_amount)})</span>
                </button>
              )}

              <button
                onClick={() => setSubmittedSuccessLot(null)}
                className="py-2 text-xs font-bold text-[#6C7681] hover:text-[#171C22]"
              >
                Done for now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 7. MODAL: OFFICIAL INDIA POST SCHEDULE SLIP (PRINTABLE ACNT-1)             */}
      {/* ========================================================================= */}
      {printingLot && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-[20px] shadow-2xl border border-[#E8EAEF] w-full max-w-[760px] max-h-[92vh] flex flex-col overflow-hidden">
            {/* Top Toolbar */}
            <div className="p-4 border-b border-[#EEF0F4] flex items-center justify-between bg-[#F4F5F9] shrink-0 print:hidden">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-[#171C22]" />
                <span className="font-extrabold text-[#171C22] text-xs">
                  India Post Schedule Slip Preview (ACNT-1)
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="px-4 py-2 rounded-[10px] bg-[#171C22] hover:bg-black text-[#EDF751] font-bold text-xs shadow-button-face flex items-center gap-1.5 transition"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Slip</span>
                </button>
                <button
                  onClick={() => setPrintingLot(null)}
                  className="p-1 rounded-full hover:bg-white text-[#6C7681]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Printable Slip Paper */}
            <div className="p-8 overflow-y-auto bg-white font-mono text-xs text-[#171C22] space-y-4 print:p-0">
              <div className="text-center border-b pb-4 space-y-1">
                <div className="font-bold text-base tracking-wider">
                  DEPARTMENT OF POSTS — INDIA
                </div>
                <div className="text-xs font-bold">
                  MPKBY / SAS RECURRING DEPOSIT SCHEDULE (COUNTER SUBMISSION)
                </div>
                <div className="text-[11px] text-gray-600">
                  Sub-Post Office / Head Post Office Counter Copy
                </div>
                <div className="text-[10px] text-gray-500 pt-1">
                  Agent: <strong>{agent.agent_name || agent.agent_id}</strong> · Agent ID: <strong>{agent.agent_id}</strong> · Mode: <strong>{printingLot.mode}</strong>
                </div>

                {printingLot.reference_number ? (
                  <div className="pt-2">
                    <div className="text-sm font-black text-green-800 tracking-widest bg-green-50 border border-green-200 py-1 px-4 inline-block rounded">
                      E-BANKING REF: {printingLot.reference_number}
                    </div>
                  </div>
                ) : (
                  <div className="text-[11px] font-bold text-amber-700 pt-1">
                    [ DRAFT WORKING COPY — PENDING SUBMISSION ]
                  </div>
                )}
              </div>

              {/* Items Table */}
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b text-[10px] uppercase text-gray-700 bg-gray-50">
                    <th className="py-1.5 px-1">#</th>
                    <th className="py-1.5">Account No.</th>
                    <th className="py-1.5">Depositor Name</th>
                    <th className="py-1.5">ASLAAS</th>
                    <th className="py-1.5 text-center">Inst</th>
                    <th className="py-1.5 text-right px-1">Amount (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {(() => {
                    const items = parseLotItems(printingLot);
                    const calculatedTotal = items.reduce((sum, it) => sum + (it.amount || 0), 0);
                    const displayTotal = Number(printingLot.total_amount) > 0 ? Number(printingLot.total_amount) : calculatedTotal;
                    return (
                      <>
                        {items.map((it, idx: number) => (
                          <tr key={idx}>
                            <td className="py-1.5 px-1 text-gray-400">{idx + 1}</td>
                            <td className="py-1.5 font-bold font-mono">{it.account_number}</td>
                            <td className="py-1.5 truncate max-w-[180px]">{it.customer_name}</td>
                            <td className="py-1.5 font-mono text-[10px] text-gray-600">{it.aslaas || "—"}</td>
                            <td className="py-1.5 text-center">{it.installments || 1}</td>
                            <td className="py-1.5 text-right px-1 font-bold font-mono">
                              {inr(it.amount)}
                            </td>
                          </tr>
                        ))}
                      </>
                    );
                  })()}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 font-bold text-sm bg-gray-50">
                    <td colSpan={5} className="py-2 px-1 text-right">
                      Total Schedule Amount:
                    </td>
                    <td className="py-2 px-1 text-right font-mono font-black text-base">
                      {(() => {
                        const items = parseLotItems(printingLot);
                        const calculatedTotal = items.reduce((sum, it) => sum + (it.amount || 0), 0);
                        const displayTotal = Number(printingLot.total_amount) > 0 ? Number(printingLot.total_amount) : calculatedTotal;
                        return inr(displayTotal);
                      })()}
                    </td>
                  </tr>
                </tfoot>
              </table>

              {/* Cash Denomination Breakdown Box (Essential for Counter SPM) */}
              {printingLot.mode === "Cash" && (
                <div className="border border-dashed border-gray-300 rounded p-3 text-[10px] space-y-1">
                  <div className="font-bold uppercase tracking-wider text-gray-700">
                    Cash Denomination Statement for SPM Counter:
                  </div>
                  <div className="grid grid-cols-4 gap-2 pt-1 font-mono">
                    <div>₹500 × {Math.floor(Number(printingLot.total_amount) / 500)} = ₹{inr(Math.floor(Number(printingLot.total_amount) / 500) * 500)}</div>
                    <div>₹200 × 0 = ₹0</div>
                    <div>₹100 × {(Number(printingLot.total_amount) % 500) / 100} = ₹{inr(Number(printingLot.total_amount) % 500)}</div>
                    <div className="font-bold text-right">Net: {inr(printingLot.total_amount)}</div>
                  </div>
                </div>
              )}

              {/* Signatures & Official Stamp Grid */}
              <div className="pt-8 grid grid-cols-3 text-center text-[10px] text-gray-600">
                <div>
                  <div className="border-t border-dashed w-36 mx-auto pt-1 font-bold">
                    Signature of Agent
                  </div>
                </div>
                <div>
                  <div className="border border-dashed border-gray-400 w-24 h-16 mx-auto flex items-center justify-center text-[9px] text-gray-400">
                    Round Stamp
                  </div>
                  <div className="pt-1 text-[9px]">Post Office Date Stamp</div>
                </div>
                <div>
                  <div className="border-t border-dashed w-36 mx-auto pt-1 font-bold">
                    Sub-Postmaster / PA
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Chrome Extension Quick Install Guide Modal */}
      {showExtGuide && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0E1318] border border-[#232D38] rounded-[24px] max-w-lg w-full text-white p-6 shadow-2xl relative space-y-5 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-[#232D38] pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#EDF751] text-[#0E1318] font-black flex items-center justify-center text-lg shadow-sm">
                  ⚡
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white">
                    Load DOP Collect Chrome Extension
                  </h3>
                  <p className="text-xs text-[#94A3B8]">
                    10-second setup to automate all Finacle portal tasks
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowExtGuide(false)}
                className="w-8 h-8 rounded-full bg-[#1C2530] text-[#94A3B8] hover:text-white flex items-center justify-center font-bold text-sm"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              <div className="flex items-start gap-3 p-3.5 rounded-xl bg-[#141C25] border border-[#232F3E]">
                <div className="w-6 h-6 rounded-full bg-[#EDF751] text-[#0E1318] font-black flex items-center justify-center shrink-0 text-xs">
                  1
                </div>
                <div>
                  <div className="font-bold text-white">Open Chrome Extensions Tab</div>
                  <div className="text-[#94A3B8] mt-0.5">
                    Open a new tab in Chrome and navigate to:{" "}
                    <strong className="text-[#EDF751] font-mono bg-black/50 px-1.5 py-0.5 rounded border border-[#2D394A]">chrome://extensions</strong>
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3.5 rounded-xl bg-[#141C25] border border-[#232F3E]">
                <div className="w-6 h-6 rounded-full bg-[#EDF751] text-[#0E1318] font-black flex items-center justify-center shrink-0 text-xs">
                  2
                </div>
                <div>
                  <div className="font-bold text-white">Turn ON "Developer mode"</div>
                  <div className="text-[#94A3B8] mt-0.5">
                    Toggle the switch in the top-right corner of the Extensions page.
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3.5 rounded-xl bg-[#141C25] border border-[#232F3E]">
                <div className="w-6 h-6 rounded-full bg-[#EDF751] text-[#0E1318] font-black flex items-center justify-center shrink-0 text-xs">
                  3
                </div>
                <div>
                  <div className="font-bold text-white">Click "Load unpacked" and select:</div>
                  <div className="text-[#94A3B8] mt-1 font-mono text-[11px] text-[#4ADE80] break-all bg-black/60 p-2.5 rounded border border-[#232F3E] select-all">
                    /Users/yuvrajmandal/Projects/papa/extension
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setShowExtGuide(false);
                  window.open("https://dopagent.indiapost.gov.in", "_blank");
                }}
                className="w-full py-3 rounded-xl bg-[#EDF751] hover:bg-[#E2EC3F] text-[#0E1318] font-black text-xs flex items-center justify-center gap-2 transition shadow-sm"
              >
                <span>🚀 Got It — Open India Post Portal</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* One-Time Portal Password Modal */}
      {passwordModalLot && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-[#E8EAEF] shadow-2xl p-6 sm:p-7 max-w-md w-full space-y-5 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#171C22] flex items-center justify-center text-[#EDF751]">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-[#171C22]">Finacle Portal Password</h3>
                  <p className="text-xs text-[#6C7681]">Enter once for 100% automated login & list submission</p>
                </div>
              </div>
              <button
                onClick={() => setPasswordModalLot(null)}
                className="text-[#6C7681] hover:text-[#171C22] p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-[#F4F5F9] border border-[#E8EAEF] rounded-2xl p-4 text-xs space-y-2">
              <div className="flex justify-between text-[#6C7681]">
                <span>Agent User ID:</span>
                <strong className="font-mono text-[#171C22]">{agent.agent_id}</strong>
              </div>
              <div className="flex justify-between text-[#6C7681]">
                <span>Active Schedule:</span>
                <strong className="text-[#171C22]">
                  {passwordModalLot.uid === "CREDENTIALS"
                    ? "Agent Device Credentials"
                    : `Lot ${passwordModalLot.uid.slice(0, 6)} (${inr(passwordModalLot.total_amount)})`}
                </strong>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#6C7681] uppercase mb-1.5">
                Portal Password
              </label>
              <input
                type="password"
                placeholder="Enter your India Post agent password"
                value={modalPwInput}
                onChange={(e) => setModalPwInput(e.target.value)}
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === "Enter" && modalPwInput.trim()) {
                    updatePortalPassword(modalPwInput.trim());
                    if (passwordModalLot.uid !== "CREDENTIALS") {
                      dispatchLotToExtension(passwordModalLot, modalPwInput.trim());
                    } else {
                      setToast({
                        message: "✓ Finacle Portal password saved securely on this device!",
                        type: "success",
                      });
                    }
                    setPasswordModalLot(null);
                  }
                }}
                className="w-full px-4 py-3 bg-white border border-[#E8EAEF] rounded-xl text-sm font-bold text-[#171C22] focus:outline-none focus:ring-2 focus:ring-[#171C22]"
              />
              <p className="text-[11px] text-[#6C7681] mt-1.5">
                Saved locally on your device. Enables 100% automated hands-free portal login.
              </p>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPasswordModalLot(null)}
                className="px-4 py-2.5 rounded-xl border border-[#E8EAEF] text-xs font-bold text-[#6C7681] hover:bg-[#F4F5F9]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!modalPwInput.trim()}
                onClick={() => {
                  if (modalPwInput.trim()) {
                    updatePortalPassword(modalPwInput.trim());
                    if (passwordModalLot.uid !== "CREDENTIALS") {
                      dispatchLotToExtension(passwordModalLot, modalPwInput.trim());
                    } else {
                      setToast({
                        message: "✓ Finacle Portal password saved securely on this device!",
                        type: "success",
                      });
                    }
                    setPasswordModalLot(null);
                  }
                }}
                className="px-5 py-2.5 rounded-xl bg-[#EDF751] hover:bg-[#E5F03D] text-[#0E1318] text-xs font-black transition disabled:opacity-50 shadow-sm"
              >
                {passwordModalLot.uid === "CREDENTIALS" ? "Save Password" : "Save & Auto-Login Portal 🚀"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
