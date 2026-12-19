-- 0020_is_test.sql: a test submission is marked, not told apart by guesswork
-- (T-217).
--
-- /api/lead sets is_test on a form's row when the submission is a test, by
-- the rule in src/lib/test-lead.ts, and the person that form saves is a test
-- person too. Reports and the admin lead list can then leave test rows out.
-- Every existing row stays a real one until someone marks it.
--
-- Only adds: two columns with a constant default, which Postgres fills
-- without rewriting either table.

alter table public.funnel_leads
  add column if not exists is_test boolean not null default false;

alter table public.leads
  add column if not exists is_test boolean not null default false;

comment on column public.funnel_leads.is_test is
  'A test submission (T-217), by the rule in src/lib/test-lead.ts. Never a real person.';

comment on column public.leads.is_test is
  'A test person (T-217): saved from a test submission. A test submission never joins a real person, nor a real one a test person.';
