// Run: node --test lib/sync/book.test.ts   (Node 22.6+ strips the types)
import { test } from "node:test";
import assert from "node:assert/strict";
import { Book, emptyOutbox, encodeLotItems, localIso, normalizeMode } from "./book.ts";

const col = (uid: string, stamp: string, extra: Record<string, unknown> = {}) => ({
  uid, account_number: "020000001", amount: 500, installments: 1,
  collected_at: "2026-12-25T10:00:00.000", cycle_ym: "2026-12", note: null,
  deleted: false, client_updated_at: stamp, ...extra,
});

test("a local write is visible at once and queued", () => {
  const b = new Book();
  b.write("collections", col("u1", "2026-12-25T10:00:00.000Z"));
  assert.equal(b.collections().length, 1);
  assert.equal(b.pendingCount(), 1);
});

test("a pulled row does not overwrite a newer unsent edit", () => {
  const b = new Book();
  b.write("collections", col("u1", "2026-12-25T10:00:05.000Z", { deleted: true }));
  b.apply("collections", [col("u1", "2026-12-25T10:00:00.000Z")]);
  assert.equal(b.collections().length, 0, "the local undo must win");
});

test("a newer pulled row replaces ours", () => {
  const b = new Book();
  b.write("collections", col("u1", "2026-12-25T10:00:00.000Z"));
  b.apply("collections", [col("u1", "2026-12-25T11:00:00.000Z", { amount: 900 })]);
  assert.equal(b.collections()[0].amount, 900);
});

test("tombstones hide rows", () => {
  const b = new Book();
  b.apply("collections", [col("u1", "2026-12-25T10:00:00.000Z")]);
  b.apply("collections", [col("u1", "2026-12-25T10:01:00.000Z", { deleted: true })]);
  assert.equal(b.collections().length, 0);
});

test("ack drops what was sent, keeps what changed in flight", () => {
  const b = new Book();
  b.write("collections", col("u1", "2026-12-25T10:00:00.000Z"));
  b.write("collections", col("u2", "2026-12-25T10:00:00.000Z"));
  const sent = b.takePush();
  b.write("collections", col("u2", "2026-12-25T10:00:09.000Z", { amount: 700 })); // during the round trip
  const lost = b.ackPush(sent, { collections: 2 });
  assert.equal(lost, false);
  assert.deepEqual(Object.keys(b.outbox.collections), ["u2"]);
});

test("a push the server partly refused is reported as lost", () => {
  const b = new Book();
  b.write("collections", col("u1", "2026-12-25T10:00:00.000Z"));
  assert.equal(b.ackPush(b.takePush(), { collections: 0 }), true);
});

test("replaceWith rebuilds from the server and keeps unsent edits", () => {
  const b = new Book();
  b.apply("collections", [col("stale", "2026-12-25T09:00:00.000Z")]);
  b.write("collections", col("mine", "2026-12-25T10:00:00.000Z"));
  const fresh = new Book(emptyOutbox());
  fresh.apply("collections", [col("theirs", "2026-12-25T10:00:00.000Z")]);
  b.replaceWith(fresh);
  assert.deepEqual(b.collections().map((c) => c.uid).sort(), ["mine", "theirs"]);
});

test("the outbox survives a reload", () => {
  const b = new Book();
  b.write("collections", col("u1", "2026-12-25T10:00:00.000Z"));
  const again = new Book(JSON.parse(JSON.stringify(b.outbox)));
  assert.equal(again.collections().length, 1);
  assert.equal(again.pendingCount(), 1);
});

test("push rows carry exactly the RPC's columns", () => {
  const b = new Book();
  b.write("collections", { ...col("u1", "2026-12-25T10:00:00.000Z"), account_id: "x", updated_at: "y" } as any);
  const row = b.takePush().collections[0];
  assert.equal("account_id" in row, false);
  assert.equal("updated_at" in row, false);
  assert.equal(row.amount, 500);
});

test("timestamps are local wall-clock with no offset, like Dart", () => {
  const s = localIso(new Date(2026, 11, 25, 9, 5, 7, 42));
  assert.equal(s, "2026-12-25T09:05:07.042");
});

test("lot items use the phone's encoding and types", () => {
  const enc = encodeLotItems([
    { account_number: "020000001", customer_name: undefined, denomination: 500, installments: 2 },
  ]);
  assert.deepEqual(JSON.parse(enc.json), [{ a: "020000001", n: "", d: 500, i: 2 }]);
  assert.equal(enc.total, 1000);
  assert.equal(enc.count, 1);
});

test("modes are spelled as the phone spells them", () => {
  assert.equal(normalizeMode("Cheque"), "DOP Cheque");
  assert.equal(normalizeMode("non dop cheque"), "Non DOP Cheque");
  assert.equal(normalizeMode(undefined), "Cash");
});
