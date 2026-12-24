"use client";

import React from "react";
import Link from "next/link";

interface KpiTileProps {
  title: string;
  dotColor: string; // e.g. "#8A6100", "#D64545", "#15A06A"
  amount: string;
  count: number;
  href?: string;
}

export function KpiTile({
  title,
  dotColor,
  amount,
  count,
  href = "/accounts",
}: KpiTileProps) {
  const content = (
    <div className="bg-white border border-[#E8EAEF] shadow-card-face rounded-[14px] p-4 flex flex-col justify-between h-full transition-all duration-150 hover:shadow-card-pressed hover:translate-x-[2px] hover:translate-y-[2px] cursor-pointer">
      <div className="flex items-center gap-2">
        <span
          className="w-2 h-2 rounded-full shrink-0"
          style={{ backgroundColor: dotColor }}
        ></span>
        <span className="text-[13px] font-bold text-[#4F5863] truncate">
          {title}
        </span>
      </div>

      <div className="mt-3">
        <div className="text-[26px] font-black text-[#171C22] tracking-tight leading-tight truncate">
          {amount}
        </div>
        <div className="text-[12px] font-medium text-[#6C7681] mt-0.5">
          {count} accounts
        </div>
      </div>
    </div>
  );

  if (href) {
    return <Link href={href} className="block h-full">{content}</Link>;
  }
  return content;
}
