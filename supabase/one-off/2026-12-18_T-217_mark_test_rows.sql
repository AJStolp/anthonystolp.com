-- One off, T-217: mark the test submissions made before is_test existed.
--
-- Needs 0020_is_test.sql first. Applying this to production is Anthony's
-- call: it changes existing rows, so it is not a migration and nothing runs
-- it by itself. It deletes nothing, and it touches only the four rows named,
-- so running it twice changes nothing more.
--
--   bunx supabase db query --linked --file supabase/one-off/2026-12-18_T-217_mark_test_rows.sql
--
-- funnel_leads:
--   37043d63-e8de-4db9-97be-8bdb02827d76  market-report-subscribe, 2026-11-27 4:32 PM CT (Anthony's own)
--   1bc244ac-7a46-4280-b70d-419ce9d7b429  market-report-subscribe, 2026-11-27 6:55 PM CT (Anthony's own)
--   47deb9e7-8df2-4062-a58f-be25f83dbf78  contact-form, utm_campaign e2e-test-20261207
-- leads:
--   be164c08-8a85-40bf-b06e-5ecd2bfcc894  the person the 2026-12-07 contact-form test saved

begin;

update public.funnel_leads
   set is_test = true
 where id in (
   '37043d63-e8de-4db9-97be-8bdb02827d76',
   '1bc244ac-7a46-4280-b70d-419ce9d7b429',
   '47deb9e7-8df2-4062-a58f-be25f83dbf78'
 );

update public.leads
   set is_test = true
 where id = 'be164c08-8a85-40bf-b06e-5ecd2bfcc894';

commit;
