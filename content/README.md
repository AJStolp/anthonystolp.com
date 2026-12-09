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
description and share image.

| File | What it holds | Page |
|---|---|---|
| `site/seo.ts` | The site's name and tagline, which make the home page's title and the " · Anthony Stolp" after every other page's; the default description and share description; the publisher, keywords and category; and the words drawn on the share image | every page, and `/opengraph-image` |
| `site/chrome.ts` | The skip link; the header's name and links and the menu button's labels; the call and text bar on phones, with the text message's opening line; and the footer: office, email and call blocks, site links, the headings over the town, guide and post lists, the wordmark, the two credits, the copyright line (`{year}` is this year) and the legal links. The town, guide and post lists themselves are built from the town pages and the blog | every page |
| `site/sections.ts` | The town tiles (`{town}` is each tile's town), the "Get alerts" line under a listings link, and the link under a client's quote | `/`, `/buy`, `/northwoods`, `/about`, `/sell`, the town pages and the property pages |
| `site/forms.ts` | The contact form (its default heading and intro, labels, the four choices, the button and the "Got it" message) and the listing alert card (`{town}` is the card's town). What a field says when it is filled in wrong, and the text and terms consent wording, stay in the code | `/`, `/northwoods`, `/buy` and the town pages |
| `site/seasonal.ts` | The home page hero's time limited line, and `until`, the moment it stops showing (with its offset, `-06:00` for Central). After that the hero shows no line until a new one and a new `until` are written | `/` |

`{town}`, `{year}` and `{first}` are filled by the page, and only in the fields that say so.

### Home page

| File | What it holds | Page |
|---|---|---|
| `pages/home.ts` | The structured data's site name and description; the hero (eyebrow, heading, intro, two buttons, call line, photo descriptions, caption and the featured listing's labels); the "Homes for sale now" heading, intro and alerts line; the four trust items; the reviews heading; the recent results heading; the three "How I work" cards; and the communities section. Its title and description are the site's own, in `site/seo.ts`. The featured listing, recent results, reviews and town lists come from their sources, the newsletter card is the newsletter's, and the contact form is `site/forms.ts` | `/` |

### Selling, buying, home value and about

| File | What it holds | Page |
|---|---|---|
| `pages/sell.ts` | Title, share title, description, eyebrow, heading, the two intro paragraphs, the two buttons, the six steps, the recent sale, the guides heading, the FAQ (which also feeds the page's structured data) and the closing line. The list of seller guides is computed from the town pages | `/sell` |

`/buy`, `/home-value` and `/about` are not moved yet (T-211).

### Blog

Not moved yet (T-209).

### Newsletter (The River Report)

Not moved yet (T-210).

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
