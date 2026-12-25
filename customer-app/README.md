# DOP Collect — laptop workspace (web)

The agent's book on a laptop: accounts, today's collection round, the khata,
saved lists and portal schedules. The phone is still the only thing that
talks to the DOP portal. The laptop is a second device on the same book.

## How it fits together

```
 phone (Flutter)                         browser (this app)
 ───────────────                         ──────────────────
 SQLite book                             Book in memory + outbox in localStorage
     │  CloudSync                             │  lib/DataContext.tsx
     ▼                                        ▼
 sync edge function  ◀───────────────  /api/sync   (adds the session token
     │                                              from an httpOnly cookie)
     ▼
 book_* tables + book_push_*/book_pull_* RPCs   ← last-write-wins, cursor,
                                                  tombstones: all in SQL
```

* **Pairing.** On the phone: Settings → Connect Laptop Workspace shows a
  6-digit code, valid 10 minutes, minted only for the phone's own signed-in
  session. The browser posts Agent ID + code to `/api/auth/verify`, which calls
  `otp/verify_web_code` and gets back a device session (`web:<random>`).
* **Session.** The token lives in an httpOnly, SameSite=Strict cookie. It
  expires after 24 hours, enforced by the `sync` function. "Exit" revokes it on
  the server. At most 3 browsers per account; browsers never use up a phone's
  device slot.
* **Sync.** Every read and write goes through the same `sync` function the
  phone uses. Edits apply locally at once, wait in the outbox (which survives
  a reload or going offline), and are pushed on the next round. Rounds run
  after each edit, every 15 s while the tab is visible, and on focus or
  reconnect. If another device's later edit wins, the browser re-pulls the
  whole book. See `lib/sync/book.ts` for the rules.
* **Formats.** Rows are written in the phone's own formats (local timestamps
  with no offset, `items_json` as `{a,n,d,i}`, modes `Cash` / `DOP Cheque` /
  `Non DOP Cheque`), because the phone decodes them.

This server holds **no service-role key** and reads no table directly.

## Run

```bash
cp .env.example .env.local   # fill in URL + anon key
npm install
npm run dev                  # http://localhost:3838
npm test                     # sync engine unit tests
```

The browser extension (`../extension`) expects the app on port 3838.
