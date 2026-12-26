-- ============================================================================
-- DOP Collect — subscriptions & payments (Razorpay).
-- Run AFTER schema.sql, schema_otp.sql and schema_book.sql. Safe to re-run. Only the `pay` edge function (service
-- role) writes subscriptions/payments; the app reads plans (anon) + calls `pay`.
--
-- Entitlement is keyed by the DOP agent_id (portal login) — stable per agent,
-- no OTP needed. Everything is gated by app_config.payments_enabled (ships off).
-- ============================================================================

-- Plans the app offers. Dashboard-editable (Plans page). Trial is just a
-- 0-price plan.
create table if not exists public.plans (
  code          text primary key,              -- trial | basic_m | basic_y | standard_m | ...
  name          text not null,
  price_inr     numeric(10,2) not null default 0,
  duration_days int not null,
  active        boolean default true,
  sort          int default 0
);

-- Book-size tiers — the same three plans dopcollect.in/#pricing sells.
--   tier          which size band a plan belongs to (basic | standard | pro);
--                 a tier is sold monthly and yearly, as two plan rows.
--   max_accounts  the most LIVE accounts (not closed, not deleted) the plan
--                 covers. NULL = no ceiling (Pro, and the trial).
-- `pay` refuses to sell a tier whose ceiling is below the agent's synced book;
-- the app shows only the tier that fits; the dashboard flags an agent who has
-- outgrown their plan. Change a ceiling or price on the Plans page — all three
-- read it from here.
alter table public.plans add column if not exists tier         text;
alter table public.plans add column if not exists max_accounts int;

insert into public.plans (code, name, price_inr, duration_days, active, sort, tier, max_accounts) values
  ('trial',      'Free trial',       0,    60,  true, 0, null,       null),
  ('basic_m',    'Basic Monthly',    149,  30,  true, 1, 'basic',    300),
  ('basic_y',    'Basic Yearly',     1499, 365, true, 2, 'basic',    300),
  ('standard_m', 'Standard Monthly', 299,  30,  true, 3, 'standard', 800),
  ('standard_y', 'Standard Yearly',  2999, 365, true, 4, 'standard', 800),
  ('pro_m',      'Pro Monthly',      499,  30,  true, 5, 'pro',      null),
  ('pro_y',      'Pro Yearly',       4999, 365, true, 6, 'pro',      null)
on conflict (code) do nothing;

-- The 60-day free trial comes first. Set explicitly because a project seeded
-- before the tiers has a 14-day trial row that the insert above won't touch.
update public.plans set duration_days = 60 where code = 'trial';

-- The pre-tier plans (one price for every book size) are retired, not
-- deleted: orders and subscriptions may reference them, and an order placed
-- while one was on sale must still activate. `pay` only SELLS active plans.
update public.plans set active = false
  where code in ('monthly', 'quarterly', 'yearly');

-- Server record of every Razorpay order we create. verify + the webhook read
-- the plan/agent from HERE (never from the client), so a client can't pay for a
-- cheap plan and claim an expensive one — the signature doesn't bind the plan.
create table if not exists public.orders (
  order_id   text primary key,
  agent_id   text not null,
  plan_code  text references public.plans(code),
  amount     int,
  created_at timestamptz not null default now()
);
alter table public.orders enable row level security;  -- service role only

-- One row per agent. current_period_end is the source of truth for access.
create table if not exists public.subscriptions (
  agent_id           text primary key,
  plan_code          text references public.plans(code),
  status             text not null default 'trial',   -- trial | active | expired
  started_at         timestamptz not null default now(),
  current_period_end timestamptz not null,
  trial_used         boolean default true,
  updated_at         timestamptz default now()
);
create index if not exists idx_subs_period on public.subscriptions (current_period_end);

-- Payments: link to the agent + plan + Razorpay ids (extends existing table).
alter table public.payments add column if not exists agent_id  text;
alter table public.payments add column if not exists plan_code text;
alter table public.payments add column if not exists order_id  text;

-- Idempotency: one payment row per Razorpay payment id. Blocks a replayed
-- signature from stacking free subscription time even under a race (the `pay`
-- function relies on this insert failing on a duplicate).
create unique index if not exists uq_payments_razorpay_ref
  on public.payments (ref) where provider = 'razorpay' and ref is not null;

-- RLS must be ENABLED on every money table (S6): with RLS on and no anon
-- policy, anon is denied — but if RLS is OFF, the table is wide open. Idempotent.
alter table public.plans         enable row level security;
alter table public.subscriptions enable row level security;
alter table public.orders        enable row level security;
alter table public.payments      enable row level security;
-- Verify after running:  (all three must be TRUE)
--   select relname, relrowsecurity from pg_class
--   where relname in ('payments','orders','subscriptions');
-- Plans are public pricing → anon may read. Subscriptions: service role only.
drop policy if exists "anon read plans" on public.plans;
create policy "anon read plans" on public.plans for select to anon using (true);

-- Config: master switch (ship OFF) + trial length. Razorpay keys are Supabase
-- secrets (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET), never in these tables.
insert into public.app_config (key, value) values
  ('payments_enabled',   'false'::jsonb),
  ('self_serve_billing', 'false'::jsonb),
  ('trial_days',         '60'::jsonb)
on conflict (key) do nothing;

-- Revenue + active-subscriber views for the dashboard.
create or replace view public.v_subscriptions as
  select s.agent_id, s.plan_code, p.name as plan_name,
         case when s.current_period_end > now()
              then s.status else 'expired' end as status,
         s.started_at, s.current_period_end,
         greatest(0, ceil(extract(epoch from (s.current_period_end - now()))/86400))::int as days_left
  from public.subscriptions s
  left join public.plans p on p.code = s.plan_code
  order by s.current_period_end desc;

create or replace view public.v_mrr as
  select date_trunc('day', created_at)::date as day,
         coalesce(sum(amount),0) as revenue, count(*) as payments
  from public.payments
  where status = 'success' and provider = 'razorpay'
  group by 1 order by 1;

-- Live book size per agent — what the plan tiers are measured against. Same
-- rule `pay` enforces at checkout: not deleted, not closed. One row per agent,
-- so the dashboard can read it without paging through every account (a plain
-- select on book_accounts stops at PostgREST's 1,000-row cap).
create or replace view public.v_book_size as
  select a.id as account_id, a.agent_id,
         count(b.account_number) filter (where not b.deleted and b.closed_at is null)::int as live_accounts
  from public.accounts a
  left join public.book_accounts b on b.account_id = a.id
  group by a.id, a.agent_id;
-- Views read past RLS; keep this one (and the two above) away from the anon key
-- that ships in the app. backend/schema/schema_lock_views.sql does every view.
revoke all on public.v_book_size, public.v_subscriptions, public.v_mrr from anon, authenticated;
