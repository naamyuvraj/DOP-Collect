"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  Laptop,
  Smartphone,
  ShieldCheck,
  ArrowRight,
  RefreshCw,
  AlertCircle,
  Clock,
  KeyRound,
  CheckCircle2,
  HelpCircle,
  ChevronLeft,
} from "lucide-react";
import { WebSession } from "@/lib/types";

interface ConnectScreenProps {
  onConnected: (session: WebSession) => void;
  expiredReason?: string | null;
}

export function ConnectScreen({ onConnected, expiredReason }: ConnectScreenProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [agentId, setAgentId] = useState("DOP.MI8472350100005");
  const [digits, setDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(expiredReason || null);
  const [testCodeRequested, setTestCodeRequested] = useState(false);
  const [generatedTestCode, setGeneratedTestCode] = useState<string | null>(null);

  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Pre-load saved Agent ID from previous session if any
  useEffect(() => {
    try {
      const saved = localStorage.getItem("dop_last_agent_id");
      if (saved) setAgentId(saved);
    } catch {}
  }, []);

  // Auto-focus first digit box when transitioning to step 2
  useEffect(() => {
    if (step === 2) {
      setTimeout(() => inputRefs.current[0]?.focus(), 100);
    }
  }, [step]);

  const handleAgentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = agentId.trim();
    if (!clean || clean.length < 5) {
      setError("Please enter a valid India Post Agent ID (e.g. DOP.MI8472350100005)");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      localStorage.setItem("dop_last_agent_id", clean);
      // Automatically request 6-digit pairing code from server so phone detects and pops up
      const res = await fetch("/api/auth/generate-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agentId: clean }),
      });
      const data = await res.json();
      if (data.ok) {
        setStep(2);
      } else {
        setError(data.error || "Failed to request code. Check internet connection.");
      }
    } catch {
      setError("Network error connecting to server. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleDigitChange = (index: number, val: string) => {
    setError(null);
    const cleaned = val.replace(/\D/g, "");

    // Handle full paste into any box
    if (cleaned.length > 1) {
      const chars = cleaned.slice(0, 6).split("");
      const newDigits = [...digits];
      chars.forEach((c, idx) => {
        if (index + idx < 6) newDigits[index + idx] = c;
      });
      setDigits(newDigits);
      const nextFocus = Math.min(5, index + chars.length);
      inputRefs.current[nextFocus]?.focus();

      // If full 6 digits filled on paste, auto-verify
      if (newDigits.every((d) => d.length === 1)) {
        verifyCode(newDigits.join(""));
      }
      return;
    }

    const newDigits = [...digits];
    newDigits[index] = cleaned;
    setDigits(newDigits);

    // Advance focus forward
    if (cleaned && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }

    // Auto-verify when 6th digit entered
    if (cleaned && index === 5 && newDigits.every((d) => d.length === 1)) {
      verifyCode(newDigits.join(""));
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const verifyCode = async (codeToVerify?: string) => {
    const fullCode = codeToVerify || digits.join("");
    if (fullCode.length !== 6) {
      setError("Please enter all 6 digits shown on your mobile app.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/verify-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentId: agentId.trim(),
          code: fullCode,
        }),
      });

      const data = await res.json();

      if (data.ok && data.session) {
        onConnected(data.session);
      } else {
        setError(data.error || "Failed to verify pairing code.");
        setLoading(false);
      }
    } catch (err: any) {
      setError("Network connection error. Please try again.");
      setLoading(false);
    }
  };

  // Helper for quick testing if phone is not immediately on hand
  const handleGenerateFallbackCode = async () => {
    setTestCodeRequested(true);
    try {
      const res = await fetch("/api/auth/generate-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agentId: agentId.trim() }),
      });
      const data = await res.json();
      if (data.ok && data.code) {
        setGeneratedTestCode(data.code);
        const split = data.code.split("");
        setDigits(split);
        verifyCode(data.code);
      }
    } catch {
      setError("Unable to generate test code.");
    } finally {
      setTestCodeRequested(false);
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
              <span>2FA Linked</span>
            </div>
          </div>

          {/* Session Expiry Banner if redirected */}
          {expiredReason && (
            <div className="p-3.5 rounded-2xl bg-[#FBE9E9] border border-[#D64545]/20 flex items-start gap-2.5 text-xs text-[#D64545] font-medium leading-relaxed">
              <Clock className="w-4 h-4 text-[#D64545] shrink-0 mt-0.5" />
              <div>
                <strong>Session Expired:</strong> {expiredReason}
              </div>
            </div>
          )}

          {/* Error Banner */}
          {error && !expiredReason && (
            <div className="p-3.5 rounded-2xl bg-[#FBE9E9] border border-[#D64545]/20 flex items-start gap-2.5 text-xs text-[#D64545] font-medium leading-relaxed animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-[#D64545] shrink-0 mt-0.5" />
              <div>{error}</div>
            </div>
          )}

          {/* STEP 1: Enter Agent ID */}
          {step === 1 && (
            <form onSubmit={handleAgentSubmit} className="space-y-4 pt-1">
              <div>
                <label className="block text-xs font-bold text-[#6C7681] uppercase tracking-wider mb-2">
                  1. Enter your DOP Agent ID
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#6C7681] absolute left-4 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={agentId}
                    onChange={(e) => setAgentId(e.target.value.toUpperCase())}
                    placeholder="e.g. DOP.MI8472350100005"
                    required
                    className="w-full pl-11 pr-4 py-3 bg-[#F4F5F9] border border-[#E8EAEF] rounded-2xl text-sm font-bold text-[#171C22] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#171C22] transition"
                  />
                </div>
                <p className="text-[11px] text-[#6C7681] mt-2">
                  The Agent ID registered in your India Post MPKBY mobile app.
                </p>
              </div>

              <button
                type="submit"
                className="w-full py-3.5 bg-[#171C22] hover:bg-black text-[#EDF751] font-extrabold text-sm rounded-2xl transition shadow-md flex items-center justify-center gap-2"
              >
                <span>Continue</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {/* STEP 2: Enter 6-Digit Mobile Code */}
          {step === 2 && (
            <div className="space-y-5 pt-1 animate-in fade-in duration-200">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setStep(1);
                    setError(null);
                  }}
                  className="text-xs font-bold text-[#6C7681] hover:text-[#171C22] flex items-center gap-1 transition"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Change Agent ID</span>
                </button>
                <span className="text-xs font-black text-[#171C22] bg-[#F4F5F9] px-2.5 py-1 rounded-lg">
                  {agentId}
                </span>
              </div>

              {/* Instructions banner */}
              <div className="p-4 rounded-2xl bg-[#FFFEE5] border border-[#E4D37A] space-y-2">
                <div className="flex items-center gap-2 text-xs font-black text-[#171C22]">
                  <Smartphone className="w-4 h-4 text-[#8A6100]" />
                  <span>Check your DOP Collect phone app</span>
                </div>
                <p className="text-xs text-[#4F5863] font-medium leading-relaxed">
                  Your 6-digit pairing code has automatically popped up on your mobile app screen. Type the code below to connect.
                </p>
              </div>

              {/* 6 Digit Inputs */}
              <div>
                <label className="block text-xs font-bold text-[#6C7681] uppercase tracking-wider mb-2.5 text-center">
                  Enter 6-Digit Mobile Code
                </label>
                <div className="flex justify-between gap-2 sm:gap-2.5">
                  {digits.map((digit, index) => (
                    <input
                      key={index}
                      ref={(el) => {
                        inputRefs.current[index] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={1}
                      value={digit}
                      onChange={(e) => handleDigitChange(index, e.target.value)}
                      onKeyDown={(e) => handleKeyDown(index, e)}
                      className="w-12 h-14 sm:w-13 sm:h-15 text-center text-2xl font-black bg-[#F4F5F9] border border-[#E8EAEF] rounded-2xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#171C22] text-[#171C22] transition selection:bg-transparent"
                    />
                  ))}
                </div>
                <div className="flex items-center justify-center gap-1.5 mt-2.5 text-[11px] font-bold text-[#15A06A]">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Code is valid for 24 hours</span>
                </div>
              </div>

              {/* Submit Button */}
              <button
                type="button"
                onClick={() => verifyCode()}
                disabled={loading || digits.some((d) => d === "")}
                className="w-full py-3.5 bg-[#171C22] hover:bg-black disabled:opacity-50 text-[#EDF751] font-extrabold text-sm rounded-2xl transition shadow-md flex items-center justify-center gap-2"
              >
                {loading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Verifying Code…</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>Verify & Connect Laptop</span>
                  </>
                )}
              </button>

              {/* Quick simulation helper for development or demo */}
              <div className="pt-2 border-t border-[#EEF0F4] text-center">
                <button
                  type="button"
                  onClick={handleGenerateFallbackCode}
                  disabled={testCodeRequested}
                  className="text-[11px] font-bold text-[#6C7681] hover:text-[#171C22] underline inline-flex items-center gap-1"
                >
                  {testCodeRequested ? "Generating…" : "Click here to generate & auto-fill code (Dev Demo)"}
                </button>
                {generatedTestCode && (
                  <p className="text-[11px] text-[#15A06A] font-bold mt-1">
                    Generated: {generatedTestCode}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Security Footer Note */}
        <div className="text-center text-xs text-[#6C7681] flex items-center justify-center gap-2">
          <ShieldCheck className="w-3.5 h-3.5 text-[#15A06A]" />
          <span>India Post MPKBY · End-to-End Encrypted Cloud Ledger</span>
        </div>
      </div>
    </div>
  );
}
