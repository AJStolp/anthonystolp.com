-- One off, T-242: an attribution row for each person saved from a form before
-- lead_attribution existed, the 2026-12-07 contact form test among them.
--
-- Needs 0022_lead_attribution.sql first. Applying this to production is
-- Anthony's call: it writes rows from existing data, so it is not a migration
-- and nothing runs it by itself. It only inserts into lead_attribution, and
-- changes and deletes nothing. A submission that already has a row is
-- skipped, so running it twice adds nothing more.
--
--   bunx supabase db query --linked --file supabase/one-off/2026-12-19_T-242_backfill_lead_attribution.sql
--
-- Each row is built from its funnel_leads row as src/lib/lead-attribution.ts
-- builds one: the first touch /api/lead resolved and kept in raw.firstTouch,
-- or, for a row saved before T-240, the row's own UTM tags, referrer host and
-- landing page; the last touch from its UTM columns and click ids; form_id
-- from raw.formId, else from its source and placement as src/lib/form-ids.ts
-- reads them. Rows saved before T-242 have no entry CTA or page path.
--
-- Lofty imported people (leads.lofty_id is set) get no row, and are left out
-- of any "missing attribution" count. is_test is not copied: a test row
-- stays a test row by its own is_test (T-217).

begin;

insert into public.lead_attribution (
  lead_id, funnel_lead_id, visitor_id, created_at,
  form_id, page_path, entry_cta_id,
  first_source, first_medium, first_campaign, first_content, first_referrer_host, first_landing_path,
  last_source, last_medium, last_campaign, last_content, click_id_type
)
select
  fl.crm_lead_id,
  fl.id,
  nullif(fl.visitor_id, ''),
  fl.created_at,
  coalesce(
    nullif(fl.raw ->> 'formId', ''),
    case fl.source
      when 'contact-form' then 'contact_home'
      when 'northwoods' then 'contact_northwoods'
      when 'home-value' then 'home_value'
      when 'listing-alert' then 'listing_alert'
      when 'save-home' then 'save_home'
      when 'similar-homes' then 'similar_homes'
      when 'open-house' then 'open_house_signin'
      when 'market-report-subscribe' then
        case
          when fl.raw ->> 'placement' in
            ('home', 'home_value', 'blog', 'blog_post', 'newsletter_archive', 'newsletter_issue', 'footer')
            then 'newsletter_' || (fl.raw ->> 'placement')
          when fl.raw ->> 'placement' = 'contact-form' then 'newsletter_contact_home_checkbox'
          when fl.raw ->> 'placement' = 'northwoods' then 'newsletter_contact_northwoods_checkbox'
          when fl.raw ->> 'placement' = 'home-value' then 'newsletter_home_value_checkbox'
          when fl.raw ->> 'placement' = 'listing-alert' then 'newsletter_listing_alert_checkbox'
          when fl.raw ->> 'placement' = 'save-home' then 'newsletter_save_home_checkbox'
          when fl.raw ->> 'placement' = 'similar-homes' then 'newsletter_similar_homes_checkbox'
          when fl.raw ->> 'placement' = 'open-house' then 'newsletter_open_house_signin_checkbox'
          else 'unknown'
        end
    end
  ),
  nullif(fl.raw ->> 'pagePath', ''),
  nullif(fl.raw ->> 'entryCtaId', ''),
  case when t.ft is null then nullif(fl.utm_source, '') else nullif(t.ft -> 'utm' ->> 'source', '') end,
  case when t.ft is null then nullif(fl.utm_medium, '') else nullif(t.ft -> 'utm' ->> 'medium', '') end,
  case when t.ft is null then nullif(fl.utm_campaign, '') else nullif(t.ft -> 'utm' ->> 'campaign', '') end,
  case when t.ft is null then nullif(fl.utm_content, '') else nullif(t.ft -> 'utm' ->> 'content', '') end,
  case
    when t.ft is not null then nullif(t.ft ->> 'referrerHost', '')
    when t.host = 'anthonystolp.com' then null
    else t.host
  end,
  case when t.ft is null then nullif(fl.landing_page, '') else nullif(t.ft ->> 'landingPath', '') end,
  nullif(fl.utm_source, ''),
  nullif(fl.utm_medium, ''),
  nullif(fl.utm_campaign, ''),
  nullif(fl.utm_content, ''),
  case
    when coalesce(fl.gclid, '') <> '' then 'gclid'
    when coalesce(fl.wbraid, '') <> '' then 'wbraid'
    when coalesce(fl.gbraid, '') <> '' then 'gbraid'
    when coalesce(fl.msclkid, '') <> '' then 'msclkid'
    when coalesce(fl.fbclid, '') <> '' then 'fbclid'
  end
from public.funnel_leads fl
join public.leads l on l.id = fl.crm_lead_id
cross join lateral (
  select
    case when jsonb_typeof(fl.raw -> 'firstTouch') = 'object' then fl.raw -> 'firstTouch' end as ft,
    nullif(regexp_replace(lower(substring(fl.referrer from '^https?://([^/:?#]+)')), '^www\.', ''), '') as host
) t
where l.lofty_id is null
  and not exists (select 1 from public.lead_attribution la where la.funnel_lead_id = fl.id)
  and (
    t.ft is not null
    or coalesce(fl.utm_source, fl.utm_medium, fl.utm_campaign, fl.utm_content, fl.referrer, fl.landing_page,
                fl.gclid, fl.wbraid, fl.gbraid, fl.msclkid, fl.fbclid) is not null
  );

commit;

-- Afterwards, read only: how many rows each source got, tests apart.
--
--   select fl.is_test, la.form_id, coalesce(la.first_source, la.first_referrer_host, '(direct)') as source, count(*)
--     from public.lead_attribution la
--     join public.funnel_leads fl on fl.id = la.funnel_lead_id
--    group by 1, 2, 3 order by 1, 4 desc;
