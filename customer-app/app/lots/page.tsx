"use client";

import React, { useState } from "react";
import {
  Layers,
  Search,
  CheckCircle2,
  Clock,
  Printer,
  ChevronRight,
  FileSpreadsheet,
  AlertCircle,
  Banknote,
  Building,
  Sparkles,
  X,
} from "lucide-react";
import { useData } from "@/lib/DataContext";
import { inr, formatDate } from "@/lib/format";
import { DepositLot } from "@/lib/types";
import { parseLotItems } from "@/lib/lotUtils";

export default function LotsPage() {
  const { lots, accounts, collections } = useData();

  const [activeTab, setActiveTab] = useState<"all" | "submitted" | "drafts">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedLot, setSelectedLot] = useState<DepositLot | null>(null);
  const [autoPackModalOpen, setAutoPackModalOpen] = useState(false);

  // Filter lots
  const filteredLots = lots.filter((lot) => {
    if (activeTab === "submitted" && !lot.reference_number && !lot.submitted_at) return false;
    if (activeTab === "drafts" && (lot.reference_number || lot.submitted_at)) return false;

    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (lot.reference_number || "").toLowerCase().includes(q) ||
      lot.uid.toLowerCase().includes(q) ||
      lot.mode.toLowerCase().includes(q)
    );
  });

  // Calculate high-level stats
  const totalLots = lots.length;
  const submittedLots = lots.filter((l) => l.reference_number || l.submitted_at);
  const draftLots = lots.filter((l) => !l.reference_number && !l.submitted_at);
  const totalAmountBatched = lots.reduce((acc, l) => acc + (Number(l.total_amount) || 0), 0);

  // Compute Auto-Pack Preview from Accounts with pending balances / collections
  // India Post rules: Max ₹20,000 per cash schedule
  const unbatchedAccounts = accounts
    .filter((a) => (a.pending_installments || 1) > 0 && a.denomination_amount > 0)
    .slice(0, 30);

  const autoPacks: { id: number; items: typeof unbatchedAccounts; total: number }[] = [];
  let currentPack: typeof unbatchedAccounts = [];
  let currentPackTotal = 0;
  let packIndex = 1;

  for (const acc of unbatchedAccounts) {
    const accAmt = acc.denomination_amount;
    if (currentPackTotal + accAmt > 20000 && currentPack.length > 0) {
      autoPacks.push({
        id: packIndex++,
        items: [...currentPack],
        total: currentPackTotal,
      });
      currentPack = [acc];
      currentPackTotal = accAmt;
    } else {
      currentPack.push(acc);
      currentPackTotal += accAmt;
    }
  }
  if (currentPack.length > 0) {
    autoPacks.push({
      id: packIndex,
      items: currentPack,
      total: currentPackTotal,
    });
  }

  // Parse items_json helper
  const parseItems = (lot: DepositLot) => {
    return parseLotItems(lot);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Page Title & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Deposit Lots & Schedules
          </h1>
          <p className="text-sm font-medium text-slate-500 mt-0.5">
            Prepare, review, and print India Post Recurring Deposit payment lists
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setAutoPackModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-500 hover:to-amber-600 text-slate-950 font-bold text-sm rounded-xl shadow-xs transition hover:shadow active:scale-98"
          >
            <Sparkles className="w-4 h-4 text-slate-950" />
            Auto-Pack ₹20,000 Lots
          </button>
        </div>
      </div>

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">
            Total Batched Lots
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">
            {totalLots}
          </div>
          <div className="text-xs font-medium text-slate-500 mt-1 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-slate-400" />
            Schedules created on device
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">
            Total Money Batched
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">
            {inr(totalAmountBatched)}
          </div>
          <div className="text-xs font-medium text-emerald-600 mt-1 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Ready or handed to Post Office
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">
            Submitted (Portal Reference)
          </div>
          <div className="text-2xl font-black text-emerald-600 mt-2">
            {submittedLots.length}
          </div>
          <div className="text-xs font-medium text-slate-500 mt-1">
            Confirmed with C/DC Reference
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">
            Drafts / Pending
          </div>
          <div className="text-2xl font-black text-amber-500 mt-2">
            {draftLots.length}
          </div>
          <div className="text-xs font-medium text-slate-500 mt-1">
            Awaiting deposit at counter
          </div>
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 bg-slate-100/80 p-1 rounded-xl">
          <button
            onClick={() => setActiveTab("all")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
              activeTab === "all"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            All Lots ({totalLots})
          </button>
          <button
            onClick={() => setActiveTab("submitted")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
              activeTab === "submitted"
                ? "bg-white text-emerald-700 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Submitted ({submittedLots.length})
          </button>
          <button
            onClick={() => setActiveTab("drafts")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
              activeTab === "drafts"
                ? "bg-white text-amber-700 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Drafts ({draftLots.length})
          </button>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Ref # or Mode…"
            className="w-full pl-9 pr-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-400 transition"
          />
        </div>
      </div>

      {/* Lots Table or Empty State */}
      <div className="bg-white border border-slate-200/80 rounded-2xl shadow-xs overflow-hidden">
        {filteredLots.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-14 h-14 bg-amber-50 rounded-2xl flex items-center justify-center mx-auto text-amber-600 mb-3 border border-amber-200/60">
              <Layers className="w-7 h-7" />
            </div>
            <h3 className="text-base font-bold text-slate-800">
              {lots.length === 0 ? "No Deposit Lots Created Yet" : "No Lots Matching Filter"}
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Deposit lots are generated when grouping collected installments into the official ₹20,000 cash schedules for the post office counter.
            </p>
            {lots.length === 0 && (
              <button
                onClick={() => setAutoPackModalOpen(true)}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition shadow-xs"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                Preview Auto-Pack Lots
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/75 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Reference / Lot UID</th>
                  <th className="py-3 px-4">Mode</th>
                  <th className="py-3 px-4">Items</th>
                  <th className="py-3 px-4">Total Amount</th>
                  <th className="py-3 px-4">Created Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs font-medium">
                {filteredLots.map((lot) => {
                  const isSubmitted = !!lot.reference_number || !!lot.submitted_at;
                  const isCash = lot.mode?.toLowerCase().includes("cash") || !lot.mode;

                  return (
                    <tr
                      key={lot.uid}
                      className="hover:bg-slate-50/80 transition cursor-pointer"
                      onClick={() => setSelectedLot(lot)}
                    >
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">
                        {lot.reference_number ? (
                          <div className="flex items-center gap-1.5 text-emerald-700">
                            <span>{lot.reference_number}</span>
                          </div>
                        ) : (
                          <span className="text-slate-500">
                            Draft · {lot.uid.slice(0, 8)}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold ${
                            isCash
                              ? "bg-amber-50 text-amber-800 border border-amber-200/60"
                              : "bg-blue-50 text-blue-800 border border-blue-200/60"
                          }`}
                        >
                          {isCash ? <Banknote className="w-3 h-3" /> : <Building className="w-3 h-3" />}
                          {lot.mode || "Cash"}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-700">
                        {lot.item_count || parseItems(lot).length || 0} accounts
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {inr(lot.total_amount)}
                      </td>
                      <td className="py-3 px-4 text-slate-500">
                        {formatDate(lot.created_at)}
                      </td>
                      <td className="py-3 px-4">
                        {isSubmitted ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" />
                            Portal Submitted
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                            <Clock className="w-3 h-3" />
                            Draft Batch
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedLot(lot);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition"
                        >
                          <span>View Report</span>
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Auto-Pack Preview Modal */}
      {autoPackModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold">
                  <Sparkles className="w-5 h-5 text-amber-600" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-lg">
                    Auto-Pack ₹20,000 Lots Preview
                  </h3>
                  <p className="text-xs text-slate-500">
                    Groups due customer accounts into optimal India Post counter cash limits (≤ ₹20,000)
                  </p>
                </div>
              </div>
              <button
                onClick={() => setAutoPackModalOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-slate-200/80 flex items-center justify-center text-slate-400 hover:text-slate-700 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 overflow-y-auto space-y-5">
              <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-4 flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-900 font-medium">
                  <strong>India Post Rule:</strong> Individual cash deposit schedules must not exceed ₹20,000 per list. This assistant pre-sorts your active customers into verified packages for smooth counter processing.
                </div>
              </div>

              <div className="space-y-4">
                {autoPacks.map((pack) => (
                  <div
                    key={pack.id}
                    className="border border-slate-200/80 rounded-2xl p-4 hover:border-amber-300 transition bg-white shadow-xs"
                  >
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-slate-900 text-amber-400 font-bold text-xs flex items-center justify-center">
                          {pack.id}
                        </span>
                        <span className="text-xs font-bold text-slate-900">
                          Cash Schedule #{pack.id}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500">
                          ({pack.items.length} accounts)
                        </span>
                      </div>
                      <div className="text-sm font-black text-slate-900">
                        {inr(pack.total)}
                        <span className="text-[10px] text-slate-400 font-normal ml-1">
                          / ₹20,000
                        </span>
                      </div>
                    </div>

                    <div className="pt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {pack.items.map((item) => (
                        <div
                          key={item.account_number}
                          className="flex items-center justify-between p-2 rounded-lg bg-slate-50 text-slate-700 border border-slate-100"
                        >
                          <div className="truncate pr-2">
                            <div className="font-bold text-slate-800 truncate">
                              {item.customer_name}
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono">
                              #{item.account_number}
                            </div>
                          </div>
                          <span className="font-bold text-slate-900 shrink-0">
                            {inr(item.denomination_amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
              <div className="text-xs text-slate-500 font-medium">
                Showing {autoPacks.length} suggested schedule batches
              </div>
              <button
                onClick={() => setAutoPackModalOpen(false)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition shadow-xs"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lot Report / Print Drawer Modal */}
      {selectedLot && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Drawer Header */}
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center font-bold">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-lg">
                    {selectedLot.reference_number || `Draft Lot (${selectedLot.uid.slice(0, 8)})`}
                  </h3>
                  <p className="text-xs text-slate-500">
                    India Post Recurring Deposit Schedule
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handlePrint}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl transition"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-600" />
                  Print Schedule
                </button>
                <button
                  onClick={() => setSelectedLot(null)}
                  className="w-8 h-8 rounded-full hover:bg-slate-200/80 flex items-center justify-center text-slate-400 hover:text-slate-700 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Drawer Content */}
            <div className="p-6 overflow-y-auto space-y-4">
              <div className="grid grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80 text-xs">
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">
                    Mode
                  </span>
                  <span className="font-bold text-slate-900">
                    {selectedLot.mode || "Cash"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">
                    Accounts Count
                  </span>
                  <span className="font-bold text-slate-900">
                    {selectedLot.item_count || parseItems(selectedLot).length}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">
                    Total Amount
                  </span>
                  <span className="font-black text-emerald-600">
                    {inr(selectedLot.total_amount)}
                  </span>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Accounts in this Lot
                </h4>
                {parseItems(selectedLot).length === 0 ? (
                  <div className="text-xs text-slate-500 italic p-4 bg-slate-50 rounded-xl text-center">
                    Detailed account breakdown stored on origin device
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-2xl overflow-hidden">
                    {parseItems(selectedLot).map((it: any, idx: number) => (
                      <div
                        key={idx}
                        className="p-3 flex items-center justify-between hover:bg-slate-50 text-xs"
                      >
                        <div>
                          <div className="font-bold text-slate-900">
                            {it.customer_name || it.name || `Account #${it.account_number}`}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {it.account_number}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-bold text-slate-900">
                            {inr(it.amount || it.denomination_amount)}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {it.installments || 1} mo
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
