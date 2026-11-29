---
title: "Claude Code handoff: personal mailbox, Lofty form routing, and River Report site work"
slug: claude-handoff-2026-11-28
summary: "Create anthony@anthonystolp.com in Namecheap PrivateEmail without changing Resend's news.anthonystolp.com DNS. Verify every anthonystolp.com form posts into Lofty, and that leads with no phone do not stall on routing Rule 1. Confirm the River Report confirm email sends in production (T-130). Add a Newsletter link in the nav and footer, an optional River Report checkbox on lead forms, and propose an optional TCPA text consent checkbox."
target_path: n/a
type: handoff
---

# Claude Code handoff, 28 Nov 2026

From ContentEngine, for Claude Code, on AJStolp/anthonystolp.com (`dev`). Brokerage: ExSell Experts | Epique Realty. Phone: (262) 483-7932. Delete this file in the same change that ships the work (drafts/README.md step 5).

## TLDR

Anthony needs a personal mailbox he owns, every site form posting into Lofty without stalling, a proven River Report confirm email, and two form and nav changes before the Dec 8 send. Lofty is an Epique team seat. The new mailbox is Anthony's and will be used later for Zillow and Realtor.com logins.

## Context

- Newsletter list and sends stay on the site: Supabase `funnel_leads` (source `market-report-subscribe`) and Resend from `anthony@news.anthonystolp.com`. Do not silent-add anyone to The River Report.
- The Nov 27 River Report handoff left newsletter signups off the Lofty push. That is changed: newsletter signups should now also create a Lofty lead, with an anthonystolp.com source.
- Site leads post through `POST /api/lead`. The Lofty client is `src/lib/lofty.ts`, which already calls `POST https://api.lofty.com/v1.0/leads` with `LOFTY_API_KEY`. Today it pushes open-house, home-value, listing-alert / save-home / similar-homes, and contact / Northwoods leads. It does not push `market-report-subscribe`.
- Lofty has API keys named `GB` and `n8n_leads`. Report which key `LOFTY_API_KEY` actually is (check Lofty Settings, Integrations, API, and the Vercel env value). Do not rotate or delete a key without asking.
- Lofty routing: leads go to Lead Pond "WI Leads", then Rule 1 "My Market Leads", which requires a phone number. Leads that submit only an email (newsletter, and possibly listing alerts) must not sit unassigned.
- There are no real anthonystolp.com leads in Lofty yet. Anthony deleted the test ones. He ran a newsletter signup himself to test the confirm email.
- Namecheap hosts DNS. Resend for the newsletter should stay isolated on the `news.anthonystolp.com` records (typically DKIM at `resend._domainkey.news`, plus MX and SPF at `send.news`). Do not change those.

## 1. Create anthony@anthonystolp.com in Namecheap PrivateEmail

Create a new Namecheap PrivateEmail mailbox, `anthony@anthonystolp.com`, owned by Anthony Stolp, not by ExSell Experts | Epique Realty. This is the login for Zillow, Realtor.com, and other portal profiles, so it must stay with him if he ever leaves the brokerage.

**Do**

- Add the PrivateEmail mailbox and the root-domain MX, SPF, and DKIM records PrivateEmail requires.
- Keep Resend's `news.anthonystolp.com` sending intact. Do not move, overwrite, or point `news` records at PrivateEmail.
- If root SPF already exists, merge includes so both PrivateEmail (root mail) and any current root senders still pass. Leave the `send.news` SPF and the `resend._domainkey.news` DKIM alone.
- Give Anthony the mailbox login. Do not put the password in this repo.

**Acceptance criteria**

- A test message to `anthony@anthonystolp.com` arrives in the PrivateEmail inbox.
- A test send from `anthony@news.anthonystolp.com` (River Report confirm or a Resend test) still delivers, with unchanged `news` DNS.
- Root and `news` SPF and DKIM still authorize the right senders. No mixed MX on the `news` subdomain.
- The mailbox is Anthony's personal address, not an Epique or ExSell Experts | Epique Realty seat.

## 2. Verify every site form posts into Lofty

Every public lead form must create a Lofty lead with a clear anthonystolp.com source, including contact, `/api/lead`, home value, listing alerts, open-house sign-in, and the newsletter signup.

**Do**

- Confirm the live code path is the Lofty Open API (`POST https://api.lofty.com/v1.0/leads` in `src/lib/lofty.ts`) and report which Lofty key is in use (`GB` or `n8n_leads`, or another name if that is what is on the account).
- Keep the push as best effort and off the critical path (`after()`), as it is today.
- Add a Lofty push for `market-report-subscribe`. Use a source such as "anthonystolp.com newsletter" so these are distinct from Epique "my +plus leads".
- Audit the other form sources ("Website Contact", "Website Northwoods", home value, listing, open-house) and align them to a consistent anthonystolp.com source naming scheme if they are vague or missing.
- Fix routing for leads with no phone: Rule 1 "My Market Leads" requires a phone number. Set a fallback assignment to Anthony, or a tag plus a rule, so leads that submit only an email (especially newsletter) do not stall in the pond.
- Prove it in production with one test submit per form family, then delete the test leads in Lofty after you confirm they landed.

**Acceptance criteria**

- A production submit from contact, home value, listing alert, open-house, and newsletter signup each appears in Lofty with an anthonystolp.com source, within a minute of submit.
- Newsletter signups that have only an email still get assigned to Anthony or clearly tagged, and do not sit unassigned because Rule 1 required a phone.
- A Lofty failure still saves the Supabase row and does not fail the form.
- The written report names the API endpoint, the env var, and the Lofty key name in use.

## 3. Confirm the River Report confirm email in production (T-130)

This is a launch blocker for the Dec 8 send. Ticket T-130: production `RESEND_API_KEY` could not send from `news.anthonystolp.com`. A separate `NEWSLETTER_RESEND_API_KEY` was added. Anthony already ran a test signup.

**Do**

- Check Resend logs and the `funnel_leads` row for his test: confirm email sent from `anthony@news.anthonystolp.com`, confirm link works, `/newsletter/confirmed` loads, welcome email arrives, and `newsletter_confirmed_at` is set after the click.
- If anything failed, fix `NEWSLETTER_RESEND_API_KEY`, the From address, and `news.anthonystolp.com` verification. Never fall back to the root domain for newsletter mail.
- Do not send sphere or Lofty invites until this passes.

**Acceptance criteria**

- A live signup receives the confirm email from `anthony@news.anthonystolp.com`.
- Clicking the link lands on `https://anthonystolp.com/newsletter/confirmed` and the welcome email arrives.
- `NEWSLETTER_RESEND_API_KEY` is set in production and `news.anthonystolp.com` is verified in Resend.
- The result (pass or the fix shipped) is written back in the PR or a short note to ContentEngine.

## 4. Newsletter nav link and optional River Report checkbox

From the growth and promo plan. Required for discoverability and so lead forms can offer the report without silent adds.

**Do**

- Add "Newsletter" to the main nav (currently Buy, Sell, Northwoods, About, Contact) and to the footer Site list, both linking to `/newsletter`.
- On listing-alert, home-value, and contact forms, add an unchecked checkbox, separate from the Terms box, with this exact label: "Also send me The River Report, Anthony's monthly market email."
- When checked, use the same source path and double opt-in as the main signup (`market-report-subscribe`, confirm email, then the list). When unchecked, do not add them to the River Report list. Listing-alert consent or Terms alone must not opt them in.
- Optional, not required for this handoff: the same checkbox on a digital open-house form; a compact inline CTA on town pages and property pages (no popup); the street CTA on the `/newsletter` index.

**Acceptance criteria**

- "Newsletter" is visible in the header and the footer Site list and goes to `/newsletter`.
- The checkbox is present, unchecked by default, and separate from Terms on listing-alert, home-value, and contact forms.
- A checked submit starts the same confirm-email double opt-in as the main card, and an unchecked submit does not create a River Report subscriber.
- No new popup is added.

## 5. Propose a TCPA text consent checkbox

Any SMS from Lofty requires an explicit TCPA consent checkbox on the form that collected the number. Lofty's do-not-call scrub covers calls, not marketing texts. Consent must be optional, off by default, and stored.

`LeadForm` already has a 10DLC consent box (wording approved 20 Nov 2026) that names Anthony Stolp as the only sender, and `/api/lead` already accepts `smsConsent`. Audit every public form. Where the box is missing, add it. Where it exists, confirm the wording is still compliant, unchecked by default, and separate from Terms and from the River Report box.

**Do**

- Propose and, on the forms that can collect a phone number, add an optional, unchecked text consent checkbox with compliant wording that names Anthony Stolp as the sender.
- Record the choice on the lead (`smsConsent`) and pass it through to Lofty if the API supports a consent field or a tag such as "SMS consent". Lofty Smart Plans must not auto-text a lead who did not check the box.
- Do not make text consent required to submit the form.

**Acceptance criteria**

- Every form that asks for a phone has an unchecked, optional text consent box, separate from Terms and the River Report box.
- The wording names Anthony Stolp and is consistent with `/privacy` and `/terms`.
- A submit with the box unchecked still works, and that lead is not marked as consented to texts.
- A short note in the PR states how consent is stored and how Lofty will see it.

## Out of scope

- Claiming or filling Zillow and Realtor.com profiles (ContentEngine will do that once the mailbox is live).
- Enrolling Lofty leads into Smart Plans, or moving expired listing leads.
- Sending River Report invites, or adding Lofty contacts to the newsletter list.
- Changing Lofty billing, AI, or team routing owned by Epique.
