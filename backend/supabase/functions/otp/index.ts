// Supabase Edge Function: otp  (WhatsApp channel via Meta Cloud API)
// ---------------------------------------------------------------------------
// WhatsApp OTP sender + identity/session authority. The app carries NO WhatsApp
// token: it lives here as a secret. This function:
//   * send / resend a 4-digit OTP over WhatsApp (Meta AUTHENTICATION template)
//   * verify it (we generate + store + check the code; Meta only DELIVERS it)
//   * binds one phone <-> one DOP agent id (1:1)
//   * issues a device session token and enforces MAX 2 devices per account
//     (a 3rd verify kicks the oldest — "session out")
//   * session_check heartbeat + logout
//   * admin_send / admin_verify — WhatsApp second factor for the admin
//     dashboard, pinned to ADMIN_PHONE and gated by ADMIN_OTP_SECRET
//   * bind_agent — fill in an agent id the "Log in" tab could not supply at
//     verify time (session token proves ownership; only ever fills a null)
//
// Only a SHA-256 hash of the phone AND of the code is ever stored; the raw phone
// only transits to Meta for delivery.
//
// Secrets (supabase secrets set ...):
//   WHATSAPP_ACCESS_TOKEN        – permanent system-user token (whatsapp_business_messaging)
//   WHATSAPP_PHONE_NUMBER_ID     – Cloud API phone_number_id of the sending number
//   WHATSAPP_TEMPLATE_NAME       – approved AUTHENTICATION template (copy-code button)
//   WHATSAPP_TEMPLATE_LANG       – template language code (default "en")
//   WHATSAPP_API_VERSION         – (optional) Graph API version (default v27.0)
//   ADMIN_OTP_SECRET             – shared secret the admin dashboard sends as x-admin-secret
//   ADMIN_PHONE                  – the only number admin_send may text (SET THIS)
//   SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are injected automatically.
//
// Deploy:
//   supabase functions deploy otp --project-ref ojorpmtptryldizogtkz --use-api
// ---------------------------------------------------------------------------
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-integrity-token",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });

async function sha256(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function randomToken(bytes = 32): string {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(16).padStart(2, "0")).join("");
}
/** Constant-time hex-string compare (don't leak the code hash via timing). */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
/** Laptop pairing code lifetime. The agent types it straight off his phone. */
const WEB_CODE_TTL_MS = 10 * 60 * 1000;
/** Browser session lifetime. Enforced by `sync`, which shares this number. */
const WEB_SESSION_MS = 24 * 60 * 60 * 1000;
/** Browsers one account may have signed in at once; the oldest is revoked. */
const MAX_WEB_SESSIONS = 3;
/** Browser sessions have `web` (legacy) or `web:<random>` device ids. */
const isWebDevice = (id: unknown) => String(id ?? "").startsWith("web");
/** Salted hash of a code so a leak of otp_codes can't be brute-forced offline. */
const codeHash = (salt: string, phone: string, otp: string) =>
  sha256(`${salt}:${phone}:${otp}`);

/**
 * How many digits an OTP has. FIXED, deliberately not read from app_config:
 * the app's verify screen sizes its input boxes with a matching constant and
 * auto-submits on the last digit, so raising this server-side alone would send
 * every user a code they physically could not finish typing — a config change
 * with no deploy and no way for the user to recover. Change it here and in
 * `OtpVerifyScreen.codeLength` together, then ship.
 */
const OTP_DIGITS = 4;
/** Cryptographically-random numeric OTP (rejection sampling => no modulo bias). */
function genOtp(len = 6): string {
  let out = "";
  const buf = new Uint8Array(1);
  while (out.length < len) {
    crypto.getRandomValues(buf);
    if (buf[0] < 250) out += (buf[0] % 10).toString(); // 250 = 25*10, unbiased
  }
  return out;
}
/** India: keep last 10 digits, prefix 91. */
function normPhone(raw: string): string {
  const ten = (raw || "").replace(/\D/g, "").slice(-10);
  return "91" + ten;
}

interface WaCfg {
  token: string;
  phoneNumberId: string;
  template: string;
  lang: string;
  version: string;
}

const waConfigured = (c: WaCfg) =>
  Boolean(c.token && c.phoneNumberId && c.template);

/** Give up on Meta well before the client's own request times out. */
const WA_TIMEOUT_MS = 8000;

/**
 * Deliver the OTP through Meta's WhatsApp Cloud API as an AUTHENTICATION
 * template. Meta requires the code twice: in the body and in the copy-code
 * button. A 2xx with a message id only means "queued"; delivery failures
 * (e.g. 131042 payment) arrive later by webhook, not here.
 */
async function sendWhatsApp(
  cfg: WaCfg, phone12: string, otp: string,
): Promise<{ ok: boolean; status: number; requestId?: string }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), WA_TIMEOUT_MS);
  try {
    const resp = await fetch(
      `https://graph.facebook.com/${cfg.version}/${cfg.phoneNumberId}/messages`,
      {
        method: "POST",
        signal: ctrl.signal,
        headers: {
          "Authorization": `Bearer ${cfg.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: phone12,
          type: "template",
          template: {
            name: cfg.template,
            language: { code: cfg.lang },
            components: [
              { type: "body", parameters: [{ type: "text", text: otp }] },
              {
                type: "button", sub_type: "url", index: "0",
                parameters: [{ type: "text", text: otp }],
              },
            ],
          },
        }),
      },
    );
    const data = await resp.json().catch(() => ({})) as {
      messages?: { id?: string }[];
      error?: { code?: number; error_subcode?: number; message?: string; fbtrace_id?: string };
    };
    const requestId = data.messages?.[0]?.id;
    if (!resp.ok || !requestId) {
      // Meta's error only: never the OTP, never the full phone number.
      console.error("WhatsApp rejected OTP", {
        status: resp.status,
        code: data.error?.code,
        subcode: data.error?.error_subcode,
        message: data.error?.message,
        trace: data.error?.fbtrace_id,
        to: `***${phone12.slice(-4)}`,
      });
      return { ok: false, status: resp.status };
    }
    return { ok: true, status: resp.status, requestId };
  } catch (e) {
    console.error("WhatsApp request failed", {
      error: e instanceof Error ? e.name : "unknown",
      to: `***${phone12.slice(-4)}`,
    });
    return { ok: false, status: 0 };
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, error: "POST only" }, 405);

  const wa: WaCfg = {
    token: Deno.env.get("WHATSAPP_ACCESS_TOKEN") || "",
    phoneNumberId: Deno.env.get("WHATSAPP_PHONE_NUMBER_ID") || "",
    template: Deno.env.get("WHATSAPP_TEMPLATE_NAME") || "",
    lang: Deno.env.get("WHATSAPP_TEMPLATE_LANG") || "en",
    version: Deno.env.get("WHATSAPP_API_VERSION") || "v27.0",
  };
  const sb = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  // Every app_config key this function reads, in ONE query. They used to be
  // five sequential reads, and each is a round trip to the database (Tokyo):
  // ~1s of every request, verify included, before any real work started.
  const { data: cfgRows } = await sb
    .from("app_config").select("key,value")
    .in("key", ["otp_limits", "max_devices", "device_cap", "bind_1to1", "require_integrity"]);
  const cfg = new Map<string, unknown>(
    ((cfgRows ?? []) as { key: string; value: unknown }[]).map((r) => [r.key, r.value]),
  );

  // Tunable limits from app_config.otp_limits (no redeploy to change).
  const L = (cfg.get("otp_limits") as Record<string, number>) || {};
  const cooldown = L.cooldown ?? 30;
  const maxSendPerHour = L.maxSendPerHour ?? 5;     // per PHONE / hour
  const maxIpPerHour = L.maxIpPerHour ?? 30;        // per IP / hour (all phones)
  const maxDevicePerHour = L.maxDevicePerHour ?? 10; // per DEVICE / hour
  const ttl = L.ttl ?? 600;                 // code lifetime, seconds
  const maxAttempts = L.maxAttempts ?? 5;   // wrong tries before burn
  // How many phones one account may be signed in on at once. The app reads the
  // same app_config key to word its copy, so this number and what the agent is
  // told stay in step — change it in one place and both move.
  const maxDevices = Number(cfg.get("max_devices") ?? 3) || 3;

  // The cap itself. REMOVED FOR NOW: dormant unless app_config.device_cap is
  // explicitly true, so an account may be signed in on any number of phones and
  // nothing is kicked. A SEPARATE key from max_devices on purpose — the live
  // row still says 2 or 3, and switching the cap back on must not need that
  // number re-decided. Flip this to true and the old limit is in force again.
  const deviceCap = cfg.get("device_cap") === true;

  // One phone <-> one agent id. REMOVED FOR NOW: the rule is dormant unless
  // app_config.bind_1to1 is explicitly true, so the same agent id may verify
  // from more than one mobile, and a mobile is not held to the first agent id
  // it used. Flip the row to true to bring the rule back with no redeploy.
  //
  // While it is off, an agent id is only ever CLAIMED when it is free — never
  // moved, never rewritten, never shared onto a second row. accounts.agent_id
  // is UNIQUE in the database, and dropping the rule must not start throwing
  // 23505 at agents who did nothing wrong.
  const bind1to1 = cfg.get("bind_1to1") === true;

  const bump = async (key: string, secs: number): Promise<number> => {
    const { data } = await sb.rpc("bump_rate", { p_device: key, p_window_secs: secs });
    return (data as number) ?? 0;
  };
  /**
   * True only when `token` is a LIVE device session belonging to `accountId`.
   *
   * This is what stands between "I control this new phone" and "I am the owner
   * of this account". Without it, `changePhone` accepted an agent id as proof
   * of identity — and agent ids are printed on receipts, so anyone could point
   * a stranger's account at their own number and lock the real agent out.
   */
  const sessionOwns = async (token: string, accountId: string): Promise<boolean> => {
    if (!token) return false;
    const { data } = await sb
      .from("device_sessions")
      .select("account_id, revoked_at")
      .eq("token_hash", await sha256(token))
      .maybeSingle();
    return !!data && !data.revoked_at && data.account_id === accountId;
  };

  const logReq = (deviceId: string, phoneHash: string, action: string, status: string, reqId?: string) =>
    sb.from("otp_requests")
      .insert({ device_id: deviceId, phone_hash: phoneHash, action, status, req_id: reqId ?? null })
      .then(() => {});

  try {
    const body = await req.json();
    const action = String(body.action || "");

    // ---- session_check (heartbeat) & logout: no phone needed ---------------
    if (action === "session_check" || action === "logout") {
      const tokenHash = await sha256(String(body.token || ""));
      const { data: s } = await sb
        .from("device_sessions")
        .select("id, revoked_at, revoked_reason")
        .eq("token_hash", tokenHash)
        .maybeSingle();
      if (action === "logout") {
        if (s) await sb.from("device_sessions")
          .update({ revoked_at: new Date().toISOString(), revoked_reason: "logout" })
          .eq("id", s.id);
        return json({ ok: true });
      }
      if (!s) return json({ ok: false, reason: "unknown" });
      if (s.revoked_at) return json({ ok: false, reason: s.revoked_reason || "revoked" });
      await sb.from("device_sessions")
        .update({ last_seen: new Date().toISOString() }).eq("id", s.id);
      return json({ ok: true });
    }

    // ---- bind_agent: attach a DOP agent id to an already-verified account --
    //
    // The "Log in" tab verifies a phone BEFORE the DOP agent id has been typed
    // in (onboarding_login._login reads Credentials, which is empty on a fresh
    // phone, then collects the id afterwards via ensureDopLogin). So `verify`
    // took the `else if (!accountId)` branch and created an account keyed on the
    // phone alone, with agent_id null — and nothing ever filled it in.
    //
    // The consequences were not cosmetic. `accounts.agent_id` is what makes the
    // binding 1:1, so a null one means the `already_linked` check below can
    // never fire for that account, and the same agent id can be verified from
    // any number of different mobiles — each getting its own account and its own
    // full max_devices budget. The device limit stopped constraining the agent
    // at all.
    //
    // Proof of ownership is the session token, exactly as in `changePhone`: the
    // agent id is printed on receipts, so it is not a secret and cannot be the
    // thing that authorises the write.
    //
    // Deliberately NOT destructive. It only fills a null, and refuses when the
    // account already carries a different id or when another account already
    // owns this one. Repairing the accounts that are ALREADY split is a data
    // decision for a human, not something a background call should do.
    if (action === "bind_agent") {
      const agentId = String(body.agentId || "").trim().slice(0, 64);
      if (!agentId) return json({ ok: false, code: "bad_agent" }, 400);

      const { data: s } = await sb
        .from("device_sessions")
        .select("account_id, revoked_at")
        .eq("token_hash", await sha256(String(body.token || "")))
        .maybeSingle();
      if (!s || s.revoked_at || !s.account_id)
        return json({ ok: false, code: "no_session" }, 403);

      const { data: acct } = await sb
        .from("accounts").select("id, agent_id, disabled").eq("id", s.account_id).maybeSingle();
      if (!acct) return json({ ok: false, code: "no_session" }, 403);
      if (acct.disabled) return json({ ok: false, code: "account_disabled" }, 403);
      if (acct.agent_id) {
        // Already settled. Same id is a no-op; a different one is a genuine
        // conflict the app must not paper over by rewriting the binding.
        if (acct.agent_id === agentId) return json({ ok: true, code: "already_bound" });
        // Rule off: still never rewrite what is stored, but this is not an
        // error any human needs to untangle — answer ok so the app stops
        // retrying and stops filing it in the dashboard's Errors tab.
        if (!bind1to1) return json({ ok: true, code: "not_enforced" });
        return json({ ok: false, code: "agent_mismatch" }, 409);
      }

      const { data: taken } = await sb
        .from("accounts").select("id").eq("agent_id", agentId).maybeSingle();
      if (taken && taken.id !== acct.id)
        return bind1to1
          ? json({ ok: false, code: "already_linked", detail: "agent" }, 409)
          // Rule off: the id stays with whoever holds it (UNIQUE), this
          // account simply carries on without one.
          : json({ ok: true, code: "not_enforced" });

      const { error } = await sb
        .from("accounts").update({ agent_id: agentId }).eq("id", acct.id);
      // accounts.agent_id is UNIQUE, so two phones binding the same id at once
      // race here. 23505 = unique_violation: the other one won, which is the
      // same outcome as the pre-check above.
      if (error) {
        if ((error as { code?: string }).code === "23505")
          return bind1to1
            ? json({ ok: false, code: "already_linked", detail: "agent" }, 409)
            : json({ ok: true, code: "not_enforced" });
        return json({ ok: false, code: "bind_failed" }, 500);
      }
      return json({ ok: true, code: "bound" });
    }

    // ---- Laptop pairing ---------------------------------------------------
    //
    // A browser becomes a device by typing a 6-digit code that only the agent's
    // SIGNED-IN PHONE can see. Each rule below closes a hole the first version
    // had:
    //
    //   * The phone side (create / status / dismiss) is authorised by the
    //     phone's own session token, and the agent id comes from that session.
    //     It used to come from the body. Agent ids are printed on receipts, so
    //     `get_pending_web_code` handed any stranger the live code, and with it
    //     the agent's whole book.
    //   * A browser session cannot mint codes: a stolen laptop must not be able
    //     to pair a second one.
    //   * A code lives WEB_CODE_TTL_MS, not 24 hours. The agent is holding the
    //     phone and typing it now.
    //   * The browser can no longer start pairing (`request_web_pairing` is
    //     gone). It let anyone overwrite, and so invalidate, an agent's code.
    //   * verify is rate limited per IP and per agent on top of the 5-try burn.
    //     The burn protects one code, and codes are cheap to mint.
    //   * Each browser gets its own device id (`web:<random>`). Two laptops no
    //     longer log each other out, and a browser never counts against, or
    //     kicks, the agent's phones.
    //
    // The browser session itself expires after WEB_SESSION_MS. That is enforced
    // in the `sync` function, which every read and write goes through, not by
    // the browser trusting its own clock.
    if (
      action === "generate_web_code" || action === "get_pending_web_code" ||
      action === "dismiss_web_pairing"
    ) {
      const { data: s } = await sb
        .from("device_sessions")
        .select("id, account_id, device_id, revoked_at")
        .eq("token_hash", await sha256(String(body.token || "")))
        .maybeSingle();
      if (!s || s.revoked_at)
        return json({ ok: false, code: "no_session", reason: "no_session", error: "Sign in on this phone again (or update DOP Collect), then try Connect Laptop." }, 403);
      if (isWebDevice(s.device_id))
        return json({ ok: false, code: "phone_only", reason: "phone_only", error: "A laptop can only be connected from your phone." }, 403);

      const { data: acct } = await sb
        .from("accounts").select("id, agent_id, disabled").eq("id", s.account_id).maybeSingle();
      if (!acct)
        return json({ ok: false, code: "no_session", reason: "no_session", error: "Sign in on this phone again, then try Connect Laptop." }, 403);
      if (acct.disabled)
        return json({ ok: false, code: "account_disabled", reason: "account_disabled", error: "This account has been disabled." }, 403);
      const agentId = String(acct.agent_id || "").trim().toUpperCase();
      if (!agentId)
        return json({ ok: false, code: "no_agent", reason: "no_agent", error: "Add your DOP Agent ID on this phone first." }, 409);
      const key = `web:${agentId}`;

      if (action === "generate_web_code") {
        if ((await bump(`webcode:${acct.id}`, 3600)) > 20)
          return json({ ok: false, code: "rate", reason: "rate", error: "Too many codes this hour. Try again later." }, 429);

        const code = genOtp(6);
        const salt = randomToken(16);
        const expiresAt = new Date(Date.now() + WEB_CODE_TTL_MS).toISOString();
        const { error } = await sb.from("otp_codes").upsert({
          phone_hash: key,
          otp_hash: await sha256(`${salt}:${key}:${code}`),
          salt,
          expires_at: expiresAt,
          attempts: 0,
          created_at: new Date().toISOString(),
        });
        if (error) return json({ ok: false, code: "store_failed", reason: "store_failed", error: "Couldn't create a code. Try again." }, 500);

        // Status row only, for the phone's "paired" tick. The code itself is
        // NOT stored here: it used to be, in plaintext, in req_id.
        await sb.from("otp_requests").insert({
          device_id: s.device_id,
          phone_hash: key,
          req_id: null,
          action: "web_pairing_requested",
          status: "pending",
          created_at: new Date().toISOString(),
        });
        return json({ ok: true, code, agentId, expiresAt });
      }

      if (action === "get_pending_web_code") {
        const since = new Date(Date.now() - WEB_CODE_TTL_MS).toISOString();
        const { data: reqs } = await sb
          .from("otp_requests")
          .select("id, created_at, status")
          .eq("phone_hash", key)
          .eq("action", "web_pairing_requested")
          .gte("created_at", since)
          .order("created_at", { ascending: false })
          .limit(1);
        const r = (reqs ?? [])[0] as { status?: string } | undefined;
        if (!r) return json({ ok: true, pending: false, status: "none" });
        return json({ ok: true, pending: r.status === "pending", status: r.status });
      }

      // dismiss_web_pairing: the agent closed the sheet. The code dies with it.
      await sb.from("otp_codes").delete().eq("phone_hash", key);
      await sb.from("otp_requests")
        .update({ status: "dismissed" })
        .eq("phone_hash", key)
        .eq("action", "web_pairing_requested")
        .eq("status", "pending");
      return json({ ok: true });
    }

    // ---- verify_web_code: the browser types the code the phone shows -------
    if (action === "verify_web_code") {
      const agentId = String(body.agentId || "").trim().toUpperCase();
      const code = String(body.code || "").trim();
      if (!agentId || !/^\d{6}$/.test(code))
        return json({ ok: false, code: "bad_request", error: "Enter your Agent ID and the 6-digit code." }, 400);

      const ip = (req.headers.get("x-forwarded-for") || "noip").split(",")[0].trim();
      if ((await bump(`webverify-ip:${ip}`, 3600)) > 30 ||
          (await bump(`webverify:${agentId}`, 3600)) > 20)
        return json({ ok: false, code: "rate", error: "Too many attempts. Wait an hour and try again." }, 429);

      const key = `web:${agentId}`;
      const { data: rec } = await sb.from("otp_codes").select("*").eq("phone_hash", key).maybeSingle();
      const noCode = { ok: false, code: "no_code", error: "No active code. Open DOP Collect on your phone → Settings → Connect Laptop Workspace." };
      if (!rec) return json(noCode, 404);
      if (new Date(rec.expires_at).getTime() < Date.now()) {
        await sb.from("otp_codes").delete().eq("phone_hash", key);
        return json({ ...noCode, code: "expired", error: "That code has expired. Open the sheet on your phone again for a new one." }, 400);
      }
      if ((rec.attempts || 0) >= maxAttempts) {
        await sb.from("otp_codes").delete().eq("phone_hash", key);
        return json({ ok: false, code: "too_many", error: "Too many wrong tries. Get a new code on your phone." }, 429);
      }
      if (!timingSafeEqual(await sha256(`${rec.salt}:${key}:${code}`), rec.otp_hash)) {
        await sb.from("otp_codes").update({ attempts: (rec.attempts || 0) + 1 }).eq("phone_hash", key);
        return json({ ok: false, code: "invalid", error: "Wrong code. Check the code on your phone." }, 400);
      }

      // Single use, before anything else can fail.
      await sb.from("otp_codes").delete().eq("phone_hash", key);

      const { data: acct } = await sb
        .from("accounts").select("id, agent_id, disabled").eq("agent_id", agentId).maybeSingle();
      // A code can only have been minted by a live session of this account, so
      // a missing account here means it was deleted in between.
      if (!acct) return json({ ok: false, code: "no_account", error: "This Agent ID is not signed in on any phone." }, 404);
      if (acct.disabled) return json({ ok: false, code: "account_disabled", error: "This account has been disabled." }, 403);

      await sb.from("otp_requests")
        .update({ status: "paired" })
        .eq("phone_hash", key)
        .eq("action", "web_pairing_requested")
        .eq("status", "pending");

      const token = randomToken(32);
      const nowIso = new Date().toISOString();
      const { error: sessErr } = await sb.from("device_sessions").insert({
        account_id: acct.id,
        device_id: `web:${randomToken(8)}`,
        token_hash: await sha256(token),
        app_version: String(body.appVersion || "web").slice(0, 32),
        created_at: nowIso,
        last_seen: nowIso,
        revoked_at: null,
        revoked_reason: null,
      });
      if (sessErr) return json({ ok: false, code: "session_failed", error: "Could not start the session. Try again." }, 500);

      // Keep only the newest MAX_WEB_SESSIONS browsers. Phones are untouched.
      const { data: live } = await sb.from("device_sessions")
        .select("id, device_id, created_at").eq("account_id", acct.id).is("revoked_at", null)
        .order("created_at", { ascending: false });
      const excess = ((live ?? []) as { id: string; device_id: string }[])
        .filter((r) => isWebDevice(r.device_id))
        .slice(MAX_WEB_SESSIONS);
      if (excess.length)
        await sb.from("device_sessions")
          .update({ revoked_at: nowIso, revoked_reason: "web_limit" })
          .in("id", excess.map((r) => r.id));

      const { data: dev } = await sb.from("devices").select("agent_name")
        .eq("account_id", acct.id).order("last_seen", { ascending: false }).limit(1).maybeSingle();

      return json({
        ok: true,
        token,
        session: {
          agentId,
          agentName: dev?.agent_name || "",
          expiresAt: Date.now() + WEB_SESSION_MS,
        },
      });
    }

    // ---- send / resend / verify: need a phone -----------------------------
    const phone = normPhone(body.phone);
    if (phone.length !== 12) return json({ ok: false, code: "bad_phone" }, 400);
    const phoneHash = await sha256(phone);
    const deviceId = String(body.deviceId || "").slice(0, 64);
    const ip = (req.headers.get("x-forwarded-for") || "noip").split(",")[0].trim();

    // Play Integrity gate (dormant until app_config.require_integrity=true),
    // matching pay/groq/ingest. Fails closed once enabled.
    if (cfg.get("require_integrity") === true && !req.headers.get("x-integrity-token"))
      return json({ ok: false, code: "integrity_required" }, 403);

    // ---- admin_send / admin_verify: second factor for the ADMIN DASHBOARD --
    //
    // The dashboard was a single shared password. This adds a WhatsApp code to
    // one pinned number, so the password alone is no longer enough to reach
    // every agent's identity, the Groq keys and the delete button.
    //
    // It lives HERE rather than in the dashboard because this function already
    // holds the WhatsApp token, and the code storage, salted hashing, TTL,
    // attempt cap and cooldown are already written and tested. Doing it in the
    // Next app would mean a second copy of all of that plus the WhatsApp token in
    // a second place.
    //
    // Two things keep it from becoming a free WhatsApp sender:
    //   * ADMIN_OTP_SECRET — a shared secret only the dashboard server knows.
    //     Not the anon key, which ships inside the APK.
    //   * ADMIN_PHONE — if set, the ONLY number that may be sent a code. Set it.
    //     Without it, anything holding the secret can send to any number, which
    //     is somebody else's phone and your bill.
    //
    // It touches otp_codes and otp_requests and NOTHING else. No accounts row,
    // no device_sessions row — the admin is not an agent and must never appear
    // as one, or they take a slot in the max_devices count and a row in the
    // dashboard's own agent list.
    if (action === "admin_send" || action === "admin_verify") {
      // Both trimmed: these are long random strings that get pasted into a
      // dashboard UI or piped in from a shell, and a stray newline on either
      // side produces a bare "forbidden" that looks like a missing secret.
      const secret = (Deno.env.get("ADMIN_OTP_SECRET") ?? "").trim();
      const given = (req.headers.get("x-admin-secret") ?? "").trim();
      // Fail closed: with no secret configured these actions are unavailable,
      // rather than open to anyone who guesses the action name.
      if (!secret || !given || !timingSafeEqual(await sha256(given), await sha256(secret))) {
        // The RESPONSE stays a bare "forbidden" — it is unauthenticated and must
        // not distinguish these cases for a caller. The LOG says which one it
        // was, because otherwise all three are the same message and the only way
        // to tell them apart is to guess.
        //
        // The sha256 prefixes are safe here: Supabase already shows the full
        // digest of every secret in its own dashboard, and function logs are
        // private to the project. Comparing the two prefixes below against that
        // digest column is what turns "does not match" into "which side is
        // wrong".
        console.warn(
          "admin auth refused: " +
            (!secret
              ? "ADMIN_OTP_SECRET is not set in THIS deployment — set it, then " +
                "redeploy the function; secrets are injected at deploy time"
              : !given
                ? "no x-admin-secret header on the request"
                : `secret mismatch — env sha256 starts ${(await sha256(secret)).slice(0, 12)}, ` +
                  `caller sent sha256 starting ${(await sha256(given)).slice(0, 12)}`),
        );
        return json({ ok: false, code: "forbidden" }, 403);
      }

      const pinned = normPhone(Deno.env.get("ADMIN_PHONE") ?? "");
      if (pinned.length === 12 && pinned !== phone) {
        return json({ ok: false, code: "not_admin_phone" }, 403);
      }

      // Namespaced so an admin code and an agent code for the SAME number
      // cannot overwrite each other — otp_codes is keyed by phone_hash, and if
      // the admin's mobile is also an agent's, one pending code would silently
      // replace the other.
      const adminHash = await sha256("admin:" + phone);

      if (action === "admin_send") {
        if (!waConfigured(wa)) {
          logReq("admin", adminHash, "admin_send", "not_configured");
          return json({ ok: false, code: "not_configured" }, 503);
        }
        // Own buckets: an admin locked out because agents used up a shared
        // hourly cap would be a bad day, and the reverse is worse.
        if ((await bump(`admincd:${adminHash}`, cooldown)) > 1) {
          logReq("admin", adminHash, "admin_send", "cooldown");
          return json({ ok: false, code: "cooldown", cooldown }, 429);
        }
        if ((await bump(`admin:${adminHash}`, 3600)) > 10) {
          logReq("admin", adminHash, "admin_send", "rate_limited");
          return json({ ok: false, code: "rate_limited" }, 429);
        }

        const otp = genOtp(OTP_DIGITS);
        const salt = randomToken(16);
        await sb.from("otp_codes").upsert({
          phone_hash: adminHash,
          otp_hash: await codeHash(salt, phone, otp),
          salt,
          expires_at: new Date(Date.now() + ttl * 1000).toISOString(),
          attempts: 0,
          created_at: new Date().toISOString(),
        }, { onConflict: "phone_hash" });

        const send = await sendWhatsApp(wa, phone, otp);
        logReq("admin", adminHash, "admin_send", send.ok ? "ok" : "provider_error",
          send.requestId);
        if (!send.ok) return json({ ok: false, code: "provider_down" }, 502);
        return json({ ok: true, cooldown });
      }

      // admin_verify
      const otp = String(body.otp || "").replace(/\D/g, "");
      const { data: code } = await sb
        .from("otp_codes").select("*").eq("phone_hash", adminHash).maybeSingle();
      if (!code || new Date(code.expires_at).getTime() < Date.now()) {
        if (code) await sb.from("otp_codes").delete().eq("phone_hash", adminHash);
        logReq("admin", adminHash, "admin_verify", "expired");
        return json({ ok: false, code: "expired" }, 401);
      }
      if ((code.attempts ?? 0) >= maxAttempts) {
        await sb.from("otp_codes").delete().eq("phone_hash", adminHash);
        logReq("admin", adminHash, "admin_verify", "too_many_attempts");
        return json({ ok: false, code: "too_many_attempts" }, 429);
      }
      const expect = await codeHash(String(code.salt ?? ""), phone, otp);
      if (!timingSafeEqual(expect, String(code.otp_hash ?? ""))) {
        await sb.from("otp_codes")
          .update({ attempts: (code.attempts ?? 0) + 1 }).eq("phone_hash", adminHash);
        logReq("admin", adminHash, "admin_verify", "invalid");
        return json({ ok: false, code: "invalid_otp" }, 401);
      }
      await sb.from("otp_codes").delete().eq("phone_hash", adminHash); // no replay
      logReq("admin", adminHash, "admin_verify", "ok");
      return json({ ok: true });
    }

    if (action === "send" || action === "resend") {
      if (!waConfigured(wa)) {
        logReq(deviceId, phoneHash, action, "not_configured");
        return json({ ok: false, code: "not_configured" }, 503);
      }
      // Abuse/cost guard. Per-phone cooldown + hourly cap, PLUS per-IP and
      // per-device hourly caps across ALL phones — without the latter two, an
      // anon-key holder could enumerate phone numbers and spam paid WhatsApp
      // OTPs to strangers (5/phone/hr each).
      //
      // Each refusal is logged as well as returned. These rows are how the
      // dashboard's OTP page can say how many paid WhatsApp messages the limits
      // stopped — an unlogged 429 is a saving nobody can see, and the caps are
      // tunable from that same page, so the number is what tells you whether a
      // cap is set too loose (spend climbing) or too tight (real agents stuck).
      if ((await bump(`otpcd:${phoneHash}`, cooldown)) > 1) {
        logReq(deviceId, phoneHash, action, "cooldown");
        return json({ ok: false, code: "cooldown", cooldown }, 429);
      }
      if ((await bump(`otp:${phoneHash}`, 3600)) > maxSendPerHour) {
        logReq(deviceId, phoneHash, action, "rate_limited");
        return json({ ok: false, code: "rate_limited" }, 429);
      }
      if ((await bump(`otpip:${ip}`, 3600)) > maxIpPerHour) {
        logReq(deviceId, phoneHash, action, "rate_limited");
        return json({ ok: false, code: "rate_limited" }, 429);
      }
      if (deviceId && (await bump(`otpdev:${deviceId}`, 3600)) > maxDevicePerHour) {
        logReq(deviceId, phoneHash, action, "rate_limited");
        return json({ ok: false, code: "rate_limited" }, 429);
      }

      // Generate + store (SALTED hash only — a leak of otp_codes can't be
      // brute-forced offline), then deliver over WhatsApp.
      const otp = genOtp(OTP_DIGITS);
      const salt = randomToken(16);
      await sb.from("otp_codes").upsert({
        phone_hash: phoneHash,
        otp_hash: await codeHash(salt, phone, otp),
        salt,
        expires_at: new Date(Date.now() + ttl * 1000).toISOString(),
        attempts: 0,
        created_at: new Date().toISOString(),
      }, { onConflict: "phone_hash" });

      const send = await sendWhatsApp(wa, phone, otp);
      logReq(deviceId, phoneHash, action, send.ok ? "ok" : "provider_error", send.requestId);
      // Meta's error text stays in the logs; the app only reads `code`.
      if (!send.ok) return json({ ok: false, code: "provider_down" }, 502);
      return json({ ok: true, cooldown });
    }

    if (action === "verify") {
      const otp = String(body.otp || "").replace(/\D/g, "");
      const agentId = String(body.agentId || "").trim();

      const { data: code } = await sb
        .from("otp_codes").select("*").eq("phone_hash", phoneHash).maybeSingle();
      if (!code) {
        logReq(deviceId, phoneHash, "verify", "expired");
        return json({ ok: false, code: "expired" }, 401); // none pending
      }
      if (new Date(code.expires_at).getTime() < Date.now()) {
        await sb.from("otp_codes").delete().eq("phone_hash", phoneHash);
        logReq(deviceId, phoneHash, "verify", "expired");
        return json({ ok: false, code: "expired" }, 401);
      }
      if ((code.attempts ?? 0) >= maxAttempts) {
        await sb.from("otp_codes").delete().eq("phone_hash", phoneHash);
        logReq(deviceId, phoneHash, "verify", "too_many_attempts");
        return json({ ok: false, code: "too_many_attempts" }, 429);
      }
      const expect = await codeHash(String(code.salt ?? ""), phone, otp);
      if (!timingSafeEqual(expect, String(code.otp_hash ?? ""))) {
        await sb.from("otp_codes")
          .update({ attempts: (code.attempts ?? 0) + 1 }).eq("phone_hash", phoneHash);
        logReq(deviceId, phoneHash, "verify", "invalid");
        return json({ ok: false, code: "invalid_otp" }, 401);
      }
      // Correct — consume the code so it can't be replayed.
      await sb.from("otp_codes").delete().eq("phone_hash", phoneHash);

      // --- attach phone <-> agent id (with optional phone change) ---------
      // The 1:1 rule is OFF by default (app_config.bind_1to1, above): a phone
      // and an agent id are attached when the id is free, and nothing is
      // refused when it isn't. With the row set to true the pair is immutable
      // again and a taken id is a 409.
      //
      // The "update mobile number" flow (changePhone=true) is unaffected by
      // that switch and always costs TWO proofs, not one: the OTP just verified
      // above shows they control the new number, and a live device session for
      // the existing account shows they are the current owner. An agent id
      // alone is not a secret and must never be enough — it is printed on
      // receipts.
      const changePhone = body.changePhone === true;
      const { data: byPhone } = await sb
        .from("accounts").select("id, agent_id, disabled").eq("phone_hash", phoneHash).maybeSingle();
      if (byPhone?.disabled) return json({ ok: false, code: "account_disabled" }, 403);
      // Rule off (see bind1to1 above): a number that already carries a
      // different agent id keeps its account and its id, and simply signs in.
      if (bind1to1 && agentId && byPhone?.agent_id && byPhone.agent_id !== agentId)
        return json({ ok: false, code: "already_linked", detail: "phone" }, 409);

      let accountId: string | undefined = byPhone?.id;
      if (agentId) {
        const { data: byAgent } = await sb
          .from("accounts").select("id, phone_hash").eq("agent_id", agentId).maybeSingle();
        // Someone else's number already holds this agent id.
        const foreign = !!byAgent && byAgent.phone_hash !== phoneHash;
        if (foreign && (bind1to1 || changePhone)) {
          if (!changePhone)
            return json({ ok: false, code: "already_linked", detail: "agent" }, 409);
          // Prove ownership of the binding being moved. A caller who only knows
          // the agent id gets the same answer as a stranger. This proof is
          // required whether or not the 1:1 rule is on — "change my number"
          // still rewrites an existing account, and that is a takeover if
          // anyone may ask for it.
          if (!(await sessionOwns(String(body.token || ""), String(byAgent!.id)))) {
            logReq(deviceId, phoneHash, "verify", "reauth_required");
            return json({ ok: false, code: "reauth_required" }, 403);
          }
          // Phone change: free any orphan row on the new number, then move this
          // agent's binding to it. Device sessions stay (account id unchanged).
          if (byPhone) await sb.from("accounts").delete().eq("id", byPhone.id);
          await sb.from("accounts").update({ phone_hash: phoneHash }).eq("id", byAgent!.id);
          accountId = byAgent!.id;
        } else if (byAgent && !foreign) {
          accountId = byAgent.id; // re-verifying the same pair
        } else if (byPhone) {
          // Claim the id only when it is free — `foreign` means another row
          // owns it, and accounts.agent_id is UNIQUE.
          if (!byPhone.agent_id && !foreign)
            await sb.from("accounts").update({ agent_id: agentId }).eq("id", byPhone.id);
          accountId = byPhone.id;
        } else {
          // New number. With the rule off it gets its own account even when the
          // agent id is spoken for; it just carries no id of its own.
          const { data: ins } = await sb.from("accounts")
            .insert({ phone_hash: phoneHash, agent_id: foreign ? null : agentId })
            .select("id").single();
          accountId = ins!.id;
        }
      } else if (!accountId) {
        const { data: ins } = await sb.from("accounts")
          .insert({ phone_hash: phoneHash }).select("id").single();
        accountId = ins!.id;
      }

      // --- device session + 2-device enforcement -------------------------
      const token = randomToken();
      const tokenHash = await sha256(token);
      await sb.from("device_sessions").upsert(
        {
          account_id: accountId, device_id: deviceId, token_hash: tokenHash,
          app_version: String(body.appVersion || ""),
          created_at: new Date().toISOString(), last_seen: new Date().toISOString(),
          revoked_at: null, revoked_reason: null,
        },
        { onConflict: "account_id,device_id" }
      );
      // Keep only the newest `maxDevices` live sessions; kick the oldest.
      // Skipped entirely while the cap is off — no session is revoked, so a
      // phone that is already signed in stays signed in no matter how many
      // others verify after it. Sessions still die from logout, an admin
      // disabling the account, and the heartbeat that reads both.
      if (deviceCap) {
        const { data: live } = await sb.from("device_sessions")
          .select("id, device_id, created_at").eq("account_id", accountId).is("revoked_at", null)
          .order("created_at", { ascending: false });
        // Browsers are capped separately (MAX_WEB_SESSIONS) and must never
        // push one of the agent's phones out of its slot.
        const excess = (live || [])
          .filter((r: { device_id: string }) => !isWebDevice(r.device_id))
          .slice(maxDevices);
        if (excess.length)
          await sb.from("device_sessions")
            .update({ revoked_at: new Date().toISOString(), revoked_reason: "device_limit" })
            .in("id", excess.map((r) => r.id));
      }

      // Mark this install as verified + link it to the account, so the admin
      // dashboard can track only properly-verified users (phone_verified was a
      // dead column before this).
      if (deviceId) {
        await sb.from("devices")
          .update({ phone_verified: true, account_id: accountId })
          .eq("id", deviceId);
      }

      logReq(deviceId, phoneHash, "verify", "ok");
      return json({ ok: true, token, accountId });
    }

    return json({ ok: false, error: "unknown action" }, 400);
  } catch (e) {
    return json({ ok: false, error: String(e) }, 500);
  }
});
