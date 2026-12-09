# content

anthonystolp.com's words, kept apart from the code that draws them, so marketing can change what
the site says without touching a page or a component. Engineering owns this guide, the schemas in
`src/content/schema/` and the checks. The copy files below are marketing's.

How a change gets published, checked and rolled back is in `docs/agents/content-lane.md`. This
guide is what to edit and how to write it.

## A content file

Each file is a TypeScript file with one `export default`, typed against its schema:

```ts
import type { SellPage } from "@/content/schema/sell";

export default {
  updated: "2026-12-01",
  seo: {
    title: "Sell Your Home in Cedarburg and Ozaukee County",
    description: "Selling in Cedarburg, Mequon, Grafton or anywhere in Ozaukee County? ... Call or text {cell}.",
  },
  eyebrow: "Sellers",
  h1: "Selling a home in Cedarburg, Ozaukee County, or nearby?",
} satisfies SellPage;
```

It imports a type from `@/content/schema/` and nothing else, and holds words, never logic: strings
in single or double quotes, numbers, `true`, `false`, objects and lists. No backticks, no
parentheses, no `+`, no names standing for values, and no import of a value. The guard on every
content pull request refuses anything else.

Every field the schema lists must be there, and no other: a misspelled key fails the check rather
than being quietly ignored. A file is never renamed or deleted, because a page imports it by name.

## Writing the copy

- **No em dashes or en dashes.** Use a period or a comma. The check refuses both.
- **The voice** is calm, honest and first person ("I"), with no fluff: `voiceNotes` in
  `src/lib/agent-profile.ts`.
- **`updated`** is the day the page's copy last changed, `YYYY-MM-DD`. The sitemap tells search
  engines it, so change it whenever you change the page's words.
- **`seo.description`** is what a search result shows under the title. Keep it under 160
  characters with its tokens filled; the check warns past 160 and fails past 230.
- **`seo.shareTitle`**, where a page has one, is the title a link preview shows.
- **A link** is `{ text: "...", href: "/sell" }`. An `href` to a page of ours must name a page the
  site has, or the check fails. It starts with `/`, `https://`, `mailto:` or `tel:`.
- **A paragraph with a link inside it** is a list of runs, read in order:
  `["Ready for a number? ", { text: "Get my free home value", href: "/home-value" }, "."]`. A run may
  also be `{ text: "...", strong: true }` or `{ text: "...", em: true }`.
- **Never invent or change market, MLS or review figures.** Market numbers come from their sources;
  reviews are quoted word for word and are not in this folder.

### Tokens

Write these instead of typing the value. The site fills them from the agent profile, so they never
go stale in a sentence:

| Token | Becomes |
|---|---|
| `{name}` | Anthony Stolp |
| `{cell}` | Anthony's cell, (262) 483-7932 |
| `{office}` | the office line, (262) 885-3310 |
| `{brokerage}` | ExSell Experts \| Epique Realty |
| `{license}` | the license number, 114204-94 (write `WI #{license}`) |

Any other `{word}` fails the check.

## What lives where

Each section below is one part of the site. A section that says "not moved yet" is still written
in the code; ask engineering to move it before changing it.

### Site wide

The header, the footer, the sections more than one page shares, and the site's default title,
description and structured data. Not moved yet (T-212).

### Home page

Not moved yet (T-212).

### Selling, buying, home value and about

| File | What it holds | Page |
|---|---|---|
| `pages/sell.ts` | Title, share title, description, eyebrow, heading, the two intro paragraphs, the two buttons, the six steps, the recent sale, the guides heading, the FAQ (which also feeds the page's structured data) and the closing line. The list of seller guides is computed from the town pages | `/sell` |

`/buy`, `/home-value` and `/about` are not moved yet (T-211).

### Blog

Not moved yet (T-209).

### Newsletter (The River Report)

| File | What it holds | Page |
|---|---|---|
| `newsletter/issues.ts` | Every issue, newest first: its address (`slug`, the year and month), title, description and publish date, and its email's subject line and preview line. Also the line above each issue's title, "The River Report, Issue 1", on the page and in the email | `/newsletter`, each issue, `/newsletter/confirmed` and every issue's email |
| `newsletter/2026-12.ts` | Issue 1's body: the number, the paragraphs, headings, table and sources, the day its copy last changed, and the last breadcrumb. The page and the email are drawn from this one file. `{ insert: "cell" }` is Anthony's number as a call link and `{ insert: "cellSms" }` as a text link; `{ kind: "zip" }` is where the email puts a subscriber's zip section. This issue has been sent, so its words are a record of what went out | `/newsletter/2026-12` and its email |
| `newsletter/archive.ts` | Title, description, heading, the intro paragraph, the "Past issues" heading and the breadcrumb name, which each issue's page uses too | `/newsletter` |
| `newsletter/confirmed.ts` | Title, heading and the paragraph, in its pieces around the latest issue's link and Anthony's number | `/newsletter/confirmed` |
| `newsletter/unsubscribe.ts` | Title, description, heading, the paragraph and button for a working link, and the paragraph for a link missing its details | `/unsubscribe` |
| `newsletter/signup.ts` | The signup's words: the card's eyebrow, heading, intro, labels, consent line, button, the thank you after a signup (the address the visitor typed goes between `sentBefore` and `sentAfter`) and the "text me your street" block; the footer row's line, label, placeholder, consent line, button and thank you; and the error messages | Every page with the signup card, and the footer row on every page |

A new issue is a new `newsletter/<year>-<month>.ts` and its entry at the top of `issues.ts`, and
engineering adds one line naming the file in `src/lib/newsletter-issues.ts`. The zip choices on the
signup card, and each subscriber's zip section in the email, come from the code and the market
data, not from here.

### Northwoods, the business card, and the listing and town page templates

Not moved yet (T-213).

What stays out of this folder, and why:

- **Reviews and legal pages** (privacy, terms, fair housing) are in `src/content/locked/`, which
  only engineering changes.
- **Town and guide pages under `/search/`** are written in the site's admin, not here.
- **Listing pages under `/property/`** come from the listing data, apart from the words of the page
  template.

## Checking a change

`bun run content:check` reads every file here against its schema and prints each problem with its
file. The build runs it first, so a file that fails it cannot ship.
