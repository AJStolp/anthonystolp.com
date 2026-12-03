-- 0019_leads.sql: our own lead records, replacing Lofty (T-192).
--
-- A row in leads is a person. funnel_leads stays the record of each form
-- submission, and crm_lead_id points from a submission to its person.
--
-- lofty_id on leads and lofty_key on notes and activities are what make the
-- Lofty import safe to run twice (T-025). Both are empty for everything else.

create table if not exists public.leads (
  id              uuid primary key default uuid_generate_v4(),
  agent_id        uuid,
  first_name      text,
  last_name       text,
  address         text,
  city            text,
  state           text,
  postal_code     text,
  county          text,
  mls_number      text,
  listing_status  text,
  source          text not null,
  stage           text not null default 'new'
    check (stage in ('new', 'contacted', 'warm', 'nurture', 'client', 'closed', 'dead')),
  score           integer,
  grade           text,
  tags            text[] not null default '{}',

  -- Opt outs. Nothing automatic may turn one of these off.
  do_not_contact  boolean not null default false,
  do_not_call     boolean not null default false,
  do_not_text     boolean not null default false,
  do_not_email    boolean not null default false,

  sms_consent     boolean not null default false,
  lofty_id        bigint unique,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists idx_leads_stage_created on public.leads (stage, created_at desc);

drop trigger if exists trg_leads_updated_at on public.leads;
create trigger trg_leads_updated_at
  before update on public.leads
  for each row execute function public.set_updated_at();

-- Phones are digits only and emails are lowercase, so matching works.
create table if not exists public.lead_phones (
  id          uuid primary key default uuid_generate_v4(),
  lead_id     uuid not null references public.leads(id) on delete cascade,
  phone       text not null check (phone ~ '^[0-9]{7,15}$'),
  status      text not null default 'unknown' check (status in ('good', 'bad', 'dnc', 'unknown')),
  position    integer not null default 0,
  created_at  timestamptz not null default now(),
  unique (lead_id, phone)
);

create index if not exists idx_lead_phones_phone on public.lead_phones (phone);

create table if not exists public.lead_emails (
  id          uuid primary key default uuid_generate_v4(),
  lead_id     uuid not null references public.leads(id) on delete cascade,
  email       text not null check (email = lower(btrim(email)) and email like '%_@_%'),
  position    integer not null default 0,
  created_at  timestamptz not null default now(),
  unique (lead_id, email)
);

create index if not exists idx_lead_emails_email on public.lead_emails (email);

create table if not exists public.lead_notes (
  id          uuid primary key default uuid_generate_v4(),
  lead_id     uuid not null references public.leads(id) on delete cascade,
  body        text not null,
  author      text not null,
  pinned      boolean not null default false,
  lofty_key   text unique,
  created_at  timestamptz not null default now()
);

create index if not exists idx_lead_notes_lead on public.lead_notes (lead_id, created_at desc);

create table if not exists public.lead_activities (
  id           uuid primary key default uuid_generate_v4(),
  lead_id      uuid not null references public.leads(id) on delete cascade,
  type         text not null check (type in ('call', 'voicemail', 'email', 'text', 'meeting')),
  outcome      text check (outcome in ('talked', 'no answer', 'bad number', 'dnc')),
  direction    text check (direction in ('in', 'out')),
  automatic    boolean not null default false,
  body         text,
  author       text not null,
  lofty_key    text unique,
  happened_at  timestamptz not null default now(),
  created_at   timestamptz not null default now()
);

create index if not exists idx_lead_activities_lead on public.lead_activities (lead_id, happened_at desc);

-- What Lofty sent for each lead, untouched.
create table if not exists public.lead_lofty_raw (
  lead_id      uuid primary key references public.leads(id) on delete cascade,
  raw          jsonb not null,
  imported_at  timestamptz not null default now()
);

alter table public.funnel_leads
  add column if not exists crm_lead_id uuid references public.leads(id) on delete set null;

create index if not exists idx_funnel_leads_crm_lead
  on public.funnel_leads (crm_lead_id)
  where crm_lead_id is not null;

-- Server writes use service_role, which bypasses these. No policies are
-- granted, so nobody else can read or write.
alter table public.leads enable row level security;
alter table public.lead_phones enable row level security;
alter table public.lead_emails enable row level security;
alter table public.lead_notes enable row level security;
alter table public.lead_activities enable row level security;
alter table public.lead_lofty_raw enable row level security;
