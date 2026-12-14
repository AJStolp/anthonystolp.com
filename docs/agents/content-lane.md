# Content lane

How the marketing bot changes anthonystolp.com's copy by itself, and what the Engineering Lead
needs to know about it (T-208). The marketing bot changes words, never code. Each change is one
ticket, one branch and one pull request into `dev`. The bot opens the pull request and stops; the
headspace factory checks the copy against this repo's full release check and merges the pull
request itself when it passes.

`dev` has no branch protection, so these rules and the checks are the protection. The lane copies
BNDRY IQ's, where it ran first.

## What the bot may change

- `content/**/*.ts`: the copy files. `content/README.md` says which file feeds which page, how copy
  is written, and which tokens stand for a phone number or a name. Edit that README never;
  engineering keeps it.
- `drafts/*.md`: raw drafts in the `drafts/` folder itself, never in a folder inside it. They are
  never rendered or run. `drafts/README.md` is not a draft and stays as it is.

Every folder and file name in those paths is lowercase letters, digits and hyphens. Nothing else
may change: not a page, a component, a schema under `src/content/schema/`, a workflow,
`package.json`, a lock file, an env file or a migration. Reviews and legal copy live in
`src/content/locked/` and are engineering's; `content/locked/` is refused too. A copy file is never
deleted or renamed, because a page imports it by name.

A copy file holds words and nothing else, in exactly this shape:

```ts
import type { SellPage } from "@/content/schema/sell";

export default {
  updated: "2026-12-01",
  eyebrow: "Sellers",
  h1: "Selling a home in Cedarburg, Ozaukee County, or nearby?",
} satisfies SellPage;
```

Strings in single or double quotes, numbers, `true`, `false`, `null`, objects and lists. No
backticks, no parentheses, no `+`, no names standing for values, and no import except
`import type` from `@/content/schema/<name>`. The default export is one object.

## Publishing a change

1. **File a ticket through the intake.** The intake marks it `owner:marketing` by itself; the bot
   sets no labels. The ticket's id goes in the branch name, and that is what marks the change as
   content lane work (see "After the merge").
2. **Branch from the latest `dev`**, named `marketing-content/T-<ticket number>-<slug>`, the slug in
   lowercase letters, digits and hyphens:

   ```sh
   git fetch origin
   git switch -c marketing-content/T-230-sell-page-heading origin/dev
   ```

   A branch without a ticket id fails the check, because releases are built from tickets and a
   change with no ticket would never ship.
3. **Edit only the files above.** Change `updated` in a page's file whenever you change its words,
   as `content/README.md` says.
4. **Commit** with `Refs T-<ticket number>` and a `Co-authored-by:` trailer naming the bot, then
   push the branch:

   ```sh
   git add content/pages/sell.ts
   git commit -m "Sell page: a shorter heading" -m "Refs T-230" -m "Co-authored-by: <bot name> <bot address>"
   git push -u origin marketing-content/T-230-sell-page-heading
   ```

5. **Open the pull request into `dev`**, titled `Content: `, one plain sentence saying what
   changed, and the ticket id in parentheses. The check fails a title that does not name the
   branch's ticket.

   ```sh
   gh pr create --base dev --title "Content: The sell page has a shorter heading (T-230)" --body "Refs T-230"
   ```

6. **Stop.** Once the pull request is open, the bot's work is done. Do not wait for it and do not
   merge it yourself.

   `content-guard` shows `pending` straight away while the factory checks the copy: the guard
   first, then this repo's full release check, its `gate` lane (`bun run lint && bun run
   type-check`), run as a promotion runs it. That takes several minutes, longer than the bot
   should wait. When it passes, the factory merges the pull request itself, squashed at the
   commit that passed, with the pull request's title as the subject and the same `Refs` line as
   the body. Those carry the ticket id into the one commit that lands on `dev`, because a release
   refuses any ticket whose id it cannot find in that commit.

   Anything pushed to the branch later is checked afresh, and only that newer commit can merge.

## When the check fails

A failed `content-guard` says one of two things. `gh pr checks --json name,description` prints
it.

- **It names a file the guard refused, and why.** Fix that file on the branch and push again. The
  factory checks the new commit.
- **It says `the release check fails with this copy`.** The factory also comments on the pull
  request, naming the failing test and what it expected. That means the copy changed wording a
  test guards as approved. There are two ways on:
  - Put the approved words back and push. The factory checks the new commit.
  - Or file an engineering ticket through the intake, naming the pull request and the new
    sentence. Engineering's change brings that pull request's copy together with the updated
    test, in one pull request through the factory's QA. When it merges, the factory closes the
    content pull request as landed there, and the engineering ticket carries the content ticket.
    There is nothing to push, and do not merge or close the content pull request yourself.

Never work around the check.

## Never

- Never push to `dev` or `main` directly. Every change is a pull request.
- Never touch a path outside the two above, not even to fix something obviously broken. File a
  ticket for engineering instead.
- Never delete or rename a copy file.
- Never merge a pull request, including your own content pull requests. The factory merges those
  when the check passes.

## Rolling back

There is no undo button. A rollback is a new change carrying the earlier words:

1. File a new ticket through the intake saying what to put back and why.
2. Branch `marketing-content/T-<new ticket number>-revert-<slug>` from `origin/dev`.
3. Put the earlier text back by hand in the same files. `git log -p -- content/pages/sell.ts`
   shows what it said before.
4. Open the pull request exactly as above and stop. The factory checks and merges it like any
   other.

It reaches production on the next release, like any change. In an emergency Anthony can roll the
whole site back in Vercel at once.

## After the merge

The change is on `dev`, which is not production yet. When the pull request merges, headspace's
poller reads the ticket id in the branch name and moves the ticket to `done`, labeled
`content-lane`, as long as every file the pull request changed is inside the lane's paths. A file
outside them sends the ticket to `qa` for a person instead.

Ten minutes after the first content ticket reaches `done`, the factory ships the copy on a
release of its own, never behind engineering's (headspace T-607, T-615): it cuts
`content-release/<version>` from `main`, puts each content ticket's commit on it, and approves that
release once `content-guard` passed on each pull request and Vercel built the branch (`vercel.json`
builds `content-release/**` for exactly this, T-255). The promotion to `main` still runs this repo's
full gate first, and Vercel deploys `main`. Copy that cannot go that way goes with the next ordinary
release instead.

## The kill switch

The repository variable `CONTENT_AUTOMERGE` (Settings, then Secrets and variables, then Actions,
then Variables) pauses the lane. When it is `off`, `content-guard` fails every content pull request
with a message saying the lane is paused, so nothing merges. Any other value, or no variable at all,
leaves the lane open. Only Anthony changes it. When the check says the lane is paused, stop and
wait; do not retry in a loop.

## What checks a change

- **`content-guard`**: `tools/content-guard.mjs`, run by the headspace factory every minute on each
  open pull request into `dev` from a branch under `marketing-content/`, and posted as the
  `content-guard` commit status (headspace T-600, T-615; T-255 here, which retired the Actions
  workflow that used to run it). It refuses any path outside the lane, deletes, renames of a copy file,
  symlinks, executables, submodules, any file mode but a plain file, a branch without a ticket id,
  a title that does not name the branch's ticket, and a copy file that is anything but the shape
  above. It reads the files through GitHub's API and never runs them. It runs the copy of itself
  already on `dev`, so a pull request that edits the guard cannot change its own result. Its
  tests: `bun test ./tools/test-content-guard*.mjs`, which CI also runs on every pull request.
- **`Lint, type-check, build`**, from `.github/workflows/ci.yml`, on every pull request into `dev`:
  the type check (each file `satisfies` its schema's type), `bun run content:check` (every copy
  file against its zod schema: no missing or extra field, no em or en dash, a description of at
  most 230 characters, links to pages that exist, no unknown `{token}`) and the build.
  `content-guard` does not run these, so a change can pass the guard and still fail here.
- **The build again**, before Vercel deploys `main`, which runs `content:check` first, so a copy
  file that fails it cannot ship.

A pull request from any other branch that touches those folders shows `content-guard` as skipped.
That is not a pass, and the factory does not merge it.
