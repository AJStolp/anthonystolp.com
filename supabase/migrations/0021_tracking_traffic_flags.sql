-- 0021_tracking_traffic_flags.sql: admin, internal, bot and test traffic is
-- flagged on tracking_events, never dropped, and reports read the rest
-- through one view (T-241).
--
-- /api/track and the short link scans set the flags by the rules in
-- src/lib/traffic-flags.ts. Every existing row stays unflagged until
-- supabase/one-off/2026-12-19_T-241_flag_existing_events.sql is run, which
-- changes rows and so is not part of this migration.
--
-- Only adds: three columns with a constant default, which Postgres fills
-- without rewriting the table, one index, and one new view.

alter table public.tracking_events
  add column if not exists is_internal boolean not null default false,
  add column if not exists is_bot boolean not null default false,
  add column if not exists is_test boolean not null default false;

comment on column public.tracking_events.is_internal is
  'Sent from a device carrying the as_internal mark: Anthony''s own, set at admin login or on /admin/device (T-241).';

comment on column public.tracking_events.is_bot is
  'Sent by an automated client, by its user agent (BOT_USER_AGENT in src/lib/traffic-flags.ts, T-241).';

comment on column public.tracking_events.is_test is
  'A test visit: the Playwright property fixture, or a utm_campaign starting with the word e2e or test (T-241, T-217).';

-- The weekly view reads a date range of clean rows.
create index if not exists idx_tracking_clean_created
  on public.tracking_events (created_at desc)
  where not is_internal and not is_bot and not is_test;

-- security_invoker, so whoever reads it is held to tracking_events' own row
-- level security; a plain view owned by postgres would read past it. Only the
-- service role, which the site and the reports use, may read it.
create view public.tracking_events_clean
  with (security_invoker = true) as
  select id, visitor_id, agent_id, lead_id, event, properties, path, referrer,
         user_agent, ip, created_at
    from public.tracking_events
   where not is_internal and not is_bot and not is_test;

revoke all on public.tracking_events_clean from anon, authenticated;

comment on view public.tracking_events_clean is
  'tracking_events without internal, bot or test traffic (T-241). The weekly report and Marketing''s scoreboard read this.';
