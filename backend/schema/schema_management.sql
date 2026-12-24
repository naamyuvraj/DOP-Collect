-- ============================================================================
-- DOP Collect — management tables for the Next.js admin dashboard.
-- Run AFTER schema.sql, in the Supabase SQL editor.
-- ============================================================================

-- Managed LLM keys (feeds a future proxy so keys rotate without an app update).
create table if not exists public.app_keys (
  id          bigint generated always as identity primary key,
  provider    text default 'groq',
  label       text,
  key         text not null,
  enabled     boolean default true,
  created_at  timestamptz default now()
);
alter table public.app_keys enable row level security;
-- No anon policies -> only the dashboard's service_role key can touch this.

-- Remote app configuration (feature flags, force-update, announcement).
create table if not exists public.app_config (
  key         text primary key,
  value       jsonb not null,
  updated_at  timestamptz default now()
);
alter table public.app_config enable row level security;
-- The app may READ config (anon) to honour flags; only service_role writes.
-- SECURITY (SECURITY_AUDIT.md S13): scope anon reads to CLIENT-FACING keys only.
-- Server-only thresholds (groq_limits, otp_limits, require_integrity, max_devices,
-- otp_required, trial_days…) are read by edge functions with the service role,
-- which bypasses RLS — so keeping them out of the anon allowlist stops anyone who
-- extracts the APK's anon key from reading our exact rate-limit thresholds.
-- Add a new key here whenever the app itself needs to read it.
drop policy if exists "anon read config" on public.app_config;
-- The app reads these with the ANON key, so a key missing from this list is
-- silently filtered out by RLS — no error, just the hardcoded default forever.
-- `self_serve_billing` and `max_devices` were read by RemoteConfig and absent
-- here, so self-serve billing could never be switched on remotely and the
-- device limit was stuck at its built-in 3 whatever the dashboard said.
--
-- Keep this in step with the `_flag`/`_int`/`_str` calls in
-- lib/services/remote_config.dart. Nothing warns when they drift.
create policy "anon read config" on public.app_config
  for select to anon using (key in (
    'assistant_cloud', 'analytics_default', 'portal_submit',
    'payments_enabled', 'announcement', 'force_update', 'otp_required',
    'self_serve_billing', 'max_devices', 'allow_screenshots', 'device_cap'
  ));

-- Sensible defaults.
insert into public.app_config (key, value) values
  ('assistant_cloud',   'true'::jsonb),
  ('analytics_default', 'true'::jsonb),
  ('portal_submit',     'true'::jsonb),
  -- Screenshots default to ALLOWED so "send me a picture of it" works without
  -- anyone changing anything. Turning this off blocks capture, casting and the
  -- recents thumbnail on every install. The portal login is blocked regardless.
  ('allow_screenshots', 'true'::jsonb),
  ('announcement',      '{"text":"","enabled":false}'::jsonb),
  ('force_update',      '{"version":"","message":"","enabled":false}'::jsonb),
  -- These two are read by RemoteConfig and were never seeded, so the app fell
  -- back to its built-in defaults no matter what the RLS policy allowed — a row
  -- that does not exist cannot be returned. Allowlisting a key is only half of
  -- making it reachable; it needs a row too.
  ('self_serve_billing', 'false'::jsonb),
  ('max_devices',        '3'::jsonb),
  ('device_cap',         'false'::jsonb)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Admin session epoch — "sign out everywhere" for the dashboard.
--
-- Every admin session cookie carries the epoch it was minted under, and the
-- dashboard gate refuses anything older than this value. Raising it (via
-- DELETE /api/auth?all=1) invalidates every outstanding session at once.
--
-- Before this existed there was no way to revoke a session at all: the nonce
-- inside the cookie was never recorded, so a copied cookie stayed valid for its
-- full seven days and the only remedy was rotating AUTH_SECRET and redeploying.
--
-- Not a secret — it is an integer that says "sessions older than this are
-- void" — so the existing "anon read config" policy is fine over it.
-- ---------------------------------------------------------------------------
insert into public.app_config (key, value) values
  ('admin_session_epoch', '0'::jsonb)
on conflict (key) do nothing;
