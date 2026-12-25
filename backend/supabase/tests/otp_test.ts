// API tests for the `otp` edge function, driving the real handler.
//
// Focus: S1 (account takeover via changePhone) and S5 (4-digit codes). The OTP
// is read back out of the outbound WhatsApp payload, so every verify below uses
// the code a real user would have received.

import { assert, assertEquals, assertNotEquals } from "jsr:@std/assert@1";
import { type Db, newDb } from "./mock_supabase.ts";
import {
  BASE_ENV, begin, fetchCalls, isWhatsAppSend, load, otpFromWhatsApp, otpInPayload, post, sha256Hex,
} from "./harness.ts";

const ENV = {
  ...BASE_ENV,
  WHATSAPP_ACCESS_TOKEN: "token-test",
  WHATSAPP_PHONE_NUMBER_ID: "1234567890",
  WHATSAPP_TEMPLATE_NAME: "otp_template",
  WHATSAPP_TEMPLATE_LANG: "en",
};

const VICTIM_PHONE = "9810000001";
const ATTACKER_PHONE = "9820000002";
const VICTIM_AGENT = "AGENT-VICTIM-01";

const handler = await load("otp");

/** A db where the victim already owns VICTIM_AGENT on their own phone. */
async function seeded(): Promise<{ db: Db; accountId: string; victimToken: string }> {
  const db = newDb();
  const accountId = crypto.randomUUID();
  db.tables.accounts.push({
    id: accountId,
    phone_hash: await sha256Hex("91" + VICTIM_PHONE),
    agent_id: VICTIM_AGENT,
    disabled: false,
  });
  const victimToken = "victim-live-token";
  db.tables.device_sessions.push({
    id: crypto.randomUUID(),
    account_id: accountId,
    device_id: "victim-phone",
    token_hash: await sha256Hex(victimToken),
    revoked_at: null,
    created_at: new Date().toISOString(),
  });
  return { db, accountId, victimToken };
}

/** Send a code to `phone` and return it, as the recipient would read it. */
async function requestCode(phone: string, deviceId: string): Promise<string> {
  const send = await post(handler, { action: "send", phone, deviceId });
  assertEquals(send.json.ok, true, `send failed: ${JSON.stringify(send.json)}`);
  return otpFromWhatsApp();
}

const phoneHashOf = (p: string) => sha256Hex("91" + p);

/**
 * Switch the one-phone-one-agent rule back ON for a test.
 *
 * It ships OFF (app_config.bind_1to1 absent), so every test that asserts a
 * refusal has to ask for it explicitly. Call before `begin`.
 */
const enforce1to1 = (db: Db) =>
  db.tables.app_config.push({ key: "bind_1to1", value: true });

/**
 * Switch the device cap back ON for a test, at `n` phones.
 *
 * It ships OFF (app_config.device_cap absent), so nothing is ever kicked
 * unless a test asks for it. Call before `begin`.
 */
const enforceDeviceCap = (db: Db, n: number) => {
  db.tables.app_config.push({ key: "device_cap", value: true });
  db.tables.app_config.push({ key: "max_devices", value: n });
};

/**
 * Verify `phone` on `deviceId`, taking a fresh code each time.
 *
 * Clears the rate-limit buckets first: the mock's bump_rate counts but never
 * expires, so without this the second send to the same number always trips the
 * resend cooldown. That is a rate limit, not the device cap — a real user just
 * waits 30s — and it must not stand in the way of asserting the cap.
 */
async function verifyOn(
  db: Db, phone: string, deviceId: string, agentId?: string,
) {
  db.counters = {};
  const before = fetchCalls.length;
  const send = await post(handler, { action: "send", phone, deviceId });
  assertEquals(send.json.ok, true, `send failed: ${JSON.stringify(send.json)}`);
  // The LAST code sent, not the first — `otpFromWhatsApp` reads the earliest
  // WhatsApp call, and each send replaces the stored code.
  const call = fetchCalls.slice(before).find(isWhatsAppSend)!;
  const code = otpInPayload(call.body);
  return await post(handler, {
    action: "verify", phone, otp: code, deviceId,
    ...(agentId ? { agentId } : {}),
  });
}

const liveFor = (db: Db, accountId: string) =>
  db.tables.device_sessions.filter((r) =>
    r.account_id === accountId && !r.revoked_at
  );

// ---------------------------------------------------------------------------
// S1 — the takeover
// ---------------------------------------------------------------------------

Deno.test("S1: agent id alone cannot move an account to a new phone", async () => {
  const { db, accountId } = await seeded();
  begin(db, { env: ENV });

  // The attacker OTPs their OWN number, then claims the victim's agent id.
  const code = await requestCode(ATTACKER_PHONE, "attacker-phone");
  const res = await post(handler, {
    action: "verify",
    phone: ATTACKER_PHONE,
    otp: code,
    agentId: VICTIM_AGENT,
    deviceId: "attacker-phone",
    changePhone: true,
  });

  assertEquals(res.status, 403);
  assertEquals(res.json.code, "reauth_required");
  assertEquals(res.json.token, undefined, "no session may be issued");

  // The victim's binding is untouched.
  const acct = db.tables.accounts.find((a) => a.id === accountId)!;
  assertEquals(acct.phone_hash, await phoneHashOf(VICTIM_PHONE));
  assertEquals(acct.agent_id, VICTIM_AGENT);
});

Deno.test("S1: a session for a DIFFERENT account is not proof of ownership", async () => {
  const { db, accountId } = await seeded();
  // The attacker has a perfectly valid session — for their own account.
  const attackerAccount = crypto.randomUUID();
  db.tables.accounts.push({
    id: attackerAccount, phone_hash: await phoneHashOf("9830000003"),
    agent_id: "AGENT-ATTACKER", disabled: false,
  });
  db.tables.device_sessions.push({
    id: crypto.randomUUID(), account_id: attackerAccount, device_id: "attacker-phone",
    token_hash: await sha256Hex("attacker-own-token"), revoked_at: null,
    created_at: new Date().toISOString(),
  });
  begin(db, { env: ENV });

  const code = await requestCode(ATTACKER_PHONE, "attacker-phone");
  const res = await post(handler, {
    action: "verify", phone: ATTACKER_PHONE, otp: code, agentId: VICTIM_AGENT,
    deviceId: "attacker-phone", changePhone: true, token: "attacker-own-token",
  });

  assertEquals(res.status, 403);
  assertEquals(res.json.code, "reauth_required");
  const acct = db.tables.accounts.find((a) => a.id === accountId)!;
  assertEquals(acct.phone_hash, await phoneHashOf(VICTIM_PHONE));
});

Deno.test("S1: a REVOKED session is not proof of ownership", async () => {
  const { db, accountId, victimToken } = await seeded();
  // e.g. this device was kicked by the 2-device limit.
  db.tables.device_sessions[0].revoked_at = new Date().toISOString();
  db.tables.device_sessions[0].revoked_reason = "device_limit";
  begin(db, { env: ENV });

  const code = await requestCode(ATTACKER_PHONE, "old-phone");
  const res = await post(handler, {
    action: "verify", phone: ATTACKER_PHONE, otp: code, agentId: VICTIM_AGENT,
    deviceId: "old-phone", changePhone: true, token: victimToken,
  });

  assertEquals(res.status, 403);
  assertEquals(res.json.code, "reauth_required");
  const acct = db.tables.accounts.find((a) => a.id === accountId)!;
  assertEquals(acct.phone_hash, await phoneHashOf(VICTIM_PHONE));
});

Deno.test("S1: the real owner CAN still change their number", async () => {
  const { db, accountId, victimToken } = await seeded();
  begin(db, { env: ENV });

  const newPhone = "9840000004";
  const code = await requestCode(newPhone, "victim-phone");
  const res = await post(handler, {
    action: "verify", phone: newPhone, otp: code, agentId: VICTIM_AGENT,
    deviceId: "victim-phone", changePhone: true, token: victimToken,
  });

  assertEquals(res.status, 200);
  assertEquals(res.json.ok, true);
  assert(typeof res.json.token === "string" && (res.json.token as string).length > 0);

  // Same account row, now on the new number — the binding MOVED, not forked.
  assertEquals(res.json.accountId, accountId);
  const acct = db.tables.accounts.find((a) => a.id === accountId)!;
  assertEquals(acct.phone_hash, await phoneHashOf(newPhone));
  assertEquals(acct.agent_id, VICTIM_AGENT);
  assertEquals(db.tables.accounts.filter((a) => a.agent_id === VICTIM_AGENT).length, 1);
});

// ---------------------------------------------------------------------------
// Regressions the fix must not have broken
// ---------------------------------------------------------------------------

Deno.test("with the rule on, a taken agent id is refused without changePhone", async () => {
  const { db } = await seeded();
  enforce1to1(db);
  begin(db, { env: ENV });
  const code = await requestCode(ATTACKER_PHONE, "attacker-phone");
  const res = await post(handler, {
    action: "verify", phone: ATTACKER_PHONE, otp: code,
    agentId: VICTIM_AGENT, deviceId: "attacker-phone",
  });
  assertEquals(res.status, 409);
  assertEquals(res.json.code, "already_linked");
  assertEquals(res.json.detail, "agent");
});

// ---------------------------------------------------------------------------
// The 1:1 rule is OFF by default — one mobile is no longer held to one agent id
// ---------------------------------------------------------------------------

Deno.test("rule off: a taken agent id verifies from a second mobile", async () => {
  const { db, accountId } = await seeded();
  begin(db, { env: ENV });
  const code = await requestCode(ATTACKER_PHONE, "second-phone");
  const res = await post(handler, {
    action: "verify", phone: ATTACKER_PHONE, otp: code,
    agentId: VICTIM_AGENT, deviceId: "second-phone",
  });

  assertEquals(res.json.ok, true);
  assert(typeof res.json.token === "string");
  // A separate account on its own number — and the id stays where it was,
  // because accounts.agent_id is UNIQUE and must not be forked onto two rows.
  assertNotEquals(res.json.accountId, accountId);
  assertEquals(db.tables.accounts.filter((a) => a.agent_id === VICTIM_AGENT).length, 1);
  const fresh = db.tables.accounts.find((a) => a.id === res.json.accountId)!;
  assertEquals(fresh.agent_id, null);
  assertEquals(fresh.phone_hash, await phoneHashOf(ATTACKER_PHONE));
});

Deno.test("rule off: a number keeps its own agent id when a new one signs in", async () => {
  const { db, accountId } = await seeded();
  begin(db, { env: ENV });
  const code = await requestCode(VICTIM_PHONE, "victim-phone");
  const res = await post(handler, {
    action: "verify", phone: VICTIM_PHONE, otp: code,
    agentId: "AGENT-SOMEONE-ELSE", deviceId: "victim-phone",
  });

  assertEquals(res.json.ok, true);
  assertEquals(res.json.accountId, accountId, "same number, same account");
  assertEquals(db.tables.accounts.find((a) => a.id === accountId)!.agent_id, VICTIM_AGENT);
});

Deno.test("rule off: changePhone STILL needs the owner's live session", async () => {
  // Dropping the 1:1 rule must not open the takeover S1 closed.
  const { db, accountId } = await seeded();
  begin(db, { env: ENV });
  const code = await requestCode(ATTACKER_PHONE, "attacker-phone");
  const res = await post(handler, {
    action: "verify", phone: ATTACKER_PHONE, otp: code, agentId: VICTIM_AGENT,
    deviceId: "attacker-phone", changePhone: true,
  });

  assertEquals(res.status, 403);
  assertEquals(res.json.code, "reauth_required");
  assertEquals(db.tables.accounts.find((a) => a.id === accountId)!.phone_hash,
    await phoneHashOf(VICTIM_PHONE));
});

Deno.test("rule off: bind_agent answers ok and writes nothing on a clash", async () => {
  const { db, victimToken, accountId } = await seeded();
  begin(db);
  const r = await post(handler, {
    action: "bind_agent", token: victimToken, agentId: "AGENT-OTHER",
  });
  assertEquals(r.json.ok, true);
  assertEquals(r.json.code, "not_enforced");
  assertEquals(db.tables.accounts.find((a) => a.id === accountId)!.agent_id, VICTIM_AGENT);
});

// ---------------------------------------------------------------------------
// The device cap is OFF by default — an account may hold any number of phones
// ---------------------------------------------------------------------------

Deno.test("cap off: a fourth phone signs in and kicks nobody", async () => {
  const db = newDb();
  begin(db, { env: ENV });
  const phone = "9860000006";
  let accountId = "";
  for (const d of ["d1", "d2", "d3", "d4"]) {
    const res = await verifyOn(db, phone, d, "AGENT-MANY");
    assertEquals(res.json.ok, true, `device ${d} was refused`);
    accountId = String(res.json.accountId);
  }
  assertEquals(liveFor(db, accountId).length, 4);
  assertEquals(db.tables.device_sessions.filter((r) => r.revoked_at).length, 0);
});

Deno.test("cap on: the oldest session is still kicked past the limit", async () => {
  const db = newDb();
  enforceDeviceCap(db, 2);
  begin(db, { env: ENV });
  const phone = "9870000007";
  let accountId = "";
  // Backdate each session as it is made, so "oldest" is decided by the test and
  // not by whether two verifies landed in the same millisecond.
  const ages: Record<string, number> = { d1: 3000, d2: 2000, d3: 1000 };
  for (const d of ["d1", "d2", "d3"]) {
    accountId = String((await verifyOn(db, phone, d, "AGENT-CAPPED")).json.accountId);
    const row = db.tables.device_sessions.find((r) => r.device_id === d)!;
    row.created_at = new Date(Date.now() - ages[d]).toISOString();
  }
  const live = liveFor(db, accountId);
  assertEquals(live.length, 2);
  assertEquals(live.some((r) => r.device_id === "d1"), false, "oldest survived");
  const kicked = db.tables.device_sessions.find((r) => r.device_id === "d1")!;
  assertEquals(kicked.revoked_reason, "device_limit");
});

Deno.test("cap off even when max_devices is set — the number alone does nothing", async () => {
  // The live row still says 2. Only app_config.device_cap turns it into a cap.
  const db = newDb();
  db.tables.app_config.push({ key: "max_devices", value: 2 });
  begin(db, { env: ENV });
  const phone = "9871000007";
  let accountId = "";
  for (const d of ["d1", "d2", "d3"]) {
    accountId = String((await verifyOn(db, phone, d, "AGENT-UNCAPPED")).json.accountId);
  }
  assertEquals(liveFor(db, accountId).length, 3);
});

Deno.test("a first-time agent verifies and gets a session", async () => {
  const db = newDb();
  begin(db, { env: ENV });
  const code = await requestCode("9850000005", "fresh-phone");
  const res = await post(handler, {
    action: "verify", phone: "9850000005", otp: code,
    agentId: "AGENT-NEW-01", deviceId: "fresh-phone",
  });
  assertEquals(res.json.ok, true);
  assertEquals(db.tables.accounts.length, 1);
  assertEquals(db.tables.accounts[0].agent_id, "AGENT-NEW-01");
  assertEquals(db.tables.device_sessions.length, 1);
});

Deno.test("a wrong code is refused and burns an attempt", async () => {
  const db = newDb();
  begin(db, { env: ENV });
  const real = await requestCode("9860000006", "d1");
  const wrong = real === "1111" ? "2222" : "1111";
  const res = await post(handler, {
    action: "verify", phone: "9860000006", otp: wrong, agentId: "A1", deviceId: "d1",
  });
  assertEquals(res.status, 401);
  assertEquals(res.json.code, "invalid_otp");
  assertEquals(db.tables.otp_codes[0].attempts, 1);
});

Deno.test("a used code cannot be replayed", async () => {
  const db = newDb();
  begin(db, { env: ENV });
  const code = await requestCode("9870000007", "d1");
  const first = await post(handler, {
    action: "verify", phone: "9870000007", otp: code, agentId: "A2", deviceId: "d1",
  });
  assertEquals(first.json.ok, true);
  const replay = await post(handler, {
    action: "verify", phone: "9870000007", otp: code, agentId: "A2", deviceId: "d2",
  });
  assertEquals(replay.status, 401);
  assertEquals(replay.json.code, "expired");
});

// ---------------------------------------------------------------------------
// S5 — 4 digits, and no longer steerable from app_config
// ---------------------------------------------------------------------------

Deno.test("S5: the delivered code is 4 digits", async () => {
  const db = newDb();
  begin(db, { env: ENV });
  const code = await requestCode("9880000008", "d1");
  assertEquals(code.length, 4);
  assert(/^\d{4}$/.test(code), `not 4 digits: ${code}`);
});

Deno.test("S5: app_config cannot lengthen the code and lock users out", async () => {
  const db = newDb();
  // The footgun: an admin sets digits=6 with no app release.
  db.tables.app_config.push({ key: "otp_limits", value: { digits: 6 } });
  begin(db, { env: ENV });
  const code = await requestCode("9890000009", "d1");
  assertEquals(code.length, 4, "config must not change the code length");

  // And the 4-digit code the app can actually type still verifies.
  const res = await post(handler, {
    action: "verify", phone: "9890000009", otp: code, agentId: "A3", deviceId: "d1",
  });
  assertEquals(res.json.ok, true);
});

Deno.test("codes differ between sends (not a fixed or predictable value)", async () => {
  const seen = new Set<string>();
  for (let i = 0; i < 12; i++) {
    const db = newDb();
    begin(db, { env: ENV });
    seen.add(await requestCode("98100000" + (10 + i), "d" + i));
  }
  assertNotEquals(seen.size, 1, "every code was identical");
  assert(seen.size >= 6, `only ${seen.size} distinct codes in 12 sends`);
});

// ---------------------------------------------------------------------------
// bind_agent — filling in the agent id the "Log in" tab could not supply
// ---------------------------------------------------------------------------

/** An account verified by phone only, as the "Log in" tab leaves it. */
async function unbound(phone: string): Promise<{ db: Db; accountId: string; token: string }> {
  const db = newDb();
  const accountId = crypto.randomUUID();
  db.tables.accounts.push({
    id: accountId,
    phone_hash: await sha256Hex("91" + phone),
    agent_id: null,
    disabled: false,
  });
  const token = "unbound-live-token";
  db.tables.device_sessions.push({
    id: crypto.randomUUID(),
    account_id: accountId,
    device_id: "new-phone",
    token_hash: await sha256Hex(token),
    revoked_at: null,
    created_at: new Date().toISOString(),
  });
  return { db, accountId, token };
}

Deno.test("bind_agent fills a null agent id for the session's own account", async () => {
  const { db, accountId, token } = await unbound("9830000003");
  begin(db);
  const r = await post(handler, { action: "bind_agent", token, agentId: "AGENT-NEW-01" });
  assertEquals(r.json.ok, true);
  assertEquals(r.json.code, "bound");
  assertEquals(db.tables.accounts.find((a) => a.id === accountId)!.agent_id, "AGENT-NEW-01");
});

Deno.test("bind_agent is idempotent for the same id", async () => {
  const { db, token } = await unbound("9830000004");
  begin(db);
  await post(handler, { action: "bind_agent", token, agentId: "AGENT-NEW-02" });
  const again = await post(handler, { action: "bind_agent", token, agentId: "AGENT-NEW-02" });
  assertEquals(again.json.ok, true);
  assertEquals(again.json.code, "already_bound");
});

Deno.test("bind_agent never rewrites an agent id already on the account", async () => {
  const { db, victimToken, accountId } = await seeded();
  enforce1to1(db);
  begin(db);
  const r = await post(handler, { action: "bind_agent", token: victimToken, agentId: "AGENT-OTHER" });
  assertEquals(r.json.ok, false);
  assertEquals(r.json.code, "agent_mismatch");
  assertEquals(db.tables.accounts.find((a) => a.id === accountId)!.agent_id, VICTIM_AGENT);
});

Deno.test("bind_agent refuses an agent id another account already owns", async () => {
  // The victim owns VICTIM_AGENT; a second, unbound account tries to claim it.
  const { db } = await seeded();
  const otherId = crypto.randomUUID();
  db.tables.accounts.push({
    id: otherId,
    phone_hash: await sha256Hex("91" + ATTACKER_PHONE),
    agent_id: null,
    disabled: false,
  });
  const otherToken = "other-live-token";
  db.tables.device_sessions.push({
    id: crypto.randomUUID(),
    account_id: otherId,
    device_id: "other-phone",
    token_hash: await sha256Hex(otherToken),
    revoked_at: null,
    created_at: new Date().toISOString(),
  });
  enforce1to1(db);
  begin(db);
  const r = await post(handler, { action: "bind_agent", token: otherToken, agentId: VICTIM_AGENT });
  assertEquals(r.json.ok, false);
  assertEquals(r.json.code, "already_linked");
  assertEquals(r.json.detail, "agent");
  assertEquals(db.tables.accounts.find((a) => a.id === otherId)!.agent_id, null);
});

Deno.test("bind_agent needs a live session — a bare agent id is not proof", async () => {
  const { db } = await unbound("9830000005");
  begin(db);
  const r = await post(handler, { action: "bind_agent", token: "", agentId: "AGENT-NEW-03" });
  assertEquals(r.json.ok, false);
  assertEquals(r.json.code, "no_session");
  assertEquals(db.tables.accounts[0].agent_id, null);
});

Deno.test("bind_agent rejects a REVOKED session", async () => {
  const { db, token } = await unbound("9830000006");
  db.tables.device_sessions[0].revoked_at = new Date().toISOString();
  begin(db);
  const r = await post(handler, { action: "bind_agent", token, agentId: "AGENT-NEW-04" });
  assertEquals(r.json.ok, false);
  assertEquals(r.json.code, "no_session");
  assertEquals(db.tables.accounts[0].agent_id, null);
});

Deno.test("bind_agent needs an agent id", async () => {
  const { db, token } = await unbound("9830000007");
  begin(db);
  const r = await post(handler, { action: "bind_agent", token, agentId: "   " });
  assertEquals(r.json.ok, false);
  assertEquals(r.json.code, "bad_agent");
});

// ---------------------------------------------------------------------------
// admin_send / admin_verify — the dashboard's WhatsApp second factor
//
// These must never leave a trace in the AGENT tables. The admin is not an
// agent: an accounts row would put them in the dashboard's own agent list, and
// a device_sessions row would eat a slot in someone's max_devices count.
// ---------------------------------------------------------------------------

const ADMIN_PHONE = "9990001111";
const ADMIN_SECRET = "admin-shared-secret";
const ADMIN_ENV = {
  ...ENV,
  ADMIN_OTP_SECRET: ADMIN_SECRET,
  ADMIN_PHONE,
};
const withSecret = { "x-admin-secret": ADMIN_SECRET };

/** admin_* namespaces its code row so it can't collide with an agent's. */
const adminHashOf = (p: string) => sha256Hex("admin:91" + p);

function adminDb(): Db {
  Deno.env.delete("ADMIN_OTP_SECRET");
  Deno.env.delete("ADMIN_PHONE");
  return newDb();
}

Deno.test("admin_send needs the shared secret", async () => {
  const db = adminDb();
  begin(db, { env: ADMIN_ENV });
  const r = await post(handler, { action: "admin_send", phone: ADMIN_PHONE });
  assertEquals(r.json.ok, false);
  assertEquals(r.json.code, "forbidden");
  assertEquals(fetchCalls.length, 0, "no WhatsApp message may be sent");
});

Deno.test("admin_send rejects a wrong secret", async () => {
  const db = adminDb();
  begin(db, { env: ADMIN_ENV });
  const r = await post(handler, { action: "admin_send", phone: ADMIN_PHONE },
    { "x-admin-secret": "not-it" });
  assertEquals(r.json.code, "forbidden");
  assertEquals(fetchCalls.length, 0);
});

Deno.test("admin actions are unavailable when no secret is configured", async () => {
  // Fails closed. Otherwise the action name alone would be the only thing
  // between a stranger and a WhatsApp sender on your WhatsApp bill.
  const db = adminDb();
  begin(db, { env: ENV });
  const r = await post(handler, { action: "admin_send", phone: ADMIN_PHONE },
    { "x-admin-secret": "" });
  assertEquals(r.json.code, "forbidden");
  assertEquals(fetchCalls.length, 0);
});

Deno.test("admin_send refuses any number but the pinned one", async () => {
  const db = adminDb();
  begin(db, { env: ADMIN_ENV });
  const r = await post(handler,
    { action: "admin_send", phone: "9998887777" }, withSecret);
  assertEquals(r.json.ok, false);
  assertEquals(r.json.code, "not_admin_phone");
  assertEquals(fetchCalls.length, 0, "someone else's phone, and your bill");
});

Deno.test("the admin gets a code and can verify it, touching no agent tables", async () => {
  const db = adminDb();
  begin(db, { env: ADMIN_ENV });

  const send = await post(handler,
    { action: "admin_send", phone: ADMIN_PHONE }, withSecret);
  assertEquals(send.json.ok, true);

  // Stored under the namespaced hash, never the plain phone hash.
  assertEquals(db.tables.otp_codes.length, 1);
  assertEquals(db.tables.otp_codes[0].phone_hash, await adminHashOf(ADMIN_PHONE));

  const code = otpFromWhatsApp();
  const ver = await post(handler,
    { action: "admin_verify", phone: ADMIN_PHONE, otp: code }, withSecret);
  assertEquals(ver.json.ok, true);

  assertEquals(db.tables.otp_codes.length, 0, "code consumed, no replay");
  assertEquals(db.tables.accounts.length, 0, "the admin is not an agent");
  assertEquals(db.tables.device_sessions.length, 0, "and takes no device slot");
});

Deno.test("admin_verify refuses a wrong code and burns an attempt", async () => {
  const db = adminDb();
  begin(db, { env: ADMIN_ENV });
  await post(handler, { action: "admin_send", phone: ADMIN_PHONE }, withSecret);
  const real = otpFromWhatsApp();
  const wrong = real === "1234" ? "5678" : "1234";

  const r = await post(handler,
    { action: "admin_verify", phone: ADMIN_PHONE, otp: wrong }, withSecret);
  assertEquals(r.json.code, "invalid_otp");
  assertEquals(db.tables.otp_codes[0].attempts, 1);
});

Deno.test("an admin code cannot be replayed", async () => {
  const db = adminDb();
  begin(db, { env: ADMIN_ENV });
  await post(handler, { action: "admin_send", phone: ADMIN_PHONE }, withSecret);
  const code = otpFromWhatsApp();
  await post(handler, { action: "admin_verify", phone: ADMIN_PHONE, otp: code }, withSecret);

  const again = await post(handler,
    { action: "admin_verify", phone: ADMIN_PHONE, otp: code }, withSecret);
  assertEquals(again.json.ok, false);
  assertEquals(again.json.code, "expired");
});

Deno.test("admin_verify still needs the secret", async () => {
  const db = adminDb();
  begin(db, { env: ADMIN_ENV });
  await post(handler, { action: "admin_send", phone: ADMIN_PHONE }, withSecret);
  const code = otpFromWhatsApp();

  const r = await post(handler, { action: "admin_verify", phone: ADMIN_PHONE, otp: code });
  assertEquals(r.json.code, "forbidden");
  assertEquals(db.tables.otp_codes.length, 1, "the code survives — it was never checked");
});

Deno.test("an admin code and an agent code for the SAME number coexist", async () => {
  // otp_codes is keyed by phone_hash. If the admin's mobile is also an agent's,
  // an un-namespaced admin code would silently replace the agent's pending one.
  const db = adminDb();
  begin(db, { env: ADMIN_ENV });

  const agentCode = await requestCode(ADMIN_PHONE, "some-phone");
  await post(handler, { action: "admin_send", phone: ADMIN_PHONE }, withSecret);

  assertEquals(db.tables.otp_codes.length, 2, "two independent pending codes");
  const hashes = db.tables.otp_codes.map((c) => c.phone_hash).sort();
  const expected = [await phoneHashOf(ADMIN_PHONE), await adminHashOf(ADMIN_PHONE)].sort();
  assertEquals(hashes, expected);

  // And the agent's code still works after the admin's was issued.
  const agentVerify = await post(handler, {
    action: "verify", phone: ADMIN_PHONE, otp: agentCode, agentId: "AGENT-COEXIST",
  });
  assertEquals(agentVerify.json.ok, true);
});

// ---------------------------------------------------------------------------
// Delivery through Meta's WhatsApp Cloud API
// ---------------------------------------------------------------------------

Deno.test("send posts an AUTHENTICATION template to Meta with the code in body and button", async () => {
  const db = newDb();
  begin(db, { env: ENV });
  const r = await post(handler, { action: "send", phone: VICTIM_PHONE, deviceId: "d1" });
  assertEquals(r.json.ok, true);

  const sends = fetchCalls.filter(isWhatsAppSend);
  assertEquals(sends.length, 1);
  assertEquals(sends[0].url, "https://graph.facebook.com/v27.0/1234567890/messages");
  // deno-lint-ignore no-explicit-any
  const b = sends[0].body as any;
  assertEquals(b.messaging_product, "whatsapp");
  assertEquals(b.to, "91" + VICTIM_PHONE);
  assertEquals(b.template.name, "otp_template");
  assertEquals(b.template.language.code, "en");
  const [body, button] = b.template.components;
  assertEquals(body.parameters[0].text, button.parameters[0].text);
  assertEquals([button.type, button.sub_type, button.index], ["button", "url", "0"]);
  assertEquals(String(body.parameters[0].text).length, 4);

  // Meta's message id is what gets logged against the request.
  const log = db.tables.otp_requests.find((x) => x.action === "send");
  assertEquals([log?.status, log?.req_id], ["ok", "wamid.test"]);
});

Deno.test("a Meta error is provider_down, logged, and its text never reaches the client", async () => {
  const db = newDb();
  begin(db, {
    env: ENV,
    reply: () => ({
      status: 400,
      json: { error: { code: 132001, message: "Template name does not exist in the translation" } },
    }),
  });
  const r = await post(handler, { action: "send", phone: VICTIM_PHONE, deviceId: "d1" });
  assertEquals([r.status, r.json.ok, r.json.code], [502, false, "provider_down"]);
  assertEquals("message" in r.json, false);
  const log = db.tables.otp_requests.find((x) => x.action === "send");
  assertEquals(log?.status, "provider_error");
});

Deno.test("a 200 from Meta without a message id is not treated as sent", async () => {
  const db = newDb();
  begin(db, { env: ENV, reply: () => ({ status: 200, json: {} }) });
  const r = await post(handler, { action: "send", phone: VICTIM_PHONE, deviceId: "d1" });
  assertEquals(r.json.code, "provider_down");
});

Deno.test("send is not_configured, and calls nobody, without the WhatsApp secrets", async () => {
  const saved = Deno.env.get("WHATSAPP_ACCESS_TOKEN");
  Deno.env.delete("WHATSAPP_ACCESS_TOKEN");
  try {
    const db = newDb();
    begin(db, { env: BASE_ENV });
    const r = await post(handler, { action: "send", phone: VICTIM_PHONE, deviceId: "d1" });
    assertEquals([r.status, r.json.code], [503, "not_configured"]);
    assertEquals(fetchCalls.length, 0);
  } finally {
    if (saved) Deno.env.set("WHATSAPP_ACCESS_TOKEN", saved);
  }
});

Deno.test("config flags from the single batched read still apply (integrity gate)", async () => {
  const db = newDb();
  db.tables.app_config.push({ key: "require_integrity", value: true });
  begin(db, { env: ENV });
  const r = await post(handler, { action: "send", phone: VICTIM_PHONE, deviceId: "d1" });
  assertEquals([r.status, r.json.code], [403, "integrity_required"]);
  assertEquals(fetchCalls.length, 0);
});
