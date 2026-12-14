#!/usr/bin/env node
/**
 * Content guard: the check that lets the marketing bot merge its own copy changes into `dev`
 * (T-208, docs/agents/content-lane.md). Ported from BNDRY IQ's guard, whose lane this one copies.
 *
 * `dev` has no branch protection, so this check is the content lane's fence before `dev`, and the
 * bot merges only when it is green. A content PR comes from `marketing-content/T-<id>-<slug>`,
 * targets `dev`, and may add or edit only:
 *
 *   - `content/**.ts`, a copy file: one `export default { ... } satisfies X;`
 *   - `drafts/*.md`, raw copy that is never rendered or run
 *
 * Every name in those paths is lowercase letters, digits and hyphens, so `README.md` in either
 * folder is refused, and so is everything under `src/`, `src/content/locked/` (reviews and legal
 * copy) and `src/content/schema/` included. Deletes, mode changes, renames of a copy file, anything
 * but a regular non executable file, and every other path are refused.
 *
 * How it runs, and why it is safe to run on an untrusted PR:
 *
 *   The headspace factory runs it every minute on each open marketing-content/ PR into `dev`, from
 *   the PR's BASE commit, alone in an empty folder, and posts the verdict as the `content-guard`
 *   commit status (headspace T-600, T-615; this repo's T-255). So the copy of this file that runs
 *   is the one already on `dev`, and a PR that edits it cannot change its own verdict. Nothing from
 *   the PR head is checked out, installed, built or run: the changed files, their modes and each
 *   copy file's text come from the GitHub API as data, and a copy file's text is only tokenized
 *   here, never imported.
 *
 * Why the copy file grammar must stay literal data only:
 *
 *   This guard never imports a copy file, but whatever it passes is imported and run. Before the
 *   factory merges a bot's copy, its content check runs this project's tests on that copy
 *   (headspace T-605, T-610), and those tests import the copy files, so a copy file runs as code
 *   on AJ's Mac. That is safe only because scanCopy() admits nothing but `import type` lines and
 *   one `export default <literal> satisfies <Type>;`: no names as values, no parentheses, no
 *   backticks and no operators. Loosening that grammar to admit a template string, a call or any
 *   computed value would let a bot's copy run code there.
 *
 * It needs no install, only Node 18 or later for `fetch`, which the runner image already has.
 *
 * `decide()` is the whole policy and is pure, so the tests drive it directly. `run()` is the thin
 * API wrapper that gathers what `decide()` needs, and fails closed: anything it cannot read in full
 * is an error, never a pass.
 *
 * Tests: `bun test ./tools/test-content-guard*.mjs`
 */
import { readFileSync, appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const LANE_PREFIX = "marketing-content/";
/** A content branch names its ticket, because releases are built from tickets. */
const LANE_BRANCH = /^marketing-content\/T-[0-9]+-[a-z0-9]+(-[a-z0-9]+)*$/;
const BASE_BRANCH = "dev";

const NAME = "[a-z0-9][a-z0-9-]*";
const COPY_FILE = new RegExp(`^content/(${NAME}/)*${NAME}\\.ts$`);
const DRAFT_FILE = new RegExp(`^drafts/${NAME}\\.md$`);
// Reviews and legal copy are engineering's, in src/content/locked/. content:check names those files
// `locked/...`, so a content/locked/ file would share their names; the lane keeps out of it.
const LOCKED = "content/locked/";

// The only git mode a lane file may have: a regular, non executable file.
const REGULAR_FILE = "100644";
const MODE_NAMES = { "100755": "an executable", "120000": "a symlink", "160000": "a submodule" };
const KNOWN_STATUSES = new Set(["added", "modified", "removed", "renamed", "copied", "changed"]);

// A content PR changes a handful of files; past this the guard refuses rather than reads. 300 is
// also as far as the workflow's paths filter looks, so a PR past it may start no run at all.
export const MAX_FILES = 300;
/** The largest copy file the guard will read. A long blog post is about 20 KiB. */
export const MAX_COPY_BYTES = 256 * 1024;

export function isCopyFile(path) {
  return COPY_FILE.test(path) && !path.startsWith(LOCKED);
}

function pathProblem(path) {
  if (isCopyFile(path) || DRAFT_FILE.test(path)) return null;
  if (path.startsWith(LOCKED)) return "content/locked/ is not the content lane's: reviews and legal copy are engineering's, in src/content/locked/";
  return "outside the content lane (only content/**/*.ts and drafts/*.md, named in lowercase letters, digits and hyphens, may change)";
}

/**
 * Why a copy file's text is not plain data, as a list of reasons; empty when it is.
 *
 * A copy file must be, token for token:
 *
 *   import type { A, B as C } from "@/content/schema/<name>";   (any number of these)
 *   export default { <object literal> } satisfies A;
 *
 * where the object's values are objects, arrays, strings, numbers, true, false or null, objects and
 * arrays hold only those, and object keys are names or strings. That grammar leaves no room for code: no
 * identifier can stand as a value, so there is no `process`, `fetch`, `eval`, `Function`,
 * `require` or `new`; there is no `(`, so no call and no dynamic `import(`; there is no backtick,
 * so no template string. The named words and characters are reported by name first, so a refusal
 * says what was found.
 *
 * What this does not catch, and what does:
 *   - Whether the value fits its schema (missing or extra keys, empty strings, a description past
 *     160 characters, an href to no page) or whether `satisfies` names the type its path calls for.
 *     That is the second lock: `.github/workflows/ci.yml` runs `bun run type-check`,
 *     `bun run content:check` (every file against its zod schema) and the build on the same PR, the
 *     bot merges only when that job is green too, and the build runs `content:check` again before
 *     every deploy.
 *   - What the words say: a wrong figure or claim. Market numbers and reviews are engineering's.
 *   - What is inside a string: markup or script text (React renders it as text), invisible or
 *     right to left Unicode characters, escapes.
 *   - Anything in `drafts/*.md`, which is never rendered or run and is not read here at all.
 */
export function scanCopy(text) {
  const { tokens, problems } = tokenize(text);
  if (problems.length) return problems;
  const error = parseCopy(tokens);
  return error ? [error] : [];
}

// Words that name a way out of plain data. A copy file has no use for any of them outside a string.
const NAMED_WORDS = {
  process: "`process` (the environment)",
  fetch: "`fetch` (a network call)",
  eval: "`eval`",
  Function: "`Function` (a code constructor)",
  require: "`require`",
  new: "`new` (a constructor)",
  globalThis: "`globalThis`",
  window: "`window`",
  Bun: "`Bun`",
  constructor: "`constructor`",
  __proto__: "`__proto__`",
  prototype: "`prototype`",
};
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const PUNCTUATION = new Set(["{", "}", "[", "]", ",", ":", ";"]);
const MAX_DEPTH = 40;

function tokenize(text) {
  const tokens = [];
  const problems = [];
  let i = 0;
  let line = 1;
  const at = () => `line ${line}`;

  while (i < text.length) {
    const c = text[i];
    if (c === "\n") {
      line++;
      i++;
    } else if (c === " " || c === "\t" || c === "\r") {
      i++;
    } else if (c === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i++;
    } else if (c === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      if (end < 0) {
        problems.push(`an unclosed comment at ${at()}`);
        break;
      }
      for (let k = i; k < end; k++) if (text[k] === "\n") line++;
      i = end + 2;
    } else if (c === '"' || c === "'") {
      const start = line;
      let value = "";
      let closed = false;
      for (i++; i < text.length; i++) {
        const d = text[i];
        if (d === "\\") {
          value += d + (text[i + 1] ?? "");
          if (text[i + 1] === "\n") line++;
          i++;
        } else if (d === c) {
          closed = true;
          i++;
          break;
        } else if (d === "\n") {
          break;
        } else {
          value += d;
        }
      }
      if (!closed) {
        problems.push(`an unclosed string at line ${start}`);
        break;
      }
      tokens.push({ type: "string", value, line: start });
    } else if (c === "`") {
      problems.push(`a template string (backtick) at ${at()}`);
      i++;
    } else if (/[A-Za-z_$]/.test(c)) {
      let j = i + 1;
      while (j < text.length && /[A-Za-z0-9_$]/.test(text[j])) j++;
      const value = text.slice(i, j);
      // A name followed by `:` is an object key, which is only a label; the parser refuses the few
      // keys that reach an object's prototype.
      const isKey = /^[ \t]*:/.test(text.slice(j, j + 40));
      if (value === "import" && /^\s*\(/.test(text.slice(j))) problems.push(`a dynamic \`import(\` at ${at()}`);
      else if (!isKey && Object.hasOwn(NAMED_WORDS, value)) problems.push(`${NAMED_WORDS[value]} at ${at()}`);
      tokens.push({ type: "name", value, line });
      i = j;
    } else if (/[0-9]/.test(c)) {
      let j = i + 1;
      while (j < text.length && /[0-9_.eExXa-fA-F]/.test(text[j])) j++;
      tokens.push({ type: "number", value: text.slice(i, j), line });
      i = j;
    } else if (PUNCTUATION.has(c)) {
      tokens.push({ type: "punct", value: c, line });
      i++;
    } else if (c === "(" || c === ")") {
      // Outside a string, a parenthesis is a call, a grouping or a function: never data.
      problems.push(`a parenthesis at ${at()}, which a call needs; a copy file holds values only`);
      i++;
    } else if (c === "\\") {
      problems.push(`a backslash outside a string at ${at()}`);
      i++;
    } else {
      const code = c.codePointAt(0);
      const shown = code > 0x20 && code < 0x7f ? `"${c}"` : `U+${code.toString(16).toUpperCase().padStart(4, "0")}`;
      problems.push(`an unexpected character ${shown} at ${at()}; a copy file has no operators`);
      i += code > 0xffff ? 2 : 1;
    }
  }
  return { tokens, problems };
}

// One schema per file under src/content/schema/, so the import names it; there is no index module.
const SCHEMA_MODULE = /^@\/content\/schema\/[a-z0-9-]+$/;

/** The first way `tokens` is not imports of types then one default export, or null. */
function parseCopy(tokens) {
  let p = 0;
  const peek = () => tokens[p];
  const where = () => (peek() ? `line ${peek().line}` : "the end of the file");
  const shown = () => (peek() ? (peek().type === "string" ? "a string" : `\`${peek().value}\``) : "the end of the file");
  const isName = (value) => peek()?.type === "name" && (value === undefined || peek().value === value);
  const isPunct = (value) => peek()?.type === "punct" && peek().value === value;
  class Refusal extends Error {}
  const expect = (ok, what) => {
    if (!ok) throw new Refusal(`expected ${what} at ${where()}, found ${shown()}`);
    return tokens[p++];
  };

  const imported = new Set();

  function importStatement() {
    expect(isName("import"), "`import`");
    expect(isName("type"), "`type` (a copy file imports types only: `import type { ... }`)");
    expect(isPunct("{"), "`{`");
    while (!isPunct("}")) {
      let name = expect(isName(), "a type name").value;
      if (isName("as")) {
        p++;
        name = expect(isName(), "a type name after `as`").value;
      }
      imported.add(name);
      if (!isPunct("}")) expect(isPunct(","), "`,` or `}`");
    }
    p++;
    expect(isName("from"), "`from`");
    const from = expect(peek()?.type === "string", "the module, as a string");
    if (!SCHEMA_MODULE.test(from.value)) {
      throw new Refusal(`an import from ${JSON.stringify(from.value)} at line ${from.line}; a copy file imports types from "@/content/schema/<name>" only`);
    }
    if (isPunct(";")) p++;
  }

  function value(depth) {
    if (depth > MAX_DEPTH) throw new Refusal(`values nested more than ${MAX_DEPTH} deep at ${where()}`);
    const t = peek();
    if (t?.type === "string" || t?.type === "number") return p++;
    if (t?.type === "name" && (t.value === "true" || t.value === "false" || t.value === "null")) return p++;
    if (isPunct("[")) {
      p++;
      while (!isPunct("]")) {
        value(depth + 1);
        if (!isPunct("]")) expect(isPunct(","), "`,` or `]`");
      }
      return p++;
    }
    if (isPunct("{")) {
      p++;
      while (!isPunct("}")) {
        const key = expect(peek()?.type === "name" || peek()?.type === "string", "a key (a name or a string)");
        if (FORBIDDEN_KEYS.has(key.value)) throw new Refusal(`the key \`${key.value}\` at line ${key.line}`);
        expect(isPunct(":"), "`:` (every key has a written value; no shorthand, spread or method)");
        value(depth + 1);
        if (!isPunct("}")) expect(isPunct(","), "`,` or `}`");
      }
      return p++;
    }
    expect(false, "a value (an object, array, string, number, true, false or null)");
  }

  try {
    while (isName("import")) importStatement();
    expect(isName("export"), "`export default`");
    expect(isName("default"), "`default`");
    if (!isPunct("{")) expect(false, "`{` (the default export is an object literal)");
    value(0);
    expect(isName("satisfies"), "`satisfies <Type>`");
    const type = expect(isName(), "a type name after `satisfies`");
    if (!imported.has(type.value)) throw new Refusal(`\`satisfies ${type.value}\` at line ${type.line} names a type the file does not import from "@/content/schema/<name>"`);
    if (isPunct(";")) p++;
    expect(p === tokens.length, "the end of the file (a copy file is one `export default` statement)");
    return null;
  } catch (err) {
    if (err instanceof Refusal) return err.message;
    throw err;
  }
}

/** What fails a PR before its files are read: the kill switch, its branches and its repository. */
function laneProblems({ baseRef, baseRepo, headRef, headRepo, title, automerge }) {
  const problems = [];
  const branch = (reason) => problems.push({ path: "(branch)", reason });

  if (String(automerge ?? "").trim().toLowerCase() === "off") {
    problems.push({
      path: "(lane)",
      reason: "the content lane is paused: the repository variable CONTENT_AUTOMERGE is off. Do not merge; wait until Anthony turns it back on",
    });
    return problems;
  }

  if (typeof headRef !== "string" || !headRef.startsWith(LANE_PREFIX)) {
    branch(`${JSON.stringify(headRef)} is not a content branch; this guard judges marketing-content/ branches only`);
  } else if (!LANE_BRANCH.test(headRef)) {
    branch(`${JSON.stringify(headRef)} must be marketing-content/T-<ticket number>-<slug>, in lowercase letters, digits and hyphens: releases are built from tickets, so a change with no ticket never ships`);
  } else {
    // The squash merge's subject carries the title's ticket id to dev, where the release reads it,
    // so a title naming another ticket, or none, would ship the change under the wrong one.
    const id = headRef.slice(LANE_PREFIX.length).match(/^T-[0-9]+/)[0];
    if (!new RegExp(`(^|[^A-Za-z0-9-])${id}(?![0-9])`).test(String(title ?? ""))) {
      problems.push({ path: "(title)", reason: `the PR title must name the branch's ticket, ${id}, as in "Content: <plain sentence> (${id})"` });
    }
  }
  if (baseRef !== BASE_BRANCH) branch(`a content PR targets ${BASE_BRANCH}, not ${JSON.stringify(baseRef)}`);
  if (headRepo !== baseRepo) branch(`a content PR comes from a branch of ${baseRepo}, not from ${JSON.stringify(headRepo)}`);
  return problems;
}

/**
 * The verdict for one PR.
 *
 * @param {object} pr
 * @param {string} pr.baseRef   branch the PR merges into
 * @param {string} pr.baseRepo  owner/name of the base repository
 * @param {string} pr.headRef   branch the PR comes from
 * @param {string|null} pr.headRepo  owner/name of the head repository (null if the fork was deleted)
 * @param {string} pr.title    the PR's title, which must name the branch's ticket
 * @param {string|undefined} pr.automerge  the repo variable CONTENT_AUTOMERGE; `off` pauses the lane
 * @param {Array<{filename: string, status: string, previous_filename?: string, mode?: string|null, text?: string}>} pr.files
 *   the changed files as `pulls/{n}/files` lists them, each with its git mode in the head tree (null
 *   for a removed file), and, for a copy file, its text at the head commit
 * @returns {{ ok: boolean, problems: Array<{path: string, reason: string}> }}
 */
export function decide({ baseRef, baseRepo, headRef, headRepo, title, automerge, files }) {
  const problems = laneProblems({ baseRef, baseRepo, headRef, headRepo, title, automerge });
  if (problems.some((p) => p.path === "(lane)")) return { ok: false, problems };
  if (files.length === 0) problems.push({ path: "(files)", reason: "the PR changes no files" });

  for (const f of files) {
    const paths = f.previous_filename ? [f.filename, f.previous_filename] : [f.filename];
    for (const path of paths) {
      const reason = pathProblem(path);
      if (reason) problems.push({ path, reason });
    }

    if (!KNOWN_STATUSES.has(f.status)) {
      problems.push({ path: f.filename, reason: `unrecognized change status ${JSON.stringify(f.status)}` });
      continue;
    }
    if (f.status === "removed") {
      problems.push({ path: f.filename, reason: "deletes are not allowed in the content lane" });
      continue;
    }
    if (f.status === "changed") {
      problems.push({ path: f.filename, reason: "mode changes are not allowed in the content lane" });
      continue;
    }
    if (f.status === "renamed" && f.previous_filename && isCopyFile(f.previous_filename)) {
      problems.push({ path: f.previous_filename, reason: "renaming a copy file deletes the file a page imports; edit it in place" });
    }
    if (f.mode !== REGULAR_FILE) {
      const what = MODE_NAMES[f.mode] ?? (f.mode ? `mode ${f.mode}` : "not found in the head tree");
      problems.push({ path: f.filename, reason: `must be a regular file, but is ${what}` });
      continue;
    }
    if (isCopyFile(f.filename)) {
      if (typeof f.text !== "string") {
        problems.push({ path: f.filename, reason: "its text could not be read, so it cannot be checked" });
      } else {
        for (const reason of scanCopy(f.text)) problems.push({ path: f.filename, reason: `not plain copy: ${reason}` });
      }
    }
  }

  return { ok: problems.length === 0, problems };
}

/**
 * Gather what `decide()` needs from the GitHub API, then decide.
 * Fails closed: anything it cannot read in full is an error, never a pass.
 */
export async function run({ event, token, automerge, fetchImpl = fetch, apiUrl = "https://api.github.com" }) {
  const pr = event.pull_request;
  const repo = pr.base.repo.full_name;
  const input = {
    baseRef: pr.base.ref,
    baseRepo: repo,
    headRef: pr.head.ref,
    title: pr.title,
    headRepo: pr.head.repo ? pr.head.repo.full_name : null,
    automerge,
    files: [],
  };

  // Paused, or the wrong branch or repository: the verdict needs no file list, and no call is made.
  const early = laneProblems(input);
  if (early.length) return { ok: false, problems: early };
  if (pr.changed_files > MAX_FILES) {
    throw new Error(`the PR changes ${pr.changed_files} files; a content PR changes at most ${MAX_FILES}`);
  }

  async function api(path) {
    const res = await fetchImpl(`${apiUrl}${path}`, {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "content-guard",
      },
    });
    if (!res.ok) throw new Error(`GitHub API ${path} returned ${res.status}`);
    return res.json();
  }

  // pulls/{n}/files pages at 100. It lists the PR as it is now, which a later push may have moved
  // past this event's head, so the PR is read again after it and must still be at the same head
  // with the same count; otherwise the run for the newer push decides.
  const files = [];
  for (let page = 1; ; page++) {
    const batch = await api(`/repos/${repo}/pulls/${pr.number}/files?per_page=100&page=${page}`);
    if (!Array.isArray(batch)) throw new Error("the changed-file list was not a list");
    files.push(...batch);
    if (batch.length < 100) break;
  }
  const now = await api(`/repos/${repo}/pulls/${pr.number}`);
  if (now.head?.sha !== pr.head.sha) {
    throw new Error(`the PR moved from ${pr.head.sha} to ${now.head?.sha} while it was read; the run for the newer push decides`);
  }
  if (files.length !== now.changed_files) {
    throw new Error(`listed ${files.length} changed files but the PR reports ${now.changed_files}`);
  }

  // The head tree carries each file's git mode (symlink, executable, submodule) and its blob.
  const tree = await api(`/repos/${repo}/git/trees/${pr.head.sha}?recursive=1`);
  if (tree.truncated) throw new Error("the head tree listing was truncated, so file modes cannot be checked");
  const entries = new Map(tree.tree.map((entry) => [entry.path, entry]));

  for (const f of files) {
    const entry = f.status === "removed" ? undefined : entries.get(f.filename);
    const file = { filename: f.filename, status: f.status, previous_filename: f.previous_filename, mode: entry?.mode ?? null };
    // Only a regular copy file is read; anything else fails on its path or mode without its text.
    if (entry && entry.mode === REGULAR_FILE && isCopyFile(f.filename)) file.text = await readBlob(entry);
    input.files.push(file);
  }
  return decide(input);

  async function readBlob(entry) {
    if (entry.size > MAX_COPY_BYTES) throw new Error(`a copy file of ${entry.size} bytes is over the ${MAX_COPY_BYTES} the guard reads`);
    const blob = await api(`/repos/${repo}/git/blobs/${entry.sha}`);
    if (blob.encoding !== "base64" || typeof blob.content !== "string") throw new Error(`blob ${entry.sha} came back as ${blob.encoding}, not base64`);
    const bytes = Buffer.from(blob.content.replace(/\s/g, ""), "base64");
    if (bytes.length !== blob.size) throw new Error(`blob ${entry.sha} decoded to ${bytes.length} bytes, not ${blob.size}`);
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      throw new Error(`blob ${entry.sha} is not UTF-8 text`);
    }
  }
}

/**
 * Render a verdict. Paths come from the PR, so each is quoted as a JSON string, never printed raw: a
 * newline in a filename cannot start a line, so it cannot become a workflow command such as
 * `::error::`. Reasons quote PR text the same way, and any control character left in one is escaped.
 */
export function report(verdict) {
  if (verdict.ok) return "Content guard: pass.";
  const lines = ["Content guard: fail."];
  for (const p of verdict.problems) lines.push(`  - ${JSON.stringify(p.path)}: ${escapeControls(p.reason)}`);
  return lines.join("\n");
}

export function escapeControls(text) {
  let out = "";
  for (const c of String(text)) {
    const code = c.codePointAt(0);
    const control = code < 0x20 || (code >= 0x7f && code <= 0x9f) || code === 0x2028 || code === 0x2029;
    out += control ? `\\u${code.toString(16).padStart(4, "0")}` : c;
  }
  return out;
}

async function main() {
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
  let verdict;
  try {
    verdict = await run({ event, token: process.env.GITHUB_TOKEN, automerge: process.env.CONTENT_AUTOMERGE });
  } catch (err) {
    console.error(`Content guard: error, failing closed. ${escapeControls(err.message)}`);
    process.exit(2);
  }
  const text = report(verdict);
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\`\`\`\n${text}\n\`\`\`\n`);
  process.exit(verdict.ok ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
