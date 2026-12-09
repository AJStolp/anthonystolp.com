# src/content/locked

Copy that no bot changes. It is written like the copy in `content/`: one `export default` per file,
typed against its schema in `src/content/schema/`, and read by `bun run content:check` under the
name `locked/...`. It lives here, inside `src/`, rather than in `content/`, so the marketing lane,
which may only write `content/`, can never reach it. Only engineering changes these files, in a
pull request a person reviews.

## Legal pages

| File | What it holds | Page |
|---|---|---|
| `privacy.ts` | Title, share title, description, share description, heading, the "Last updated:" label, and every section of the privacy policy, its text consent terms included | `/privacy` |
| `terms.ts` | Title, share title, description, share description, heading, the "Last updated:" label, and every section of the terms of service, its text messaging program included | `/terms` |
| `fair-housing.ts` | Title, share title, description, heading, the Equal Housing Opportunity line, the protected classes, the agencies a complaint goes to with their links, and the contact line | `/fair-housing` |

Why they are locked: the site's forms link to the privacy policy and the terms when they ask for
consent, and the fair housing notice is Anthony's and the brokerage's public statement of equal
housing opportunity. A word changed here changes what Anthony has promised, so it changes only when
he asks for it, and never by a bot.

`updated` is the day the page's words last changed. The sitemap gives it as the page's lastmod, and
/privacy and /terms print it as their "Last updated" date, so change it in the same edit as the
words. The emails and phone numbers are written out rather than as `{cell}` or `{office}` tokens,
because a legal page says exactly what it said on the day it was updated.
