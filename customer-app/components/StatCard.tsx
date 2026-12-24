import Link from "next/link";
import clsx from "clsx";
import { inr } from "@/lib/format";

interface StatCardProps {
  label: string;
  count: number;
  amount?: number;
  color?: "amber" | "red" | "green" | "slate" | "accent";
  subtitle?: string;
  href?: string;
}

export function StatCard({
  label,
  count,
  amount,
  color = "slate",
  subtitle,
  href,
}: StatCardProps) {
  const colorMap = {
    amber: {
      bar: "bg-amber-500",
      pill: "bg-amber-50 text-amber-700 border-amber-200",
      accent: "text-amber-600",
    },
    red: {
      bar: "bg-red-500",
      pill: "bg-red-50 text-red-700 border-red-200",
      accent: "text-red-600",
    },
    green: {
      bar: "bg-emerald-500",
      pill: "bg-emerald-50 text-emerald-700 border-emerald-200",
      accent: "text-emerald-600",
    },
    accent: {
      bar: "bg-sky-500",
      pill: "bg-sky-50 text-sky-700 border-sky-200",
      accent: "text-sky-600",
    },
    slate: {
      bar: "bg-slate-400",
      pill: "bg-slate-50 text-slate-700 border-slate-200",
      accent: "text-slate-600",
    },
  };

  const scheme = colorMap[color];

  const content = (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-4.5 shadow-xs hover:shadow-md transition-all duration-200 relative overflow-hidden group">
      {/* Top indicator bar */}
      <div className={clsx("absolute top-0 left-0 right-0 h-1", scheme.bar)} />

      <div className="flex items-start justify-between mb-2">
        <span className="text-xs font-bold text-slate-600 tracking-tight">
          {label}
        </span>
        <span
          className={clsx(
            "text-xs font-extrabold px-2 py-0.5 rounded-full border",
            scheme.pill
          )}
        >
          {count}
        </span>
      </div>

      <div className="flex items-baseline gap-2 mt-1">
        {amount !== undefined && (
          <span className="text-xl font-black text-slate-900 font-display">
            {inr(amount)}
          </span>
        )}
      </div>

      {subtitle && (
        <div className="text-[11px] font-medium text-slate-400 mt-1.5 truncate">
          {subtitle}
        </div>
      )}
    </div>
  );

  if (href) {
    return <Link href={href}>{content}</Link>;
  }

  return content;
}
