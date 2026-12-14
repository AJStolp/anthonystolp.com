/**
 * Tests for tools/content-guard.mjs (T-208).
 *
 *   bun test ./tools/test-content-guard*.mjs
 *
 * bun's runner, run by its path because these files are not named *.test.*, so `bun run test`
 * (./src and ./tests/unit) never picks them up. The guard itself is a plain .mjs file that runs on
 * the bare GitHub runner under Node with no install, so these tests import nothing but it.
 * ci.yml's `Lint, type-check, build` job runs them on every PR into dev or main.
 *
 * decide() is the policy, so these cases drive it directly, and scanCopy() is the reading of a
 * copy file. run() against a fake GitHub API is in tools/test-content-guard-run.mjs; quoting and the
 * workflow file's own shape are in tools/test-content-guard-workflow.mjs.
 */
import { describe, test, expect } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { decide, isCopyFile, scanCopy } from "./content-guard.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const REPO = "AJStolp/anthonystolp.com";
const BRANCH = "marketing-content/T-230-sell-page-title";
const TITLE = "Content: The sell page has a shorter title (T-230)";

const PAGE = `import type { Page } from "@/content/schema/page";

export default {
  seo: { title: "Sell", description: "Selling a home in Cedarburg, with Anthony Stolp." },
} satisfies Page;
`;

/** A PR into dev from a content branch, with the given files. */
function contentPR(files, overrides = {}) {
  return { baseRef: "dev", baseRepo: REPO, headRef: BRANCH, headRepo: REPO, title: TITLE, automerge: undefined, files, ...overrides };
}
const added = (filename, extra = {}) => ({
  filename,
  status: "added",
  mode: "100644",
  ...(filename.endsWith(".ts") ? { text: PAGE } : {}),
  ...extra,
});
const reasons = (verdict) => verdict.problems.map((p) => `${p.path}: ${p.reason}`);
const copy = (body, imports = 'import type { Page } from "@/content/schema/page";\n') => `${imports}export default ${body} satisfies Page;\n`;

describe("passes", () => {
  test("an edited page under content/ passes", () => {
    const v = decide(contentPR([{ ...added("content/pages/sell.ts"), status: "modified" }]));
    expect(v).toEqual({ ok: true, problems: [] });
  });

  test("a new file deep in content/ passes", () => {
    expect(decide(contentPR([added("content/blog/2027/spring-market-update.ts")])).ok).toBe(true);
  });

  test("a draft under drafts/ passes", () => {
    expect(decide(contentPR([added("drafts/spring-open-house-2027.md")])).ok).toBe(true);
  });

  test("a rename inside drafts/ passes", () => {
    const v = decide(contentPR([{ filename: "drafts/b.md", previous_filename: "drafts/a.md", status: "renamed", mode: "100644" }]));
    expect(reasons(v)).toEqual([]);
  });

  test("a revert branch with its own ticket passes", () => {
    const v = decide(contentPR([added("content/pages/sell.ts")], {
      headRef: "marketing-content/T-231-revert-sell-page-title",
      title: "Content: Put the sell page title back (T-231)",
    }));
    expect(v.ok).toBe(true);
  });

  test("the kill switch set to anything but off leaves the lane open", () => {
    for (const automerge of [undefined, "", "on", "true"]) expect(decide(contentPR([added("drafts/x.md")], { automerge })).ok).toBe(true);
  });
});

describe("branch rule", () => {
  test.each([
    ["marketing-content/sell-page-title", "no ticket id"],
    ["marketing-content/T-about", "no ticket number"],
    ["marketing-content/T-12", "no slug"],
    ["marketing-content/T-12-", "an empty slug"],
    ["marketing-content/T-12-About", "uppercase"],
    ["marketing-content/T-12-a_b", "an underscore"],
    ["marketing-content/T-12-a/b", "a second slash"],
    ["marketing-content/t-12-a", "a lowercase t"],
  ])("%s fails: %s", (headRef) => {
    const v = decide(contentPR([added("drafts/x.md")], { headRef }));
    expect(v.ok).toBe(false);
    expect(reasons(v)).toEqual([
      `(branch): ${JSON.stringify(headRef)} must be marketing-content/T-<ticket number>-<slug>, in lowercase letters, digits and hyphens: releases are built from tickets, so a change with no ticket never ships`,
    ]);
  });

  test.each([
    ["no ticket at all", "Content: The sell page has a shorter title"],
    ["another ticket", "Content: The sell page has a shorter title (T-229)"],
    ["a longer number starting the same", "Content: The sell page has a shorter title (T-2301)"],
    ["the number inside another id", "Content: sell (AT-230)"],
    ["an empty title", ""],
  ])("a title with %s fails, so the squash merge cannot carry the wrong ticket", (_, title) => {
    expect(reasons(decide(contentPR([added("drafts/x.md")], { title })))).toEqual([
      '(title): the PR title must name the branch\'s ticket, T-230, as in "Content: <plain sentence> (T-230)"',
    ]);
  });

  test.each(["Content: T-230 shorter sell title", "Content: The sell page has a shorter title (T-230)", "T-230"])("the title %p passes", (title) => {
    expect(decide(contentPR([added("drafts/x.md")], { title })).ok).toBe(true);
  });

  test.each(["feature/T-12-x", "marketing-content", "marketing-content-T-12-x", "dev"])("%s fails as not a content branch", (headRef) => {
    expect(reasons(decide(contentPR([added("drafts/x.md")], { headRef })))).toEqual([
      `(branch): ${JSON.stringify(headRef)} is not a content branch; this guard judges marketing-content/ branches only`,
    ]);
  });

  test("a PR into main fails", () => {
    expect(reasons(decide(contentPR([added("drafts/x.md")], { baseRef: "main" })))).toEqual(['(branch): a content PR targets dev, not "main"']);
  });

  test.each([["someone/anthonystolp.com"], [null]])("a PR from the fork %p fails", (headRepo) => {
    expect(reasons(decide(contentPR([added("drafts/x.md")], { headRepo })))).toEqual([
      `(branch): a content PR comes from a branch of ${REPO}, not from ${JSON.stringify(headRepo)}`,
    ]);
  });
});

describe("kill switch", () => {
  test.each(["off", "OFF", " off\n"])("CONTENT_AUTOMERGE=%p fails every content PR, saying the lane is paused", (automerge) => {
    const v = decide(contentPR([added("drafts/x.md")], { automerge }));
    expect(v.ok).toBe(false);
    expect(v.problems).toHaveLength(1);
    expect(v.problems[0].path).toBe("(lane)");
    expect(v.problems[0].reason).toMatch(/^the content lane is paused: the repository variable CONTENT_AUTOMERGE is off/);
  });
});

describe("refused paths", () => {
  test.each([
    "src/app/sell/page.tsx",
    "src/content/schema/sell.ts",
    "src/content/schema/shared.ts",
    "src/content/load.ts",
    "src/content/check.ts",
    "src/content/tokens.ts",
    "src/content/locked/reviews.ts",
    "src/content/locked/legal/privacy.ts",
    "src/lib/agent-profile.ts",
    "supabase/migrations/0100_x.sql",
    "package.json",
    "bun.lock",
    "next.config.ts",
    "tsconfig.json",
    ".env",
    ".env.local",
    "vercel.json",
    "public/images/content/x.png",
    ".github/workflows/content-guard.yml",
    ".github/workflows/ci.yml",
    ".github/CODEOWNERS",
    "tools/content-guard.mjs",
    "tools/content-check.ts",
    "security-exceptions.json",
    "AGENTS.md",
    "docs/agents/content-lane.md",
    "content/README.md",
    "drafts/README.md",
    "content/pages/sell.tsx",
    "content/pages/sell.js",
    "content/pages/sell.mjs",
    "content/pages/sell.json",
    "content/pages/sell.d.ts",
    "content/pages/Sell.ts",
    "content/pages/.hidden.ts",
    "content/.env.ts",
    "content/pages/a b.ts",
    "content/pages/a\n::error::x.ts",
    "content/pages/sell.ts/x.ts",
    "drafts/x.mdx",
    "drafts/x.html",
    "drafts/nested/x.md",
    "drafts/Draft.md",
    "x/content/pages/sell.ts",
    "contents/x.ts",
    "src/content/pages/sell.ts",
  ])("%p fails as outside the lane", (path) => {
    const v = decide(contentPR([{ filename: path, status: "added", mode: "100644", text: PAGE }]));
    expect(v.ok).toBe(false);
    expect(v.problems[0]).toEqual({
      path,
      reason: "outside the content lane (only content/**/*.ts and drafts/*.md, named in lowercase letters, digits and hyphens, may change)",
    });
  });

  test.each(["content/locked/reviews.ts", "content/locked/legal/privacy.ts"])("%p fails: locked copy is engineering's, even under content/", (path) => {
    const v = decide(contentPR([added(path)]));
    expect(reasons(v)).toEqual([`${path}: content/locked/ is not the content lane's: reviews and legal copy are engineering's, in src/content/locked/`]);
  });

  test("only the offending file is reported when good and bad files are mixed", () => {
    const v = decide(contentPR([added("content/pages/sell.ts"), added("src/lib/agent-profile.ts"), added("drafts/x.md")]));
    expect(v.problems.map((p) => p.path)).toEqual(["src/lib/agent-profile.ts"]);
  });

  test("a PR with no files fails", () => {
    expect(reasons(decide(contentPR([])))).toEqual(["(files): the PR changes no files"]);
  });
});

describe("modes and change types", () => {
  test.each([
    ["120000", "a symlink"],
    ["100755", "an executable"],
    ["160000", "a submodule"],
    ["040000", "mode 040000"],
    [null, "not found in the head tree"],
  ])("mode %p fails as %s", (mode, what) => {
    expect(reasons(decide(contentPR([added("drafts/x.md", { mode })])))).toEqual([`drafts/x.md: must be a regular file, but is ${what}`]);
  });

  test("a symlinked copy file is refused without its text being needed", () => {
    const v = decide(contentPR([{ filename: "content/pages/sell.ts", status: "added", mode: "120000" }]));
    expect(reasons(v)).toEqual(["content/pages/sell.ts: must be a regular file, but is a symlink"]);
  });

  test("a mode only change fails", () => {
    const v = decide(contentPR([{ filename: "drafts/x.md", status: "changed", mode: "100644" }]));
    expect(reasons(v)).toEqual(["drafts/x.md: mode changes are not allowed in the content lane"]);
  });

  test.each(["content/pages/sell.ts", "drafts/old.md"])("deleting %s fails", (path) => {
    const v = decide(contentPR([{ filename: path, status: "removed", mode: null }]));
    expect(reasons(v)).toEqual([`${path}: deletes are not allowed in the content lane`]);
  });

  test("a rename out of the lane fails on the new path", () => {
    const v = decide(contentPR([{ filename: "src/x.md", previous_filename: "drafts/x.md", status: "renamed", mode: "100644" }]));
    expect(v.problems.map((p) => p.path)).toEqual(["src/x.md"]);
  });

  test("a rename from code into the lane fails on the old path, since it removes the code file", () => {
    const v = decide(contentPR([{ filename: "drafts/x.md", previous_filename: "src/lib/x.md", status: "renamed", mode: "100644" }]));
    expect(v.problems.map((p) => p.path)).toEqual(["src/lib/x.md"]);
  });

  test("renaming a copy file fails, since a page imports it by its old path", () => {
    const v = decide(contentPR([{ ...added("content/pages/b.ts"), previous_filename: "content/pages/a.ts", status: "renamed" }]));
    expect(reasons(v)).toEqual(["content/pages/a.ts: renaming a copy file deletes the file a page imports; edit it in place"]);
  });

  test("an unrecognized change status fails closed", () => {
    const v = decide(contentPR([{ filename: "drafts/x.md", status: "mystery", mode: "100644" }]));
    expect(reasons(v)).toEqual(['drafts/x.md: unrecognized change status "mystery"']);
  });

  test("a copy file whose text was not read fails closed", () => {
    const v = decide(contentPR([{ filename: "content/pages/sell.ts", status: "modified", mode: "100644" }]));
    expect(reasons(v)).toEqual(["content/pages/sell.ts: its text could not be read, so it cannot be checked"]);
  });
});

describe("copy files are read, never run: scanCopy()", () => {
  test("the shape every copy file has passes", () => {
    expect(scanCopy(PAGE)).toEqual([]);
  });

  test("a richer file passes: arrays, nested objects, quoted keys, comments, inserts, numbers, booleans", () => {
    const text = `// The sell page.
import type { SellPage, Page as P } from "@/content/schema/page";
import type { Link } from "@/content/schema/shared";

/* Words only. */
export default {
  "seo": { title: 'It\\'s "ours"', description: "Call {cell}; (not code) process fetch eval \`tick\` new require()" },
  body: [
    { kind: "p", runs: ["See the ", { text: "home value", href: "/home-value", strong: true }, "."] },
    { kind: "p", runs: [{ text: "Cedarburg", em: true }] },
    { kind: "list", ordered: false, items: [], weight: 1.5, empty: null },
  ],
  process: "a key may be any name; only values are checked",
  new: "so may this",
} satisfies P;
`;
    expect(scanCopy(text)).toEqual([]);
  });

  test("every copy file in this repo passes, so an engineering move that breaks the grammar fails here", () => {
    const files = readdirSync(join(ROOT, "content"), { recursive: true })
      .map((f) => `content/${f}`)
      .filter(isCopyFile);
    expect(files).toContain("content/pages/sell.ts");
    for (const f of files) expect([f, scanCopy(readFileSync(join(ROOT, f), "utf8"))]).toEqual([f, []]);
  });

  test("a top level array fails: the default export is one object literal", () => {
    expect(scanCopy('import type { BlogList } from "@/content/schema/blog";\nexport default [{ slug: "a" }] satisfies BlogList;')).toEqual([
      "expected `{` (the default export is an object literal) at line 2, found `[`",
    ]);
  });

  test.each([
    ["process", '{ a: process.env.SECRET }', "`process` (the environment) at line 2"],
    ["fetch", '{ a: fetch }', "`fetch` (a network call) at line 2"],
    ["eval", '{ a: eval }', "`eval` at line 2"],
    ["Function", '{ a: Function }', "`Function` (a code constructor) at line 2"],
    ["require", '{ a: require }', "`require` at line 2"],
    ["new", '{ a: new Date }', "`new` (a constructor) at line 2"],
    ["globalThis", '{ a: globalThis }', "`globalThis` at line 2"],
    ["a template string", "{ a: `x` }", "a template string (backtick) at line 2"],
    ["a dynamic import", '{ a: import ("x") }', "a dynamic `import(` at line 2"],
    ["a call", '{ a: f() }', "a parenthesis at line 2, which a call needs; a copy file holds values only"],
    ["a getter", "{ get a() { return 1; } }", "a parenthesis at line 2, which a call needs; a copy file holds values only"],
    ["an arrow", '{ a: x => 1 }', 'an unexpected character "=" at line 2; a copy file has no operators'],
    ["a spread", '{ ...x }', 'an unexpected character "." at line 2; a copy file has no operators'],
    ["concatenation", '{ a: "x" + "y" }', 'an unexpected character "+" at line 2; a copy file has no operators'],
    ["a regex", '{ a: /x/ }', 'an unexpected character "/" at line 2; a copy file has no operators'],
    ["an escaped name", '{ a: \\u0070rocess }', "a backslash outside a string at line 2"],
  ])("%s fails", (_, body, reason) => {
    expect(scanCopy(copy(body))).toContain(reason);
  });

  test.each([
    ["a value import", 'import { Page } from "@/content/schema/page";\n', "expected `type` (a copy file imports types only: `import type { ... }`) at line 1, found `{`"],
    ["a type import from elsewhere", 'import type { Page } from "@/lib/packages";\n', 'an import from "@/lib/packages" at line 1; a copy file imports types from "@/content/schema/<name>" only'],
    ["a relative import", 'import type { Page } from "../schema";\n', 'an import from "../schema" at line 1; a copy file imports types from "@/content/schema/<name>" only'],
    ["the schema folder itself", 'import type { Page } from "@/content/schema";\n', 'an import from "@/content/schema" at line 1; a copy file imports types from "@/content/schema/<name>" only'],
    ["a nested schema path", 'import type { Page } from "@/content/schema/a/b";\n', 'an import from "@/content/schema/a/b" at line 1; a copy file imports types from "@/content/schema/<name>" only'],
    ["another copy file", 'import type { Page } from "@content/pages/sell";\n', 'an import from "@content/pages/sell" at line 1; a copy file imports types from "@/content/schema/<name>" only'],
    ["the locked copy", 'import type { Page } from "@/content/locked/reviews";\n', 'an import from "@/content/locked/reviews" at line 1; a copy file imports types from "@/content/schema/<name>" only'],
    ["a lookalike module", 'import type { Page } from "@/content/schema-evil";\n', 'an import from "@/content/schema-evil" at line 1; a copy file imports types from "@/content/schema/<name>" only'],
    ["a side effect import", 'import "@/content/schema";\nimport type { Page } from "@/content/schema/page";\n', "expected `type` (a copy file imports types only: `import type { ... }`) at line 1, found a string"],
    ["a default type import", 'import type Page from "@/content/schema/page";\n', "expected `{` at line 1, found `Page`"],
  ])("%s fails", (_, imports, reason) => {
    expect(scanCopy(copy('{ a: "x" }', imports))).toEqual([reason]);
  });

  test("a type import from a schema module passes", () => {
    expect(scanCopy(copy('{ a: "x" }', 'import type { Page } from "@/content/schema/sell-page";\n'))).toEqual([]);
  });

  test.each([
    ["a second statement", copy('{ a: "x" }') + 'export default { b: "y" } satisfies Page;\n', "expected the end of the file (a copy file is one `export default` statement) at line 3, found `export`"],
    ["a statement before the export", 'import type { Page } from "@/content/schema/page";\nconst a = "x";\nexport default { a } satisfies Page;\n', "an unexpected character \"=\" at line 2; a copy file has no operators"],
    ["no satisfies", 'import type { Page } from "@/content/schema/page";\nexport default { a: "x" };\n', "expected `satisfies <Type>` at line 2, found `;`"],
    ["as instead of satisfies", 'import type { Page } from "@/content/schema/page";\nexport default { a: "x" } as Page;\n', "expected `satisfies <Type>` at line 2, found `as`"],
    ["a type it does not import", copy('{ a: "x" }').replace("satisfies Page", "satisfies Other"), '`satisfies Other` at line 2 names a type the file does not import from "@/content/schema/<name>"'],
    ["a default that is a name", 'import type { Page } from "@/content/schema/page";\nexport default page satisfies Page;\n', "expected `{` (the default export is an object literal) at line 2, found `page`"],
    ["a default that is a string", 'import type { Page } from "@/content/schema/page";\nexport default "x" satisfies Page;\n', "expected `{` (the default export is an object literal) at line 2, found a string"],
    ["a named export", 'import type { Page } from "@/content/schema/page";\nexport const a = { a: "x" } satisfies Page;\n', "an unexpected character \"=\" at line 2; a copy file has no operators"],
    ["a value that is a name", copy("{ a: undefined }"), "expected a value (an object, array, string, number, true, false or null) at line 2, found `undefined`"],
    ["a shorthand property", copy("{ a }"), "expected `:` (every key has a written value; no shorthand, spread or method) at line 2, found `}`"],
    ["a computed key", copy('{ ["a"]: "x" }'), "expected a key (a name or a string) at line 2, found `[`"],
    ["a __proto__ key", copy('{ __proto__: { a: "x" } }'), "the key `__proto__` at line 2"],
    ["a constructor key", copy('{ "constructor": "x" }'), "the key `constructor` at line 2"],
    ["an unclosed object", 'import type { Page } from "@/content/schema/page";\nexport default { a: "x" ', "expected `,` or `}` at the end of the file, found the end of the file"],
    ["an empty file", "", "expected `export default` at the end of the file, found the end of the file"],
  ])("%s fails", (_, text, reason) => {
    expect(scanCopy(text)).toEqual([reason]);
  });

  test.each([
    ["an unclosed string", copy('{ a: "x }'), "an unclosed string at line 2"],
    ["an unclosed comment", copy('{ a: "x" } /*'), "an unclosed comment at line 2"],
    ["a byte order mark", "﻿" + PAGE, "an unexpected character U+FEFF at line 1; a copy file has no operators"],
    ["a non breaking space outside a string", copy('{ a: "x" }'), "an unexpected character U+00A0 at line 2; a copy file has no operators"],
  ])("%s fails", (_, text, reason) => {
    expect(scanCopy(text)).toContain(reason);
  });

  test("nesting past the limit fails rather than overflowing the stack", () => {
    const deep = "{ a: ".repeat(100) + "1" + " }".repeat(100);
    expect(scanCopy(copy(deep))[0]).toMatch(/^values nested more than 40 deep/);
  });

  test("decide() reports a copy file's problems against its path", () => {
    const v = decide(contentPR([added("content/pages/sell.ts", { text: copy("{ a: fetch() }") })]));
    expect(reasons(v)).toEqual([
      "content/pages/sell.ts: not plain copy: `fetch` (a network call) at line 2",
      "content/pages/sell.ts: not plain copy: a parenthesis at line 2, which a call needs; a copy file holds values only",
      "content/pages/sell.ts: not plain copy: a parenthesis at line 2, which a call needs; a copy file holds values only",
    ]);
  });

  test("a draft's text is never read, so code in Markdown does not matter", () => {
    expect(decide(contentPR([added("drafts/x.md", { text: "```js\nfetch(process.env.X)\n```" })])).ok).toBe(true);
  });
});
