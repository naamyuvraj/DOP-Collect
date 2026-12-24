import { NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/supabase";
import crypto from "crypto";

export const dynamic = "force-dynamic";

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

function sha256(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex");
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

export async function POST(request: Request) {
  try {
    const sb = getServiceSupabase();
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { ok: false, error: "Invalid JSON payload" },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const agentId = String(body.agentId || "").trim();
    const code = String(body.code || "").trim();

    if (!agentId) {
      return NextResponse.json(
        { ok: false, error: "Agent ID is required" },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    if (!code || !/^\d{6}$/.test(code)) {
      return NextResponse.json(
        { ok: false, error: "Please enter a valid 6-digit numeric code" },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    // 1. Fetch pending pairing code from otp_codes
    const { data: rec, error: fetchErr } = await sb
      .from("otp_codes")
      .select("*")
      .eq("phone_hash", `web:${agentId}`)
      .maybeSingle();

    if (fetchErr || !rec) {
      return NextResponse.json(
        {
          ok: false,
          error: "No active code found for this Agent ID. Please tap 'Connect Laptop' on your mobile app to view your 6-digit code.",
        },
        { status: 404, headers: NO_CACHE_HEADERS }
      );
    }

    // 2. Check expiration (24 hours)
    const expiresAtMs = new Date(rec.expires_at).getTime();
    if (expiresAtMs < Date.now()) {
      return NextResponse.json(
        {
          ok: false,
          error: "This code has expired (24-hour limit). Please request a fresh code on your mobile app.",
        },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    // 3. Rate-limit brute-force attempts
    if (rec.attempts >= 5) {
      return NextResponse.json(
        {
          ok: false,
          error: "Too many incorrect attempts. For security, please generate a new code on your mobile app.",
        },
        { status: 429, headers: NO_CACHE_HEADERS }
      );
    }

    // 4. Verify salted SHA-256 hash
    const candidateHash = sha256(`${rec.salt}:web:${agentId}:${code}`);
    const isMatch = timingSafeEqual(candidateHash, rec.otp_hash);

    if (!isMatch) {
      await sb
        .from("otp_codes")
        .update({ attempts: (rec.attempts || 0) + 1 })
        .eq("phone_hash", `web:${agentId}`);

      return NextResponse.json(
        {
          ok: false,
          error: "Incorrect 6-digit code. Please check the code shown on your mobile app.",
        },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    // 5. Code is valid! Fetch agent account & device info
    const { data: agentAccount } = await sb
      .from("accounts")
      .select("id, agent_id, disabled")
      .eq("agent_id", agentId)
      .maybeSingle();

    if (agentAccount?.disabled) {
      return NextResponse.json(
        { ok: false, error: "This agent account has been disabled." },
        { status: 403, headers: NO_CACHE_HEADERS }
      );
    }

    const { data: device } = await sb
      .from("devices")
      .select("agent_name, model")
      .eq("agent_id", agentId)
      .order("last_seen", { ascending: false })
      .limit(1)
      .maybeSingle();

    // Delete used pairing code so it cannot be replayed
    await sb.from("otp_codes").delete().eq("phone_hash", `web:${agentId}`);

    // Mark pairing request as paired so phone sheet knows it was approved
    await sb
      .from("otp_requests")
      .update({ status: "paired" })
      .eq("phone_hash", `web:${agentId}`)
      .eq("action", "web_pairing_requested")
      .eq("status", "pending");

    // 6. Generate 24-hour session
    const sessionToken = crypto.randomBytes(32).toString("hex");
    const sessionTokenHash = sha256(sessionToken);
    const sessionExpiresAt = Date.now() + 24 * 60 * 60 * 1000; // 24 hours in ms

    // Record session in device_sessions so sync and pay recognise it
    if (agentAccount?.id) {
      await sb.from("device_sessions").upsert(
        {
          account_id: agentAccount.id,
          device_id: "web",
          token_hash: sessionTokenHash,
          app_version: "web-1.0.0",
          created_at: new Date().toISOString(),
          last_seen: new Date().toISOString(),
          revoked_at: null,
          revoked_reason: null,
        },
        { onConflict: "account_id,device_id" }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        session: {
          token: sessionToken,
          agentId,
          agentName: device?.agent_name || "DOP Agent",
          deviceModel: device?.model || "Android App",
          accountId: agentAccount?.id || null,
          loginTime: Date.now(),
          expiresAt: sessionExpiresAt,
        },
      },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    console.error("API error in verify-code:", err);
    return NextResponse.json(
      { ok: false, error: err.message || "Failed to verify pairing code" },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
