-- 0022_lead_attribution.sql: where each CRM lead came from (T-242).
--
-- A row in leads is a person, found again by email or phone, so attribution
-- cannot live on it: a second form from the same person would overwrite the
-- first. Instead each form submission that saves a person adds one row here,
-- set when it is saved and never updated (src/lib/lead-attribution.ts).
--
-- funnel_lead_id is a plain uuid with no foreign key: funnel_leads rows have
-- been deleted before, and the attribution must outlive them. is_test is not
-- copied; reports join to leads.is_test and funnel_leads.is_test (T-217).
--
-- Only adds: one new table, its indexes and comments. Row level security is
-- on with no policies, as on every other table: the site writes with the
-- service role, and nobody else can read or write. The rows saved before this
-- table existed are a one off, supabase/one-off/2026-12-19_T-242_backfill_lead_attribution.sql.

create table if not exists public.lead_attribution (
  id                   uuid primary key default uuid_generate_v4(),
  lead_id              uuid not null references public.leads(id) on delete cascade,
  funnel_lead_id       uuid,
  visitor_id           text,
  created_at           timestamptz not null default now(),

  -- The form (src/lib/form-ids.ts), the page it was sent from, and the last
  -- CTA clicked before it (src/lib/cta.ts). An id not registered is 'unknown'.
  form_id              text,
  page_path            text,
  entry_cta_id         text,

  -- First touch: where the visitor first came from, and the page they landed on.
  first_source         text,
  first_medium         text,
  first_campaign       text,
  first_content        text,
  first_referrer_host  text,
  first_landing_path   text,

  -- Last touch: the most recent arrival from another site with UTM tags or a click id.
  last_source          text,
  last_medium          text,
  last_campaign        text,
  last_content         text,
  click_id_type        text,

  -- "How did you hear about me" (T-249): the option's key only, never free text.
  how_heard            text
);

create index if not exists idx_lead_attribution_lead
  on public.lead_attribution (lead_id, created_at desc);

create index if not exists idx_lead_attribution_funnel_lead
  on public.lead_attribution (funnel_lead_id)
  where funnel_lead_id is not null;

alter table public.lead_attribution enable row level security;

comment on table public.lead_attribution is
  'Where a CRM lead came from (T-242): one row per form submission that saved the person, set at creation and never updated.';
comment on column public.lead_attribution.funnel_lead_id is
  'The funnel_leads row of the submission. No foreign key: funnel_leads rows have been deleted before.';
comment on column public.lead_attribution.how_heard is
  'The "how did you hear" option key (T-249). Never free text.';
