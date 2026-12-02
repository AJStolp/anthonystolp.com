-- 0018_newsletter_zip_sections.sql: a zip's Metro MLS numbers for one River
-- Report issue (T-186), typed in and approved on /admin/newsletter.
--
-- issue_slug is the issue the numbers go out in. first_day and last_day are the
-- month they cover, which is earlier: issue 2027-01 can cover November 2026.
--
-- Every save sets a new revision and empties approved_at. Approving names the
-- revision that was on screen, so it cannot approve numbers nobody looked at.
-- Only rows with approved_at set are ever emailed.

create table if not exists public.newsletter_zip_sections (
  issue_slug                text not null check (issue_slug ~ '^20\d{2}-(0[1-9]|1[0-2])$'),
  zip                       text not null check (zip in ('53012', '53024')),
  first_day                 date not null,
  last_day                  date not null,
  homes_sold                integer not null check (homes_sold >= 0),
  -- May be empty under 10 sales, when the email leaves it out anyway.
  median_price              integer check (median_price > 0),
  supply                    numeric(8, 2) not null check (supply >= 0),
  supply_kind               text not null check (supply_kind in ('months_of_supply', 'active_listings')),
  days_on_market            numeric(8, 2) not null check (days_on_market >= 0),
  days_on_market_kind       text not null check (days_on_market_kind in ('average', 'median')),
  -- The same month last year. Any of these may be empty.
  last_year_homes_sold      integer check (last_year_homes_sold >= 0),
  last_year_median_price    integer check (last_year_median_price > 0),
  last_year_supply          numeric(8, 2) check (last_year_supply >= 0),
  last_year_days_on_market  numeric(8, 2) check (last_year_days_on_market >= 0),
  revision                  uuid not null,
  approved_at               timestamptz,
  unique (issue_slug, zip),
  -- One whole calendar month.
  check (
    extract(day from first_day) = 1
    and last_day = (first_day + interval '1 month' - interval '1 day')::date
  ),
  check (homes_sold < 10 or median_price is not null)
);

alter table public.newsletter_zip_sections enable row level security;
