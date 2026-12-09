# Drafts

Raw copy that is not on the site yet: a blog post, a market update or a page's new words, written
by the marketing bot or by hand. A draft is never rendered, imported or run. Nothing reads this
folder but people and agents.

## What a draft is

One Markdown file in this folder itself, never in a folder inside it, named in lowercase letters,
digits and hyphens: `cedarburg-market-update-2026-11.md`. Frontmatter says what it is and where it
is headed:

```yaml
---
title: "Cedarburg Market Update, November 2026"
slug: cedarburg-market-nov-2026
keywords: [cedarburg real estate, ozaukee county homes, market update]
summary: One or two sentences saying what the piece covers.
target: content/blog/cedarburg-market-nov-2026.ts   # a new blog post; or the content file it changes, as content/pages/sell.ts
---
```

## How a draft gets here, and leaves

- **The marketing bot** adds or edits a draft through the content lane: a pull request into `dev`
  from a `marketing-content/T-<id>-<slug>` branch, merged once its checks pass.
  `docs/agents/content-lane.md` says how. The lane never deletes a draft, and never changes this
  README.
- **A lead publishes a draft** by turning it into a copy file under `content/` (or, for a page that
  has not moved to `content/` yet, the page's code), and deletes the draft in the same change. A
  blog post is content only, no page: its entry in `content/blog/posts.ts` and its words in
  `content/blog/<slug>.ts` (`content/README.md`).
  Anything left in this folder on `dev` reaches `main` at the next release, so a published draft
  never stays here (AJ, 2026-11-26).

The same rules hold for a draft as for any copy: no em or en dashes, the voice in
`src/lib/agent-profile.ts`, and no invented market, MLS or review figures.
