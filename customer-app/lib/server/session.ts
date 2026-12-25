import "server-only";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

// The device-session token lives in an httpOnly cookie, never in JS. It used
// to sit in localStorage and was never checked by anything: any script on the
// page could read it, and no API route looked at it anyway.

const TOKEN = "dop_session";
const META = "dop_session_meta";

export interface SessionMeta {
  agentId: string;
  agentName: string;
  expiresAt: number;
}

const cookieOpts = (maxAgeSecs: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: "/",
  maxAge: maxAgeSecs,
});

export function readToken(): string | null {
  return cookies().get(TOKEN)?.value || null;
}

/** Display-only facts about the session. The token is the authority. */
export function readMeta(): SessionMeta | null {
  const raw = cookies().get(META)?.value;
  if (!raw) return null;
  try {
    const m = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    if (typeof m?.agentId !== "string" || typeof m?.expiresAt !== "number") return null;
    return { agentId: m.agentId, agentName: String(m.agentName || ""), expiresAt: m.expiresAt };
  } catch {
    return null;
  }
}

export function setSession(res: NextResponse, token: string, meta: SessionMeta) {
  const secs = Math.max(60, Math.floor((meta.expiresAt - Date.now()) / 1000));
  res.cookies.set(TOKEN, token, cookieOpts(secs));
  res.cookies.set(META, Buffer.from(JSON.stringify(meta)).toString("base64url"), cookieOpts(secs));
}

export function clearSession(res: NextResponse) {
  res.cookies.set(TOKEN, "", cookieOpts(0));
  res.cookies.set(META, "", cookieOpts(0));
}

/**
 * CSRF guard for state-changing routes. SameSite=Strict already keeps the
 * cookie off cross-site requests; this also refuses any request whose Origin
 * is present and is not this site.
 */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export const NO_STORE = { "Cache-Control": "no-store" };
