import { NextResponse } from "next/server";
import { callEdge } from "@/lib/server/edge";
import { clearSession, NO_STORE, readToken, sameOrigin } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/**
 * One round of two-way sync, through the same `sync` function the phone uses.
 * This route adds exactly one thing: the session token from the cookie. It
 * does not read or write a row itself, so it cannot get last-write-wins, the
 * cursor or tombstones wrong. Those live in the database.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ ok: false, code: "origin" }, { status: 403 });
  const token = readToken();
  if (!token) return NextResponse.json({ ok: false, code: "no_session" }, { status: 403, headers: NO_STORE });

  const body = await req.json().catch(() => ({}));
  const r = await callEdge("sync", {
    token,
    cursor: body?.cursor ?? {},
    push: body?.push ?? {},
    limit: 1000,
    // A browser keeps no copy of the book between loads, so it needs its own
    // writes back on every full pull. See sync/index.ts.
    echo: true,
  }, req);

  const res = NextResponse.json(r.json, { status: r.status, headers: NO_STORE });
  if (r.status === 403 && r.json.code === "no_session") clearSession(res);
  return res;
}
