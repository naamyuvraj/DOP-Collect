# DOP Collect — Dashboard Data Runbook

How to make the admin dashboard show **complete, correct** user data. Do the
steps in order — later steps depend on earlier ones.

Supabase project ref: `ojorpmtptryldizogtkz` · App version: `0.9.53+27`

> **Where to run these.** The repo is split by component. Every `flutter`
> and `shorebird` command below runs from **`app/`** — that is where
> `pubspec.yaml`, `shorebird.yaml` and the git-ignored `env.json` live, and
> `--dart-define-from-file=env.json` resolves against that directory.
> Supabase CLI commands run from **`backend/`**. SQL lives in
> `backend/schema/`. The admin dashboard is **`admin/`** (was `dashboard/`).

---

## Why a field is blank — the data map

Each column on the **Users** tab comes from a different place, so it needs a
different thing to be live:

| Field | Source | Needs |
|---|---|---|
| Version, Last seen, Status | `identify()` → `devices` | already working |
| **Verified** | live `device_sessions` row | already working (dashboard reads the session) |
| Region (SOL) / Agent ID | `agent_id` → `devices.sol_id` | already working |
| **Agent name** | `devices.agent_name` | agent fills **Agent name** at sign-up |
| **Mobile** | `devices.mobile` | `schema_accounts.sql` + ingest redeploy + app release |
| **Handset** | `devices.model` | `schema_device_model.sql` + app 0.9.51+ |
| **Accounts** | `sync_done` event `{accounts}` | agent does a portal **Sync** |
| **Collected ₹** | `list_submitted` event `{amount}` | agent **submits a list** on the portal |
| Plan | `subscriptions` (by agent_id), else a derived trial | agent subscribes — see below |

> The raw **mobile** is *only* stored if the app sends it — the OTP flow keeps
> just a hash. Verified status does **not** depend on `devices.phone_verified`
> anymore (the dashboard derives it from the session), so it's already correct.
>
> **One name.** Onboarding used to ask for "Name" and "Agent Name" separately,
> landing in `devices.name` and `devices.agent_name`. Agents filled either or
> both, so neither column could be trusted alone. There is one now —
> `agent_name` — and `devices.name` is dropped by `backend/schema/schema_one_name.sql`.
>
> **Plan while payments are off.** `pay`'s `resolve()` returns an ephemeral trial
> and deliberately writes no `subscriptions` row (a row per agent id that ever
> opens the app would be trial-row spam). The dashboard therefore derives the
> same trial at read time, so a new agent shows "On trial" instead of "No record
> yet". Nothing is persisted — real rows take over the moment
> `app_config.payments_enabled` flips, and `admin/backfill_trials.sql` still
> closes out existing agents. The **Subscribers** KPI counts real rows only.

---

## 1. Schema (mostly done — verify)

Run in the Supabase SQL editor if not already applied (all are `if not exists`
/ safe to re-run). Current DB already has the views + `devices.mobile`, so this
is a **verification** step:

```
backend/schema/schema.sql              -- core analytics
backend/schema/schema_management.sql   -- app_keys, app_config
backend/schema/schema_ratelimit.sql    -- proxy_rate, bump_rate
backend/schema/schema_otp.sql          -- accounts, device_sessions, otp_*
backend/schema/schema_payments.sql     -- plans, subscriptions, payments
backend/schema/schema_releases.sql     -- releases, v_app_versions
backend/schema/schema_regions.sql      -- devices.agent_id/sol_id, v_regions
backend/schema/schema_accounts.sql     -- devices.mobile, v_agent_accounts, v_accounts_summary
backend/schema/schema_device_model.sql -- devices.model, v_device_models
backend/schema/schema_devices_view.sql  -- v_devices WITH mobile/agent_id/sol_id/account_id
```

> `schema_devices_view.sql` must run **after** `schema.sql`,
> `schema_accounts.sql`, `schema_regions.sql` and `schema_otp.sql`. It redefines
> `v_devices` to expose four columns those files add — the view in `schema.sql`
> predates them, so it cannot carry them (that file runs first, before the
> columns exist) and anything reading the view saw nulls.
>
> **`app_config` keys the app reads must be in the RLS allowlist** in
> `schema_management.sql`. A key that is missing is silently filtered for the
> anon key — no error, just the app's hardcoded default forever. That is how
> `self_serve_billing` and `max_devices` were unreachable. `device_cap` and
> `bind_1to1` need the same treatment before either can be switched back on. Keep the policy in
> step with the `_flag`/`_int`/`_str` calls in `lib/services/remote_config.dart`;
> nothing warns when they drift.

One-shots, run once each rather than as part of a verification pass:

```
backend/schema/schema_one_name.sql     -- rescue devices.name -> agent_name, then DROP it
admin/backfill_trials.sql     -- ONLY immediately before flipping payments_enabled
```

Quick check (SQL editor): `select id, agent_name, mobile, model, agent_id, sol_id, phone_verified from public.devices limit 1;`
— it should run without a "column does not exist" error. Note there is no `name`
column once `schema_one_name.sql` has run; that is the intended end state.

## 2. Set a real dashboard password (fixes login)

The hardened auth **rejects the default** `dopadmin` / `dev-secret`. If prod
still has them, login returns `not_configured`.

- **Vercel → Project → Settings → Environment Variables**: set a non-default
  `DASHBOARD_PASSWORD` and a long random `AUTH_SECRET`, then redeploy.
- Local `.env.local`: already set to a non-default value.

## 3. Redeploy the edge functions

`ingest` is the only writer for telemetry, so the deployed copy has to be ahead
of — or level with — the schema. The current one writes a single `agent_name`
(folding a legacy `name` in from phones on an older build), never writes
`devices.name`, and no longer blanks an agent name when a client sends none.
`otp` should set `phone_verified`/`account_id` at the source.

> **Deploy this BEFORE running `backend/schema/schema_one_name.sql`.** That file drops
> `devices.name`. The older `ingest` still writes that column, and its 42703
> fallback covers `model` only — so dropping it underneath a stale deploy fails
> every device upsert and silently takes `last_seen`, `mobile`, `agent_id` and
> `model` down with it.

Run these from the **repo root**. The CLI resolves `backend/supabase/functions/` from the
current directory, so from anywhere else (`android/`, `admin/`) it fails with
`Entrypoint path does not exist` — and the 400 comes back from the server, which
makes it read like a project problem rather than a `cd`.

```
cd /Users/yuvrajmandal/Desktop/papa
supabase functions deploy ingest --use-api
supabase functions deploy otp    --use-api
```

`--use-api` avoids the local Docker bundler hang. `devices.mobile` already
exists, so the ingest upsert won't error.

## 3b. Release signing (do not skip — this is what stops updates wiping data)

Releases are signed with the upload keystore at `android/upload-keystore.jks`
(PKCS12, RSA-4096, alias `upload`, valid to 2053), configured through
`android/key.properties`. Both are git-ignored; neither is recoverable if lost.

Both commands run from the **repo root**. `apksigner` ships inside the Android
SDK build-tools and is not on `PATH`, so resolve it rather than calling it bare:

```
# Confirm the release variant uses the upload key, not the debug key.
(cd android && ./gradlew :app:signingReport -PrequireReleaseSigning=true)

# Confirm a built APK actually carries it.
"$(ls ~/Library/Android/sdk/build-tools/*/apksigner | sort -V | tail -1)" \
  verify --print-certs build/app/outputs/flutter-apk/app-release.apk
# Expect: CN=DOP Collect  /  SHA-256 e9a34af8a05a1b38fd891b17c50801cf87871b51820202d22d1b32993adbe224
```

(`apksigner` on a recent JDK prints several `WARNING: A restricted method…`
lines before the certificate block. They are noise — read the `Signer #1` lines.)

> **Why this matters.** Android refuses to install an APK over one signed with a
> different key. Before this keystore existed the release build fell back to
> `~/.android/debug.keystore`, which is per-machine and regenerates — so a
> release built on another machine could not install over the previous one, and
> the agent had to uninstall. Uninstall wipes app-private storage, which is the
> ONLY copy of the `collections` ledger and the `lots` lists (see
> `lib/data/database.dart`). Losing this keystore re-creates that failure
> permanently. **Back up `upload-keystore.jks` + its password offline now.**
>
> **One-time cutover cost.** The first upload-signed APK still cannot install
> over an existing debug-signed install — those phones must uninstall, and their
> local data does not survive it. Accounts come back with a portal Deep Sync;
> the collections ledger, the lists, and `route_order`/`daily_amount`/`status`
> do not. Land an export/restore path before pushing this to a phone that holds
> real data.
>
> **`ANDROID_ID` changes with the signing key.** It is scoped per app-signing
> key, and `DeviceIdentity._derive` (`lib/services/device_identity.dart:97`)
> hashes it into the device id. Every existing phone therefore reports a NEW
> device id after the cutover and burns a fresh slot against the 3-phone limit;
> the old row lingers as a ghost. Anything keyed on device id — including any
> future restore path — must key on the DOP agent id instead.

## 4. Ship the app release

The deployed app sends `agent_id`/`sol_id` but not `name`/`mobile`. Ship the
current build so `identify()` sends them.

```
# OTA patch (Dart-only change). On a patch bump buildVersion ONLY (+22 -> +23);
# pubspec stays pinned to the release the patch attaches to.
shorebird patch --platforms=android --release-version=0.9.53+27 -- --dart-define-from-file=env.json --no-tree-shake-icons --target-platform=android-arm,android-arm64

# New release (native deps changed). Bump pubspec AND buildVersion together.
shorebird release android -- --dart-define-from-file=env.json --no-tree-shake-icons
# NOTE: do NOT pass --target-platform to `shorebird release` any more.
# Shorebird 1.6.x supplies its own (--target-platform=android-arm,android-arm64,
# android-x64) and ours is appended after it, so the flag is passed twice with
# different sets. Gradle then copies libapp.so for armeabi-v7a from both and
# fails: "Entry armeabi-v7a/libapp.so is a duplicate". The resulting bundle is
# 56.5 MB, which is under the size that made patch downloads time out anyway.
```

> **`--target-platform=android-arm,android-arm64` is not optional either.**
> It drops `x86_64`, which is an emulator architecture — no agent's handset runs
> it. It was 40.5 MB of the 116 MB APK and took the release bundle from 88.1 MB
> to 67.7 MB.
>
> That is not cosmetic. `shorebird patch` re-downloads the whole release bundle
> with a 60-second timeout and no cache. At ~1.8 MB/s an 88 MB bundle needs ~47s
> and fails whenever throughput dips — which looked like a flaky network and was
> actually deterministic. 67.7 MB needs ~36s and lands.
>
> Do NOT try to win this with R8 instead. Only ~15.6 MB of the APK is dex; the
> other 107 MB is native libraries R8 cannot touch. Shrinking would save a few MB
> while risking ML Kit, Razorpay and the native plugins, which resolve classes
> reflectively and fail at runtime rather than at build time.
>
> **`--dart-define-from-file=env.json` is not optional.** `SupabaseConfig.url`
> and `anonKey` are `String.fromEnvironment`, so they are resolved at COMPILE
> time. Build a patch without the flag and they compile to empty strings,
> `SupabaseConfig.configured` turns false, and every cloud call in the app
> silently short-circuits — paywall, OTP, remote config, analytics and the cloud
> assistant all go dead on every device that takes the patch. Nothing crashes
> and nothing logs; screens just come up empty.
>
> To check a patch landed correctly: open the dashboard **Devices** tab and
> confirm `last_seen` is still moving. If it froze the moment you patched, the
> flag was missing — re-patch with it.

Onboarding note: there is ONE name field, **Agent name**, and it is required to
create an account. It populates the dashboard's Agent name column. The mobile is
captured from the phone they verify.

## 5. Verify (in the app + dashboard)

1. In the app: complete onboarding (Agent name + phone OTP) → **run a Sync** →
   build & **submit a list** on the portal.
2. On the dashboard **Users** tab, that agent should now show: Agent name,
   Mobile, Region, **Verified**, **Accounts** (after sync), **Collected ₹**
   (after a submitted list), and — while payments are off — a **Free trial**
   plan pill rather than a blank.
3. **Overview** → "Accounts under management" and "Total collected ₹" update.

---

## Switching payments on

Order matters here. `payments_enabled` is the last switch, not the first.

```
supabase functions deploy pay              --use-api
supabase functions deploy groq             --use-api
supabase functions deploy razorpay-webhook --use-api --no-verify-jwt
```

`--no-verify-jwt` on the webhook only — Razorpay sends no Supabase auth. Getting
that wrong makes every event 401 and the whole fallback path silently dead.

0. **Run `backend/schema/schema_lock_views.sql`.** Every view in `public` was
   readable with the anon key that ships in the app (agent ids with expiry,
   names, book sizes). It revokes anon/authenticated on all of them; the
   dashboard uses service_role and is unaffected. Re-run after adding a view.
1. **Run `backend/schema/schema_payments.sql`.** It also loads the website's
   book-size plans (Basic ≤300 / Standard ≤800 / Pro, each monthly + yearly),
   sets the trial to 60 days, retires the old one-size plans, and adds
   `v_book_size`. Check Plans → the six tiered rows are there and Offered.
   Without the `orders` table, `pay` now
   refuses to hand out an order (`not_recorded`, 500) rather than letting an
   agent pay for something nothing can activate. A blank paywall at this point
   means the schema hasn't been run.
2. **Set the secrets:** `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` on the `pay`
   function, and `RAZORPAY_WEBHOOK_SECRET` on **both** the webhook function and
   the Razorpay dashboard's webhook config. They must be the same string.
3. **Prove the webhook works before you need it.** With no secret set, or the
   wrong one, it rejects every event with a 400 and no alert — and it is the
   thing that saves an agent whose app died right after paying. Send a test
   event from the Razorpay dashboard and confirm a 200 in the function logs.
4. **Turn `otp_required` ON first.** Entitlement is keyed to the DOP agent id,
   which `pay` and `groq` read from the device session — no session, no identity,
   no paywall. `pay` fails open (nobody is blocked, the paywall just does
   nothing), so this is silent if you get it backwards.
5. **Run `admin/backfill_trials.sql` — before the flip, not after.** While
   payments are off, `pay` hands out an *ephemeral* trial and persists nothing;
   the moment the switch flips it starts writing real rows, so every existing
   agent would be granted a fresh full trial and first revenue would be one
   trial length away. The script writes an already-expired row for every agent
   that exists now, so only genuinely new agents get a trial. It has a dry-run
   query at the top — read the count first. Run it **after** the flip and it
   quietly misses exactly the agents it was meant to catch, because they will
   already have created their own trial rows.
6. **Then flip `payments_enabled`** (dashboard → Plans). Everything above is
   inert until this moment, including the server-side entitlement check in
   `groq`.
7. **Open in-app buying** (dashboard → Plans → *In-app buying*), i.e.
   `self_serve_billing`. Until then the app shows only the trial and `pay`
   refuses every order. Deploy `pay` first — the tier ceiling check is in it.
8. **Buy one real plan end to end** on a live device. Check `payments`,
   `orders`, `subscriptions` all gained a row and the app's banner moved. Also
   try the tier below this book's size by code: it must come back
   `plan_too_small`.

### When an agent says they paid and have no access

1. Dashboard → **Payments** → is their payment listed as `success`?
2. Function logs (`pay` and `razorpay-webhook`) — grep for the payment id. The
   three that mean "money taken, access not granted" are:
   `subscription not extended`, `activate_failed`, `stranded`. Each logs the
   agent id and plan.
3. Fix it: dashboard → **Plans** → **Subscribers** → **Grant plan…** (the ★
   entries fit their book) or `+30d` on their row, or
   type the agent id into the **Grant** box if they have no row at all. Granted
   days stack exactly like a purchase, and land in Transactions as a `manual`
   row (excluded from revenue).
4. If the payment isn't in `payments` at all, it never reached us — check the
   Razorpay dashboard for the charge before granting anything.

---

## Reset (optional, destructive)

To wipe all telemetry + verification state and track only new verified users:
run `admin/reset_user_data.sql` in the SQL editor. **Keeps** plans / app_config /
subscriptions / payments. After a reset, Accounts/Collected read 0 until agents
sync again.
