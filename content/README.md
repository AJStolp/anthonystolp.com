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
  characters with its tokens filled; the check warns past 160 and fails past 230. The same holds
  for each post's description in `blog/posts.ts` and each issue's in `newsletter/issues.ts`. A
  few are held tighter, and the check fails outside them: `/buy` and `/northwoods` at 70 to 160,
  each issue at 160, and the site's own in `site/seo.ts`, which is the home page's, under 160.
- **`seo.shareTitle`**, where a page has one, is the title a link preview shows.
- **A link** is `{ text: "...", href: "/sell" }`. An `href` to a page of ours must name a page the
  site has, or the check fails; a post or an issue must be one its list names. It starts with `/`,
  `https://`, `mailto:`, `tel:` or `sms:`.
- **A paragraph with a link inside it** is a list of runs, read in order:
  `["Ready for a number? ", { text: "Get my free home value", href: "/home-value" }, "."]`. A run may
  also be `{ text: "...", strong: true }` or `{ text: "...", em: true }`.
- **A phone link** is written one way, as a link in a list of runs:
  `["Call or text me at ", { text: "{cell}", href: "tel:{cell}" }, "."]`. A text link is
  `{ text: "{cell}", href: "sms:{cell}" }`, and `sms:{cell}?body=Hi Anthony, ` starts the message
  with those words. `{office}` works the same way. A `{cell}` anywhere else is the number as words,
  never a link.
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
| `pages/sell.ts` | Title, share title, description, eyebrow, heading, the two intro paragraphs, the two buttons, the six steps, the Germantown seller section when it is there (`germantown`: its heading, one paragraph whose phone number is written as a call link, `{ text: "{cell}", href: "tel:{cell}" }`, and the outline button's words and link; leave it out and the page draws nothing there), the recent sale, the guides heading, the FAQ (which also feeds the page's structured data) and the closing line. An FAQ answer is plain words, or a list of runs when it holds a link, as on /home-value; the structured data reads only its words. The list of seller guides is computed from the town pages | `/sell` |
| `pages/buy.ts` | Title, share title, description, eyebrow, heading, intro, the search button, the three reasons to buy with Anthony, the "Explore by area" heading and the words before each town's name, the FAQ (which also feeds the page's structured data), the "Need to sell first?" line and the breadcrumb. The towns, the listing alert card and the "Get alerts" line are not in it | `/buy` |
| `pages/home-value.ts` | Title, share title, description, eyebrow, the two line heading, both intros (one shows while the instant estimate is live, the other while Anthony prepares each value by hand; the code picks), the towns covered, the FAQ (which also feeds the structured data), the "Home values by town" headings, the structured data's service, the breadcrumb, and the home value form's words under `form`. The towns covered and each answer are lists of runs, so either can hold a phone link. The town lists, the timeframe choices, the form's error messages and its consent lines stay in the code | `/home-value` |
| `pages/about.ts` | Title, share title, description, eyebrow, heading, the photo's alt text and caption, the six paragraphs (each a list of runs, so one can hold a phone link), the two buttons, the structured data's page name and topics, and the breadcrumb. The client review is locked | `/about` |

### Blog

| File | What it holds | Page |
|---|---|---|
| `pages/blog-index.ts` | Title, description, heading, the two intro paragraphs, the "Latest posts" heading, the closing question and its paragraph, and the breadcrumb. The list of posts under it is `blog/posts.ts` | `/blog` |
| `blog/posts.ts` | Every post, newest first: its slug, title, description, the day it was `published`, the day its words were last `updated`, and its link text in the footer's "Market updates" list. A post may also have a `seoTitle`, a shorter title for search results and link previews: when set, it is the post's <title> and og:title, while its heading, its /blog card, the footer and its structured data keep `title`. The /blog cards, the footer, the sitemap and each post's title, description and structured data read it | `/blog`, `/blog/<slug>`, the footer |
| `blog/<slug>.ts` (`blog/cedarburg-market-nov-2026.ts`) | One post's words: its body as a list of `{ heading: "..." }` and `{ paragraph: [runs] }`, in order, and `about`, the places it covers, for its structured data | `/blog/<slug>` |

**A new post** is two changes and no code: an entry at the top of `blog/posts.ts`, and its own
file, `blog/<slug>.ts`, named for the entry's slug. The slug is the end of the post's URL,
lowercase words joined by hyphens. When a post's words change, change its `updated` in
`blog/posts.ts` too. A phone link in a paragraph is written as on every other page.

### Newsletter (The River Report)

| File | What it holds | Page |
|---|---|---|
| `newsletter/issues.ts` | Every issue, newest first: its address (`slug`, the year and month), title, description and publish date, and its email's subject line and preview line. Also the line above each issue's title, "The River Report, Issue 1", on the page and in the email | `/newsletter`, each issue, `/newsletter/confirmed` and every issue's email |
| `newsletter/2026-12.ts` | Issue 1's body: the number, the paragraphs, headings, table and sources, the day its copy last changed, and the last breadcrumb. The page and the email are drawn from this one file. Its call and text links are written as on every other page; `{ kind: "zip" }` is where the email puts a subscriber's zip section. This issue has been sent, so its words are a record of what went out | `/newsletter/2026-12` and its email |
| `newsletter/archive.ts` | Title, description, heading, the intro paragraph, the "Past issues" heading and the breadcrumb name, which each issue's page uses too | `/newsletter` |
| `newsletter/confirmed.ts` | Title, heading and the paragraph, in its pieces around the latest issue's link and Anthony's number | `/newsletter/confirmed` |
| `newsletter/unsubscribe.ts` | Title, description, heading, the paragraph and button for a working link, and the paragraph for a link missing its details | `/unsubscribe` |
| `newsletter/signup.ts` | The signup's words: the card's eyebrow, heading, intro, labels, consent line, button, the thank you after a signup (the address the visitor typed goes between `sentBefore` and `sentAfter`) and the "text me your street" block; the footer row's line, label, placeholder, consent line, button and thank you; and the error messages | Every page with the signup card, and the footer row on every page |

A new issue is a new `newsletter/<year>-<month>.ts` and its entry at the top of `issues.ts`, and
engineering adds one line naming the file in `src/lib/newsletter-issues.ts`. The zip choices on the
signup card, and each subscriber's zip section in the email, come from the code and the market
data, not from here.

### Northwoods, the business card, and the listing and town page templates

| File | What it holds | Page |
|---|---|---|
| `pages/northwoods.ts` | Title, share title, description and share image text, the hero, the three story cards, the listing search block, the drone block and its services, the eight towns and three waters (the page's structured data serves each town), the rural land block and its three steps, the team heading, the five questions (which also feed the structured data), the form's heading, intro and placeholder, and the footer line. Jay's and Anthony's names, phones and emails are not copy | `/northwoods` |
| `pages/reviews.ts` | Title, share title, description, eyebrow, heading, intro, and the "Read it on" line under each review. The reviews themselves are locked, below | `/reviews` |
| `pages/card.ts` | Title, description, share title and description, the photo text, the eyebrow, the brokered by and serving lines, and the buttons. The name, brokerage and license line under the card are the agent profile's | `/card` |
| `templates/search.ts` | The words every town and guide page puts around its own: the eyebrow, the button under the heading (on a sell page the address box and its button, on a buy page the link to its listings; `{town}` is the page's town), the phone line, the two home value lines, the market snapshot's heading, notes and tile labels, the three buy and three sell questions a page with none of its own asks, the guide disclaimer, and Keep exploring | every `/search/` page |
| `templates/property.ts` | The words every listing page puts around the listing: its title and fallback description, the status labels, the stats, open house and financing labels, the tour line and its buttons, the Thinking about selling panel once a home is pending or sold, the open house sign in, and the Save this home (or Get homes like this one) form under it. The sign in's text and terms consent wording, the save form's terms consent wording, and what a field says when it is filled in wrong stay in the code | every `/property/` page |

A template's copy can name the page's own data in braces, as `{geo}` for the town in
`"What do homes cost in {geo}?"`. Each schema says which ones a line may use; any other fails the
check. Keep each one where the sentence needs it. Whether a town takes "a" or "an" is the page's
call, through `{article}`.

What stays out of this folder, and why:

- **Reviews and legal pages** (privacy, terms, fair housing) are in `src/content/locked/`, which
  only engineering changes.
- **Town and guide pages under `/search/`** are written in the site's admin, not here.
- **Listing pages under `/property/`** come from the listing data, apart from the words of the page
  template.

## Checking a change

`bun run content:check` reads every file here against its schema and prints each problem with its
file. The build runs it first, so a file that fails it cannot ship, and a content pull request runs
it before it can merge.

Beside each schema, it refuses an em or en dash, a link to a page, post or issue the site does not
have, a description outside its length (above), and words a page has promised not to say:
"instant" or "address-aware" on `/about`, and "instant" (outside what shows only while the instant
estimate is live) or "southeast Wisconsin" on `/home-value`.
