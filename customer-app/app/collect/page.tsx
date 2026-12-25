"use client";

import { localDay } from "@/lib/sync/book";
import React, { useState } from "react";
import {
  CheckSquare,
  CheckCircle2,
  Undo2,
  Search,
  IndianRupee,
  ShoppingBag,
  Sparkles,
} from "lucide-react";
import { useData } from "@/lib/DataContext";
import { inr, formatDate } from "@/lib/format";

export default function CollectPage() {
  const { accounts, collections, addCollection, deleteCollection } = useData();

  const [dailyMode, setDailyMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [tabFilter, setTabFilter] = useState<"all" | "pending" | "collected">("all");
  const [loadingAcc, setLoadingAcc] = useState<string | null>(null);

  // Filter collections recorded today
  const todayStr = localDay(); // local date: collected_at is local wall-clock
  const todayCollections = collections.filter(
    (c) => c.collected_at && c.collected_at.slice(0, 10) === todayStr
  );
  const cashInBag = todayCollections.reduce((sum, c) => sum + (Number(c.amount) || 0), 0);
  const collectedAccountNums = new Set(todayCollections.map((c) => c.account_number));

  const filteredAccounts = accounts.filter((acc) => {
    const isCollected = collectedAccountNums.has(acc.account_number);
    if (tabFilter === "pending" && isCollected) return false;
    if (tabFilter === "collected" && !isCollected) return false;

    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      acc.customer_name.toLowerCase().includes(q) ||
      acc.account_number.toLowerCase().includes(q) ||
      String(acc.serial).includes(q)
    );
  });

  const handleCollect = async (account_number: string, amount: number) => {
    setLoadingAcc(account_number);
    await addCollection({
      account_number,
      amount,
      installments: 1,
      note: "Door Collection",
    });
    setLoadingAcc(null);
  };

  const handleUndo = async (account_number: string) => {
    const col = todayCollections.find((c) => c.account_number === account_number);
    if (!col) return;
    setLoadingAcc(account_number);
    await deleteCollection(col.uid);
    setLoadingAcc(null);
  };

  return (
    <div className="space-y-4 pb-12">
      {/* Header */}
      <div className="flex items-center justify-between pt-1">
        <div>
          <h1 className="text-[21px] font-extrabold text-[#171C22] tracking-tight">
            Daily Collection Round
          </h1>
          <p className="text-[12px] text-[#6C7681]">
            One-touch cash collection sheet for your active field round
          </p>
        </div>

        {/* Daily vs Monthly Mode Toggle */}
        <div className="p-[3px] bg-[#F4F5F9] border border-[#E8EAEF] rounded-[22px] flex items-center">
          <button
            onClick={() => setDailyMode(false)}
            className={`px-3 py-1 text-[12px] font-bold rounded-[20px] transition ${
              !dailyMode
                ? "bg-[#171C22] text-[#EDF751] shadow-button-face"
                : "text-[#4F5863] hover:text-[#171C22]"
            }`}
          >
            Full Installment
          </button>
          <button
            onClick={() => setDailyMode(true)}
            className={`px-3 py-1 text-[12px] font-bold rounded-[20px] transition ${
              dailyMode
                ? "bg-[#171C22] text-[#EDF751] shadow-button-face"
                : "text-[#4F5863] hover:text-[#171C22]"
            }`}
          >
            Daily Part
          </button>
        </div>
      </div>

      {/* "Cash in Bag" Banner Card */}
      <div className="bg-[#EDF751] border border-[#C6D23E] shadow-focal-face rounded-[14px] p-5 flex items-center justify-between">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-[12px] bg-[#171C22] text-[#EDF751] flex items-center justify-center font-black shadow-card-pressed shrink-0">
            <ShoppingBag className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#171C22]/75">
              Cash in Bag (Today)
            </div>
            <div className="text-3xl font-black text-[#171C22] tracking-tight">
              {inr(cashInBag)}
            </div>
          </div>
        </div>

        <div className="text-right">
          <div className="text-sm font-black text-[#171C22]">
            {todayCollections.length} collected today
          </div>
          <div className="text-[11px] font-semibold text-[#171C22]/80">
            {accounts.length - todayCollections.length} remaining
          </div>
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#F4F5F9] rounded-[12px] border border-[#E8EAEF]">
          <button
            onClick={() => setTabFilter("all")}
            className={`px-3 py-1 text-xs font-bold rounded-[8px] transition ${
              tabFilter === "all"
                ? "bg-white text-[#171C22] shadow-xs"
                : "text-[#4F5863] hover:text-[#171C22]"
            }`}
          >
            All Round ({accounts.length})
          </button>
          <button
            onClick={() => setTabFilter("pending")}
            className={`px-3 py-1 text-xs font-bold rounded-[8px] transition ${
              tabFilter === "pending"
                ? "bg-white text-[#8A6100] shadow-xs"
                : "text-[#4F5863] hover:text-[#171C22]"
            }`}
          >
            Due ({accounts.length - todayCollections.length})
          </button>
          <button
            onClick={() => setTabFilter("collected")}
            className={`px-3 py-1 text-xs font-bold rounded-[8px] transition ${
              tabFilter === "collected"
                ? "bg-white text-[#15A06A] shadow-xs"
                : "text-[#4F5863] hover:text-[#171C22]"
            }`}
          >
            Collected ({todayCollections.length})
          </button>
        </div>

        <div className="relative w-64">
          <Search className="w-3.5 h-3.5 text-[#6C7681] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search customer…"
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F4F5F9] border border-[#E8EAEF] rounded-[10px] focus:outline-none focus:ring-1 focus:ring-[#171C22] text-[#171C22]"
          />
        </div>
      </div>

      {/* Customer Round Sheet List */}
      <div className="bg-white border border-[#E8EAEF] shadow-card-face rounded-[14px] overflow-hidden divide-y divide-[#EEF0F4]">
        {filteredAccounts.length === 0 ? (
          <div className="p-12 text-center text-xs text-[#6C7681]">
            No customers match the current round filter.
          </div>
        ) : (
          filteredAccounts.map((acc) => {
            const isCollected = collectedAccountNums.has(acc.account_number);
            const collectAmt = dailyMode
              ? Math.max(50, Math.round(acc.denomination_amount / 30))
              : acc.denomination_amount;
            const isLoading = loadingAcc === acc.account_number;

            return (
              <div
                key={acc.account_number}
                className="p-3.5 px-5 flex items-center justify-between hover:bg-[#F4F5F9] transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-[8px] bg-[#F4F5F9] text-[#171C22] border border-[#E8EAEF] flex items-center justify-center font-mono text-xs font-bold shrink-0">
                    {acc.serial}
                  </div>
                  <div className="min-w-0">
                    <div className="font-extrabold text-[#171C22] text-[13.5px] truncate">
                      {acc.customer_name}
                    </div>
                    <div className="text-[11px] font-mono text-[#6C7681] flex items-center gap-2">
                      <span>#{acc.account_number}</span>
                      <span>·</span>
                      <span>Due: {formatDate(acc.next_due_date)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <div className="text-right">
                    <div className="text-[14px] font-black text-[#171C22]">
                      {inr(collectAmt)}
                    </div>
                    <div className="text-[10px] text-[#6C7681] font-semibold">
                      {dailyMode ? "Daily share" : "Monthly installment"}
                    </div>
                  </div>

                  {isCollected ? (
                    <button
                      onClick={() => handleUndo(acc.account_number)}
                      disabled={isLoading}
                      className="px-3 py-1.5 rounded-[10px] bg-[#E6F4EC] border border-[#15A06A]/30 text-[#15A06A] font-extrabold text-xs flex items-center gap-1.5 hover:bg-[#FBE9E9] hover:text-[#D64545] hover:border-[#D64545]/30 transition group"
                      title="Click to undo collection"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 group-hover:hidden" />
                      <Undo2 className="w-3.5 h-3.5 hidden group-hover:inline" />
                      <span className="group-hover:hidden">Collected</span>
                      <span className="hidden group-hover:inline">Undo</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => handleCollect(acc.account_number, collectAmt)}
                      disabled={isLoading}
                      className="px-4 py-1.5 rounded-[10px] bg-[#171C22] hover:bg-black text-white text-xs font-black shadow-button-face flex items-center gap-1.5 transition active:translate-y-[1px]"
                    >
                      <CheckSquare className="w-3.5 h-3.5 text-[#EDF751]" />
                      <span>{isLoading ? "Saving…" : "Collect"}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
