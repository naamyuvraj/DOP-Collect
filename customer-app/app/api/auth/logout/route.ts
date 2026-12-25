import { NextResponse } from "next/server";
import { callEdge } from "@/lib/server/edge";
import { clearSession, NO_STORE, readToken, sameOrigin } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/** Revokes the device session on the server, not just the cookie. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ ok: false, code: "origin" }, { status: 403 });
  const token = readToken();
  if (token) await callEdge("otp", { action: "logout", token }, req);
  const res = NextResponse.json({ ok: true }, { headers: NO_STORE });
  clearSession(res);
  return res;
}
