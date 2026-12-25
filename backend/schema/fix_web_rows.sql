-- ============================================================================
-- One-off repair: rows written by the OLD customer-app (before the web app
-- became a sync client). Run once in the Supabase SQL editor. Safe to re-run:
-- every update only matches rows still in the old shape.
--
-- What was wrong with them
--   * collected_at / created_at / submitted_at were UTC with a `Z`. The phone
--     stores local wall-clock with no offset and finds "today's" collections by
--     string-comparing against local day bounds, so these rows fell out of the
--     phone's day view, and showed 5h30m off.
--   * lots used mode 'Cheque'. The phone's spelling is 'DOP Cheque'.
--
-- client_updated_at is bumped so last-write-wins treats the repair as the
-- newest edit, and the trigger bumps updated_at so every device pulls it.
-- India is the only timezone these agents work in.
-- ============================================================================

begin;

update public.book_collections
set collected_at = to_char(collected_at::timestamptz at time zone 'Asia/Kolkata', 'YYYY-MM-DD"T"HH24:MI:SS.MS'),
    cycle_ym     = to_char(collected_at::timestamptz at time zone 'Asia/Kolkata', 'YYYY-MM'),
    client_updated_at = now()
where origin_device = 'desktop-web-app'
  and collected_at ~ '(Z|[+-]\d\d:\d\d)$';

update public.book_lots
set created_at   = to_char(created_at::timestamptz at time zone 'Asia/Kolkata', 'YYYY-MM-DD"T"HH24:MI:SS.MS'),
    client_updated_at = now()
where origin_device = 'Desktop Web'
  and created_at ~ '(Z|[+-]\d\d:\d\d)$';

update public.book_lots
set submitted_at = to_char(submitted_at::timestamptz at time zone 'Asia/Kolkata', 'YYYY-MM-DD"T"HH24:MI:SS.MS'),
    client_updated_at = now()
where submitted_at ~ '(Z|[+-]\d\d:\d\d)$'
  and origin_device in ('Desktop Web');

update public.book_lots
set mode = 'DOP Cheque', client_updated_at = now()
where mode = 'Cheque';

-- Old browser sessions all shared device_id 'web' and never expired on the
-- server. Sign them out; the agent pairs again with a phone code.
update public.device_sessions
set revoked_at = now(), revoked_reason = 'expired'
where device_id = 'web' and revoked_at is null;

commit;
