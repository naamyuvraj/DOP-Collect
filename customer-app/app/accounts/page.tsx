"use client";

import { localDay } from "@/lib/sync/book";
import React, { useState, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import {
  Search,
  X,
  ArrowUpDown,
  Download,
  Calendar,
  CheckCircle2,
  AlertCircle,
  Copy,
  ChevronLeft,
  ChevronRight,
  Eye,
  Plus,
  ShieldCheck,
  Clock,
  Receipt,
  Sparkles,
  Layers,
  Edit2,
  Check,
} from "lucide-react";
import { useData } from "@/lib/DataContext";
import { inr, formatDate } from "@/lib/format";
import { CustomerAccount } from "@/lib/types";
import {
  getMonthsBehind,
  getFortnight,
  getAccountStanding,
  matchesAccountFilter,
} from "@/lib/accountCalculations";

// India Post 5-Year RD Maturity Formula (quarterly compounding on monthly deposits)
function calculateRdMaturity(denomination: number, years = 5, rate = 6.7): number {
  const i = rate / 400.0;
  const n = years * 4;
  const maturity = (denomination * (Math.pow(1 + i, n) - 1)) / (1 - Math.pow(1 + i, -1 / 3));
  return Math.round(maturity);
}

function AccountsContent() {
  const searchParams = useSearchParams();
  const filterParam = searchParams.get("filter") || "all";

  const { accounts, collections, agent, addCollection } = useData();

  const [filter, setFilter] = useState<string>(filterParam);
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<"default" | "amount_desc" | "amount_asc" | "due" | "name">("default");
  const [pageSize, setPageSize] = useState<number>(50);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [selectedAccount, setSelectedAccount] = useState<CustomerAccount | null>(null);
  const [modalTab, setModalTab] = useState<"details" | "khata">("details");
  const [copiedAcc, setCopiedAcc] = useState<string | null>(null);

  // Sync state if URL search query param changes (e.g. clicking card on dashboard)
  React.useEffect(() => {
    if (filterParam) {
      setFilter(filterParam);
      setCurrentPage(1);
    }
  }, [filterParam]);

  // Quick collection recording state inside passbook drawer
  const [collectAmount, setCollectAmount] = useState("");
  const [collectInstallments, setCollectInstallments] = useState(1);
  const [collectNote, setCollectNote] = useState("");
  const [isCollecting, setIsCollecting] = useState(false);
  const [collectSuccess, setCollectSuccess] = useState(false);

  // Collections for currently selected account
  const customerCollections = useMemo(() => {
    if (!selectedAccount) return [];
    return collections.filter(
      (c) => !c.deleted && c.account_number === selectedAccount.account_number
    );
  }, [collections, selectedAccount]);

  const now = useMemo(() => new Date(), []);
  const currentCycleYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  const paidAccountSet = useMemo(() => {
    return new Set(
      collections
        .filter(
          (c) =>
            !c.deleted &&
            (c.cycle_ym === currentCycleYm || c.cycle_ym?.startsWith(currentCycleYm))
        )
        .map((c) => c.account_number)
    );
  }, [collections, currentCycleYm]);

  // Live counts for every filter category
  const counts = useMemo(() => {
    const res: Record<string, number> = {
      all: accounts.length,
      toCollect: 0,
      deposited: 0,
      defaulters: 0,
      firstHalf: 0,
      secondHalf: 0,
      freezingSoon: 0,
      matured: 0,
      advancedPaid: 0,
    };
    accounts.forEach((a) => {
      if (matchesAccountFilter(a, "toCollect", now, paidAccountSet)) res.toCollect++;
      if (matchesAccountFilter(a, "deposited", now, paidAccountSet)) res.deposited++;
      if (matchesAccountFilter(a, "defaulters", now, paidAccountSet)) res.defaulters++;
      if (matchesAccountFilter(a, "firstHalf", now, paidAccountSet)) res.firstHalf++;
      if (matchesAccountFilter(a, "secondHalf", now, paidAccountSet)) res.secondHalf++;
      if (matchesAccountFilter(a, "freezingSoon", now, paidAccountSet)) res.freezingSoon++;
      if (matchesAccountFilter(a, "matured", now, paidAccountSet)) res.matured++;
      if (matchesAccountFilter(a, "advancedPaid", now, paidAccountSet)) res.advancedPaid++;
    });
    return res;
  }, [accounts, now, paidAccountSet]);

  // Bucket filter using shared canonical rules
  const filtered = useMemo(() => {
    return accounts.filter((acc) => {
      if (!matchesAccountFilter(acc, filter, now, paidAccountSet)) {
        return false;
      }

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        acc.customer_name.toLowerCase().includes(q) ||
        acc.account_number.toLowerCase().includes(q) ||
        (acc.aslaas || "").toLowerCase().includes(q) ||
        String(acc.serial).includes(q)
      );
    });
  }, [accounts, filter, searchQuery, now, paidAccountSet]);

  // Sort accounts
  const sorted = useMemo(() => {
    const list = [...filtered];
    if (sortBy === "amount_desc") {
      list.sort((a, b) => b.denomination_amount - a.denomination_amount);
    } else if (sortBy === "amount_asc") {
      list.sort((a, b) => a.denomination_amount - b.denomination_amount);
    } else if (sortBy === "due") {
      list.sort((a, b) => (a.next_due_date || "").localeCompare(b.next_due_date || ""));
    } else if (sortBy === "name") {
      list.sort((a, b) => a.customer_name.localeCompare(b.customer_name));
    } else {
      list.sort((a, b) => a.serial - b.serial);
    }
    return list;
  }, [filtered, sortBy]);

  // Paginated slice
  const totalPages = pageSize === -1 ? 1 : Math.ceil(sorted.length / pageSize);
  const paginatedAccounts = useMemo(() => {
    if (pageSize === -1) return sorted;
    const start = (currentPage - 1) * pageSize;
    return sorted.slice(start, start + pageSize);
  }, [sorted, currentPage, pageSize]);

  const handleCopy = (accNo: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(accNo);
    setCopiedAcc(accNo);
    setTimeout(() => setCopiedAcc(null), 1500);
  };

  const handleOpenAccount = (acc: CustomerAccount) => {
    setSelectedAccount(acc);
    setModalTab("details");
    setCollectAmount(String(acc.denomination_amount));
    setCollectInstallments(1);
    setCollectNote("");
    setCollectSuccess(false);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccount || !collectAmount) return;
    setIsCollecting(true);
    const ok = await addCollection({
      account_number: selectedAccount.account_number,
      amount: Number(collectAmount),
      installments: collectInstallments,
      note: collectNote || "Passbook collection",
    });
    setIsCollecting(false);
    if (ok) {
      setCollectSuccess(true);
      setTimeout(() => {
        setCollectSuccess(false);
      }, 1500);
    }
  };

  const handleExportCsv = () => {
    if (sorted.length === 0) return;
    const headers = [
      "Serial",
      "Account Number",
      "ASLAAS",
      "Customer Name",
      "Monthly Amount",
      "Months Paid",
      "Total Deposit",
      "Next Due",
      "Standing",
    ];
    const rows = sorted.map((a) => {
      const isPaid = paidAccountSet.has(a.account_number);
      const standing = getAccountStanding(a, now, isPaid);
      return [
        a.serial,
        `"${a.account_number}"`,
        `"${a.aslaas || ""}"`,
        `"${a.customer_name}"`,
        a.denomination_amount,
        a.months_paid,
        a.total_deposit || a.denomination_amount * a.months_paid,
        a.next_due_date || "",
        `"${standing.label}"`,
      ];
    });

    const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `DOP_Accounts_${filter}_${localDay()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const renderStandingBadge = (acc: CustomerAccount) => {
    const isPaid = paidAccountSet.has(acc.account_number);
    const standing = getAccountStanding(acc, now, isPaid);
    return (
      <span
        className={`inline-flex items-center px-2 py-0.5 rounded-[6px] text-[11px] font-extrabold ${standing.badgeBg} ${standing.badgeText} border ${standing.badgeBorder}`}
      >
        {standing.label}
      </span>
    );
  };

  // Derived opening date (opening = nextDue - monthsPaid months)
  const getDerivedOpeningDate = (acc: CustomerAccount) => {
    if (acc.opening_date) return formatDate(acc.opening_date);
    if (!acc.next_due_date) return "—";
    try {
      const d = new Date(acc.next_due_date);
      const paid = acc.months_paid || 1;
      d.setMonth(d.getMonth() - paid);
      return formatDate(d.toISOString());
    } catch {
      return "—";
    }
  };


  return (
    <div className="space-y-4 pb-16 w-full select-none">
      {/* Top Header & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#EEF0F4]">
        <div>
          <h1 className="text-[24px] font-black text-[#171C22] tracking-tight">
            Accounts
          </h1>
          <p className="text-[13px] text-[#6C7681] font-medium mt-0.5">
            Full directory of {accounts.length} Recurring Deposit accounts
          </p>
        </div>

        <button
          onClick={handleExportCsv}
          className="px-4 py-2 rounded-[12px] bg-white border border-[#E8EAEF] text-xs font-bold text-[#171C22] shadow-card-face hover:bg-[#F4F5F9] transition flex items-center gap-1.5 active:translate-y-[1px] shrink-0"
        >
          <Download className="w-3.5 h-3.5 text-[#4F5863]" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[#F4F5F9] p-3 rounded-[16px] border border-[#E8EAEF]">
        <div className="flex items-center gap-1.5 overflow-x-auto text-xs font-bold scrollbar-none pb-1 lg:pb-0">
          {[
            { id: "all", label: "All Accounts", count: counts.all },
            { id: "toCollect", label: "To Collect", count: counts.toCollect },
            { id: "deposited", label: "Deposited", count: counts.deposited },
            { id: "defaulters", label: "Defaulters", count: counts.defaulters },
            { id: "firstHalf", label: "1st Half (1–15th)", count: counts.firstHalf },
            { id: "secondHalf", label: "2nd Half (16–31st)", count: counts.secondHalf },
            { id: "freezingSoon", label: "Freezing Soon", count: counts.freezingSoon },
            { id: "matured", label: "Matured", count: counts.matured },
            { id: "advancedPaid", label: "Advance Paid", count: counts.advancedPaid },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                setFilter(tab.id);
                setCurrentPage(1);
              }}
              className={`px-3 py-1.5 rounded-[10px] whitespace-nowrap transition flex items-center gap-1.5 shrink-0 ${
                filter === tab.id
                  ? "bg-[#171C22] text-[#EDF751] shadow-button-face"
                  : "text-[#4F5863] hover:text-[#171C22] hover:bg-white"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono leading-none ${
                  filter === tab.id
                    ? "bg-[#EDF751] text-[#171C22] font-black"
                    : "bg-[#E8EAEF] text-[#4F5863]"
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        <div className="relative min-w-[240px] shrink-0">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-[#6C7681]" />
          <input
            type="text"
            placeholder="Search name, account #, serial..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-[#E8EAEF] rounded-[10px] font-medium text-[#171C22] focus:outline-none focus:border-[#171C22]"
          />
        </div>
      </div>

      {/* Full Panoramic Accounts Table */}
      <div className="bg-white border border-[#E8EAEF] rounded-[18px] shadow-card-face overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#F8F9FB] border-b border-[#EEF0F4] text-[#4F5863] font-bold text-[11px] uppercase tracking-wider">
                <th className="py-3 px-4 w-14">#</th>
                <th className="py-3 px-4">Account Number</th>
                <th className="py-3 px-4">Customer Name</th>
                <th className="py-3 px-4 text-right">Monthly (₹)</th>
                <th className="py-3 px-4">Paid / 60mo</th>
                <th className="py-3 px-4">Next Due Date</th>
                <th className="py-3 px-4 text-center">Standing</th>
                <th className="py-3 px-4 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF0F4]">
              {paginatedAccounts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-12 text-center text-xs text-[#6C7681]">
                    {filter === "freezingSoon" ? (
                      <div className="space-y-3 max-w-[420px] mx-auto py-4">
                        <div className="w-12 h-12 rounded-full bg-[#E6F4EC] text-[#15A06A] flex items-center justify-center mx-auto">
                          <CheckCircle2 className="w-6 h-6 text-[#15A06A]" />
                        </div>
                        <div className="font-black text-sm text-[#171C22]">
                          Zero accounts about to freeze!
                        </div>
                        <p className="text-xs text-[#6C7681]">
                          No RD accounts are 6+ months behind. All {counts.defaulters} defaulters are currently within 1 to 5 months.
                        </p>
                        <button
                          onClick={() => {
                            setFilter("defaulters");
                            setCurrentPage(1);
                          }}
                          className="px-5 py-2 rounded-full bg-[#171C22] text-[#EDF751] font-bold text-xs shadow-button-face inline-flex items-center gap-1.5"
                        >
                          <span>View Active Defaulters ({counts.defaulters})</span>
                        </button>
                      </div>
                    ) : (
                      <div className="py-6 space-y-2">
                        <div className="font-bold text-sm text-[#171C22]">
                          No accounts found
                        </div>
                        <p className="text-xs text-[#6C7681]">
                          {searchQuery
                            ? `No accounts matched "${searchQuery}".`
                            : "There are no accounts in this category."}
                        </p>
                        {(searchQuery || filter !== "all") && (
                          <button
                            onClick={() => {
                              setSearchQuery("");
                              setFilter("all");
                              setCurrentPage(1);
                            }}
                            className="text-xs font-bold text-[#171C22] underline mt-1"
                          >
                            Reset to All Accounts
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ) : (
                paginatedAccounts.map((acc) => (
                  <tr
                    key={acc.account_number}
                    onClick={() => handleOpenAccount(acc)}
                    className="hover:bg-[#F9FAFC] cursor-pointer transition"
                  >
                    <td className="py-3 px-4 text-[#6C7681] font-mono font-bold">
                      {acc.serial}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-[#171C22]">
                      <div className="flex items-center gap-1.5">
                        <span>{acc.account_number}</span>
                        <button
                          onClick={(e) => handleCopy(acc.account_number, e)}
                          className="p-1 hover:bg-[#EEF0F4] rounded text-[#6C7681]"
                          title="Copy account number"
                        >
                          {copiedAcc === acc.account_number ? (
                            <Check className="w-3 h-3 text-[#15A06A]" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-extrabold text-[#171C22]">
                      {acc.customer_name}
                    </td>
                    <td className="py-3 px-4 text-right font-black text-[#171C22]">
                      {inr(acc.denomination_amount)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#171C22]">{acc.months_paid || 0}/60</span>
                        <div className="w-16 h-1.5 bg-[#E8EAEF] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#171C22] rounded-full"
                            style={{ width: `${Math.min(100, Math.round(((acc.months_paid || 0) / 60) * 100))}%` }}
                          ></div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-medium text-[#6C7681]">
                      {formatDate(acc.next_due_date)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      {renderStandingBadge(acc)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenAccount(acc);
                        }}
                        className="px-2.5 py-1 rounded-[8px] bg-[#F4F5F9] hover:bg-[#171C22] hover:text-white font-bold text-[11px] transition text-[#171C22]"
                      >
                        View Details
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>


        {/* Pagination Toolbar */}
        <div className="p-3 border-t border-[#EEF0F4] bg-[#F8F9FB] flex items-center justify-between text-xs font-medium text-[#6C7681]">
          <span>
            Showing {(currentPage - 1) * pageSize + 1} to{" "}
            {Math.min(currentPage * pageSize, sorted.length)} of {sorted.length} accounts
          </span>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="p-1.5 rounded-[8px] bg-white border border-[#E8EAEF] disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4 text-[#171C22]" />
            </button>
            <span className="font-bold text-[#171C22]">
              Page {currentPage} of {totalPages || 1}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="p-1.5 rounded-[8px] bg-white border border-[#E8EAEF] disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4 text-[#171C22]" />
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* DETAILED ACCOUNT PORTFOLIO MODAL (ALIGNED WITH FLUTTER PORTFOLIOSCREEN)    */}
      {/* ========================================================================= */}
      {selectedAccount && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-[24px] border border-[#E8EAEF] shadow-2xl w-full max-w-[640px] max-h-[92vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 border-b border-[#EEF0F4] flex items-center justify-between bg-[#F8F9FB] shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-[14px] bg-[#171C22] text-[#EDF751] font-black text-base flex items-center justify-center shadow-card-pressed shrink-0">
                  {selectedAccount.customer_name.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-black text-[#171C22] truncate">
                      {selectedAccount.customer_name}
                    </h3>
                    {renderStandingBadge(selectedAccount)}
                  </div>
                  <div className="flex items-center gap-2 mt-0.5 text-xs text-[#6C7681] font-mono">
                    <span>Acc #{selectedAccount.account_number}</span>
                    <button
                      onClick={(e) => handleCopy(selectedAccount.account_number, e)}
                      className="p-0.5 hover:bg-[#EEF0F4] rounded"
                      title="Copy account number"
                    >
                      {copiedAcc === selectedAccount.account_number ? (
                        <Check className="w-3 h-3 text-[#15A06A]" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                    <span>·</span>
                    <span>Serial #{selectedAccount.serial}</span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => setSelectedAccount(null)}
                className="p-2 rounded-full hover:bg-white text-[#6C7681] hover:text-[#171C22] transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Segmented Modal Tabs: DETAILS vs KHATA (Matches Flutter PortfolioScreen) */}
            <div className="flex items-center border-b border-[#EEF0F4] px-5 bg-white shrink-0">
              <button
                onClick={() => setModalTab("details")}
                className={`py-3 px-4 font-black text-xs uppercase tracking-wider border-b-2 transition ${
                  modalTab === "details"
                    ? "border-[#171C22] text-[#171C22]"
                    : "border-transparent text-[#6C7681] hover:text-[#171C22]"
                }`}
              >
                Account Details
              </button>

              <button
                onClick={() => setModalTab("khata")}
                className={`py-3 px-4 font-black text-xs uppercase tracking-wider border-b-2 transition flex items-center gap-1.5 ${
                  modalTab === "khata"
                    ? "border-[#171C22] text-[#171C22]"
                    : "border-transparent text-[#6C7681] hover:text-[#171C22]"
                }`}
              >
                <span>Khata Ledger</span>
                {customerCollections.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-[#E8EAEF] text-[#171C22] text-[10px] font-black">
                    {customerCollections.length}
                  </span>
                )}
              </button>
            </div>

            {/* TAB 1: DETAILS */}
            {modalTab === "details" && (
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {/* 5-Year RD Maturity Projection Card */}
                <div className="p-4 rounded-[16px] bg-[#EDF751]/20 border border-[#C6D23E]/50 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#8A6100]">
                        5-Year RD Maturity Projection
                      </span>
                      <div className="text-2xl font-black text-[#171C22]">
                        {inr(calculateRdMaturity(selectedAccount.denomination_amount))}
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="px-2.5 py-1 rounded-full bg-[#171C22] text-[#EDF751] font-mono font-bold text-xs">
                        6.7% p.a.
                      </span>
                      <div className="text-[10px] text-[#6C7681] mt-1 font-medium">
                        Quarterly compound
                      </div>
                    </div>
                  </div>

                  {/* Tenure Progress Bar */}
                  <div className="space-y-1 pt-1">
                    <div className="flex items-center justify-between text-xs font-bold text-[#171C22]">
                      <span>Paid: {selectedAccount.months_paid || 0} of 60 months</span>
                      <span>{Math.min(100, Math.round(((selectedAccount.months_paid || 0) / 60) * 100))}%</span>
                    </div>
                    <div className="w-full h-2.5 bg-black/10 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#171C22] rounded-full transition-all duration-300"
                        style={{ width: `${Math.min(100, Math.round(((selectedAccount.months_paid || 0) / 60) * 100))}%` }}
                      ></div>
                    </div>
                  </div>
                </div>

                {/* 8 Information Tiles */}
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-[14px] bg-[#F4F5F9] border border-[#E8EAEF]">
                    <div className="text-[10.5px] font-bold text-[#6C7681] uppercase tracking-wider">
                      Monthly RD
                    </div>
                    <div className="mt-1 text-lg font-black text-[#171C22]">
                      {inr(selectedAccount.denomination_amount)}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-[14px] bg-[#F4F5F9] border border-[#E8EAEF]">
                    <div className="text-[10.5px] font-bold text-[#6C7681] uppercase tracking-wider">
                      Total Deposited So Far
                    </div>
                    <div className="mt-1 text-lg font-black text-[#15A06A]">
                      {inr(
                        selectedAccount.total_deposit ||
                          selectedAccount.denomination_amount * (selectedAccount.months_paid || 0)
                      )}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-[14px] bg-[#F4F5F9] border border-[#E8EAEF]">
                    <div className="text-[10.5px] font-bold text-[#6C7681] uppercase tracking-wider">
                      Next Due Date
                    </div>
                    <div className="mt-1 text-sm font-bold text-[#171C22]">
                      {formatDate(selectedAccount.next_due_date)}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-[14px] bg-[#F4F5F9] border border-[#E8EAEF]">
                    <div className="text-[10.5px] font-bold text-[#6C7681] uppercase tracking-wider">
                      Account Opened On
                    </div>
                    <div className="mt-1 text-sm font-bold text-[#171C22]">
                      {getDerivedOpeningDate(selectedAccount)}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-[14px] bg-[#F4F5F9] border border-[#E8EAEF]">
                    <div className="text-[10.5px] font-bold text-[#6C7681] uppercase tracking-wider">
                      Collection Fortnight
                    </div>
                    <div className="mt-1 text-sm font-bold text-[#171C22]">
                      {selectedAccount.next_due_date && new Date(selectedAccount.next_due_date).getDate() <= 15
                        ? "1st Half (1st–15th)"
                        : "2nd Half (16th–31st)"}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-[14px] bg-[#F4F5F9] border border-[#E8EAEF]">
                    <div className="text-[10.5px] font-bold text-[#6C7681] uppercase tracking-wider">
                      Default / Overdue
                    </div>
                    <div className="mt-1 text-sm font-bold text-[#171C22]">
                      {(selectedAccount.default_installments || 0) > 0 ? (
                        <span className="text-[#D64545] font-black">
                          {selectedAccount.default_installments} months late
                        </span>
                      ) : (
                        <span className="text-[#15A06A]">Up to date</span>
                      )}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-[14px] bg-[#F4F5F9] border border-[#E8EAEF]">
                    <div className="text-[10.5px] font-bold text-[#6C7681] uppercase tracking-wider">
                      ASLAAS Code
                    </div>
                    <div className="mt-1 text-sm font-mono font-bold text-[#171C22]">
                      {selectedAccount.aslaas || "—"}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-[14px] bg-[#F4F5F9] border border-[#E8EAEF]">
                    <div className="text-[10.5px] font-bold text-[#6C7681] uppercase tracking-wider">
                      Agent ID
                    </div>
                    <div className="mt-1 text-sm font-mono font-bold text-[#171C22]">
                      {agent.agent_id}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: KHATA (DOOR-TO-DOOR CASH LEDGER) */}
            {modalTab === "khata" && (
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {/* Quick Record Collection Form */}
                <div className="p-4 rounded-[16px] bg-[#F8F9FB] border border-[#E8EAEF] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-[#171C22] uppercase tracking-wider">
                      Record New Cash Collection
                    </span>
                    <span className="text-[11px] font-bold text-[#15A06A]">
                      Syncs to Khata
                    </span>
                  </div>

                  {collectSuccess ? (
                    <div className="p-3 rounded-[12px] bg-[#E6F4EC] text-[#15A06A] text-xs font-bold flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Payment recorded & synced to cloud!</span>
                    </div>
                  ) : (
                    <form onSubmit={handleRecordPayment} className="space-y-3">
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <label className="text-[10px] font-bold text-[#6C7681] block mb-1">
                            Amount (₹)
                          </label>
                          <input
                            type="number"
                            value={collectAmount}
                            onChange={(e) => setCollectAmount(e.target.value)}
                            className="w-full px-3 py-1.5 font-bold bg-white border border-[#E8EAEF] rounded-[8px] focus:outline-none focus:border-[#171C22]"
                            required
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-[#6C7681] block mb-1">
                            Installments
                          </label>
                          <input
                            type="number"
                            value={collectInstallments}
                            onChange={(e) => setCollectInstallments(Number(e.target.value))}
                            className="w-full px-3 py-1.5 font-bold bg-white border border-[#E8EAEF] rounded-[8px] focus:outline-none focus:border-[#171C22]"
                            min="1"
                            max="12"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-[10px] font-bold text-[#6C7681] block mb-1">
                          Remarks / Note (Optional)
                        </label>
                        <input
                          type="text"
                          value={collectNote}
                          onChange={(e) => setCollectNote(e.target.value)}
                          placeholder="e.g. Received cash at customer home"
                          className="w-full px-3 py-1.5 text-xs bg-white border border-[#E8EAEF] rounded-[8px] focus:outline-none focus:border-[#171C22]"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={isCollecting}
                        className="w-full py-2 bg-[#171C22] hover:bg-black text-[#EDF751] text-xs font-black rounded-[10px] shadow-button-face transition active:translate-y-[1px]"
                      >
                        {isCollecting ? "Saving…" : "Save Payment to Khata"}
                      </button>
                    </form>
                  )}
                </div>

                {/* History of Past Collections */}
                <div className="space-y-2">
                  <span className="text-xs font-black text-[#171C22] uppercase tracking-wider block">
                    Collection History
                  </span>

                  {customerCollections.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[#6C7681] border border-dashed rounded-[14px]">
                      No collections recorded for this account yet this cycle.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#EEF0F4] border border-[#EEF0F4] rounded-[14px] overflow-hidden text-xs">
                      {customerCollections.map((col) => (
                        <div key={col.uid} className="p-3 px-4 flex items-center justify-between hover:bg-[#F4F5F9]">
                          <div>
                            <div className="font-extrabold text-[#171C22]">
                              +{inr(col.amount)}
                            </div>
                            <div className="text-[10.5px] text-[#6C7681] mt-0.5">
                              {col.installments} installment · {formatDate(col.collected_at)}
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded-full bg-[#E6F4EC] text-[#15A06A] font-bold text-[10px]">
                            Cash
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AccountsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-xs text-[#6C7681]">
          Loading accounts…
        </div>
      }
    >
      <AccountsContent />
    </Suspense>
  );
}
