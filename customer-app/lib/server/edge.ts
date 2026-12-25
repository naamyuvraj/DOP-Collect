import "server-only";

// The web app's only way into Supabase: the same `otp` and `sync` edge
// functions the phone calls, with the public anon key.
//
// It used to hold the SERVICE ROLE key and query the book tables directly,
// which made every API route an unauthenticated window onto every agent's
// book. Now the edge functions are the only authority on whose book a request
// touches, and this server holds nothing a phone does not.

const url = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;

export type EdgeResult = { status: number; json: Record<string, unknown> };

export async function callEdge(
  fn: "otp" | "sync",
  body: Record<string, unknown>,
  req: Request,
): Promise<EdgeResult> {
  if (!url || !anonKey) {
    return { status: 500, json: { ok: false, code: "not_configured" } };
  }
  const headers: Record<string, string> = {
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
    "Content-Type": "application/json",
  };
  // The edge function rate-limits by caller IP; pass the browser's along.
  const fwd = req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip");
  if (fwd) headers["x-forwarded-for"] = fwd;

  try {
    const res = await fetch(`${url}/functions/v1/${fn}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { status: res.status, json };
  } catch {
    return { status: 502, json: { ok: false, code: "upstream" } };
  }
}
