#!/usr/bin/env bun
/**
 * Tests for tools/content-guard.mjs.
 *
 *   bun tools/test-content-guard.mjs
 *
 * Reads the real post list, issue list and issue words from this checkout, so
 * a change to how those files are written that the guard cannot read fails
 * here instead of failing the first content pull request. Then makes
 * deliberate bad edits to them, and expects each one to be refused, and a
 * plain wording or metadata edit to pass. Last, it runs the guard end to end
 * over a throwaway git repository.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkPullRequest, isContentBranch } from "./content-guard.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const GUARD = path.join(REPO, "tools", "content-guard.mjs");
const read = (p) => fs.readFileSync(path.join(REPO, p), "utf8");

let pass = 0;
let fail = 0;
const is = (name, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) {
    pass++;
    console.log(`ok   ${name}`);
  } else {
    fail++;
    console.log(`FAIL ${name}\n       expected ${JSON.stringify(expected)}\n       actual   ${JSON.stringify(actual)}`);
  }
};

const ISSUE = "src/app/newsletter/2026-12/content.ts";
const NEWS = "src/lib/newsletter-issues.ts";
const BLOG = "src/lib/blog-posts.ts";
const NEWS_DATE = "src/app/newsletter/2026-12/content-date.ts";

const baseFiles = {
  [ISSUE]: read(ISSUE),
  [NEWS]: read(NEWS),
  [BLOG]: read(BLOG),
  [NEWS_DATE]: read(NEWS_DATE),
};
// Pages that exist, so a list entry can point at one.
const pages = new Set(
  ["src/app/newsletter/2026-12/page.tsx", "src/app/blog/cedarburg-market-nov-2026/page.tsx"].filter((p) =>
    fs.existsSync(path.join(REPO, p)),
  ),
);

const change = (p, status = "M", oldMode = "100644", newMode = "100644") => ({ path: p, status, oldMode, newMode });

// Runs the guard on one pull request: the files in `edits` replace the base's.
function verdict(changes, edits = {}, extraPages = []) {
  const head = { ...baseFiles, ...edits };
  return checkPullRequest({
    changes,
    readBase: (p) => baseFiles[p] ?? null,
    readHead: (p) => head[p] ?? (pages.has(p) || extraPages.includes(p) ? "page" : null),
  });
}
const passes = (problems) => problems.length === 0;
const mentions = (problems, text) => problems.some((p) => p.includes(text));

console.log("branches");
is("marketing-content", isContentBranch("marketing-content"), true);
is("marketing-content/<slug>", isContentBranch("marketing-content/river-report-jan"), true);
is("dev is not a content branch", isContentBranch("dev"), false);
is("a look-alike is not", isContentBranch("marketing-content-evil"), false);
is("case matters", isContentBranch("Marketing-Content"), false);

console.log("\nthe repo's own files are readable, unchanged files pass");
is("issue words as they are", passes(verdict([change(ISSUE)])), true);
is("issue list as it is", passes(verdict([change(NEWS)])), true);
is("blog list as it is", passes(verdict([change(BLOG)])), true);
is("issue date as it is", passes(verdict([change(NEWS_DATE)])), true);

console.log("\ncontent edits that should pass");
is(
  "reword a paragraph in an issue",
  passes(verdict([change(ISSUE)], { [ISSUE]: baseFiles[ISSUE].replace("103 homes", "104 homes") })),
  true,
);
is(
  "new content date",
  passes(verdict([change(NEWS_DATE)], { [NEWS_DATE]: baseFiles[NEWS_DATE].replace(/\d{4}-\d{2}-\d{2}/, "2026-12-09") })),
  true,
);
is(
  "new subject line in the issue list",
  passes(verdict([change(NEWS)], { [NEWS]: baseFiles[NEWS].replace(/subject: "[^"]*"/, 'subject: "A new subject"') })),
  true,
);
is(
  "new description in the blog list",
  passes(verdict([change(BLOG)], { [BLOG]: baseFiles[BLOG].replace(/description:\n\s+"[^"]*"/, 'description:\n      "A shorter description."') })),
  true,
);
is(
  "a new image and a draft",
  passes(verdict([change("public/images/content/cedarburg-fall.webp", "A", "000000"), change("drafts/jan-update.md", "A", "000000")])),
  true,
);
is("deleting a draft", passes(verdict([change("drafts/old.md", "D", "100644", "000000")])), true);

console.log("\nchanges that should be refused");
const refused = (name, problems, text) => {
  is(`${name} is refused`, !passes(problems), true);
  if (text) is(`${name} says why`, mentions(problems, text), true);
};
refused("a component", verdict([change("src/components/LeadForm.tsx")]), "outside the content allowlist");
refused("a blog page", verdict([change("src/app/blog/cedarburg-market-nov-2026/page.tsx")]), "outside the content allowlist");
refused("an API route", verdict([change("src/app/api/lead/route.ts")]), "outside the content allowlist");
refused("a workflow", verdict([change(".github/workflows/ci.yml")]), "outside the content allowlist");
refused("package.json", verdict([change("package.json")]), "outside the content allowlist");
refused("the lockfile", verdict([change("bun.lock")]), "outside the content allowlist");
refused("an env file", verdict([change(".env.local.example")]), "outside the content allowlist");
refused("next.config.ts", verdict([change("next.config.ts")]), "outside the content allowlist");
refused("this guard", verdict([change("tools/content-guard.mjs")]), "outside the content allowlist");
refused("CODEOWNERS", verdict([change(".github/CODEOWNERS")]), "outside the content allowlist");
refused("a svg image", verdict([change("public/images/content/x.svg", "A", "000000")]), "outside the content allowlist");
refused("an image outside the content folder", verdict([change("public/images/hero.webp", "A", "000000")]), "outside the content allowlist");
refused("a symlink named like an image", verdict([change("public/images/content/x.png", "A", "000000", "120000")]), "symlinks");
refused("an executable draft", verdict([change("drafts/x.md", "A", "000000", "100755")]), "file mode");
refused("no files", verdict([]), "no files");
refused("deleting the issue list", verdict([change(NEWS, "D", "100644", "000000")]), "only images and drafts");
refused("deleting an issue's words", verdict([change(ISSUE, "D", "100644", "000000")]), "only images and drafts");

console.log("\nan allowed file that stops being content");
const withLine = (file, line) => ({ [file]: `${line}\n${baseFiles[file]}` });
refused("issue words importing the database", verdict([change(ISSUE)], withLine(ISSUE, 'import { getSupabase } from "@/lib/supabase-server";')), "may not import");
refused("issue words importing node", verdict([change(ISSUE)], withLine(ISSUE, 'import fs from "node:fs";')), "may not import");
refused("issue words with a side effect import", verdict([change(ISSUE)], withLine(ISSUE, 'import "@/lib/leads";')), "may not import");
refused("issue words reading process", verdict([change(ISSUE)], { [ISSUE]: `${baseFiles[ISSUE]}\nconst K = process.env.X;\n` }), "process");
refused("issue words calling fetch", verdict([change(ISSUE)], { [ISSUE]: `${baseFiles[ISSUE]}\nconst K = fetch("x");\n` }), "global");
refused("issue words with eval", verdict([change(ISSUE)], { [ISSUE]: `${baseFiles[ISSUE]}\nconst K = eval("1");\n` }), "eval");
refused("issue words with a dynamic import", verdict([change(ISSUE)], { [ISSUE]: `${baseFiles[ISSUE]}\nconst K = () => import("@/lib/leads");\n` }), "dynamic import");
refused("issue words with a second export", verdict([change(ISSUE)], { [ISSUE]: `${baseFiles[ISSUE]}\nexport const OTHER = 1;\n` }), "exports");
refused("issue words with a call at the top level", verdict([change(ISSUE)], { [ISSUE]: `${baseFiles[ISSUE]}\nconsole.log("x");\n` }), "top-level statement");
refused("issue words with a template that runs code", verdict([change(ISSUE)], { [ISSUE]: `${baseFiles[ISSUE]}\nconst K = \`\${[].constructor("x")}\`;\n` }), "interpolates");
refused("issue words reaching a constructor", verdict([change(ISSUE)], { [ISSUE]: `${baseFiles[ISSUE]}\nconst K = [].constructor;\n` }), "constructor");
refused("a date file that runs code", verdict([change(NEWS_DATE)], { [NEWS_DATE]: `${baseFiles[NEWS_DATE]}\nfetch("x");\n` }), "global");
// Prose that merely contains a banned word is fine.
is(
  "the word process inside a paragraph is fine",
  passes(verdict([change(ISSUE)], { [ISSUE]: baseFiles[ISSUE].replace("103 homes", "the process of selling") })),
  true,
);
is(
  "a double slash inside a link is not a comment",
  passes(verdict([change(ISSUE)], { [ISSUE]: baseFiles[ISSUE].replace("103 homes", "https://example.com/a") })),
  true,
);

console.log("\nthe post and issue lists");
refused(
  "changing a helper in the issue list",
  verdict([change(NEWS)], { [NEWS]: baseFiles[NEWS].replace("`/newsletter/${slug}`", "`/n/${slug}`") }),
  "outside the NEWSLETTER_ISSUES entries",
);
refused(
  "changing a function body in the blog list",
  verdict([change(BLOG)], { [BLOG]: baseFiles[BLOG].replace("throw new Error", "return undefined as never; throw new Error") }),
  "outside the BLOG_POSTS entries",
);
refused(
  "an em dash in a description",
  verdict([change(NEWS)], { [NEWS]: baseFiles[NEWS].replace("Plus the", "Plus \u2014 the") }),
  "dash",
);
refused(
  "a publish date that is not a date",
  verdict([change(NEWS)], { [NEWS]: baseFiles[NEWS].replace(/datePublished: "[^"]*"/, 'datePublished: "Nov 27"') }),
  "YYYY-MM-DD",
);
refused(
  "a description over the snippet length",
  verdict([change(BLOG)], { [BLOG]: baseFiles[BLOG].replace(/description:\n\s+"[^"]*"/, `description:\n      "${"x".repeat(170)}"`) }),
  "160",
);
refused(
  "code in a field",
  verdict([change(NEWS)], { [NEWS]: baseFiles[NEWS].replace(/title: "[^"]*"/, 'title: fetch("x")') }),
  "line not allowed",
);
refused(
  "removing an entry",
  verdict([change(NEWS)], { [NEWS]: baseFiles[NEWS].replace(/  \{\n    slug: "2026-12"[\s\S]*?\n  \},\n/, "") }),
  "removes the entry",
);
{
  const entry = `  {\n    slug: "2027-01",\n    title: "The River Report: January 2027",\n    description: "January.",\n    datePublished: "2026-12-20",\n    dateModified: ISSUE_2027_01_MODIFIED,\n    subject: "January",\n    preheader: "January",\n  },\n`;
  const imp = 'import { CONTENT_DATE as ISSUE_2027_01_MODIFIED } from "@/app/newsletter/2027-01/content-date";\n';
  const added = baseFiles[NEWS].replace("NewsletterIssue[] = [\n", `NewsletterIssue[] = [\n${entry}`).replace("import { CONTENT_DATE as ISSUE_2026_12", `${imp}import { CONTENT_DATE as ISSUE_2026_12`);
  refused("a new entry with no page behind it", verdict([change(NEWS)], { [NEWS]: added }), "has no page");
  is("a new entry whose page exists", passes(verdict([change(NEWS)], { [NEWS]: added }, ["src/app/newsletter/2027-01/page.tsx"])), true);
  refused(
    "a new entry that imports something else",
    verdict([change(NEWS)], { [NEWS]: added.replace("import { CONTENT_DATE as ISSUE_2027_01_MODIFIED }", 'import { getSupabase } from "@/lib/supabase-server";\nimport { CONTENT_DATE as ISSUE_2027_01_MODIFIED }') }, ["src/app/newsletter/2027-01/page.tsx"]),
    "outside the NEWSLETTER_ISSUES entries",
  );
}

console.log("\nthe guard, end to end, in a throwaway repository");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "content-guard-"));
const sh = (args, cwd = tmp, env = {}) => spawnSync(args[0], args.slice(1), { cwd, encoding: "utf8", env: { ...process.env, ...env } });
const git = (...args) => {
  const r = sh(["git", ...args]);
  if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
};
git("init", "-q", "-b", "main");
git("config", "user.email", "test@example.com");
git("config", "user.name", "test");
for (const [p, text] of Object.entries(baseFiles)) {
  fs.mkdirSync(path.dirname(path.join(tmp, p)), { recursive: true });
  fs.writeFileSync(path.join(tmp, p), text);
}
for (const p of pages) {
  fs.mkdirSync(path.dirname(path.join(tmp, p)), { recursive: true });
  fs.writeFileSync(path.join(tmp, p), "export default function Page() { return null; }\n");
}
fs.mkdirSync(path.join(tmp, ".github", "workflows"), { recursive: true });
fs.writeFileSync(path.join(tmp, ".github", "workflows", "ci.yml"), "name: CI\n");
git("add", "-A");
git("commit", "-qm", "base");
const baseSha = git("rev-parse", "HEAD");
const guard = (headRef, headSha) => sh(["bun", GUARD, baseSha, headSha], tmp, { HEAD_REF: headRef });

git("checkout", "-qb", "marketing-content/ok");
fs.writeFileSync(path.join(tmp, ISSUE), baseFiles[ISSUE].replace("103 homes", "104 homes"));
git("commit", "-qam", "reword");
const okSha = git("rev-parse", "HEAD");
is("content only passes (exit 0)", guard("marketing-content/ok", okSha).status, 0);
is("the same commit from branch dev is not path checked (exit 0)", guard("dev", okSha).status, 0);

fs.writeFileSync(path.join(tmp, ".github", "workflows", "ci.yml"), "name: CI\n# edited\n");
git("commit", "-qam", "also a workflow");
const badSha = git("rev-parse", "HEAD");
const bad = guard("marketing-content/ok", badSha);
is("content plus a workflow fails (exit 1)", bad.status, 1);
is("and names the workflow", bad.stdout.includes("M .github/workflows/ci.yml: outside the content allowlist"), true);
is("the same bad commit from a look-alike branch name is refused (exit 1)", guard("marketing-content-evil", badSha).status, 1);
is("the same bad commit from dev, the promotion, passes (exit 0)", guard("dev", badSha).status, 0);
is("content only, from a branch named otherwise, is refused (exit 1)", guard("feature/sneaky", okSha).status, 1);

git("checkout", "-q", "main");
git("checkout", "-qb", "marketing-content/rename");
git("mv", "-f", ISSUE, "src/app/newsletter/2026-12/page.tsx");
git("commit", "-qm", "rename");
is("a rename into a page is refused (exit 1)", guard("marketing-content/rename", git("rev-parse", "HEAD")).status, 1);

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
