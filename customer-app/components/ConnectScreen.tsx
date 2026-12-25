"use client";

import React, { useState, useRef, useEffect } from "react";
import { ShieldCheck, RefreshCw, AlertCircle, Clock, KeyRound } from "lucide-react";
import { WebSession } from "@/lib/types";

interface ConnectScreenProps {
  onConnected: (session: WebSession) => void;
  expiredReason?: string | null;
}

export function ConnectScreen({ onConnected, expiredReason }: ConnectScreenProps) {
  const [agentId, setAgentId] = useState("");
  const [digits, setDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("dop_last_agent_id");
      if (saved) setAgentId(saved);
    } catch {}
  }, []);

  const handleDigitChange = (index: number, val: string) => {
    setError(null);
    const cleaned = val.replace(/\D/g, "");
    const next = [...digits];
    if (cleaned.length > 1) {
      cleaned.slice(0, 6 - index).split("").forEach((c, i) => (next[index + i] = c));
      setDigits(next);
      inputRefs.current[Math.min(5, index + cleaned.length)]?.focus();
    } else {
      next[index] = cleaned;
      setDigits(next);
      if (cleaned && index < 5) inputRefs.current[index + 1]?.focus();
    }
    if (next.every((d) => d.length === 1) && agentId.trim().length >= 5) verifyCode(next.join(""));
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) inputRefs.current[index - 1]?.focus();
  };

  const verifyCode = async (codeToVerify?: string) => {
    if (loading) return;
    const id = agentId.trim().toUpperCase();
    const code = codeToVerify || digits.join("");
    if (id.length < 5) return setError("Enter your DOP Agent ID.");
    if (!/^\d{6}$/.test(code)) return setError("Enter all 6 digits shown on your phone.");

    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agentId: id, code }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.ok && data.session) {
        try { localStorage.setItem("dop_last_agent_id", id); } catch {}
        onConnected(data.session);
        return;
      }
      setError(data.error || "Couldn't verify the code. Try again.");
      setDigits(["", "", "", "", "", ""]);
      inputRefs.current[0]?.focus();
    } catch {
      setError("No connection. Check your internet and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F5F9] flex flex-col justify-center items-center p-4 selection:bg-[#EDF751] selection:text-[#171C22]">
      {/* Background Decorative Circles */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden flex justify-center items-center">
        <div className="w-[800px] h-[800px] rounded-full bg-slate-200/40 blur-3xl -top-40 -left-40 absolute"></div>
        <div className="w-[600px] h-[600px] rounded-full bg-amber-200/20 blur-3xl -bottom-20 -right-20 absolute"></div>
      </div>

      <div className="w-full max-w-md relative z-10 space-y-4">
        {/* Brand Card */}
        <div className="bg-white rounded-3xl border border-[#E8EAEF] shadow-xl p-8 sm:p-9 space-y-6">
          {/* Header Brand */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <img
                src="/logo.png"
                alt="Logo"
                className="w-11 h-11 rounded-[14px] bg-[#171C22] object-contain p-1.5 shadow-md"
              />
              <div>
                <h1 className="text-lg font-black text-[#171C22] leading-tight">DOP Collect</h1>
                <div className="text-[11px] font-bold text-[#6C7681] tracking-wider uppercase">
                  Laptop Workspace
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E6F4EC] border border-[#15A06A]/30 text-[#15A06A] text-xs font-bold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Paired with phone</span>
            </div>
          </div>

          {/* Session Expiry Banner if redirected */}
          {expiredReason && !error && (
            <div className="p-3.5 rounded-2xl bg-[#FBE9E9] border border-[#D64545]/20 flex items-start gap-2.5 text-xs text-[#D64545] font-medium leading-relaxed">
              <Clock className="w-4 h-4 text-[#D64545] shrink-0 mt-0.5" />
              <div>
                {expiredReason}
              </div>
            </div>
          )}

          {/* Error Banner */}
          {error && (
            <div role="alert" className="p-3.5 rounded-2xl bg-[#FBE9E9] border border-[#D64545]/20 flex items-start gap-2.5 text-xs text-[#D64545] font-medium leading-relaxed animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-[#D64545] shrink-0 mt-0.5" />
              <div>{error}</div>
            </div>
          )}

          {/* Where the code comes from */}
          <ol className="p-4 rounded-2xl bg-[#FFFEE5] border border-[#E4D37A] space-y-1.5 text-xs text-[#4F5863] font-medium leading-relaxed list-decimal list-inside">
            <li>Open <strong className="text-[#171C22]">DOP Collect</strong> on your phone.</li>
            <li>Go to <strong className="text-[#171C22]">Settings → Connect Laptop Workspace</strong>.</li>
            <li>Type your Agent ID and the 6-digit code below. The code lasts 10 minutes.</li>
          </ol>

          <form
            onSubmit={(e) => { e.preventDefault(); verifyCode(); }}
            className="space-y-5"
          >
            <div>
              <label htmlFor="agent-id" className="block text-xs font-bold text-[#6C7681] uppercase tracking-wider mb-2">
                DOP Agent ID
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#6C7681] absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  id="agent-id"
                  type="text"
                  autoComplete="username"
                  value={agentId}
                  onChange={(e) => { setError(null); setAgentId(e.target.value.toUpperCase()); }}
                  placeholder="e.g. DOP.MI1234567890001"
                  required
                  className="w-full pl-11 pr-4 py-3 bg-[#F4F5F9] border border-[#E8EAEF] rounded-2xl text-sm font-bold text-[#171C22] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#171C22] transition"
                />
              </div>
            </div>

            <fieldset>
              <legend className="block text-xs font-bold text-[#6C7681] uppercase tracking-wider mb-2.5">
                Code from your phone
              </legend>
              <div className="flex justify-between gap-2 sm:gap-2.5">
                {digits.map((digit, index) => (
                  <input
                    key={index}
                    ref={(el) => { inputRefs.current[index] = el; }}
                    aria-label={`Digit ${index + 1}`}
                    type="text"
                    inputMode="numeric"
                    autoComplete={index === 0 ? "one-time-code" : "off"}
                    pattern="[0-9]*"
                    maxLength={index === 0 ? 6 : 1}
                    value={digit}
                    onChange={(e) => handleDigitChange(index, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(index, e)}
                    className="w-12 h-14 text-center text-2xl font-black bg-[#F4F5F9] border border-[#E8EAEF] rounded-2xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#171C22] text-[#171C22] transition"
                  />
                ))}
              </div>
            </fieldset>

            <button
              type="submit"
              disabled={loading || digits.some((d) => d === "") || agentId.trim().length < 5}
              className="w-full py-3.5 bg-[#171C22] hover:bg-black disabled:opacity-50 text-[#EDF751] font-extrabold text-sm rounded-2xl transition shadow-md flex items-center justify-center gap-2"
            >
              {loading ? (
                <><RefreshCw className="w-4 h-4 animate-spin" /><span>Checking…</span></>
              ) : (
                <><ShieldCheck className="w-4 h-4" /><span>Connect this laptop</span></>
              )}
            </button>
          </form>
        </div>

        {/* Security Footer Note */}
        <div className="text-center text-xs text-[#6C7681] flex items-center justify-center gap-2">
          <ShieldCheck className="w-3.5 h-3.5 text-[#15A06A]" />
          <span>Signs out after 24 hours · Only your phone can connect a laptop</span>
        </div>
      </div>
    </div>
  );
}
