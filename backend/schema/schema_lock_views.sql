-- ============================================================================
-- DOP Collect — close every public VIEW to the anon key.
-- Run in the Supabase SQL editor. Safe to re-run. RE-RUN AFTER ADDING A VIEW.
--
-- Why
-- ---
-- RLS protects TABLES. A view runs with its owner's rights (postgres), so it
-- reads straight past the RLS on the tables under it, and Supabase grants
-- SELECT on every new object in `public` to `anon` and `authenticated`. The
-- anon key ships inside the app, so anyone who unzips the APK could read:
--   v_subscriptions   every agent id with their plan and expiry (the exact
--                     leak the `pay` function's session check exists to stop)
--   v_devices         agent names, handsets, app versions
--   v_book_summary    agent ids with their book size and collections
--   v_otp_top_phones  phone hashes and OTP counts
--   v_summary, v_regions, v_collections, ...  business metrics
-- Verified 26 Dec 2026 with the production anon key.
--
-- Who still reads them: only the admin dashboard, which uses the service_role
-- key (admin/lib/supabase.ts) and is unaffected by this. The app reads
-- `app_config` and `plans`, which are TABLES with their own anon policies, and
-- its `v_accounts` / `v_collections` / `v_lots` are local SQLite views.
-- ============================================================================

do $$
declare v record;
begin
  for v in
    select schemaname, viewname from pg_views where schemaname = 'public'
  loop
    execute format('revoke all on %I.%I from anon, authenticated', v.schemaname, v.viewname);
  end loop;
end $$;

-- Verify — expect ZERO rows:
--   select table_name, grantee, privilege_type
--   from information_schema.role_table_grants
--   where table_schema = 'public' and grantee in ('anon', 'authenticated')
--     and table_name in (select viewname from pg_views where schemaname = 'public');
