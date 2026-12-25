import { NextResponse } from "next/server";
import { callEdge } from "@/lib/server/edge";
import { NO_STORE, sameOrigin, setSession } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/** Browser types the code its agent's phone shows; on success, a cookie session. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ ok: false, code: "origin" }, { status: 403 });
  const body = await req.json().catch(() => null);
  const agentId = String(body?.agentId || "").trim().toUpperCase().slice(0, 40);
  const code = String(body?.code || "").trim();
  if (!agentId || !/^\d{6}$/.test(code)) {
    return NextResponse.json(
      { ok: false, error: "Enter your Agent ID and the 6-digit code." },
      { status: 400, headers: NO_STORE },
    );
  }

  const r = await callEdge("otp", { action: "verify_web_code", agentId, code, appVersion: "web-2" }, req);
  const j = r.json;
  const s = j.session as { agentId?: string; agentName?: string; expiresAt?: number } | undefined;
  if (!j.ok || typeof j.token !== "string" || !s?.expiresAt) {
    return NextResponse.json(
      { ok: false, code: j.code, error: j.error || "Couldn't verify the code. Try again." },
      { status: r.status >= 400 ? r.status : 400, headers: NO_STORE },
    );
  }

  const meta = { agentId: s.agentId || agentId, agentName: s.agentName || "", expiresAt: s.expiresAt };
  const res = NextResponse.json({ ok: true, session: meta }, { headers: NO_STORE });
  setSession(res, j.token, meta);
  return res;
}
