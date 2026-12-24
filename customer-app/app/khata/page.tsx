"use client";

import React, { useState } from "react";
import {
  BookOpen,
  Plus,
  Trash2,
  Calendar,
  IndianRupee,
  Clock,
  Download,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { useData } from "@/lib/DataContext";
import { inr, formatDate, currentCycleYm } from "@/lib/format";

export default function KhataPage() {
  const { collections, accounts, addCollection, deleteCollection } = useData();

  const [cycle, setCycle] = useState(currentCycleYm());
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedAccNum, setSelectedAccNum] = useState("");
  const [amount, setAmount] = useState("");
  const [installments, setInstallments] = useState(1);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingUid, setDeletingUid] = useState<string | null>(null);

  // Filter collections by selected cycle
  const cycleCollections = collections.filter((c) => c.cycle_ym === cycle);
  const totalCycleAmount = cycleCollections.reduce((sum, c) => sum + (Number(c.amount) || 0), 0);
  const uniqueCustomers = new Set(cycleCollections.map((c) => c.account_number)).size;

  const handleAccountSelect = (num: string) => {
    setSelectedAccNum(num);
    const target = accounts.find((a) => a.account_number === num);
    if (target) {
      setAmount(String(target.denomination_amount));
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccNum || !amount) return;
    setSaving(true);
    const ok = await addCollection({
      account_number: selectedAccNum,
      amount: Number(amount),
      installments,
      note,
    });
    setSaving(false);
    if (ok) {
      setModalOpen(false);
      setSelectedAccNum("");
      setAmount("");
      setNote("");
    }
  };

  const handleDelete = async (uid: string) => {
    if (!confirm("Are you sure you want to undo/delete this collection entry? It will also be removed on your phone.")) {
      return;
    }
    setDeletingUid(uid);
    await deleteCollection(uid);
    setDeletingUid(null);
  };

  const handleExportCsv = () => {
    if (cycleCollections.length === 0) return;
    const headers = ["Collected At", "Account Number", "Customer Name", "Amount", "Installments", "Note"];
    const rows = cycleCollections.map((c) => {
      const cust = accounts.find((a) => a.account_number === c.account_number);
      return [
        c.collected_at,
        `"${c.account_number}"`,
        `"${cust?.customer_name || ""}"`,
        c.amount,
        c.installments,
        `"${c.note || ""}"`,
      ];
    });

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `khata_ledger_${cycle}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight font-display">
            Khata Collections Ledger
          </h1>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Door collection cash book synced in real time across phone and desktop
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* Cycle Selector */}
          <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 shadow-2xs">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <span>Cycle:</span>
            <input
              type="month"
              value={cycle}
              onChange={(e) => setCycle(e.target.value)}
              className="outline-hidden font-mono bg-transparent text-slate-900"
            />
          </div>

          <button
            onClick={handleExportCsv}
            disabled={cycleCollections.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:text-slate-900 shadow-xs transition disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 text-slate-400" />
            <span>Export CSV</span>
          </button>

          <button
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 shadow-xs transition"
          >
            <Plus className="w-3.5 h-3.5 text-amber-400" />
            <span>Record Cash Entry</span>
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1">
            Total Cash Collected ({cycle})
          </span>
          <div className="text-3xl font-black text-emerald-600 font-display">
            {inr(totalCycleAmount)}
          </div>
          <span className="text-[11px] text-slate-400 font-medium mt-1 block">
            Across {cycleCollections.length} total entries
          </span>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1">
            Customers Collected From
          </span>
          <div className="text-3xl font-black text-slate-900 font-display">
            {uniqueCustomers}
          </div>
          <span className="text-[11px] text-slate-400 font-medium mt-1 block">
            Out of {accounts.length} registered accounts
          </span>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1">
            Pending To Collect
          </span>
          <div className="text-3xl font-black text-amber-600 font-display">
            {accounts.length - uniqueCustomers}
          </div>
          <span className="text-[11px] text-slate-400 font-medium mt-1 block">
            Customers remaining this cycle
          </span>
        </div>
      </div>

      {/* Main Collections Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-sm font-black text-slate-900">
            Collections Ledger Entries ({cycleCollections.length})
          </h2>
          <span className="text-xs text-slate-400 font-medium">
            Sorted by most recent entry
          </span>
        </div>

        {cycleCollections.length === 0 ? (
          <div className="py-16 text-center text-slate-400">
            <Clock className="w-10 h-10 mx-auto mb-2 text-slate-300" />
            <div className="text-sm font-bold text-slate-700">No collections for cycle {cycle}</div>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              Any collection recorded here or on your Android mobile app will automatically appear in this ledger.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200/80 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Date & Time</th>
                  <th className="py-3 px-4">Account #</th>
                  <th className="py-3 px-4">Customer Name</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-center">Installments</th>
                  <th className="py-3 px-4">Note / Device</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {cycleCollections.map((col) => {
                  const customer = accounts.find((a) => a.account_number === col.account_number);
                  const isDeleting = deletingUid === col.uid;

                  return (
                    <tr key={col.uid} className="hover:bg-slate-50/80 transition font-medium">
                      <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                        {formatDate(col.collected_at)}
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">
                        {col.account_number}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {customer?.customer_name || "Customer"}
                      </td>
                      <td className="py-3 px-4 text-right font-black text-emerald-600 font-display">
                        {inr(col.amount)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 font-bold text-slate-700 text-[11px]">
                          {col.installments}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-400">
                        <div className="truncate max-w-xs">{col.note || "Cash collection"}</div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {col.origin_device?.slice(0, 16) || "device"}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => handleDelete(col.uid)}
                          disabled={isDeleting}
                          title="Undo / Delete this entry"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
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

      {/* Record Payment Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-slate-900">Record New Cash Collection</h3>
              <button
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1 font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-700 font-bold mb-1">Customer Account</label>
                <select
                  value={selectedAccNum}
                  onChange={(e) => handleAccountSelect(e.target.value)}
                  required
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:ring-2 focus:ring-amber-400 outline-hidden font-medium bg-white"
                >
                  <option value="">-- Select Customer Account --</option>
                  {accounts.map((a) => (
                    <option key={a.account_number} value={a.account_number}>
                      {a.customer_name} ({a.account_number}) — {inr(a.denomination_amount)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                    placeholder="e.g. 3000"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-bold focus:ring-2 focus:ring-amber-400 outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Installments</label>
                  <input
                    type="number"
                    min="1"
                    max="60"
                    value={installments}
                    onChange={(e) => setInstallments(Number(e.target.value) || 1)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-medium focus:ring-2 focus:ring-amber-400 outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Collection Note</label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Cash collected at home"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-medium focus:ring-2 focus:ring-amber-400 outline-hidden"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold hover:bg-slate-800 transition disabled:opacity-50"
                >
                  {saving ? "Saving to Cloud…" : "Record Cash Collection"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
