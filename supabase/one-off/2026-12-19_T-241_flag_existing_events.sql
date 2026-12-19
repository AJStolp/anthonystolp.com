-- One off, T-241: flag the tracking_events rows written before the flags
-- existed, by the same rules /api/track now applies (src/lib/traffic-flags.ts).
--
-- Needs 0021_tracking_traffic_flags.sql first. Applying this to production is
-- Anthony's call: it changes existing rows, so it is not a migration and
-- nothing runs it by itself. It deletes nothing and only ever sets a flag to
-- true, so running it twice changes nothing more.
--
--   bunx supabase db query --linked --file supabase/one-off/2026-12-19_T-241_flag_existing_events.sql
--
-- What it can tell from a stored row:
--   is_internal  the page was /admin or /api. The device mark is not stored,
--                so Anthony's visits to public pages before T-241 stay unflagged.
--   is_bot       the user agent carries a BOT_USER_AGENT token.
--   is_test      the page is /property/e2e-fixture*, or the utm_campaign, in
--                the event's properties or the page's query string, starts
--                with the word e2e or test (TEST_PREFIX in src/lib/test-lead.ts).
--
-- The 30 day count before and after, for the ticket, read only, before and
-- after running this:
--
--   select count(*) as events, count(distinct visitor_id) as visitors,
--          count(*) filter (where event = 'page_view') as page_views
--     from public.tracking_events
--    where created_at >= now() - interval '30 days';
--
--   select count(*) as events, count(distinct visitor_id) as visitors,
--          count(*) filter (where event = 'page_view') as page_views
--     from public.tracking_events_clean
--    where created_at >= now() - interval '30 days';

begin;

update public.tracking_events
   set is_internal = true
 where not is_internal
   and path ~ '^/(admin|api)([/?#]|$)';

update public.tracking_events
   set is_bot = true
 where not is_bot
   and user_agent ~* '(headlesschrome|playwright|puppeteer|lighthouse|phantomjs|python-requests|curl|wget|bot|crawler|spider|preview)';

update public.tracking_events
   set is_test = true
 where not is_test
   and (
     path ~ '^/property/e2e-fixture'
     or properties ->> 'utm_campaign' ~* '^(e2e|test)([^a-z]|$)'
     or substring(path from '[?&]utm_campaign=([^&#]*)') ~* '^(e2e|test)([^a-z]|$)'
   );

commit;
