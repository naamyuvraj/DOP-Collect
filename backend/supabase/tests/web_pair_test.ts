// Laptop pairing (otp: generate_web_code / get_pending_web_code /
// dismiss_web_pairing / verify_web_code) and the browser-session rules in sync.
//
// The hole these pin shut: the phone-side actions used to take the agent id
// from the request body, so anyone who knew an agent id (it is printed on
// receipts) could read the live pairing code and pair a browser to that
// agent's book.

import { assert, assertEquals, assertNotEquals } from "jsr:@std/assert@1";
import { type Db, newDb } from "./mock_supabase.ts";
import { BASE_ENV, begin, load, post, sha256Hex } from "./harness.ts";

const otp = await load("otp");
const sync = await load("sync");

const AGENT = "DOP.MI0000000000001";
const PHONE_TOKEN = "phone-live-token";

async function seeded(opts: { agentId?: string | null; disabled?: boolean } = {}) {
  const db = newDb();
  const accountId = crypto.randomUUID();
  db.tables.accounts.push({
    id: accountId,
    phone_hash: "h",
    agent_id: opts.agentId === undefined ? AGENT : opts.agentId,
    disabled: opts.disabled ?? false,
  });
  db.tables.device_sessions.push({
    id: crypto.randomUUID(),
    account_id: accountId,
    device_id: "phone-1",
    token_hash: await sha256Hex(PHONE_TOKEN),
    revoked_at: null,
    created_at: new Date(Date.now() - 1000).toISOString(),
  });
  begin(db, { env: BASE_ENV });
  return { db, accountId };
}

async function phoneCode(): Promise<string> {
  const r = await post(otp, { action: "generate_web_code", token: PHONE_TOKEN });
  assertEquals(r.json.ok, true, JSON.stringify(r.json));
  return String(r.json.code);
}

const webSessions = (db: Db) =>
  db.tables.device_sessions.filter((s) => String(s.device_id).startsWith("web"));

// ---------------------------------------------------------------------------
// The phone side needs the phone's session
// ---------------------------------------------------------------------------

Deno.test("an agent id alone cannot read the pending code", async () => {
  await seeded();
  await phoneCode();
  const r = await post(otp, { action: "get_pending_web_code", agentId: AGENT });
  assertEquals(r.status, 403);
  assertEquals(r.json.code, "no_session");
  assertEquals(r.json.code === undefined || !/^\d{6}$/.test(String(r.json.code)), true);
});

Deno.test("even the phone's status check never returns the code", async () => {
  await seeded();
  const code = await phoneCode();
  const r = await post(otp, { action: "get_pending_web_code", token: PHONE_TOKEN });
  assertEquals(r.json.ok, true);
  assertEquals(r.json.status, "pending");
  assert(!JSON.stringify(r.json).includes(code));
});

Deno.test("the code is not stored in plaintext anywhere", async () => {
  const { db } = await seeded();
  const code = await phoneCode();
  assert(!JSON.stringify(db.tables).includes(`"${code}"`));
});

Deno.test("generate_web_code without a session is refused", async () => {
  await seeded();
  const r = await post(otp, { action: "generate_web_code", agentId: AGENT });
  assertEquals(r.status, 403);
});

Deno.test("a browser session cannot mint a code for another browser", async () => {
  const { db } = await seeded();
  const code = await phoneCode();
  const v = await post(otp, { action: "verify_web_code", agentId: AGENT, code });
  const webToken = String(v.json.token);
  const r = await post(otp, { action: "generate_web_code", token: webToken });
  assertEquals(r.status, 403);
  assertEquals(r.json.code, "phone_only");
  assertEquals(db.tables.otp_codes.length, 0);
});

Deno.test("a phone with no agent id bound gets no_agent", async () => {
  await seeded({ agentId: null });
  const r = await post(otp, { action: "generate_web_code", token: PHONE_TOKEN });
  assertEquals(r.json.code, "no_agent");
});

Deno.test("the browser can no longer start pairing on its own", async () => {
  const { db } = await seeded();
  const r = await post(otp, { action: "request_web_pairing", agentId: AGENT });
  assertNotEquals(r.json.ok, true);
  assertEquals(db.tables.otp_codes.length, 0);
});

// ---------------------------------------------------------------------------
// verify_web_code
// ---------------------------------------------------------------------------

Deno.test("pairing creates a per-browser session and leaves the phone signed in", async () => {
  const { db } = await seeded();
  const code = await phoneCode();
  const r = await post(otp, { action: "verify_web_code", agentId: AGENT.toLowerCase(), code });
  assertEquals(r.json.ok, true, JSON.stringify(r.json));
  assert(typeof r.json.token === "string" && (r.json.token as string).length >= 64);

  const web = webSessions(db);
  assertEquals(web.length, 1);
  assert(/^web:[0-9a-f]{16}$/.test(String(web[0].device_id)));
  assertEquals(web[0].token_hash, await sha256Hex(String(r.json.token)));
  assertEquals(db.tables.device_sessions.find((s) => s.device_id === "phone-1")!.revoked_at, null);

  const status = await post(otp, { action: "get_pending_web_code", token: PHONE_TOKEN });
  assertEquals(status.json.status, "paired");
});

Deno.test("a code works once", async () => {
  await seeded();
  const code = await phoneCode();
  assertEquals((await post(otp, { action: "verify_web_code", agentId: AGENT, code })).json.ok, true);
  const again = await post(otp, { action: "verify_web_code", agentId: AGENT, code });
  assertEquals(again.json.ok, false);
});

Deno.test("five wrong codes burn it, and the right one then fails too", async () => {
  await seeded();
  const code = await phoneCode();
  const wrong = code === "000000" ? "111111" : "000000";
  for (let i = 0; i < 5; i++) {
    assertEquals((await post(otp, { action: "verify_web_code", agentId: AGENT, code: wrong })).json.code, "invalid");
  }
  const r = await post(otp, { action: "verify_web_code", agentId: AGENT, code });
  assertEquals(r.json.ok, false);
});

Deno.test("an expired code is refused", async () => {
  const { db } = await seeded();
  const code = await phoneCode();
  db.tables.otp_codes[0].expires_at = new Date(Date.now() - 1000).toISOString();
  const r = await post(otp, { action: "verify_web_code", agentId: AGENT, code });
  assertEquals(r.json.code, "expired");
});

Deno.test("a code lasts ten minutes, not a day", async () => {
  const { db } = await seeded();
  await phoneCode();
  const ttl = Date.parse(String(db.tables.otp_codes[0].expires_at)) - Date.now();
  assert(ttl > 9 * 60_000 && ttl <= 10 * 60_000, `ttl ${ttl}`);
});

Deno.test("dismissing the sheet kills the code", async () => {
  await seeded();
  const code = await phoneCode();
  await post(otp, { action: "dismiss_web_pairing", token: PHONE_TOKEN });
  const r = await post(otp, { action: "verify_web_code", agentId: AGENT, code });
  assertEquals(r.json.ok, false);
});

Deno.test("verify is rate limited per agent", async () => {
  await seeded();
  await phoneCode();
  let last = 0;
  for (let i = 0; i < 25; i++) {
    last = (await post(otp, { action: "verify_web_code", agentId: AGENT, code: "123456" },
      { "x-forwarded-for": `10.0.0.${i}` })).status;
  }
  assertEquals(last, 429);
});

Deno.test("only the newest three browsers stay signed in; phones are never kicked", async () => {
  const { db } = await seeded();
  db.tables.app_config.push({ key: "device_cap", value: true });
  db.tables.app_config.push({ key: "max_devices", value: 1 });
  for (let i = 0; i < 4; i++) {
    const code = await phoneCode();
    const r = await post(otp, { action: "verify_web_code", agentId: AGENT, code });
    assertEquals(r.json.ok, true);
    await new Promise((res) => setTimeout(res, 2)); // distinct created_at
  }
  const live = webSessions(db).filter((s) => !s.revoked_at);
  assertEquals(live.length, 3);
  assertEquals(webSessions(db).filter((s) => s.revoked_reason === "web_limit").length, 1);
  assertEquals(db.tables.device_sessions.find((s) => s.device_id === "phone-1")!.revoked_at, null);
});

// ---------------------------------------------------------------------------
// sync: browser session expiry and echo
// ---------------------------------------------------------------------------

async function syncSeeded(webCreatedAt: string) {
  const db = newDb();
  const accountId = crypto.randomUUID();
  db.tables.accounts.push({ id: accountId, agent_id: AGENT, disabled: false });
  db.tables.device_sessions.push({
    id: crypto.randomUUID(),
    account_id: accountId,
    device_id: "web:abcdef0123456789",
    token_hash: await sha256Hex("web-token"),
    revoked_at: null,
    created_at: webCreatedAt,
  });
  const calls: { name: string; args: Record<string, unknown> }[] = [];
  db.rpcHandlers = {};
  for (const t of ["accounts", "collections", "lots"]) {
    db.rpcHandlers[`book_push_${t}`] = (a) => (calls.push({ name: `push_${t}`, args: a }), 0);
    db.rpcHandlers[`book_pull_${t}`] = (a) => (calls.push({ name: `pull_${t}`, args: a }), []);
  }
  begin(db, { env: BASE_ENV });
  return { db, calls };
}

Deno.test("sync refuses and revokes a browser session older than 24 hours", async () => {
  const { db } = await syncSeeded(new Date(Date.now() - 25 * 3600_000).toISOString());
  const r = await post(sync, { token: "web-token" });
  assertEquals(r.status, 403);
  assertEquals(r.json.reason, "expired");
  assertEquals(db.tables.device_sessions[0].revoked_reason, "expired");
});

Deno.test("a fresh browser session syncs", async () => {
  await syncSeeded(new Date().toISOString());
  const r = await post(sync, { token: "web-token" });
  assertEquals(r.json.ok, true);
});

Deno.test("echo:true turns the echo guard off; default keeps it", async () => {
  const { calls } = await syncSeeded(new Date().toISOString());
  await post(sync, { token: "web-token", echo: true });
  assertEquals(calls.find((c) => c.name === "pull_collections")!.args.p_device, null);
  calls.length = 0;
  await post(sync, { token: "web-token" });
  assertEquals(calls.find((c) => c.name === "pull_collections")!.args.p_device, "web:abcdef0123456789");
});
