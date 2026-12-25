"use client";

import React, { useState } from "react";
import { Sidebar } from "@/components/Sidebar";
import { AssistantDrawer } from "@/components/AssistantDrawer";
import { ConnectScreen } from "@/components/ConnectScreen";
import { useData } from "@/lib/DataContext";

export function Shell({ children }: { children: React.ReactNode }) {
  const {
    agent,
    isSyncing,
    refresh,
    lastSyncedText,
    isAuthenticated,
    loading,
    login,
    logout,
    expiredReason,
    sessionTimeRemaining,
    syncState,
    syncError,
    pendingCount,
  } = useData();
  const [assistantOpen, setAssistantOpen] = useState(false);

  // Only show loading if authenticated and fetching portfolio data
  if (loading && isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#F4F5F9] flex flex-col items-center justify-center space-y-4">
        <div className="w-14 h-14 rounded-[18px] bg-[#171C22] p-2.5 flex items-center justify-center shadow-lg animate-pulse">
          <img src="/logo.png" alt="DOP Collect Logo" className="w-full h-full object-contain" />
        </div>
        <div className="text-xs font-bold text-[#6C7681] tracking-wider uppercase">
          Loading your book from the cloud…
        </div>
      </div>
    );
  }

  // If not authenticated or 24-hr session expired, show 2FA mobile code pairing gateway
  if (!isAuthenticated) {
    return <ConnectScreen onConnected={login} expiredReason={expiredReason} />;
  }

  return (
    <div className="flex min-h-screen bg-white text-[#171C22] font-sans antialiased">
      {/* Desktop Navigation Rail (208px fixed) */}
      <Sidebar
        agentId={agent.agent_id}
        agentName={agent.agent_name}
        isSyncing={isSyncing}
        onSync={refresh}
        lastSyncedText={lastSyncedText}
        sessionTimeRemaining={sessionTimeRemaining}
        syncState={syncState}
        syncError={syncError}
        pendingCount={pendingCount}
        onLogout={logout}
        onOpenAssistant={() => setAssistantOpen(true)}
      />

      {/* Main Desktop Workspace Area */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-y-auto bg-white">
        <main className="flex-1 px-8 py-6 w-full max-w-[1440px] mx-auto">
          {children}
        </main>
      </div>

      {/* Embedded Assistant Drawer */}
      <AssistantDrawer
        isOpen={assistantOpen}
        onClose={() => setAssistantOpen(false)}
      />
    </div>
  );
}
