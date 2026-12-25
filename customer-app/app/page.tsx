"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  Eye,
  EyeOff,
  RefreshCw,
  Wallet,
  Receipt,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Calendar,
  ChevronRight,
  ArrowRight,
  ShieldAlert,
  Download,
  Search,
} from "lucide-react";
import clsx from "clsx";
import { useData } from "@/lib/DataContext";
import { inr, formatDate } from "@/lib/format";
import { CustomerAccount } from "@/lib/types";
import { getMonthsBehind, matchesAccountFilter } from "@/lib/accountCalculations";

export default function BalancedDashboardPage() {
  const { accounts, collections, summary, agent, lastSyncedText, isSyncing, refresh, isLiveConnected, pendingCount } = useData();

  // Eye toggle to hide/show balances for privacy when sitting with clients
  const [balanceHidden, setBalanceHidden] = useState(false);

  // Fortnight switcher (1st half: 1–15th, 2nd half: 16–31st)
  const [fortnight, setFortnight] = useState<"first" | "second">("first");

  const totalAccounts = accounts.length || 500;
  const totalBookAmount = summary.total_book_value;

  // Reference date & cycle
  const now = useMemo(() => new Date(), []);
  const nowYm = now.getFullYear() * 12 + (now.getMonth() + 1);
  const currentCycleYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const currentMonthName = now.toLocaleString("default", { month: "long", year: "numeric" });

  // Real cycle collections from Khata
  const currentCycleCollections = useMemo(() => {
    return collections.filter(
      (c) => !c.deleted && (c.cycle_ym === currentCycleYm || c.cycle_ym?.startsWith(currentCycleYm))
    );
  }, [collections, currentCycleYm]);

  const paidAccountSet = useMemo(() => {
    return new Set(currentCycleCollections.map((c) => c.account_number));
  }, [currentCycleCollections]);

  // Accurate breakdown computed directly from active account database
  const metrics = useMemo(() => {
    let collectedSum = 0;
    let pendingSum = 0;
    let defaultersSum = 0;
    let freezingSum = 0;

    let toCollectList: CustomerAccount[] = [];
    let defaultersList: { acc: CustomerAccount; behind: number; amount: number }[] = [];
    let freezingList: { acc: CustomerAccount; behind: number; amount: number }[] = [];
    let maturityList: CustomerAccount[] = [];
    let advanceList: CustomerAccount[] = [];

    let firstHalfPending: CustomerAccount[] = [];
    let firstHalfDeposited: CustomerAccount[] = [];
    let secondHalfPending: CustomerAccount[] = [];
    let secondHalfDeposited: CustomerAccount[] = [];

    accounts.forEach((acc) => {
      const behind = getMonthsBehind(acc, now);
      const isPaid = paidAccountSet.has(acc.account_number) || behind <= -1;
      const day = acc.next_due_date ? new Date(acc.next_due_date).getDate() : 1;
      const isFirst = day <= 15;
      const denom = acc.denomination_amount || 1000;
      const arrears = denom * (behind < 1 ? 1 : behind);

      // Defaulters (behind >= 1)
      if (behind >= 1) {
        defaultersSum += arrears;
        defaultersList.push({ acc, behind, amount: arrears });
      }
      if (behind >= 6) {
        freezingSum += arrears;
        freezingList.push({ acc, behind, amount: arrears });
      }

      // To Collect (still pending this cycle)
      if (!isPaid && behind >= 0) {
        pendingSum += arrears;
        toCollectList.push(acc);
      }

      // Deposited / Paid
      if (isPaid) {
        collectedSum += denom;
      }

      // Maturity (>= 56 months)
      if (acc.months_paid >= 56 || (acc.months_paid > 0 && 60 - acc.months_paid <= 2)) {
        maturityList.push(acc);
      }

      // Advance paid (paid ahead into future cycle)
      if (behind <= -2) {
        advanceList.push(acc);
      }

      // Fortnight partition
      if (isFirst) {
        if (isPaid) firstHalfDeposited.push(acc);
        else firstHalfPending.push(acc);
      } else {
        if (isPaid) secondHalfDeposited.push(acc);
        else secondHalfPending.push(acc);
      }
    });

    const maturityCorpus = maturityList.reduce(
      (s, a) => s + (a.total_deposit || a.denomination_amount * (a.months_paid || 58)),
      0
    );

    return {
      collectedAmount: collectedSum,
      collectedCount: accounts.length - toCollectList.length,
      toCollectAmount: pendingSum,
      toCollectCount: toCollectList.length,
      defaultersAmount: defaultersSum,
      defaultersCount: defaultersList.length,
      freezingAmount: freezingSum,
      freezingCount: freezingList.length,
      freezingList,
      defaultersList,
      maturityCount: maturityList.length,
      maturityCorpus,
      advanceCount: advanceList.length,
      firstHalf: {
        pending: firstHalfPending,
        pendingAmount: firstHalfPending.reduce((s, a) => s + a.denomination_amount, 0),
        depositedCount: firstHalfDeposited.length,
        depositedAmount: firstHalfDeposited.reduce((s, a) => s + a.denomination_amount, 0),
      },
      secondHalf: {
        pending: secondHalfPending,
        pendingAmount: secondHalfPending.reduce((s, a) => s + a.denomination_amount, 0),
        depositedCount: secondHalfDeposited.length,
        depositedAmount: secondHalfDeposited.reduce((s, a) => s + a.denomination_amount, 0),
      },
    };
  }, [accounts, paidAccountSet, now]);

  // Active fortnight metrics
  const activeFortnight = fortnight === "first" ? metrics.firstHalf : metrics.secondHalf;
  const activeTargetAmount = activeFortnight.pendingAmount + activeFortnight.depositedAmount;
  const activePercent = activeTargetAmount > 0
    ? Math.min(100, Math.round((activeFortnight.depositedAmount / activeTargetAmount) * 100))
    : 50;

  // Upcoming collections due in active fortnight (top 4 high-value customers)
  const dueThisFortnight = useMemo(() => {
    return [...activeFortnight.pending]
      .sort((a, b) => b.denomination_amount - a.denomination_amount)
      .slice(0, 4);
  }, [activeFortnight.pending]);

  // Collection progress percentage for the whole month
  const monthProgressPct = totalBookAmount > 0
    ? Math.min(100, Math.round((metrics.collectedAmount / totalBookAmount) * 100))
    : 55;

  return (
    <div className="space-y-6 pb-20 max-w-[1360px] mx-auto select-none">
      {/* ========================================================================= */}
      {/* 1. CLEAN DESKTOP HEADER & TOOLBAR                                         */}
      {/* ========================================================================= */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#EEF0F4]">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-[24px] font-black text-[#171C22] tracking-tight">
              Dashboard
            </h1>
            {isLiveConnected ? (
              <span className="px-2.5 py-0.5 rounded-full bg-[#E6F4EC] text-[#15A06A] text-[11.5px] font-bold border border-[#15A06A]/20 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#15A06A]"></span>
                {pendingCount > 0 ? `${pendingCount} waiting to sync` : `Synced ${lastSyncedText}`}
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full bg-[#FBE9E9] text-[#D64545] text-[11.5px] font-bold border border-[#D64545]/20 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#D64545]"></span>
                Not syncing · {pendingCount} waiting
              </span>
            )}
          </div>
          <p className="text-[13px] text-[#6C7681] mt-0.5 font-medium">
            Agent: <strong className="text-[#171C22]">{agent.agent_name || agent.agent_id}</strong> · MPKBY ID:{" "}
            <span className="font-mono text-[#171C22] font-bold">{agent.agent_id}</span> · Cycle: {currentMonthName}
          </p>
        </div>

        {/* Desktop Quick Actions */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={refresh}
            disabled={isSyncing}
            className="px-4 py-2 rounded-[12px] bg-[#15A06A] hover:bg-[#12895A] text-white text-xs font-bold shadow-button-face transition flex items-center gap-2 active:translate-y-[1px]"
            title="Sync latest ledger with Phone and Cloud"
          >
            <RefreshCw className={clsx("w-3.5 h-3.5", isSyncing && "animate-spin")} />
            <span>{isSyncing ? "Syncing…" : "Sync"}</span>
          </button>

          <Link
            href="/lists"
            className="px-4 py-2 rounded-[12px] bg-white border border-[#E8EAEF] text-xs font-bold text-[#171C22] shadow-card-face hover:bg-[#F4F5F9] transition flex items-center gap-2 active:translate-y-[1px]"
          >
            <Receipt className="w-4 h-4 text-[#4F5863]" />
            <span>Make Today's Schedule</span>
          </Link>

          <Link
            href="/accounts"
            className="px-4 py-2 rounded-[12px] bg-white border border-[#E8EAEF] text-xs font-bold text-[#171C22] shadow-card-face hover:bg-[#F4F5F9] transition flex items-center gap-2 active:translate-y-[1px]"
          >
            <Wallet className="w-4 h-4 text-[#4F5863]" />
            <span>All {totalAccounts} Accounts</span>
          </Link>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. THE 4 ESSENTIAL PORTFOLIO PILLARS (EQUAL HEIGHT, EASY TO READ)          */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
        {/* CARD 1: Monthly Book Value */}
        <div className="bg-[#EDF751] border border-[#C6D23E] shadow-focal-face rounded-[18px] p-5 flex flex-col justify-between relative overflow-hidden">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#171C22]/80 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#171C22]"></span>
                Monthly Book
              </span>
              <button
                onClick={() => setBalanceHidden(!balanceHidden)}
                className="p-1 rounded-full hover:bg-black/10 text-[#171C22]/70 hover:text-[#171C22] transition"
                title={balanceHidden ? "Show amount" : "Hide amount"}
              >
                {balanceHidden ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <div className="mt-3 text-3xl sm:text-[34px] font-black text-[#171C22] tracking-tight leading-none select-none">
              {balanceHidden ? "• • • • • •" : inr(totalBookAmount)}
            </div>

            <div className="mt-2 text-xs font-bold text-[#171C22]/85">
              {totalAccounts} active RD accounts
            </div>
          </div>

          {/* Month pace mini-bar */}
          <div className="mt-4 pt-3 border-t border-[#171C22]/15 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-extrabold text-[#171C22]">
              <span>Collected this month</span>
              <span>{monthProgressPct}%</span>
            </div>
            <div className="w-full h-2 bg-black/15 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#171C22] rounded-full transition-all duration-300"
                style={{ width: `${monthProgressPct}%` }}
              ></div>
            </div>
          </div>
        </div>

        {/* CARD 2: Collected So Far */}
        <Link
          href="/accounts?filter=deposited"
          className="bg-white border border-[#E8EAEF] shadow-card-face rounded-[18px] p-5 flex flex-col justify-between hover:shadow-card-pressed hover:translate-x-[1px] hover:translate-y-[1px] transition group"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#15A06A]"></span>
                <span className="text-[12.5px] font-bold text-[#4F5863]">
                  Deposited / Paid
                </span>
              </div>
              <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-[#E6F4EC] text-[#15A06A]">
                {metrics.collectedCount} accs
              </span>
            </div>

            <div className="mt-3 text-[30px] font-black text-[#15A06A] tracking-tight leading-none">
              {balanceHidden ? "• • • • • •" : inr(metrics.collectedAmount)}
            </div>

            <div className="mt-2 text-xs text-[#6C7681]">
              Deposited in post office this cycle
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[#EEF0F4] text-[11.5px] font-bold text-[#15A06A] flex items-center justify-between">
            <span>View Paid Accounts</span>
            <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
          </div>
        </Link>

        {/* CARD 3: To Collect (Pending Dues) */}
        <Link
          href="/accounts?filter=toCollect"
          className="bg-white border border-[#E8EAEF] shadow-card-face rounded-[18px] p-5 flex flex-col justify-between hover:shadow-card-pressed hover:translate-x-[1px] hover:translate-y-[1px] transition group"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#8A6100]"></span>
                <span className="text-[12.5px] font-bold text-[#4F5863]">
                  To Collect
                </span>
              </div>
              <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-[#FBF1D2] text-[#8A6100]">
                {metrics.toCollectCount} pending
              </span>
            </div>

            <div className="mt-3 text-[30px] font-black text-[#171C22] tracking-tight leading-none">
              {balanceHidden ? "• • • • • •" : inr(metrics.toCollectAmount)}
            </div>

            <div className="mt-2 text-xs text-[#6C7681]">
              Remaining dues to collect this month
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[#EEF0F4] text-[11.5px] font-bold text-[#8A6100] flex items-center justify-between">
            <span>View Due Accounts</span>
            <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
          </div>
        </Link>

        {/* CARD 4: Overdue & Defaulters */}
        <Link
          href="/accounts?filter=defaulters"
          className="bg-white border border-[#E8EAEF] shadow-card-face rounded-[18px] p-5 flex flex-col justify-between hover:shadow-card-pressed hover:translate-x-[1px] hover:translate-y-[1px] transition group"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#D64545]"></span>
                <span className="text-[12.5px] font-bold text-[#4F5863]">
                  Defaulters
                </span>
              </div>
              <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-[#FBE9E9] text-[#D64545]">
                {metrics.defaultersCount} accs
              </span>
            </div>

            <div className="mt-3 text-[30px] font-black text-[#D64545] tracking-tight leading-none">
              {balanceHidden ? "• • • • • •" : inr(metrics.defaultersAmount)}
            </div>

            <div className="mt-2 text-xs text-[#6C7681]">
              <strong className="text-[#D64545]">{metrics.freezingCount} accounts</strong> freezing soon (6 mo+)
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[#EEF0F4] text-[11.5px] font-bold text-[#D64545] flex items-center justify-between">
            <span>Review Overdue List</span>
            <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
          </div>
        </Link>
      </div>

      {/* ========================================================================= */}
      {/* 3. TWO-COLUMN DESKTOP WORKSPACE (BALANCED 60% / 40%)                       */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* ======================================================================= */}
        {/* LEFT COLUMN (7 Cols): Fortnight Operations & Due Accounts               */}
        {/* ======================================================================= */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white border border-[#E8EAEF] shadow-card-face rounded-[18px] p-5 space-y-4">
            {/* Header with 1st Half / 2nd Half Switcher */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1 border-b border-[#EEF0F4]">
              <div>
                <h2 className="text-[17px] font-black text-[#171C22]">
                  Fortnight Collection Cycle
                </h2>
                <p className="text-[12px] text-[#6C7681]">
                  Target & dues for {fortnight === "first" ? "1st to 15th" : "16th to 31st"} of this month
                </p>
              </div>

              {/* Segmented Fortnight Switcher */}
              <div className="p-1 bg-[#F4F5F9] border border-[#E8EAEF] rounded-full flex items-center shrink-0">
                <button
                  onClick={() => setFortnight("first")}
                  className={`px-3.5 py-1 text-xs font-bold rounded-full transition ${
                    fortnight === "first"
                      ? "bg-[#171C22] text-[#EDF751] shadow-button-face"
                      : "text-[#4F5863] hover:text-[#171C22]"
                  }`}
                >
                  1st half (1–15th)
                </button>
                <button
                  onClick={() => setFortnight("second")}
                  className={`px-3.5 py-1 text-xs font-bold rounded-full transition ${
                    fortnight === "second"
                      ? "bg-[#171C22] text-[#EDF751] shadow-button-face"
                      : "text-[#4F5863] hover:text-[#171C22]"
                  }`}
                >
                  2nd half (16–31st)
                </button>
              </div>
            </div>

            {/* Split Metrics: Pending vs Deposited */}
            <div className="grid grid-cols-2 gap-3.5 pt-1">
              <Link
                href={`/accounts?filter=${fortnight === "first" ? "firstHalf" : "secondHalf"}`}
                className="p-4 rounded-[14px] bg-[#FBF1D2]/50 border border-[#8A6100]/20 hover:bg-[#FBF1D2] transition block"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-bold text-[#8A6100] flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#8A6100]"></span>
                    Pending Due
                  </span>
                  <span className="text-xs font-bold text-[#8A6100]">
                    {activeFortnight.pending.length} accs
                  </span>
                </div>
                <div className="mt-2 text-2xl font-black text-[#171C22]">
                  {inr(activeFortnight.pendingAmount)}
                </div>
              </Link>

              <Link
                href="/accounts?filter=deposited"
                className="p-4 rounded-[14px] bg-[#E6F4EC]/60 border border-[#15A06A]/20 hover:bg-[#E6F4EC] transition block"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-bold text-[#15A06A] flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#15A06A]"></span>
                    Deposited
                  </span>
                  <span className="text-xs font-bold text-[#15A06A]">
                    {activeFortnight.depositedCount} accs
                  </span>
                </div>
                <div className="mt-2 text-2xl font-black text-[#15A06A]">
                  {inr(activeFortnight.depositedAmount)}
                </div>
              </Link>
            </div>

            {/* High-Value Urgent Customers Due List */}
            <div className="pt-2 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-[#171C22]">
                  High-Value Accounts Due in this Fortnight
                </span>
                <Link
                  href={`/accounts?filter=${fortnight === "first" ? "firstHalf" : "secondHalf"}`}
                  className="text-xs font-bold text-[#171C22] hover:underline flex items-center gap-1"
                >
                  <span>View All {activeFortnight.pending.length}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="border border-[#E8EAEF] rounded-[14px] overflow-hidden divide-y divide-[#EEF0F4] text-xs">
                {dueThisFortnight.map((acc) => (
                  <div
                    key={acc.account_number}
                    className="p-3 px-4 flex items-center justify-between hover:bg-[#F4F5F9] transition"
                  >
                    <div className="min-w-0 pr-3">
                      <div className="font-extrabold text-[#171C22] text-[13px] truncate">
                        {acc.customer_name}
                      </div>
                      <div className="text-[11px] font-mono text-[#6C7681]">
                        Acc #{acc.account_number} · Due: {formatDate(acc.next_due_date)}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <div className="font-black text-[#171C22] text-sm">
                          {inr(acc.denomination_amount)}
                        </div>
                        <div className="text-[10px] text-[#6C7681]">
                          {acc.months_paid}/60 months
                        </div>
                      </div>

                      <Link
                        href={`/collect`}
                        className="px-3 py-1 rounded-[8px] bg-[#171C22] hover:bg-black text-[#EDF751] font-bold text-xs transition active:translate-y-[1px]"
                      >
                        Collect
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* ======================================================================= */}
        {/* RIGHT COLUMN (5 Cols): Attention Radar & Portfolio Status               */}
        {/* ======================================================================= */}
        <div className="lg:col-span-5 space-y-4">
          {/* Module 1: Attention & Freezing Risk Radar */}
          <div className="bg-white border border-[#E8EAEF] shadow-card-face rounded-[18px] p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-black text-[#171C22] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#D64545]" />
                <span>Attention & Freezing Alert</span>
              </h2>
            </div>

            {/* Critical Freezing Soon Card */}
            <Link
              href="/accounts?filter=freezingSoon"
              className="p-3.5 rounded-[14px] bg-[#FBE9E9] border border-[#D64545]/30 hover:opacity-95 transition block"
            >
              <div className="flex items-center justify-between">
                <div className="text-xs font-black text-[#D64545] flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#D64545] animate-ping"></span>
                  <span>Freezing Soon (6+ mo default)</span>
                </div>
                <span className="text-[11px] font-bold text-[#D64545] underline">
                  View {metrics.freezingCount > 0 ? `${metrics.freezingCount} Accounts` : "Status"} →
                </span>
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <div className="text-xl font-black text-[#D64545]">
                  {metrics.freezingCount} Accounts
                </div>
                <div className="text-xs font-bold text-[#D64545]/90">
                  {inr(metrics.freezingAmount)} at risk
                </div>
              </div>
              <p className="text-[11px] text-[#D64545]/80 mt-1">
                India Post rules: Accounts 6 months overdue will be cancelled unless deposited this month.
              </p>
            </Link>

            {/* Active Defaulters Card */}
            <Link
              href="/accounts?filter=defaulters"
              className="p-3.5 rounded-[14px] bg-[#F4F5F9] border border-[#E8EAEF] hover:bg-[#E8EAEF] transition flex items-center justify-between"
            >
              <div>
                <div className="text-xs font-extrabold text-[#171C22]">
                  Active Defaulters (1–5 mo)
                </div>
                <div className="text-[11px] text-[#6C7681]">
                  Customers who missed recent installments
                </div>
              </div>
              <div className="text-right">
                <div className="text-base font-black text-[#171C22]">
                  {metrics.defaultersCount - metrics.freezingCount} accounts
                </div>
                <div className="text-[10.5px] font-semibold text-[#6C7681]">
                  {inr(metrics.defaultersAmount - metrics.freezingAmount)}
                </div>
              </div>
            </Link>
          </div>

          {/* Module 2: Portfolio Standing (Maturity & Advance Paid) */}
          <div className="bg-white border border-[#E8EAEF] shadow-card-face rounded-[18px] p-5 space-y-3">
            <h2 className="text-[17px] font-black text-[#171C22] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#15A06A]" />
              <span>Portfolio Standing</span>
            </h2>

            <div className="divide-y divide-[#EEF0F4] text-xs">
              {/* Maturity */}
              <Link
                href="/accounts?filter=matured"
                className="py-3 flex items-center justify-between hover:bg-[#F4F5F9] px-2 rounded-[8px] transition"
              >
                <div>
                  <div className="font-extrabold text-[#171C22] flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#15A06A]"></span>
                    <span>Maturity (56–60 mo)</span>
                  </div>
                  <div className="text-[11px] text-[#6C7681]">
                    Accounts completing 5-year tenure
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-black text-[#15A06A] text-sm">
                    {metrics.maturityCount} accounts
                  </div>
                  <div className="text-[10px] text-[#6C7681]">
                    {inr(metrics.maturityCorpus)} corpus
                  </div>
                </div>
              </Link>

              {/* Advanced Paid */}
              <Link
                href="/accounts?filter=advancedPaid"
                className="py-3 flex items-center justify-between hover:bg-[#F4F5F9] px-2 rounded-[8px] transition"
              >
                <div>
                  <div className="font-extrabold text-[#171C22] flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#171C22]"></span>
                    <span>Advanced Paid Customers</span>
                  </div>
                  <div className="text-[11px] text-[#6C7681]">
                    Paid advance installments in post office
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-black text-[#171C22] text-sm">
                    {metrics.advanceCount} accounts
                  </div>
                  <div className="text-[10px] text-[#15A06A] font-semibold">
                    Safe buffer
                  </div>
                </div>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
