-- 0017_newsletter_sends.sql: who has been sent which River Report issue (T-115).
--
-- A row is saved before its email goes to Resend, with resend_id and sent_at
-- still empty, and both are filled in once Resend takes the email. The unique
-- pair is what stops one issue reaching the same person twice, so email is
-- always stored lowercase. A row left with sent_at empty is a send that may or
-- may not have gone out: check Resend, and delete the row only if it did not.

create table if not exists public.newsletter_sends (
  issue_slug  text not null,                    -- e.g. '2026-12'
  email       text not null,                    -- lowercase
  resend_id   text,
  sent_at     timestamptz,
  unique (issue_slug, email)
);

alter table public.newsletter_sends enable row level security;
