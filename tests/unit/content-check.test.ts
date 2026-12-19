import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkContent } from "@/content/check";

// T-207: content:check is what stands between a bot's copy and a broken
// build. Each case writes a content folder of its own and checks it against
// the real schemas and the real app routes.
const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const SCHEMAS = path.join(ROOT, "src/content/schema");
const APP = path.join(ROOT, "src/app");
const made: string[] = [];
afterAll(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })));

// A content folder holding copies of the named files from content/, each with
// its change applied to its text. The folder sits inside the repo so each
// file's `@/` import resolves.
function fixture(files: Record<string, (text: string) => string>): string {
  const dir = mkdtempSync(path.join(ROOT, "tests/unit/.content-fixture-"));
  made.push(dir);
  for (const [file, change] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    const real = readFileSync(path.join(ROOT, "content", file), "utf8");
    writeFileSync(path.join(dir, file), change(real));
  }
  return dir;
}
const sellWith = (change: (text: string) => string) => fixture({ "pages/sell.ts": change });
const same = (text: string) => text;

// Each change below finds its place by the file's keys, never by its words,
// so a copy change cannot fail this file (T-221).
/** `words` put at the start of the string the pattern ends at, as `key: "` or `key: ["`. */
const prefix = (at: RegExp, words: string) => (text: string) => {
  if (!at.test(text)) throw new Error(`no ${at} in the fixture`);
  return text.replace(at, (m) => `${m}${words} `);
};
/** The file's first description, its page's or its list's first entry's, replaced. */
const withDescription = (words: string) => (text: string) =>
  text.replace(/(^|\s)description:\s*"[^"]*"/, `$1description: "${words}"`);
/** The file's hrefs, in order, replaced by those given. */
const withHrefs = (...hrefs: string[]) => (text: string) => {
  let n = 0;
  return text.replace(/href: "[^"]*"/g, (m) => (n < hrefs.length ? `href: "${hrefs[n++]}"` : m));
};
const words = (n: number) => "Honest local advice. ".repeat(20).slice(0, n);
const EYEBROW = /eyebrow: "/;

async function check(contentDir: string) {
  const warnings: string[] = [];
  const problems = await checkContent({
    contentDir,
    lockedDir: path.join(tmpdir(), "no-locked-content-here"),
    schemaDir: SCHEMAS,
    appDir: APP,
    warn: (w) => warnings.push(w),
  });
  return { problems, warnings };
}

describe("content:check", () => {
  test("the real content folder passes", async () => {
    const { problems } = await check(path.join(ROOT, "content"));
    expect(problems).toEqual([]);
  });

  test("an unchanged copy passes, warning about a description only past 160 characters", async () => {
    expect((await check(sellWith(same))).problems).toEqual([]);
    const long = await check(sellWith(withDescription(words(177))));
    expect(long.problems).toEqual([]);
    expect(long.warnings).toEqual(["content/pages/sell.ts: the description is 177 characters; search results cut it off past about 160"]);
    const short = await check(sellWith(withDescription(words(150))));
    expect(short.warnings).toEqual([]);
  });

  test("refuses an unknown token", async () => {
    const { problems } = await check(sellWith(prefix(EYEBROW, "Call {phone}")));
    expect(problems.join("\n")).toContain("unknown token {phone}");
  });

  test("refuses an em dash and an en dash", async () => {
    for (const dash of ["—", "–"]) {
      const { problems } = await check(sellWith(prefix(EYEBROW, `Sellers ${dash}`)));
      expect(problems.join("\n")).toContain("an em or en dash in copy");
    }
  });

  test("refuses a description past 230 characters", async () => {
    const { problems } = await check(sellWith(withDescription(words(231))));
    expect(problems.join("\n")).toContain("the description is 231 characters; the limit is 230");
  });

  test("refuses a link to a page the site does not have", async () => {
    const { problems } = await check(sellWith(withHrefs("/no-such-page")));
    expect(problems.join("\n")).toContain('"/no-such-page" is not a page on the site');
  });

  test("refuses a key no code reads, and a missing one", async () => {
    const extra = await check(sellWith((t) => t.replace(/\n(\s*)eyebrow:/, '\n$1subtitle: "x",\n$1eyebrow:')));
    expect(extra.problems.join("\n")).toContain("subtitle");
    const missing = await check(sellWith((t) => t.replace(/\n\s*eyebrow: "[^"]*",/, "")));
    expect(missing.problems.join("\n")).toContain("eyebrow");
  });

  test("refuses an updated that is not a date", async () => {
    const { problems } = await check(sellWith((t) => t.replace(/updated: "[^"]*"/, 'updated: "December 1"')));
    expect(problems.join("\n")).toContain("updated");
  });

  test("refuses a file no schema reads", async () => {
    const dir = sellWith((t) => t);
    writeFileSync(path.join(dir, "pages/mystery.ts"), "export default {};\n");
    writeFileSync(path.join(dir, "notes.md"), "hello\n");
    const { problems } = await check(dir);
    expect(problems).toContain("content/pages/mystery.ts: not a content file; content/README.md says what lives where");
    expect(problems).toContain("content/notes.md: not a content file; content/README.md says what lives where");
  });
});

// T-221: the copy rules end to end tests held, which ran only at the
// promotion's gate after a bot's change had merged, are content:check's now,
// so they fail the bot's pull request instead.
describe("content:check holds the copy rules the end to end tests held", () => {
  test("refuses instant or address-aware on /about", async () => {
    expect((await check(fixture({ "pages/about.ts": same }))).problems).toEqual([]);
    for (const word of ["instant", "address-aware"]) {
      const { problems } = await check(fixture({ "pages/about.ts": prefix(/body: \[\s*\[\s*"/, word) }));
      expect(problems.join("\n")).toContain(`"${word}" in body.0.0; /about promises only what is live`);
    }
  });

  test("refuses instant on /home-value, except in what shows only while the instant estimate is live", async () => {
    const live = await check(fixture({ "pages/home-value.ts": same }));
    expect(live.problems).toEqual([]);
    const { problems } = await check(fixture({ "pages/home-value.ts": prefix(/coverage: \[\s*"/, "Instant") }));
    expect(problems).toEqual([
      expect.stringContaining('"Instant" in coverage.0; /home-value promises no instant estimate'),
    ]);
  });

  test("refuses southeast Wisconsin on /home-value", async () => {
    const { problems } = await check(fixture({ "pages/home-value.ts": prefix(/faq: \{\s*heading: "/, "Southeast Wisconsin") }));
    expect(problems.join("\n")).toContain('"Southeast Wisconsin" in faq.heading');
  });

  test("holds /buy's and /northwoods' descriptions to 70 to 160 characters", async () => {
    for (const file of ["pages/buy.ts", "pages/northwoods.ts"]) {
      expect((await check(fixture({ [file]: same }))).problems).toEqual([]);
      for (const n of [69, 161]) {
        const { problems } = await check(fixture({ [file]: withDescription(words(n)) }));
        expect(problems.join("\n")).toContain(`content/${file}: the description is ${n} characters; it must be 70 to 160`);
      }
      expect((await check(fixture({ [file]: withDescription(words(70)) }))).problems).toEqual([]);
    }
  });

  test("holds the site's own description, the home page's, under 160 characters", async () => {
    expect((await check(fixture({ "site/seo.ts": withDescription(words(159)) }))).problems).toEqual([]);
    const { problems } = await check(fixture({ "site/seo.ts": withDescription(words(160)) }));
    expect(problems.join("\n")).toContain("content/site/seo.ts: the description of the site is 160 characters; it must be at most 159");
  });

  test("measures each issue's description, and holds it to 160 characters", async () => {
    const { problems } = await check(fixture({ "newsletter/issues.ts": withDescription(words(161)) }));
    expect(problems.join("\n")).toContain("content/newsletter/issues.ts: the description of 2026-12 is 161 characters; it must be at most 160");
  });

  test("measures each post's description: a warning past 160, a failure past 230", async () => {
    const long = await check(fixture({ "blog/posts.ts": withDescription(words(170)) }));
    expect(long.problems).toEqual([]);
    expect(long.warnings.join("\n")).toContain("content/blog/posts.ts: the description of cedarburg-market-nov-2026 is 170 characters");
    const { problems } = await check(fixture({ "blog/posts.ts": withDescription(words(231)) }));
    expect(problems.join("\n")).toContain("the description of cedarburg-market-nov-2026 is 231 characters; the limit is 230");
  });
});

describe("content:check reads a post's or an issue's link against its list", () => {
  const withLists = (files: Record<string, (text: string) => string>) =>
    fixture({ "blog/posts.ts": same, "newsletter/issues.ts": same, ...files });

  test("a post or an issue the list has passes, as does a fixed page beside them", async () => {
    const post = (await import("@content/blog/posts")).default.posts[0].slug;
    const issue = (await import("@content/newsletter/issues")).default.issues[0].slug;
    const { problems } = await check(
      withLists({ "pages/sell.ts": withHrefs(`/blog/${post}`, `/newsletter/${issue}`, "/newsletter/confirmed") }),
    );
    expect(problems).toEqual([]);
  });

  test("refuses a post or an issue the list does not have", async () => {
    const { problems } = await check(withLists({ "pages/sell.ts": withHrefs("/blog/no-such-post", "/newsletter/1999-01") }));
    expect(problems).toContain('content/pages/sell.ts: "/blog/no-such-post" is not a post in content/blog/posts.ts');
    expect(problems).toContain('content/pages/sell.ts: "/newsletter/1999-01" is not an issue in content/newsletter/issues.ts');
  });
});

// T-278: a /sell FAQ answer may be a list of runs, so it can link a post.
describe("content:check reads a /sell FAQ answer that holds a link", () => {
  /** The file's last FAQ answer, its words kept and a link to `href` after them. */
  const lastAnswerLinking = (href: string) => (text: string) => {
    const at = [...text.matchAll(/(\s)a: "([^"]*)"/g)].at(-1);
    if (!at || at.index === undefined) throw new Error("no answer in the fixture");
    const runs = `${at[1]}a: ["${at[2]} ", { text: "how I price a Germantown home", href: "${href}" }, "."]`;
    return text.slice(0, at.index) + runs + text.slice(at.index + at[0].length);
  };
  const withLists = (sell: (text: string) => string) =>
    fixture({ "blog/posts.ts": same, "newsletter/issues.ts": same, "pages/sell.ts": sell });

  test("an answer linking a post the list has passes", async () => {
    const post = (await import("@content/blog/posts")).default.posts.at(-1)!.slug;
    const { problems } = await check(withLists(lastAnswerLinking(`/blog/${post}`)));
    expect(problems).toEqual([]);
  });

  test("an answer linking a post the list does not have is refused", async () => {
    const { problems } = await check(withLists(lastAnswerLinking("/blog/no-such-post")));
    expect(problems).toContain('content/pages/sell.ts: "/blog/no-such-post" is not a post in content/blog/posts.ts');
  });
});

describe("content:check reads call and text links", () => {
  test("refuses an unknown token in a link, and a link with no number", async () => {
    expect((await check(sellWith(withHrefs("tel:{cell}", "sms:{cell}?body=Hi Anthony, ")))).problems).toEqual([]);
    const unknown = await check(sellWith(withHrefs("tel:{phone}")));
    expect(unknown.problems.join("\n")).toContain("unknown token {phone} in a link");
    const wordy = await check(sellWith(withHrefs("tel:call me")));
    expect(wordy.problems.join("\n")).toContain('a call or text link names its number as {cell}, {office} or in digits, not "call me"');
  });
});

describe("content:check on src/content/locked", () => {
  test("the real locked folder passes, its README read by people and skipped by the check", async () => {
    const problems = await checkContent({
      contentDir: path.join(ROOT, "content"),
      lockedDir: path.join(ROOT, "src/content/locked"),
      schemaDir: SCHEMAS,
      appDir: APP,
    });
    expect(problems).toEqual([]);
  });
});
