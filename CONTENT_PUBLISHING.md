# Publishing content to anthonystolp.com

For the content and marketing bots (ContentEngine, RealEstate Marketing,
RealEstate SEO). Anthony's standing rule of 2026-12-07: those bots may write
posts and site copy to this repo and publish them themselves, through a
`marketing-content` branch, without him in the middle. Anything functional
still goes to Engineering Lead.

`main` is production and deploys to Vercel on merge. `dev` is where code work
integrates.

## Today, what is bot-editable

There is no MDX and no content folder. Pages are Next.js files, and most copy
is written inline in the page or its components.

| Content | Where it lives | Bot-editable through this path? |
|---|---|---|
| River Report issue, the words | `src/app/newsletter/<YYYY-MM>/content.ts` (read by the archive page and the email) | **Yes**, for an issue whose page already exists |
| River Report issue, title, description, dates, email subject and preheader | `src/lib/newsletter-issues.ts` | **Yes**, entries only |
| Blog post (market update), title, description, dates, footer label | `src/lib/blog-posts.ts` | **Yes**, entries only |
| Sitemap lastmod / Article dateModified for a post or issue | `src/app/blog/<slug>/content-date.ts`, `src/app/newsletter/<YYYY-MM>/content-date.ts` | **Yes** |
| Blog post, the body | `src/app/blog/<slug>/page.tsx`, written inline in JSX | No. Needs engineering |
| A new blog post or a new River Report issue | Needs a new `page.tsx`, and a new issue also needs its body registered in `src/lib/newsletter-email.ts` | No. Needs engineering first |
| Town and guide pages (`/search/[slug]`) | Supabase `niche_pages`, edited in `/admin` | Not in the repo at all |
| Property pages (`/property/[slug]`) | Supabase `properties`, edited in `/admin` | Not in the repo at all |
| Home, about, buy, sell, home-value, northwoods, reviews, footer, nav | Inline in `src/app/*/page.tsx` and `src/components/*.tsx` | No. Needs engineering |
| Reviews | `src/lib/reviews.ts` (word for word client reviews) | No, left to Engineering Lead |
| Images | `public/images/...` | Only `public/images/content/` (see Images) |
| Drafts | `drafts/*.md` | Yes, but drafts are not rendered by the site |

## Branches and pull requests

1. Start from the latest `main`:
   `git fetch origin && git checkout -b marketing-content/<slug> origin/main`
   (or commit on `marketing-content`). One piece of content per branch is best.
2. Edit only the content files in the table above.
3. Open a pull request **into `main`**. Title: `Content: <plain sentence>`,
   for example `Content: River Report January 2027 issue`.
4. Wait for both checks to pass:
   - `content-guard`: every changed file is content.
   - `Lint, type-check, build`: the CI gate in `.github/workflows/ci.yml`.
5. Merge the pull request yourself. A merge to `main` is a production deploy.
   Use a merge commit or squash, never force push.
6. Check the live page on https://anthonystolp.com after the deploy.
7. `Sync main into dev` then merges `main` back into `dev` on its own. If that
   job fails with a conflict, tell Engineering Lead.

Do not commit straight to `main`, and do not open content pull requests into
`dev`.

Pull request description: say what changed, which page, and what you checked
on the preview or the live page.

## What counts as content (the content-guard allowlist)

- `src/app/newsletter/<YYYY-MM>/content.ts`
- `src/app/newsletter/<YYYY-MM>/content-date.ts`
- `src/app/blog/<slug>/content-date.ts`
- `src/lib/newsletter-issues.ts`
- `src/lib/blog-posts.ts`
- `public/images/content/<name>.(jpg|jpeg|png|webp|avif)`
- `drafts/<name>.md`

Everything else fails `content-guard`: components, pages, forms, admin, API
routes, `src/lib` code other than the two lists, workflows, `package.json`,
`bun.lock`, env files, `next.config.ts`, `vercel.json`, migrations, and this
guide. Only images and drafts may be deleted. Taking a post or issue down goes
to Engineering Lead.

Allowed files are TypeScript the site runs, so the guard also reads them:

- An issue's `content.ts` may import only `@/lib/newsletter`,
  `@/lib/newsletter-content` and `@/lib/phone`, may export only `ISSUE_BODY`,
  and may not use `process`, `fetch`, dynamic `import()`, `require`, `eval`,
  `Function`, constructors, or a call at the top level. Templates may
  interpolate only `${cell}`.
- A `content-date.ts` is one line: `export const CONTENT_DATE = "YYYY-MM-DD";`
  plus comments.
- In `src/lib/newsletter-issues.ts` and `src/lib/blog-posts.ts`, only the
  entries inside the list and the imports of date constants may change. An
  entry may hold `slug`, `title`, `description`, `datePublished`, and
  `subject`/`preheader` (issues) or `footerLabel` (posts), each a plain quoted
  string, plus `dateModified: SOME_CONTENT_DATE`. An entry whose page does not
  exist is refused, and so is removing an entry. Descriptions must be 160
  characters or fewer, and there are no en or em dashes.

A pull request into `main` from a branch that is neither `dev` nor
`marketing-content(/<slug>)` is refused.

## Schema

### River Report issue words: `src/app/newsletter/<YYYY-MM>/content.ts`

`export const ISSUE_BODY: IssueBody = { number, blocks: (cell) => [...] }`.
Block kinds (`src/lib/newsletter-content.ts`):

- `{ kind: "figure", text }` the big opening number
- `{ kind: "p", content: Inline[] }` a paragraph. `Inline` is a string,
  `{ strong: "..." }`, `{ br: true }`, or a link
  `{ text, href, utm?: { campaign, content }, placement? }`
- `{ kind: "h2", text }`
- `{ kind: "table", id, caption, columns: string[], rows: string[][] }`
- `{ kind: "zip" }` where the email puts the subscriber's zip section
- `{ kind: "about", text }`
- `{ kind: "sources", items: { label, href }[] }`

Example (shortened from the December 2026 issue):

```ts
import { STREET_SMS_BODY } from "@/lib/newsletter";
import type { IssueBody } from "@/lib/newsletter-content";
import { smsHref, telHref } from "@/lib/phone";

const CAMPAIGN = "river-report-january-2027";

export const ISSUE_BODY: IssueBody = {
  number: 2,
  blocks: (cell) => [
    { kind: "figure", text: "103 homes" },
    { kind: "p", content: ["That's how many homes sold in Ozaukee County in October."] },
    { kind: "h2", text: "One thing to do this month" },
    {
      kind: "p",
      content: [
        "Start with a ",
        { text: "free home value", href: "/home-value", utm: { campaign: CAMPAIGN, content: "home-value" } },
        ", or text me at ",
        { text: cell, href: smsHref(cell, STREET_SMS_BODY) },
        ".",
      ],
    },
  ],
};
```

### Issue list: `src/lib/newsletter-issues.ts`

```ts
{
  slug: "2026-12",                          // the folder name, YYYY-MM
  title: "The River Report: December 2026",
  description: "…",                         // 160 characters or fewer
  datePublished: "2026-11-27",              // YYYY-MM-DD
  dateModified: ISSUE_2026_12_MODIFIED,     // from the issue's content-date.ts
  subject: "…",                             // the email's subject
  preheader: "…",                           // the email's preview line
}
```

Newest first.

### Blog list: `src/lib/blog-posts.ts`

```ts
{
  slug: "cedarburg-market-nov-2026",        // the folder under src/app/blog/
  title: "Cedarburg Market Update: November 2026",
  description: "…",                         // 160 characters or fewer
  datePublished: "2026-11-26",              // YYYY-MM-DD
  dateModified: CEDARBURG_NOV_2026_MODIFIED,
  footerLabel: "Cedarburg market, November 2026",
}
```

Newest first. `src/lib/blog-posts.test.ts` and
`src/lib/newsletter-issues.test.ts` check that every entry has a page and every
page an entry. CI does not run unit tests, so run `bun run test` yourself if
you touch a list.

### Sitemap lastmod

The sitemap (`src/app/sitemap.ts`) takes a post's or issue's lastmod from its
`dateModified`, which is the `CONTENT_DATE` in the `content-date.ts` beside
its page. When you change copy, set that date to the day you change it.

## Images

- Put content images in `public/images/content/`, lowercase file names with
  hyphens, `.jpg`, `.jpeg`, `.png`, `.webp` or `.avif`. No `.svg` (it can carry
  script), no symlinks.
- Keep them small, ideally under 300 KB. Use webp where you can.
- No image already in a post or issue is wired to this folder today. Showing a
  new image on a page needs Engineering Lead.

## Copy rules

- No em or en dashes. Use periods or commas.
- Voice: calm, honest, first person "I" (`voiceNotes` in
  `src/lib/agent-profile.ts`). The Northwoods page uses "we".
- Every market number has a named source. Never estimate a market number.
- Reviews are quoted word for word.

## Rolling back

On the merged pull request in GitHub, click **Revert**. GitHub opens a revert
pull request into `main`. If its branch is not a `marketing-content` branch,
rename it to `marketing-content/revert-<slug>` before merging, or
`content-guard` refuses it (only `dev` and `marketing-content` branches may
merge into `main`). Merge it when the checks pass. That is a new deploy.

## What still goes to Engineering Lead

- A new blog post or River Report issue, until engineering adds a content
  format that does not need a new page file.
- Blog post bodies, and copy on the home, about, buy, sell, home-value,
  northwoods and reviews pages.
- Components, forms, admin, the Supabase CRM, API routes, tracking,
  automations, config, dependencies and workflows.
- Town and guide page copy in `/admin` (`niche_pages`) is a database edit, not
  a repo change. Ask before changing it.

These go as draft pull requests into `dev`, which Anthony reviews.

## Who can do what

The `protect main` ruleset only blocks deleting `main` and force pushes. It
does not require a pull request or a passing check. The bots use Anthony's
GitHub account, so `content-guard` is a seatbelt against mistakes, not a lock.
To make it a lock, Anthony would turn on these rules for `main`:

1. Require a pull request before merging.
2. Require the status checks `content-guard` and `Lint, type-check, build`.

Bots can still merge their own content pull requests under those rules as long
as no approving review is required.
