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

function genOtp(len = 6): string {
  let out = "";
  const buf = crypto.randomBytes(len);
  for (let i = 0; i < len; i++) {
    out += (buf[i] % 10).toString();
  }
  return out;
}

export async function POST(request: Request) {
  try {
    const sb = getServiceSupabase();
    const body = await request.json().catch(() => null);

    const agentId = String(body?.agentId || "").trim();
    if (!agentId) {
      return NextResponse.json(
        { ok: false, error: "agentId is required" },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const code = genOtp(6);
    const salt = crypto.randomBytes(16).toString("hex");
    const otpHash = sha256(`${salt}:web:${agentId}:${code}`);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    const nowIso = new Date().toISOString();

    const { error: upsertErr } = await sb.from("otp_codes").upsert({
      phone_hash: `web:${agentId}`,
      otp_hash: otpHash,
      salt,
      expires_at: expiresAt,
      attempts: 0,
      created_at: nowIso,
    });

    if (upsertErr) {
      return NextResponse.json(
        { ok: false, error: upsertErr.message },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    // Record in otp_requests so phone automatically detects and shows code
    await sb.from("otp_requests").insert({
      device_id: "web",
      phone_hash: `web:${agentId}`,
      req_id: code,
      action: "web_pairing_requested",
      status: "pending",
      created_at: nowIso,
    });

    return NextResponse.json(
      {
        ok: true,
        agentId,
        expiresAt,
        message: "Pairing requested. Check the code on your mobile handset.",
      },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err.message || "Failed to generate code" },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
