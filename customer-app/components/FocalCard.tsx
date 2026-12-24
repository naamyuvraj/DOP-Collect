"use client";

import React, { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

interface FocalCardProps {
  label?: string;
  amount: string;
  sublabel: string;
  hiddenByDefault?: boolean;
}

export function FocalCard({
  label = "Monthly Book",
  amount,
  sublabel,
  hiddenByDefault = false,
}: FocalCardProps) {
  const [hidden, setHidden] = useState(hiddenByDefault);

  return (
    <div className="w-full h-full bg-[#EDF751] border border-[#C6D23E] shadow-focal-face rounded-[14px] p-6 relative flex flex-col justify-center transition-all duration-150">
      {/* Eye Privacy Toggle (Top Right) */}
      <button
        onClick={() => setHidden(!hidden)}
        title={hidden ? "Show amount" : "Hide amount for privacy"}
        className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-black/5 text-[#171C22]/80 hover:text-[#171C22] transition"
      >
        {hidden ? (
          <EyeOff className="w-5 h-5 text-[#171C22]/75" />
        ) : (
          <Eye className="w-5 h-5 text-[#171C22]/75" />
        )}
      </button>

      {/* Main Content: Centered Column */}
      <div className="text-center">
        <div className="text-[12px] font-extrabold uppercase tracking-wider text-[#171C22]/75">
          {label}
        </div>

        <div className="mt-2 text-4xl sm:text-5xl lg:text-[54px] font-extrabold text-[#171C22] tracking-tight leading-none select-none">
          {hidden ? "• • • • •" : amount}
        </div>

        <div className="mt-2 text-sm font-bold text-[#171C22]/85">
          {hidden ? "Tap the eye to view" : sublabel}
        </div>
      </div>
    </div>
  );
}
