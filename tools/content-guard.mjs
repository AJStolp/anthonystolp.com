#!/usr/bin/env bun
/**
 * content-guard: decides whether a pull request into main changes content only.
 *
 *   HEAD_REF=marketing-content/december bun tools/content-guard.mjs <base-sha> <head-sha>
 *   bun tools/content-guard.mjs --paths            # print the allowlist
 *   bun tools/test-content-guard.mjs               # the guard's own tests
 *
 * The content and marketing bots publish through `marketing-content` and
 * `marketing-content/<slug>` branches, with pull requests into `main`
 * (CONTENT_PUBLISHING.md). This check fails such a pull request when a changed
 * file is outside the content allowlist below, or when an allowed file stops
 * being plain content. A pull request from `dev`, the promotion AJ merges,
 * passes without a path check. A pull request into main from any other branch
 * is refused.
 *
 * Reads git objects only and never runs anything from the pull request. The
 * workflow runs the base branch's copy of this file (pull_request_target), so a
 * content pull request cannot loosen the guard that judges it.
 *
 * This is a seatbelt against mistakes, not a security boundary: the bots push
 * with a credential that can also push to main directly. See the "Who can do
 * what" section of CONTENT_PUBLISHING.md.
 */
import { spawnSync } from "node:child_process";

const CONTENT_BRANCH = /^marketing-content(?:\/[a-z0-9][a-z0-9._-]*)*$/;
// The only other branch that opens pull requests into main: the promotion that
// AJ merges. Any other head branch into main is refused, so the content check
// cannot be sidestepped by naming the branch something else.
const PROMOTION_BRANCH = "dev";
const SLUG = "[a-z0-9]+(?:-[a-z0-9]+)*";

// Each entry is one kind of content file. Keep this in step with "What counts
// as content" in CONTENT_PUBLISHING.md.
//   kind "ts-issue"    an issue's words: typed data, checked line by line
//   kind "ts-date"     one exported date constant
//   kind "ts-registry" a post or issue list: only its entries may change
//   kind "asset"       an image or a draft, added, changed or deleted freely
export const ALLOWLIST = [
  {
    kind: "ts-issue",
    pattern: /^src\/app\/newsletter\/\d{4}-\d{2}\/content\.ts$/,
    what: "a River Report issue's words (archive page and email)",
  },
  {
    kind: "ts-date",
    pattern: new RegExp(`^src/app/(?:newsletter/\\d{4}-\\d{2}|blog/${SLUG})/content-date\\.ts$`),
    what: "a page's content date (sitemap lastmod, Article dateModified)",
  },
  {
    kind: "ts-registry",
    pattern: /^src\/lib\/newsletter-issues\.ts$/,
    what: "the River Report issue list (title, description, dates, subject, preheader)",
  },
  {
    kind: "ts-registry",
    pattern: /^src\/lib\/blog-posts\.ts$/,
    what: "the blog post list (title, description, dates, footer label)",
  },
  {
    kind: "asset",
    pattern: /^public\/images\/content\/[a-z0-9][a-z0-9._-]*\.(?:jpg|jpeg|png|webp|avif)$/,
    what: "a content image",
  },
  {
    kind: "asset",
    pattern: /^drafts\/[a-z0-9][a-z0-9._-]*\.md$/,
    what: "an unpublished draft (not rendered by the site)",
  },
];

// The two lists, what each entry may hold, and where each entry's page lives.
const REGISTRIES = {
  "src/lib/newsletter-issues.ts": {
    array: "NEWSLETTER_ISSUES",
    fields: ["slug", "title", "description", "datePublished", "subject", "preheader"],
    pageFor: (slug) => `src/app/newsletter/${slug}/page.tsx`,
    dateImport: new RegExp(
      `^import \\{ CONTENT_DATE as [A-Z0-9_]+ \\} from "@/app/newsletter/\\d{4}-\\d{2}/content-date";$`,
    ),
  },
  "src/lib/blog-posts.ts": {
    array: "BLOG_POSTS",
    fields: ["slug", "title", "description", "datePublished", "footerLabel"],
    pageFor: (slug) => `src/app/blog/${slug}/page.tsx`,
    dateImport: new RegExp(
      `^import \\{ CONTENT_DATE as [A-Z0-9_]+ \\} from "@/app/blog/${SLUG}/content-date";$`,
    ),
  },
};

// A River Report issue's words may import only these.
const ISSUE_IMPORTS = ["@/lib/newsletter", "@/lib/newsletter-content", "@/lib/phone"];

export function isContentBranch(headRef) {
  return CONTENT_BRANCH.test(headRef ?? "");
}

export function allowlistEntry(path) {
  return ALLOWLIST.find((entry) => entry.pattern.test(path)) ?? null;
}

// ── Which files changed ────────────────────────────────────────────────────

/**
 * changes: [{ status: "A"|"M"|"D"|"T", path, oldMode, newMode }]
 * Returns problems; empty means every change is to an allowed kind of file.
 */
export function checkChanges(changes) {
  const problems = [];
  if (changes.length === 0) problems.push("the pull request changes no files");
  for (const change of changes) {
    const entry = allowlistEntry(change.path);
    if (!entry) {
      problems.push(`${change.status} ${change.path}: outside the content allowlist`);
      continue;
    }
    if (change.status === "D" && entry.kind !== "asset") {
      problems.push(
        `D ${change.path}: only images and drafts can be deleted. Taking a post or issue down goes to Engineering Lead.`,
      );
    }
    const modes = [change.oldMode, change.newMode].filter((m) => m && m !== "000000");
    const badMode = modes.find((m) => m !== "100644");
    if (badMode) {
      problems.push(
        `${change.status} ${change.path}: file mode ${badMode} (only a regular, non-executable file is allowed; no symlinks)`,
      );
    }
  }
  return problems;
}

// Parses `git diff --raw -z --no-renames`. Records are
// ":<oldmode> <newmode> <oldsha> <newsha> <status>\0<path>\0".
export function parseRawDiff(output) {
  const parts = output.split("\0");
  const changes = [];
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const meta = parts[i].trim();
    const path = parts[i + 1];
    if (!meta || !path) continue;
    const m = meta.match(/^:(\d{6}) (\d{6}) [0-9a-f]+ [0-9a-f]+ ([A-Z])\d*$/);
    if (!m) throw new Error(`cannot parse git diff --raw record: ${meta}`);
    changes.push({ oldMode: m[1], newMode: m[2], status: m[3], path });
  }
  return changes;
}

// ── Reading TypeScript without running it ──────────────────────────────────

// Two same-length views of a source file:
//   noComments: comments blanked, strings kept (to read import specifiers)
//   code:       comments and the text inside string and template literals
//               blanked, keeping ${...} expressions, which are code (so the
//               word "process" in a paragraph is not mistaken for code)
export function splitSource(src) {
  const noComments = src.split("");
  const code = src.split("");
  const blank = (arr, i) => {
    if (arr[i] !== "\n") arr[i] = " ";
  };
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (c === "/" && n === "/") {
      while (i < src.length && src[i] !== "\n") {
        blank(noComments, i);
        blank(code, i);
        i++;
      }
      continue;
    }
    if (c === "/" && n === "*") {
      const end = src.indexOf("*/", i + 2);
      const stop = end === -1 ? src.length : end + 2;
      for (; i < stop; i++) {
        blank(noComments, i);
        blank(code, i);
      }
      continue;
    }
    if (c === '"' || c === "'") {
      i++;
      while (i < src.length && src[i] !== c && src[i] !== "\n") {
        if (src[i] === "\\") {
          blank(code, i);
          i++;
        }
        blank(code, i);
        i++;
      }
      i++;
      continue;
    }
    if (c === "`") {
      i++;
      let depth = 0;
      while (i < src.length) {
        if (depth === 0 && src[i] === "`") break;
        if (src[i] === "\\") {
          if (depth === 0) {
            blank(code, i);
            blank(code, i + 1);
          }
          i += 2;
          continue;
        }
        if (depth === 0 && src[i] === "$" && src[i + 1] === "{") {
          depth = 1;
          i += 2;
          continue;
        }
        if (depth > 0) {
          if (src[i] === "{") depth++;
          if (src[i] === "}") depth--;
          i++;
          continue;
        }
        blank(code, i);
        i++;
      }
      i++;
      continue;
    }
    i++;
  }
  return { noComments: noComments.join(""), code: code.join("") };
}

const IMPORT_RE =
  /(?:^|\n)\s*(?:import|export)\s+(?:type\s+)?(?:[\w$*\s{},]*?\s+from\s+)?["']([^"']+)["']\s*;?/g;

const BANNED = [
  [/\bimport\s*\(/, "dynamic import()"],
  [/\brequire\s*\(/, "require()"],
  [/\beval\s*\(/, "eval()"],
  [/\bnew\s+Function\b|\bFunction\s*\(/, "Function()"],
  [/\bprocess\b/, "process"],
  [/\bglobalThis\b|\bwindow\b|\bdocument\b|\bfetch\b/, "a global (globalThis, window, document, fetch)"],
  [/\bconstructor\b|\b__proto__\b|\bprototype\b/, "constructor or prototype access"],
  [/\bawait\b|\basync\b|\byield\b/, "async code"],
];

/**
 * An issue's words (content.ts) or one date constant (content-date.ts).
 * Source only: imports from a short list, no banned names, one exported name,
 * no code at the top level but declarations.
 */
export function checkModule(path, source, rule) {
  const problems = [];
  const { noComments, code } = splitSource(source);

  for (const m of noComments.matchAll(IMPORT_RE)) {
    const spec = m[1];
    if (!rule.imports.includes(spec)) {
      problems.push(`${path}: imports "${spec}", which this file may not import`);
    }
  }
  for (const [re, label] of BANNED) {
    if (re.test(code)) problems.push(`${path}: uses ${label}, which content files may not use`);
  }
  if (/^\s*["']use (?:server|client)["']/m.test(noComments)) {
    problems.push(`${path}: has a "use server" or "use client" directive`);
  }
  for (const m of code.matchAll(
    /(?:^|\n)\s*export\s+(?:default\s+)?(?:const|let|var|function|class|type|interface|enum)\s+([A-Za-z_$][\w$]*)/g,
  )) {
    if (!rule.exports.includes(m[1])) {
      problems.push(`${path}: exports "${m[1]}", which is not part of this file's schema`);
    }
  }
  if (/(?:^|\n)\s*export\s+(?:default\b|[{*])/.test(code)) {
    problems.push(`${path}: has a default export, export list or re-export`);
  }
  // A template may interpolate only the agent's cell number.
  for (const m of code.matchAll(/\$\{([^}]*)\}/g)) {
    if (m[1].trim() !== "cell") {
      problems.push(`${path}: a template interpolates "${m[1].trim()}"; only \${cell} is allowed`);
    }
  }
  // A statement at the top level that is not a declaration, such as a call.
  for (const line of code.split("\n")) {
    if (!line || /^\s/.test(line)) continue;
    if (/^(?:import|export|const|type|interface)\b/.test(line)) continue;
    if (/^[)\]}>,;]/.test(line)) continue; // end of a multi-line literal
    problems.push(`${path}: top-level statement "${line.trim().slice(0, 60)}" is not a declaration`);
  }
  return problems;
}

const MODULE_RULES = {
  "ts-issue": { imports: ISSUE_IMPORTS, exports: ["ISSUE_BODY"] },
  "ts-date": { imports: [], exports: ["CONTENT_DATE"] },
};

// ── The post and issue lists ───────────────────────────────────────────────

// Cuts `export const NAME: Type[] = [ ... ];` out of a list file. Returns the
// text around it and the lines inside it. The array must close with "];" at
// the start of a line, which is how the file is written.
export function splitRegistry(source, name) {
  const open = new RegExp(`^export const ${name}: [A-Za-z]+\\[\\] = \\[$`, "m").exec(source);
  if (!open) return null;
  const start = open.index;
  const bodyStart = start + open[0].length;
  const closeAt = source.indexOf("\n];", bodyStart);
  if (closeAt === -1) return null;
  return {
    outside: source.slice(0, start) + "<ENTRIES>" + source.slice(closeAt + 3),
    inside: source.slice(bodyStart, closeAt).split("\n"),
  };
}

// The entries of a list, as { slug, ... } read from its text. Fields that hold
// a string literal and `dateModified: IDENT,` are the only lines allowed.
export function readEntries(path, inside, spec) {
  const problems = [];
  // A long value is written on the line after its key. Join them.
  const lines = inside
    .join("\n")
    .replace(/:\s*\n\s*(")/g, ": $1")
    .split("\n")
    .filter((l) => l.trim() !== "");
  const stringValue = '"(?:[^"\\\\\\n]|\\\\.)*"';
  const fieldLine = new RegExp(`^    (${spec.fields.join("|")}): (${stringValue}),$`);
  const dateModifiedLine = /^    dateModified: [A-Z0-9_]+,$/;
  const entries = [];
  let current = null;
  for (const line of lines) {
    if (line === "  {") {
      if (current) problems.push(`${path}: an entry is not closed before the next one`);
      current = {};
      continue;
    }
    if (line === "  },") {
      if (!current) problems.push(`${path}: "},", with no entry open`);
      else {
        if (!current.slug) problems.push(`${path}: an entry has no slug`);
        entries.push(current);
      }
      current = null;
      continue;
    }
    const f = line.match(fieldLine);
    if (current && f) {
      current[f[1]] = JSON.parse(f[2]);
      continue;
    }
    if (current && dateModifiedLine.test(line)) continue;
    problems.push(`${path}: line not allowed in the list: ${line.trim().slice(0, 70)}`);
  }
  if (current) problems.push(`${path}: the last entry is not closed`);
  return { entries, problems };
}

/**
 * A list file may change only inside its array, only in the allowed fields,
 * and imports of date constants. Everything else must match the base file.
 * pageExists(path) says whether a file is in the head tree.
 */
export function checkRegistry(path, baseSource, headSource, pageExists) {
  const spec = REGISTRIES[path];
  const head = splitRegistry(headSource, spec.array);
  const base = splitRegistry(baseSource, spec.array);
  if (!head || !base) {
    return [`${path}: cannot find "export const ${spec.array}: ... = [" ... "];" in the file`];
  }
  const problems = [];

  // Import lines for date constants may be added; every other line outside
  // the array has to be the base's, character for character.
  const isDateImport = (l) => spec.dateImport.test(l);
  const strip = (text) =>
    text
      .split("\n")
      .filter((l) => !isDateImport(l))
      .join("\n");
  if (strip(head.outside) !== strip(base.outside)) {
    problems.push(
      `${path}: changes code outside the ${spec.array} entries. Only the entries and the date imports may change.`,
    );
  }
  const { noComments } = splitSource(head.outside);
  for (const m of noComments.matchAll(IMPORT_RE)) {
    const spec2 = m[1];
    const inBase = baseSource.includes(`"${spec2}"`);
    if (!inBase && !/^@\/app\/(?:newsletter|blog)\/[^"]+\/content-date$/.test(spec2)) {
      problems.push(`${path}: imports "${spec2}", which this file may not import`);
    }
  }

  const headList = readEntries(path, head.inside, spec);
  const baseList = readEntries(path, base.inside, spec);
  problems.push(...headList.problems);
  const headSlugs = new Set(headList.entries.map((e) => e.slug));
  for (const e of baseList.entries) {
    if (!headSlugs.has(e.slug)) {
      problems.push(`${path}: removes the entry "${e.slug}". Taking a post or issue down goes to Engineering Lead.`);
    }
  }
  for (const e of headList.entries) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(e.slug)) {
      problems.push(`${path}: slug "${e.slug}" must be lowercase letters, digits and hyphens`);
    }
    if (!pageExists(spec.pageFor(e.slug))) {
      problems.push(
        `${path}: entry "${e.slug}" has no page at ${spec.pageFor(e.slug)}. A new post or issue needs its page written by Engineering Lead first.`,
      );
    }
    for (const key of ["datePublished"]) {
      if (e[key] && !/^\d{4}-\d{2}-\d{2}$/.test(e[key])) {
        problems.push(`${path}: "${e.slug}" ${key} "${e[key]}" must be YYYY-MM-DD`);
      }
    }
    if (e.description && e.description.length > 160) {
      problems.push(`${path}: "${e.slug}" description is ${e.description.length} characters, over the 160 search snippet limit`);
    }
    for (const key of ["title", "description", "subject", "preheader", "footerLabel"]) {
      if (e[key] && /[–—]/.test(e[key])) {
        problems.push(`${path}: "${e.slug}" ${key} has an en or em dash (the site's copy uses none)`);
      }
    }
  }
  return problems;
}

// ── Putting it together ────────────────────────────────────────────────────

/**
 * readFile(ref, path) returns the file's text or null. changes is the diff.
 * Returns every problem found; empty means content only.
 */
export function checkPullRequest({ changes, readBase, readHead }) {
  const problems = checkChanges(changes);
  for (const c of changes) {
    const entry = allowlistEntry(c.path);
    if (!entry || c.status === "D" || entry.kind === "asset") continue;
    const head = readHead(c.path);
    if (head === null) {
      problems.push(`${c.path}: cannot be read at the head commit`);
      continue;
    }
    if (entry.kind === "ts-registry") {
      const base = readBase(c.path);
      if (base === null) problems.push(`${c.path}: not found on the base branch`);
      else problems.push(...checkRegistry(c.path, base, head, (p) => readHead(p) !== null));
    } else {
      problems.push(...checkModule(c.path, head, MODULE_RULES[entry.kind]));
      if (entry.kind === "ts-date") {
        const value = head.match(/export const CONTENT_DATE = "([^"]*)";/);
        if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value[1])) {
          problems.push(`${c.path}: CONTENT_DATE must be a quoted date, YYYY-MM-DD`);
        }
      }
    }
  }
  return problems;
}

function git(args, { allowFail = false } = {}) {
  const result = spawnSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) {
    if (allowFail) return null;
    throw new Error(`git ${args.join(" ")} failed:\n${result.stderr}`);
  }
  return result.stdout;
}

function main(argv) {
  if (argv[0] === "--paths") {
    for (const entry of ALLOWLIST) console.log(`${entry.pattern}  ${entry.what}`);
    return 0;
  }
  const [base, head] = argv;
  const headRef = process.env.HEAD_REF ?? "";
  if (!base || !head) {
    console.error("usage: HEAD_REF=<head branch> bun tools/content-guard.mjs <base-sha> <head-sha>");
    return 2;
  }
  if (headRef === PROMOTION_BRANCH) {
    console.log("Head branch is dev, the promotion that AJ merges. The content allowlist does not apply. Passing.");
    return 0;
  }
  if (!isContentBranch(headRef)) {
    console.log(
      `content-guard failed:\n  - Head branch "${headRef}" into main is neither dev nor marketing-content(/<slug>). Code goes to dev through Engineering Lead; content goes through a marketing-content branch.`,
    );
    return 1;
  }

  const mergeBase = git(["merge-base", base, head]).trim();
  const changes = parseRawDiff(git(["diff", "--raw", "-z", "--no-renames", mergeBase, head]));
  console.log(`Content pull request from ${headRef}. ${changes.length} changed file(s):`);
  for (const c of changes) console.log(`  ${c.status} ${c.path}`);

  const problems = checkPullRequest({
    changes,
    readBase: (p) => git(["show", `${mergeBase}:${p}`], { allowFail: true }),
    readHead: (p) => git(["show", `${head}:${p}`], { allowFail: true }),
  });
  if (problems.length > 0) {
    console.log("\ncontent-guard failed:");
    for (const p of problems) console.log(`  - ${p}`);
    console.log(
      "\nOnly the files listed in CONTENT_PUBLISHING.md count as content. Anything else goes to Engineering Lead as a draft pull request into dev.",
    );
    return 1;
  }
  console.log("\ncontent-guard passed: every changed file is content.");
  return 0;
}

if (import.meta.main) {
  process.exit(main(process.argv.slice(2)));
}
