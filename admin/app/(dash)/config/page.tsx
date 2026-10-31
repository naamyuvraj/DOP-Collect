"use client";
import { useEffect, useState } from "react";
import PageHead from "@/components/PageHead";
import { Card, Pill, Toggle } from "@/components/ui";
import { peekCached, isFresh, setCached } from "@/lib/clientCache";

type Cfg = Record<string, any>;

const FLAG_DEFAULTS: Record<string, boolean> = {
  assistant_cloud: true,
  analytics_default: true,
  portal_submit: true,
  payments_enabled: false,
  otp_required: false,
  allow_screenshots: true,
};

export default function Config() {
  const [cfg, setCfg] = useState<Cfg>(() => peekCached<Cfg>("config") || {});
  const [saved, setSaved] = useState("");

  async function load() {
    const c = await fetch("/api/config", { cache: "no-store" }).then((r) => r.json());
    setCached("config", c);
    setCfg(c);
  }
  useEffect(() => {
    if (!isFresh("config")) load();
  }, []);

  async function save(key: string, value: any) {
    setCfg((c) => { const next = { ...c, [key]: value }; setCached("config", next); return next; });
    await fetch("/api/config", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, value }),
    });
    setSaved(key);
    setTimeout(() => setSaved(""), 1500);
  }

  const announcement = cfg.announcement || { text: "", enabled: false };
  const forceUpdate = cfg.force_update || { version: "", message: "", enabled: false };
  const otpOn = cfg.otp_required === true;

  return (
    <>
      <PageHead
        title="Settings & App Config"
        subtitle="Remote controls and settings read by every install (no app update needed)"
      />

      {/* Dedicated Mobile OTP Control Card (commented out for now)
      <Card title="Mobile App OTP Verification Settings" className="mb-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 py-1">
          <div className="pr-4 max-w-2xl">
            <div className="flex items-center gap-3 mb-2">
              <span className="font-semibold text-base">Require Mobile App OTP Login</span>
              <Pill tone={otpOn ? "a" : "g"}>
                {otpOn ? "OTP Verification Enforced (ON)" : "Direct Dashboard Active (OFF)"}
              </Pill>
            </div>
            <p className="text-muted text-xs leading-relaxed">
              <strong>OFF:</strong> Mobile app users skip phone OTP verification completely and open directly to the dashboard (direct dash). No WhatsApp OTP messages are sent.<br />
              <strong>ON:</strong> Enforces WhatsApp phone OTP verification before mobile agents can access the app dashboard.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Toggle
              on={otpOn}
              onChange={(v) => save("otp_required", v)}
            />
          </div>
        </div>
      </Card>
      */}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Feature flags">
          {[
            ["assistant_cloud", "AI cloud tier", "Master switch for the Groq assistant. Off = every install stays offline-only."],
            ["analytics_default", "Analytics default on", "New installs report anonymous usage unless the user opts out."],
            ["portal_submit", "Portal auto-submit", "Kill switch for making/paying lists on the DOP portal. Off = the “Submit on Portal” buttons are hidden on every install."],
            ["payments_enabled", "Subscriptions / paywall", "Master switch. On = agents whose plan expired are gated to the paywall. Off = everyone has full access (default)."],
            // ["otp_required", "Phone verification", "Require phone verification at onboarding (1 phone ↔ 1 agent, max 2 devices). Off = no verification (direct dash)."],
            ["allow_screenshots", "Allow screenshots", "On = agents can screenshot and screen-record the app (default). Off = Android blocks capture, casting and the recents thumbnail on every install."],
          ].map(([key, label, help]) => (
            <div key={key} className="flex items-center justify-between py-3 border-t border-line first:border-0">
              <div className="pr-4">
                <div className="font-semibold text-sm">{label}</div>
                <div className="text-muted text-xs">{help}</div>
              </div>
              <Toggle
                on={cfg[key] !== undefined ? Boolean(cfg[key]) : (FLAG_DEFAULTS[key] ?? false)}
                onChange={(v) => save(key, v)}
              />
            </div>
          ))}
          {saved && <div className="text-positive text-xs font-semibold mt-2">Saved “{saved}”.</div>}
        </Card>

        <Card title="Force update">
          <p className="text-muted text-xs mb-3">
            Installs below this version get a blocking “please update” prompt.
          </p>
          <label className="lbl">Minimum version</label>
          <input
            className="input mt-1 mb-3"
            placeholder="e.g. 0.9.3+12"
            value={forceUpdate.version}
            onChange={(e) => setCfg({ ...cfg, force_update: { ...forceUpdate, version: e.target.value } })}
          />
          <label className="lbl">Message</label>
          <input
            className="input mt-1 mb-3"
            placeholder="Please update to continue"
            value={forceUpdate.message}
            onChange={(e) => setCfg({ ...cfg, force_update: { ...forceUpdate, message: e.target.value } })}
          />
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">Enabled</span>
            <Toggle
              on={!!forceUpdate.enabled}
              onChange={(v) => save("force_update", { ...forceUpdate, enabled: v })}
            />
          </div>
          <button className="btn mt-3 w-full" onClick={() => save("force_update", forceUpdate)}>
            Save force-update
          </button>
        </Card>
      </div>

      <Card title="Announcement banner" className="mt-4">
        <p className="text-muted text-xs mb-3">
          Shown at the top of the app’s home screen.
        </p>
        <textarea
          className="input min-h-[80px]"
          placeholder="e.g. New: auto-fill captcha is live! Sync to try it."
          value={announcement.text}
          onChange={(e) => setCfg({ ...cfg, announcement: { ...announcement, text: e.target.value } })}
        />
        <div className="flex items-center justify-between mt-3">
          <div className="flex items-center gap-3">
            <span className="text-sm font-semibold">Show banner</span>
            <Toggle
              on={!!announcement.enabled}
              onChange={(v) => save("announcement", { ...announcement, enabled: v })}
            />
          </div>
          <button className="btn" onClick={() => save("announcement", announcement)}>
            Save announcement
          </button>
        </div>
      </Card>
    </>
  );
}
