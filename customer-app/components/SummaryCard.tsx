"use client";

import React from "react";
import Link from "next/link";

interface SummaryCardProps {
  title: string;
  dotColor: string;
  count: number | string;
  amount?: string;
  rank?: number;
  href?: string;
}

export function SummaryCard({
  title,
  dotColor,
  count,
  amount,
  rank = 0,
  href = "/accounts",
}: SummaryCardProps) {
  // Rank-based slight warm wash or white surface
  const bgClass =
    rank === 0 ? "bg-white" : rank === 1 ? "bg-[#FFFFFF]/90" : "bg-[#F4F5F9]/60";

  const card = (
    <div
      className={`border border-[#E8EAEF] shadow-card-face rounded-[14px] p-4 transition-all duration-150 hover:shadow-card-pressed hover:translate-x-[2px] hover:translate-y-[2px] cursor-pointer ${bgClass}`}
    >
      <div className="flex items-stretch justify-between">
        {/* Left Cell: Caption over Figure */}
        <div className="flex-1 min-w-0 pr-3">
          <div className="flex items-center gap-2">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: dotColor }}
            ></span>
            <span className="text-[12.5px] font-bold text-[#4F5863] truncate">
              {title}
            </span>
          </div>
          <div className="mt-2 text-[24px] font-extrabold text-[#171C22] tracking-tight truncate leading-tight">
            {amount || `${count} accounts`}
          </div>
        </div>

        {/* Right Cell: Dividers & Accounts Count (if amount is present) */}
        {amount && (
          <div className="flex items-center pl-3 border-l border-[#EEF0F4] text-center min-w-[76px] justify-center flex-col shrink-0">
            <span className="text-[11.5px] font-bold text-[#6C7681]">
              accounts
            </span>
            <span className="text-[20px] font-extrabold text-[#6C7681] leading-tight mt-1">
              {count}
            </span>
          </div>
        )}
      </div>
    </div>
  );

  if (href) {
    return <Link href={href} className="block">{card}</Link>;
  }
  return card;
}
