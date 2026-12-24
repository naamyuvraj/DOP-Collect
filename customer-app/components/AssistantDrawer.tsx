"use client";

import React, { useState } from "react";
import { Sparkles, X, Send, Bot, User, ArrowRight } from "lucide-react";
import { useData } from "@/lib/DataContext";
import { inr } from "@/lib/format";

interface AssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

interface Message {
  sender: "user" | "assistant";
  text: string;
}

export function AssistantDrawer({ isOpen, onClose }: AssistantDrawerProps) {
  const { accounts, collections, summary } = useData();
  const [messages, setMessages] = useState<Message[]>([
    {
      sender: "assistant",
      text: "Namaste! I am your DOP Collect Assistant. Ask me anything about your RD accounts, today's defaulters, maturity dates, or post office schemes in English or Hindi.",
    },
  ]);
  const [input, setInput] = useState("");

  if (!isOpen) return null;

  const handleSend = (textToSend?: string) => {
    const q = (textToSend || input).trim();
    if (!q) return;

    const userMsg: Message = { sender: "user", text: q };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");

    // Simulate smart local assistant reply based on actual SQLite / Supabase book data
    setTimeout(() => {
      let reply = "";
      const lower = q.toLowerCase();

      if (lower.includes("defaulter") || lower.includes("defaulters")) {
        const defaulters = accounts.filter((a) => (a.default_installments || 0) > 0);
        const freezing = accounts.filter((a) => (a.default_installments || 0) >= 6);
        reply = `You currently have ${defaulters.length} defaulter accounts in your book, totaling approx ${inr(
          defaulters.reduce((s, a) => s + (a.denomination_amount * (a.default_installments || 1)), 0)
        )}. Of these, ${freezing.length} are freezing soon (6+ months unpaid).`;
      } else if (lower.includes("total") || lower.includes("book") || lower.includes("worth")) {
        reply = `Your total monthly RD collection book value is ${inr(summary.total_book_value)} across ${accounts.length} active customer accounts.`;
      } else if (lower.includes("maturity") || lower.includes("mature")) {
        const matured = accounts.filter((a) => a.months_paid >= 60 || a.status?.toLowerCase().includes("mature"));
        reply = `You have ${matured.length} accounts due or near maturity (5-year term). You can review them under the Portfolio section or by filtering All Accounts.`;
      } else if (lower.includes("rd rate") || lower.includes("interest") || lower.includes("rate")) {
        reply = "Current 5-year India Post RD interest rate is 6.7% p.a. (quarterly compounded). TD rates: 1-yr 6.9%, 2-yr 7.0%, 3-yr 7.1%, 5-yr 7.5%. MIS: 7.4%. SCSS: 8.2%.";
      } else if (lower.includes("sync") || lower.includes("cloud")) {
        reply = "Cloud Sync is currently connected and active with Supabase. All collections recorded on desktop or mobile sync automatically.";
      } else {
        reply = `I searched your portfolio of ${accounts.length} accounts. For specific customer passbooks, use the Accounts tab or search by customer name or account number.`;
      }

      setMessages((prev) => [...prev, { sender: "assistant", text: reply }]);
    }, 400);
  };

  const samplePrompts = [
    "Who are today's defaulters?",
    "Show total monthly book value",
    "What is the current RD interest rate?",
    "How many accounts are maturing soon?",
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex justify-end animate-in fade-in duration-150">
      <div className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col border-l border-[#E8EAEF] animate-in slide-in-from-right duration-200">
        {/* Header with Purple Gradient */}
        <div className="p-4 bg-gradient-to-r from-[#2E3A8C] to-[#6D3BD6] text-white flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div>
              <div className="font-extrabold text-sm leading-tight">AI Assistant</div>
              <div className="text-[11px] text-white/80">Local Book AI · English & Hindi</div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-white/20 flex items-center justify-center text-white/80 hover:text-white transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Message Log */}
        <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-[#F4F5F9]/50">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex items-start gap-2.5 ${
                m.sender === "user" ? "flex-row-reverse" : "flex-row"
              }`}
            >
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs shrink-0 font-bold ${
                  m.sender === "user"
                    ? "bg-[#171C22] text-[#EDF751]"
                    : "bg-[#2E3A8C] text-white"
                }`}
              >
                {m.sender === "user" ? <User className="w-3.5 h-3.5" /> : <Bot className="w-3.5 h-3.5" />}
              </div>
              <div
                className={`p-3 rounded-[14px] text-xs font-medium leading-relaxed max-w-[80%] ${
                  m.sender === "user"
                    ? "bg-[#171C22] text-white shadow-button-face"
                    : "bg-white text-[#171C22] border border-[#E8EAEF] shadow-card-face"
                }`}
              >
                {m.text}
              </div>
            </div>
          ))}
        </div>

        {/* Quick Prompts */}
        <div className="p-3 border-t border-[#E8EAEF] bg-white space-y-1.5">
          <div className="text-[10px] uppercase font-bold text-[#6C7681] px-1">
            Suggested Questions
          </div>
          <div className="flex flex-wrap gap-1.5">
            {samplePrompts.map((p, idx) => (
              <button
                key={idx}
                onClick={() => handleSend(p)}
                className="text-[11px] font-semibold px-2.5 py-1 rounded-[10px] bg-[#F4F5F9] hover:bg-[#E8EAEF] text-[#171C22] transition border border-[#E8EAEF]"
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        {/* Input Bar */}
        <div className="p-3 border-t border-[#E8EAEF] bg-white">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask anything about your book…"
              className="flex-1 px-3 py-2 text-xs bg-[#F4F5F9] border border-[#E8EAEF] rounded-[10px] focus:outline-none focus:ring-1 focus:ring-[#171C22] text-[#171C22]"
            />
            <button
              type="submit"
              className="p-2 bg-[#171C22] text-[#EDF751] rounded-[10px] hover:bg-black transition shadow-button-face shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
