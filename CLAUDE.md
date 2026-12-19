# CLAUDE.md

Factual state and boundaries for this repo. **Procedures live in skills, not here.** The working rules live in `~/.claude/CLAUDE.md` and are not restated here.

Package manager and framework version rules live in `@AGENTS.md`, which is partly generated. Do not copy its contents here.

If this file disagrees with the code, the code is right. Fix this file in the same PR that proves it wrong.

---

## What this is

`anthonystolp.com`: a single agent real estate lead generation funnel. Next.js 16 App Router on Vercel. Public marketing pages feed one lead endpoint; an admin area behind a password gate manages leads, CMS driven pages, listings, and the newsletter.

Single tenant by design, with the seam kept local. Live site with live ad spend pointed at it.

## Commands

```bash
bun dev                 # :3000
bun run lint            # eslint, with a --max-warnings ceiling
bun run type-check      # tsc --noEmit, skipping generated .next types
bun run build           # production build; also type-checks
bun run start           # serve the build

bunx playwright test                            # e2e; starts or reuses its own dev server
bunx playwright test -g "hero renders"          # single test by title
bunx playwright test --project=chromium-mobile  # one viewport; desktop + mobile both run by default

bunx supabase db query --linked --file supabase/migrations/00NN_x.sql   # apply a migration
```

ESLint is configured in `eslint.config.mjs`; there is no Prettier config. `.github/workflows/ci.yml` runs lint, type-check and build on push and pull request for `dev` and `main`, and `bun tools/test-ci-workflow.mjs` proves that workflow goes red on broken code.

`playwright.config.ts` starts `next dev` itself, on 4000 plus the ticket number inside a `.worktrees/T-NNN` checkout and on 3000 anywhere else, reusing a server already on that port. `PLAYWRIGHT_BASE_URL` overrides it and starts nothing. The port choice is `tests/playwright-target.ts`, proved by `bun run test`. The suite runs serialized at `workers: 1`.

## Architecture

### Auth: two independent gates

`src/proxy.ts` is Next 16's middleware equivalent, **not** `middleware.ts`. It gates `/admin/*` and `/api/admin/*` on an HMAC signed cookie.

Every admin route handler *additionally* calls `requireAdmin(req)` from `src/lib/admin-auth.ts` as defense in depth. **New admin routes must keep doing this** rather than relying on the proxy alone. Session crypto uses Web Crypto so the same module runs on edge and Node.

### Supabase is service role only

`getSupabase()` (`src/lib/supabase-server.ts`) is a lazy singleton on `SUPABASE_SERVICE_ROLE_KEY`, which **bypasses RLS**. Never import it from a client component.

Lazy construction is deliberate: Vercel builds run without env vars, so a module load time client would break the build. SSG and ISR helpers (`niche-pages.ts`, `properties.ts`) wrap it in `trySupabase()`, which returns `null` and yields empty results at build time instead of failing. Admin write paths call `getSupabase()` directly and are allowed to throw.

### One lead endpoint, many funnels

`POST /api/lead` is the single ingestion point for every capture surface: contact form, home value, search gate, market report subscribe, open house sign in.

- The zod schema is **intentionally permissive**. Each funnel enforces its own UX requirements client side; the server requires only what produces a useful row plus an email. **Adding a funnel means adding optional fields, not a new endpoint.**
- `funnelStep: "address-only" | "completed"` supports two step capture. Passing `leadId` updates an existing row, but only when `visitorId` also matches, so a guessable UUID cannot drive an unbounded update.
- **Email is the durable channel.** Supabase write failures are logged and do not block the send. Only a failed email returns non 2xx.
- Side effects run in `after()` or unawaited promises so they never block the response: AI draft via Claude, saving the person, tracking backfill, farm loop close. Keep them that way.
- Public POST endpoints run `runLeadDefenses()` from `src/lib/bot-defense.ts`: origin allowlist, honeypot (`hp_ref_x7`, which trips a **silent 200** with no `accepted`), and a Supabase RPC rate limiter with an in memory sliding window fallback. `/api/lead` records each submission it turns away, honeypot, origin, rate limit or validation, as a `lead_rejected` row in `tracking_events` (`src/lib/lead-rejections.ts`).
- Every form posts through `postLead()` in `src/lib/lead-submit.ts` and shows success only for an ok answer with `accepted: true`; anything else is the form's own error.
- A test submission is marked `is_test` on its `funnel_leads` row and its `leads` person, by the one rule in `src/lib/test-lead.ts`. It is saved and alerted like any other, and gets no AI draft. Its answer also carries `notificationId`, the Resend id of the "new lead" email.
- A lost part of a lead, the `funnel_leads` row, the person or the "new lead" email, alerts Anthony after the response (`src/lib/lead-alerts.ts`): a `lead_alert` row in `tracking_events` every time, and an `[ALERT]` email at most once per source in each 15 minute window.
- The live lead check (`tests/live`, `bun run check:live-leads`) submits every form for real, as test submissions, and runs only through `playwright.live.config.ts`, which refuses without `E2E_LIVE=1` and a `PLAYWRIGHT_BASE_URL`, in CI, and in a factory checkout. Production only with Anthony's go ahead. `tests/e2e/lead-check-rehearsal.spec.ts` runs its form drivers with `/api/lead` stubbed.

### Visitor identity thread

An anonymous visitor is stitched to a lead by `visitorId`:

`/n/[token]` (offline QR, postcard, card redirect) mints `anthonystolp_vid` and `anthonystolp_token` → `src/lib/track.ts` sends every event to `/api/track` with that id → on lead submit, prior `tracking_events` rows are backfilled with the new `lead_id`, and the token's `context` resolves offline attribution.

Every `tracking_events` row carries `is_internal`, `is_bot` and `is_test`, set by `src/lib/traffic-flags.ts` and never used to drop a row (T-241); reports read the view `tracking_events_clean`, the rows with all three false. `is_internal` is the `as_internal` cookie, set for 400 days by an admin login and on `/admin/device` (`src/lib/internal-device.ts`); it also sends GA4 `traffic_type: "internal"`. No event is sent and no tag loads on `/admin` or `/api`, or in a browser with `navigator.webdriver` set, so a Playwright run reaches neither GA4 nor `tracking_events`: a spec that checks tracking calls `actAsVisitor(page)` from `tests/e2e/visitor.ts` first, and the suite's own server runs with every tag id empty.

Printed pieces (signs, flyers, postcards, cards) get their short links in `/admin/links` (T-248): each token's `context` holds `utm_source`, `utm_medium`, `utm_campaign` and `utm_content`, `/n/[token]` sets them on the target so `persistAttribution` banks them, and the page lists each token's scans and the leads that carried its cookie, with its QR code as PNG and SVG. Only the production deployment records a scan (`VERCEL_ENV`), as `/api/track` does.

`/n/[token]` and `createToken()` both accept only a path on this site, never a host, `//` or a backslash (`isSafeTargetPath` in `src/lib/short-links.ts`), so neither is an open redirect.

### Single tenant seam

`src/lib/agent-profile.ts` hardcodes the profile: contact info, license, target zips, brand voice rules for Claude prompts, preferred lender. `getAgentProfile()` returns it for any id, and every row carries `agent_id` from `DEFAULT_AGENT_ID`.

The multi tenant swap is meant to be local to that one file. **Keep passing or deriving `agent_id` rather than reading the constant everywhere.**

### CMS driven pages

`niche_pages` → `/search/[slug]` and `properties` → `/property/[slug]`. Both ISR via `revalidate` plus `generateStaticParams`, edited through `/admin`, with zod schemas defined alongside the data access in `src/lib/niche-pages.ts` and `src/lib/properties.ts`. New rows appear after revalidation, not instantly.

Five `niche_pages` rows are served outside `/search/`, at `/home-value/[place]`, `/homes-for-sale/[place]` and `/guides/[guide]`, as a test of whether the URL keeps them out of Google's index (T-219). `src/lib/niche-paths.ts` says where every row is served: links, the sitemap, the canonical and the structured data all ask `nichePath(slug)`, and each moved page's old `/search/` URL answers 301 from `next.config.ts`. All four routes render `src/components/NichePage.tsx`.

### Market stats

Monthly Vercel cron (`vercel.json` → `/api/cron/market-stats`, verified by `CRON_SECRET`, `maxDuration = 300`):

1. Stream Redfin's multi GB national zip file, keeping the newest row for each of the agent profile's `targetZips`
2. Upsert `market_stats`, idempotent on zip plus month. The town pages (`/search/[slug]`) read it through `getGeoSnapshot`

The cron sends no email and calls no AI. What was saved, or what went wrong, is in its JSON response.

### The River Report

Zip sections are Metro MLS numbers, typed in and approved on `/admin/newsletter` and kept in `newsletter_zip_sections`, one row per issue and zip. An issue is previewed and sent from `/admin/newsletter` through `/api/admin/newsletter/[slug]/send`: its words come from `src/app/newsletter/<slug>/content.ts`, which the archive page reads too, and the row saved in `newsletter_sends` before each email is what keeps it to once per subscriber. Outbound marketing email goes through `applyComplianceFooter()` for the CAN-SPAM address and unsubscribe headers.

## Hard constraints

- **`track.ts` event names are wired into live Google Ads and Meta conversion configs.** Renaming one silently breaks conversion tracking with no error anywhere. `home_value_lead`, `search_gate_view`, and the rest are external contracts, not internal identifiers.
- **GA4 and Meta are sent only the params in `PIXEL_PARAMS` (`src/lib/track.ts`).** Everything else an event carries, such as an address, a zip or a slug, stays in `tracking_events`. A new param reaches a pixel only by being added there on purpose.
- **Every call to action carries a registered `data-cta-id`** from `src/lib/cta.ts`: `ctaProps()` for a fixed id, `linkCtaProps()` for a link in a list, its id read from the href and never from its words. `tests/unit/cta-registry.test.tsx` fails on a link in the inventory pages without one.
- **CSP lives in `next.config.ts`.** Any new third party script, image host, or API endpoint must be added there or it is blocked in production only.
- **Feature flags are `NEXT_PUBLIC_*`, inlined at build time**, default OFF (`src/lib/feature-flags.ts`). Flipping one requires a redeploy, not an env change.
- **Tailwind v4 with no config file.** Design tokens are declared in the `@theme` block of `src/app/globals.css`: `ink`, `cream-deep`, `accent`, `sky-*`, `--font-display`, `--font-sans`.
- **Env vars are documented inline in `.env.local.example`.** Read it before adding one.

## Deploy

Push to `main` deploys to Vercel. **Merge is release**, and this site takes live traffic and live ad spend.

Migrations are separate and manual: `bunx supabase db query --linked`. Needs `supabase login` first; without `--linked` the CLI targets a local Docker Postgres. A merge that assumes new schema will break production until it is applied, so apply first.

Feature flag changes need a redeploy because they are inlined at build time.

## Documentation pointers

Read the pointer. Do not paste whole files into context.

| Need | Go to |
|---|---|
| Package manager and Next 16 rules | `AGENTS.md` (partly generated, do not duplicate here) |
| Next 16 API changes | `node_modules/next/dist/docs/` — read before writing, training data is stale |
| Domain terms | `CONTEXT.md` (root) |
| Why a choice was made | `docs/adr/`, one decision per numbered file |
| What to work on next | The board: `board/README.md`, worked with `python ../headspace/board.py` |
| Statuses and `ready` | `../headspace/WORKFLOW.md` |
| Env vars | `.env.local.example` |

**The board is the only backlog.** No parallel to do file, no next step list inside a doc, and no GitHub Issues. Found something worth fixing and not fixing it now? File a ticket.

**No living state file.** Session state is produced on demand by `/handoff` into `docs/handoffs/`, gitignored and disposable, deleted once consumed. Nothing describing "where we are" is ever committed.

## Agent skills

Capabilities live in `.claude/skills/`. This file supplies state and boundaries; skills supply procedure. Route by intent, or run `/ask-matt`:

| Situation | Skill |
|---|---|
| Request is vague or the plan has unresolved branches | `/grill-me`, or `/grill-with-docs` when domain terms are involved |
| Something is broken | `/diagnosing-bugs` (reproduce → hypothesise → instrument → fix → regression test) |
| Building or fixing in code | `/tdd` |
| Turning a conversation into work | `/to-spec`, then `/to-tickets` |
| Picking up or moving work | The board, worked with `python ../headspace/board.py`; statuses in `../headspace/WORKFLOW.md` |
| Before committing | `/code-review` |
| Ending a session or nearing a context limit | `/handoff` |

If a procedure written here ever contradicts a skill, the skill wins and the paragraph gets deleted from this file.

---

## Boundaries

### 1. Definition of done, and the commit gate

Done means the acceptance criteria are verified, not that it compiles.

The gate is: `bun run lint`, `bun run type-check` and `bun run build` pass (CI runs the same three), the diffstat has been read, and the change has been observed doing what it claims. The commit body carries one evidence line:

```
Verified: submitted home-value form on local dev, row appears in
/admin/leads with visitorId stitched, Resend email received
Refs T-NNN
```

No evidence line, no commit. An agent may commit; an implementer never closes its own ticket. Who closes a ticket, and when, is in `../headspace/WORKFLOW.md`.

**Push to main deploys to production**, and production is a live funnel with paid traffic pointed at it. Treat every merge as a release and never merge one you have not exercised.

### 2. Submit the funnel, do not just render it

This site's job is capturing leads, and every failure that matters is invisible from the page. A form that renders perfectly can drop the row, skip the email, lose the `visitorId` stitch, or trip the honeypot and return a **silent 200** that the form must show as an error, never as success.

Run `bun dev`, submit through the actual surface you changed, then confirm all three: the row in `/admin/leads`, the Resend email arriving, and the `visitorId` carried through. Read the browser console and the network tab, since a CSP violation is the usual cause of "the code is right but nothing happens," and it only appears in production unless you check.

Triggers: anything under `src/app/`, any capture surface, `/api/lead`, `/api/track`, `src/lib/track.ts`, `bot-defense.ts`, CSP or `next.config.ts`, and any criterion phrased as "it looks right" or "the user sees."

Skip when there is nothing to see: pure helpers, migration SQL, docs. If you cannot run the funnel, say so and name what went unverified. Never upgrade "compiles" to "works."

### 3. Branch and PR workflow

Branch off `dev` as `feature/T-NNN-...`, with the ticket id in the name. `main` is reached only by the promotion PR AJ merges. The branch model is the Branches section of `../headspace/WORKFLOW.md`.

### 4. Do not describe other repos here

Anything about how another repo works internally goes in that repo's CLAUDE.md and is referenced from here by pointer only. A copied fact cannot be kept honest.

### 5. Playwright against production writes real data

`PLAYWRIGHT_BASE_URL=https://anthonystolp.com bunx playwright test` **creates real `funnel_leads` rows and sends real Resend emails.** Those rows land in the same table the business runs on and the emails go to real inboxes.

Do not point the suite at production without asking. If it has been run against prod, delete the test rows from `/admin/leads` in the same session, before the context is lost.

### 6. Conversion event names are external contracts

Renaming anything in `src/lib/track.ts` breaks live Google Ads and Meta conversion tracking silently: no error, no failing test, just attribution going to zero and ad spend optimizing against nothing.

Treat those strings as frozen. If one genuinely must change, it changes in the ad platform configs first and that is an ADR, not a refactor.

### 7. Keep the single tenant seam in one file

Read `agent_id` from the row or the parameter, never from `DEFAULT_AGENT_ID`, outside `src/lib/agent-profile.ts`. Every constant read outside that file is one more edit standing between here and multi tenant.
