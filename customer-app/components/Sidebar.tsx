"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  Wallet,
  CheckSquare,
  Receipt,
  Settings,
  Sparkles,
  RefreshCw,
} from "lucide-react";
import clsx from "clsx";

interface SidebarProps {
  agentId?: string;
  agentName?: string;
  isSyncing?: boolean;
  onSync?: () => void;
  lastSyncedText?: string;
  sessionTimeRemaining?: string;
  syncState?: "idle" | "syncing" | "offline" | "error";
  syncError?: string | null;
  pendingCount?: number;
  onLogout?: () => void;
  onOpenAssistant?: () => void;
}

export function Sidebar({
  agentId = "",
  agentName = "",
  isSyncing = false,
  onSync,
  lastSyncedText = "just now",
  sessionTimeRemaining,
  syncState = "idle",
  syncError = null,
  pendingCount = 0,
  onLogout,
  onOpenAssistant,
}: SidebarProps) {
  const pathname = usePathname();

  // Exactly matches Flutter app's 5 items from shell.dart
  const navItems = [
    { label: "Home", href: "/", icon: Home },
    { label: "Accounts", href: "/accounts", icon: Wallet },
    { label: "Collect", href: "/collect", icon: CheckSquare },
    { label: "Lists", href: "/lists", icon: Receipt },
    { label: "Settings", href: "/settings", icon: Settings },
  ];

  const initials = agentName.slice(0, 1).toUpperCase() || "A";

  return (
    <aside className="w-[208px] bg-white border-r border-[#E8EAEF] flex flex-col justify-between h-screen sticky top-0 select-none shrink-0 z-30">
      {/* Brand Header */}
      <div>
        <div className="px-4 py-5 border-b border-[#EEF0F4] flex items-center gap-2.5">
          <div className="w-[36px] h-[36px] rounded-[10px] bg-[#171C22] p-1.5 flex items-center justify-center shadow-card-pressed shrink-0 overflow-hidden">
            <img
              src="/logo.png"
              alt="DOP Collect Logo"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="font-extrabold text-[#171C22] text-[15px] leading-tight truncate">
              DOP Collect
            </div>
            <div className="text-[10px] font-bold text-[#6C7681] tracking-wider uppercase">
              Agent Desktop
            </div>
          </div>
        </div>

        {/* 5 Standard Navigation Items */}
        <nav className="p-2 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href !== "/" && pathname.startsWith(item.href));

            return (
              <Link
                key={item.href}
                href={item.href}
                className={clsx(
                  "flex items-center gap-3 px-3 py-2 rounded-[12px] text-xs font-bold transition-all duration-150",
                  active
                    ? "bg-[#171C22] text-white shadow-button-face"
                    : "text-[#4F5863] hover:text-[#171C22] hover:bg-[#F4F5F9]"
                )}
              >
                <div
                  className={clsx(
                    "w-6 h-6 rounded-[7px] flex items-center justify-center shrink-0",
                    active ? "text-[#EDF751]" : "text-[#6C7681]"
                  )}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Footer / Rail Assistant + Agent Profile */}
      <div className="p-3 border-t border-[#EEF0F4] space-y-2.5 bg-white">
        {/* Floating AI Assistant in Rail */}
        <button
          onClick={onOpenAssistant}
          className="w-full py-2.5 px-3 rounded-[12px] bg-gradient-to-r from-[#2E3A8C] to-[#6D3BD6] hover:opacity-95 text-white font-extrabold text-xs shadow-ai-face flex items-center justify-center gap-2 transition active:translate-y-[1px]"
        >
          <Sparkles className="w-4 h-4 text-white" />
          <span>Ask Assistant</span>
        </button>

        {/* 24-hr Session Badge */}
        {sessionTimeRemaining && (
          <div className="bg-[#E6F4EC] border border-[#15A06A]/30 rounded-[10px] p-1.5 px-2 flex items-center justify-between text-[10px] font-bold text-[#15A06A]">
            <span className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#15A06A] animate-pulse"></span>
              <span>24h Session</span>
            </span>
            <span className="font-mono text-[9.5px]">{sessionTimeRemaining}</span>
          </div>
        )}

        {/* Sync Status Indicator */}
        {/* Mobile Cloud Sync Indicator */}
        <div
          onClick={onSync}
          className="bg-[#F4F5F9] border border-[#E8EAEF] rounded-[10px] p-2 flex items-center justify-between cursor-pointer hover:bg-[#E8EAEF] transition"
          title={syncError || "Sync now with your phone"}
          role="button"
          aria-live="polite"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={clsx(
                "w-2 h-2 rounded-full shrink-0",
                syncState === "offline" || syncState === "error"
                  ? "bg-[#D64545]"
                  : pendingCount > 0
                  ? "bg-[#E0A100]"
                  : "bg-[#15A06A]"
              )}
            ></span>
            <span className="text-[10.5px] font-bold text-[#4F5863] truncate">
              {isSyncing
                ? "Syncing…"
                : syncState === "offline"
                ? `Offline · ${pendingCount} waiting`
                : syncState === "error"
                ? "Sync failed · retrying"
                : pendingCount > 0
                ? `${pendingCount} waiting to sync`
                : `Synced ${lastSyncedText}`}
            </span>
          </div>
          <RefreshCw
            className={clsx(
              "w-3 h-3 text-[#6C7681] shrink-0",
              isSyncing && "animate-spin text-[#15A06A]"
            )}
          />
        </div>

        {/* India Post Portal Direct Sync */}
        <button
          onClick={() => {
            if (typeof window !== "undefined") {
              window.postMessage({
                type: "DOP_TRIGGER_PORTAL_SYNC",
                agentId,
              }, window.location.origin);
            }
          }}
          className="w-full py-2 px-2.5 rounded-[10px] bg-[#171C22] hover:bg-black text-[#EDF751] text-[11px] font-bold flex items-center justify-center gap-1.5 transition shadow-sm active:translate-y-[1px]"
          title="Scrape and sync fresh accounts directly from India Post Finacle Portal"
        >
          <RefreshCw className="w-3 h-3 text-[#EDF751]" />
          <span>Sync from Portal</span>
        </button>

        {/* Agent Profile & Logout */}
        <div className="flex items-center justify-between gap-2 px-1 pt-0.5">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-full bg-[#171C22] text-[#EDF751] font-extrabold flex items-center justify-center text-[11px] shadow-card-pressed shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#171C22] truncate leading-tight">
                {agentName}
              </div>
              <div className="text-[9.5px] text-[#6C7681] font-mono truncate">
                {agentId.slice(-9)}
              </div>
            </div>
          </div>

          {onLogout && (
            <button
              onClick={onLogout}
              title="Logout from this computer"
              className="p-1.5 hover:bg-[#FBE9E9] text-[#6C7681] hover:text-[#D64545] rounded-lg transition"
            >
              <Settings className="w-3.5 h-3.5 opacity-0 pointer-events-none absolute" />
              <span className="text-[10px] font-bold">Exit</span>
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}

