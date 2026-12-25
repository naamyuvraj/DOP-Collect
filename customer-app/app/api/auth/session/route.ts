import { NextResponse } from "next/server";
import { NO_STORE, readMeta, readToken } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/**
 * Who this browser is signed in as, for display. Whether the session is still
 * live is decided by the sync function on every call, not here.
 */
export async function GET() {
  const meta = readMeta();
  if (!readToken() || !meta || meta.expiresAt <= Date.now()) {
    // 200, not 401: "signed out" is an answer, not an error, on every first visit.
    return NextResponse.json({ ok: false }, { headers: NO_STORE });
  }
  return NextResponse.json({ ok: true, session: meta }, { headers: NO_STORE });
}
