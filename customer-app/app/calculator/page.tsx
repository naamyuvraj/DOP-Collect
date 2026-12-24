"use client";

import React, { useState } from "react";
import {
  Calculator as CalcIcon,
  IndianRupee,
  TrendingUp,
  Percent,
  Calendar,
  Sparkles,
  Info,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
import { inr } from "@/lib/format";

interface SchemeDef {
  code: string;
  name: string;
  category: "deposit" | "income" | "tax_saving";
  rate: number;
  years: number;
  mode: "monthly" | "yearly" | "lumpSum";
  tenureEditable: boolean;
  note: string;
}

const SCHEMES: SchemeDef[] = [
  {
    code: "RD",
    name: "Recurring Deposit",
    category: "deposit",
    rate: 6.7,
    years: 5,
    mode: "monthly",
    tenureEditable: true,
    note: "Quarterly compounding on monthly deposits. 5-year term, extendable.",
  },
  {
    code: "MIS",
    name: "Monthly Income Scheme",
    category: "income",
    rate: 7.4,
    years: 5,
    mode: "lumpSum",
    tenureEditable: false,
    note: "Interest paid directly every month; full principal returned at maturity.",
  },
  {
    code: "1TD",
    name: "1-Year Term Deposit (TD)",
    category: "deposit",
    rate: 6.9,
    years: 1,
    mode: "lumpSum",
    tenureEditable: false,
    note: "Quarterly compounding paid annually or at maturity.",
  },
  {
    code: "2TD",
    name: "2-Year Term Deposit (TD)",
    category: "deposit",
    rate: 7.0,
    years: 2,
    mode: "lumpSum",
    tenureEditable: false,
    note: "Quarterly compounding paid annually or at maturity.",
  },
  {
    code: "3TD",
    name: "3-Year Term Deposit (TD)",
    category: "deposit",
    rate: 7.1,
    years: 3,
    mode: "lumpSum",
    tenureEditable: false,
    note: "Quarterly compounding paid annually or at maturity.",
  },
  {
    code: "5TD",
    name: "5-Year Term Deposit (TD)",
    category: "deposit",
    rate: 7.5,
    years: 5,
    mode: "lumpSum",
    tenureEditable: false,
    note: "Quarterly compounding paid annually. Eligible for 80C tax rebate.",
  },
  {
    code: "SCSS",
    name: "Senior Citizen Savings",
    category: "income",
    rate: 8.2,
    years: 5,
    mode: "lumpSum",
    tenureEditable: false,
    note: "For age 60+. Quarterly interest payouts; max limit ₹30 Lakh.",
  },
  {
    code: "NSC",
    name: "National Savings Certificate",
    category: "tax_saving",
    rate: 7.7,
    years: 5,
    mode: "lumpSum",
    tenureEditable: false,
    note: "Annual compounding reinvested and paid at 5-year maturity.",
  },
  {
    code: "KVP",
    name: "Kisan Vikas Patra",
    category: "deposit",
    rate: 7.5,
    years: 9.58, // 115 months
    mode: "lumpSum",
    tenureEditable: false,
    note: "Guaranteed to double your money in 115 months (9 yr 7 mo).",
  },
  {
    code: "MSSC",
    name: "Mahila Samman Certificate",
    category: "deposit",
    rate: 7.5,
    years: 2,
    mode: "lumpSum",
    tenureEditable: false,
    note: "Exclusive for women/girls. 2-year tenure with quarterly compounding.",
  },
  {
    code: "PPF",
    name: "Public Provident Fund",
    category: "tax_saving",
    rate: 7.1,
    years: 15,
    mode: "yearly",
    tenureEditable: true,
    note: "Triple tax exemption (EEE). 15-year tenure with annual compounding.",
  },
  {
    code: "SSA",
    name: "Sukanya Samriddhi Account",
    category: "tax_saving",
    rate: 8.2,
    years: 21,
    mode: "yearly",
    tenureEditable: false,
    note: "Highest post office interest rate. Deposits for 15 years, matures in 21.",
  },
];

export default function CalculatorPage() {
  const [selectedCode, setSelectedCode] = useState<string>("RD");
  const [amountStr, setAmountStr] = useState<string>("5000");
  const [yearsStr, setYearsStr] = useState<string>("5");
  const [rateStr, setRateStr] = useState<string>("6.7");

  const currentScheme = SCHEMES.find((s) => s.code === selectedCode) || SCHEMES[0];

  const handleSchemeSelect = (scheme: SchemeDef) => {
    setSelectedCode(scheme.code);
    setRateStr(scheme.rate.toString());
    setYearsStr(scheme.years.toString());
    if (scheme.mode === "monthly" && Number(amountStr) > 50000) {
      setAmountStr("5000");
    } else if (scheme.mode === "lumpSum" && Number(amountStr) < 10000) {
      setAmountStr("100000");
    }
  };

  const amount = Number(amountStr) || 0;
  const years = Number(yearsStr) || currentScheme.years;
  const rate = Number(rateStr) || currentScheme.rate;

  // Compute results
  let totalDeposited = 0;
  let maturityAmount = 0;
  let totalInterest = 0;
  let periodicIncome: string | null = null;
  let extraRows: [string, string][] = [];

  if (amount > 0) {
    if (currentScheme.code === "RD") {
      // India Post RD Formula: quarterly compounding on monthly deposits
      // M = R * ((1+i)^n - 1) / (1 - (1+i)^(-1/3)), where i = r/400, n = quarters
      const i = rate / 400.0;
      const n = years * 4;
      totalDeposited = amount * years * 12;
      maturityAmount =
        i === 0
          ? totalDeposited
          : amount * ((Math.pow(1 + i, n) - 1) / (1 - Math.pow(1 + i, -1 / 3)));
      totalInterest = maturityAmount - totalDeposited;
      extraRows = [
        ["Total Installments", `${Math.round(years * 12)} months`],
        ["Monthly Deposit", inr(amount)],
      ];
    } else if (currentScheme.code === "MIS") {
      totalDeposited = amount;
      maturityAmount = amount;
      const monthlyIncome = (amount * rate) / 1200.0;
      totalInterest = monthlyIncome * 12 * years;
      periodicIncome = `${inr(Math.round(monthlyIncome))} / month`;
      extraRows = [
        ["Monthly Interest Payout", inr(Math.round(monthlyIncome))],
        ["Annual Payout", inr(Math.round(monthlyIncome * 12))],
        ["Principal Refunded at Maturity", inr(amount)],
      ];
    } else if (currentScheme.code === "SCSS") {
      totalDeposited = amount;
      maturityAmount = amount;
      const quarterlyIncome = (amount * rate) / 400.0;
      totalInterest = quarterlyIncome * 4 * years;
      periodicIncome = `${inr(Math.round(quarterlyIncome))} / quarter`;
      extraRows = [
        ["Quarterly Payout", inr(Math.round(quarterlyIncome))],
        ["Annual Payout", inr(Math.round(quarterlyIncome * 4))],
        ["Principal Refunded at Maturity", inr(amount)],
      ];
    } else if (currentScheme.code === "KVP") {
      totalDeposited = amount;
      maturityAmount = amount * 2;
      totalInterest = amount;
      extraRows = [
        ["Doubling Period", "9 Years 7 Months (115 Mo)"],
        ["Guaranteed Return", "200% of Deposit"],
      ];
    } else if (["1TD", "2TD", "3TD", "5TD", "MSSC"].includes(currentScheme.code)) {
      totalDeposited = amount;
      maturityAmount = amount * Math.pow(1 + rate / 400.0, 4 * years);
      totalInterest = maturityAmount - totalDeposited;
      extraRows = [
        ["Compounding Frequency", "Quarterly Compounded"],
        ["Total Tenure", `${years} Year${years > 1 ? "s" : ""}`],
      ];
    } else if (["NSC", "PPF"].includes(currentScheme.code)) {
      if (currentScheme.code === "PPF") {
        // Yearly deposit compounded annually
        totalDeposited = amount * years;
        const r = rate / 100.0;
        let balance = 0;
        for (let y = 0; y < years; y++) {
          balance = (balance + amount) * (1 + r);
        }
        maturityAmount = balance;
        totalInterest = maturityAmount - totalDeposited;
        extraRows = [
          ["Tax Exemption", "Sec 80C (EEE)"],
          ["Yearly Deposit", inr(amount)],
        ];
      } else {
        totalDeposited = amount;
        maturityAmount = amount * Math.pow(1 + rate / 100.0, years);
        totalInterest = maturityAmount - totalDeposited;
        extraRows = [
          ["Compounding Frequency", "Annual Compounding"],
          ["Tenure", "5 Years"],
        ];
      }
    } else if (currentScheme.code === "SSA") {
      totalDeposited = amount * 15;
      const r = rate / 100.0;
      let balance = 0;
      for (let y = 0; y < 15; y++) {
        balance = (balance + amount) * (1 + r);
      }
      for (let y = 15; y < 21; y++) {
        balance = balance * (1 + r);
      }
      maturityAmount = balance;
      totalInterest = maturityAmount - totalDeposited;
      extraRows = [
        ["Deposit Period", "15 Years"],
        ["Maturity Period", "21 Years"],
      ];
    } else {
      totalDeposited = amount;
      maturityAmount = amount * Math.pow(1 + rate / 100.0, years);
      totalInterest = maturityAmount - totalDeposited;
    }
  }

  // Quick Amount Presets
  const presets =
    currentScheme.mode === "monthly"
      ? [500, 1000, 2000, 3000, 5000, 10000]
      : [50000, 100000, 200000, 500000, 900000, 1500000];

  const depositPercent =
    maturityAmount > 0
      ? Math.min(100, Math.max(0, (totalDeposited / maturityAmount) * 100))
      : 50;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-black text-slate-900 tracking-tight">
          India Post Interest & Maturity Calculator
        </h1>
        <p className="text-sm font-medium text-slate-500 mt-0.5">
          Official government formulas w.e.f 2026. Calculate exact customer returns instantly.
        </p>
      </div>

      {/* Scheme Selector Pills */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs">
        <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">
          Select Post Office Scheme
        </div>
        <div className="flex flex-wrap gap-2">
          {SCHEMES.map((s) => {
            const active = s.code === selectedCode;
            return (
              <button
                key={s.code}
                onClick={() => handleSchemeSelect(s)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                  active
                    ? "bg-slate-900 text-amber-400 shadow-sm ring-2 ring-slate-900"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200/80"
                }`}
              >
                <span>{s.code}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-md font-extrabold ${
                    active ? "bg-amber-400 text-slate-950" : "bg-white text-emerald-700"
                  }`}
                >
                  {s.rate}%
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
          <div className="font-semibold text-slate-900">
            {currentScheme.name} ({currentScheme.code})
          </div>
          <div className="text-slate-400 text-[11px] font-medium flex items-center gap-1">
            <Info className="w-3.5 h-3.5" />
            {currentScheme.note}
          </div>
        </div>
      </div>

      {/* Calculation Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Inputs (5 columns) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs space-y-4">
            {/* Amount Input */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                {currentScheme.mode === "monthly"
                  ? "Monthly Deposit Amount (₹)"
                  : currentScheme.mode === "yearly"
                  ? "Yearly Deposit Amount (₹)"
                  : "Total Deposit Amount (₹)"}
              </label>
              <div className="relative">
                <IndianRupee className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="number"
                  value={amountStr}
                  onChange={(e) => setAmountStr(e.target.value)}
                  className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-base font-black text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-400 transition"
                />
              </div>

              {/* Amount Quick Presets */}
              <div className="flex flex-wrap gap-1.5 mt-2.5">
                {presets.map((p) => (
                  <button
                    key={p}
                    onClick={() => setAmountStr(p.toString())}
                    className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold transition"
                  >
                    {inr(p)}
                  </button>
                ))}
              </div>
            </div>

            {/* Tenure & Rate in Grid */}
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Tenure (Years)
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="number"
                    step="0.5"
                    disabled={!currentScheme.tenureEditable}
                    value={yearsStr}
                    onChange={(e) => setYearsStr(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 disabled:text-slate-400 disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Interest Rate (%)
                </label>
                <div className="relative">
                  <Percent className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="number"
                    step="0.1"
                    value={rateStr}
                    onChange={(e) => setRateStr(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Rate Notice */}
          <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-4 flex items-start gap-3">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <div className="text-xs text-emerald-900 font-medium leading-relaxed">
              <strong>Sovereign Guarantee:</strong> All Post Office schemes are backed 100% by the Government of India with guaranteed quarterly compounding and fixed terms.
            </div>
          </div>
        </div>

        {/* Right Output Card (7 columns) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
            {/* Background Decorative Rings */}
            <div className="absolute -top-12 -right-12 w-48 h-48 rounded-full bg-amber-400/10 blur-2xl pointer-events-none"></div>

            <div className="flex items-center justify-between pb-6 border-b border-white/10">
              <div>
                <span className="text-[11px] font-extrabold uppercase tracking-widest text-amber-400">
                  {currentScheme.name}
                </span>
                <div className="text-sm font-semibold text-slate-300 mt-0.5">
                  Maturity & Returns Summary
                </div>
              </div>
              <div className="px-3 py-1 bg-amber-400/20 border border-amber-400/40 rounded-full text-xs font-bold text-amber-300">
                {rate}% per annum
              </div>
            </div>

            {/* Hero Maturity Figure */}
            <div className="py-6">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                {currentScheme.code === "MIS" || currentScheme.code === "SCSS"
                  ? "Principal Returned at Maturity"
                  : "Estimated Maturity Amount"}
              </span>
              <div className="text-4xl sm:text-5xl font-black text-amber-400 mt-2 tracking-tight">
                {inr(Math.round(maturityAmount))}
              </div>

              {periodicIncome && (
                <div className="mt-3 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 font-bold text-sm">
                  <TrendingUp className="w-4 h-4" />
                  <span>Guaranteed Income: {periodicIncome}</span>
                </div>
              )}
            </div>

            {/* Split Metrics */}
            <div className="grid grid-cols-2 gap-4 pt-6 border-t border-white/10">
              <div>
                <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Total Investment
                </div>
                <div className="text-xl sm:text-2xl font-bold text-white mt-1">
                  {inr(Math.round(totalDeposited))}
                </div>
              </div>

              <div>
                <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Total Interest Earned
                </div>
                <div className="text-xl sm:text-2xl font-bold text-emerald-400 mt-1">
                  +{inr(Math.round(totalInterest))}
                </div>
              </div>
            </div>

            {/* Visual Ratio Bar */}
            <div className="mt-6 space-y-1.5">
              <div className="h-2.5 w-full bg-slate-700/60 rounded-full overflow-hidden flex">
                <div
                  className="bg-amber-400 transition-all duration-300"
                  style={{ width: `${depositPercent}%` }}
                ></div>
                <div
                  className="bg-emerald-400 transition-all duration-300"
                  style={{ width: `${100 - depositPercent}%` }}
                ></div>
              </div>
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="text-amber-400 flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-amber-400"></span>
                  Deposit: {depositPercent.toFixed(0)}%
                </span>
                <span className="text-emerald-400 flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                  Interest: {(100 - depositPercent).toFixed(0)}%
                </span>
              </div>
            </div>
          </div>

          {/* Scheme Specific Rows */}
          {extraRows.length > 0 && (
            <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs divide-y divide-slate-100 text-xs">
              {extraRows.map(([label, val], idx) => (
                <div key={idx} className="py-2.5 flex items-center justify-between first:pt-0 last:pb-0">
                  <span className="font-semibold text-slate-500">{label}</span>
                  <span className="font-bold text-slate-900">{val}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
