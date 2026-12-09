# src/content/locked

Copy only engineering changes, kept out of `content/` so that no bot's write path reaches it.
`bun run content:check` reads every file here against its schema, naming each one `locked/...`.

## Reviews

`reviews.ts` holds every client review on the site (T-213), read by `src/lib/reviews.ts` for
/reviews, the homepage, /about, /sell and the property page each review is about.

- A review is the client's own words. Copy it word for word from where it was published, one string
  per paragraph, and never write, paraphrase, combine or polish one. Its `{braces}`, if any, are
  never filled.
- `excerpt` is what other pages show, and must be a run of the review's own words: the schema
  refuses it otherwise.
- `updated` is the day a review was last added or changed. /reviews' lastmod in the sitemap is this
  or `content/pages/reviews.ts`'s `updated`, whichever is later.
- The words around the reviews on /reviews are marketing's, in `content/pages/reviews.ts`.
