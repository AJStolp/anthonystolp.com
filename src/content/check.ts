import { readdir } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { z } from "zod";
import { load } from "./load";

/**
 * `bun run content:check` (T-207): what every content file must pass before the site builds. It
 * reads only the content and the schemas, never Supabase or a page, so it runs in prebuild and in
 * CI with no env at all.
 *
 * It reads two folders: `content/`, marketing's, and `src/content/locked/`, engineering's (reviews
 * and legal copy, which no bot changes), named `locked/...` in its messages. Returns one line per
 * problem, each naming its file; an empty list is a pass. A warning goes to `warn` and never fails.
 */
export type ContentSchema = { file: string; files: RegExp; schema: z.ZodType };

export async function checkContent({
  contentDir,
  lockedDir,
  schemaDir,
  appDir,
  warn = () => {},
}: {
  contentDir: string;
  lockedDir: string;
  schemaDir: string;
  appDir: string;
  warn?: (line: string) => void;
}): Promise<string[]> {
  const problems: string[] = [];
  const schemas = await readSchemas(schemaDir, problems);
  const parsed = new Map<string, unknown>();

  const files = [
    ...(await filesUnder(contentDir)).map((f) => ({ name: f, abs: path.join(contentDir, f) })),
    ...(await filesUnder(lockedDir)).map((f) => ({ name: `locked/${f}`, abs: path.join(lockedDir, f) })),
  ];
  for (const { name, abs } of files) {
    // Each folder's guide to what lives in it, read by people, not by a page.
    if (name === "README.md" || name === "locked/README.md") continue;
    const owners = name.endsWith(".ts") ? schemas.filter((s) => s.files.test(name)) : [];
    if (owners.length !== 1) {
      problems.push(
        owners.length === 0
          ? `content/${name}: not a content file; content/README.md says what lives where`
          : `content/${name}: claimed by more than one schema (${owners.map((o) => o.file).join(", ")})`,
      );
      continue;
    }
    try {
      const mod = (await import(pathToFileURL(abs).href)) as { default?: unknown };
      parsed.set(name, load(owners[0].schema, mod.default, name));
    } catch (err) {
      problems.push(err instanceof Error ? err.message : `content/${name}: ${String(err)}`);
    }
  }

  const routes = await appRoutes(appDir);
  for (const [name, data] of parsed) {
    problems.push(...dashes(name, data), ...unknownRoutes(name, data, routes, parsed), ...bannedWords(name, data));
    for (const { where, text } of descriptionsIn(name, data)) {
      const the = where === "seo.description" ? "the description" : `the description of ${where}`;
      const range = DESCRIPTION_RANGES.find((r) => r.files.test(name));
      if (text.length > HARD_LIMIT) {
        problems.push(`content/${name}: ${the} is ${text.length} characters; the limit is ${HARD_LIMIT}`);
      } else if (range && (text.length < (range.min ?? 0) || text.length > range.max)) {
        const bounds = range.min ? `${range.min} to ${range.max}` : `at most ${range.max}`;
        problems.push(`content/${name}: ${the} is ${text.length} characters; it must be ${bounds}: ${range.why}`);
      } else if (text.length > CUT_OFF) {
        warn(`content/${name}: ${the} is ${text.length} characters; search results cut it off past about ${CUT_OFF}`);
      }
    }
  }
  return problems;
}

/** Where a search result cuts a description off, and the length past which the check fails. */
const CUT_OFF = 160;
const HARD_LIMIT = 230;

/**
 * Descriptions held to a tighter range than every other, each for its reason (T-221). They were
 * held by tests that only ran at the promotion's gate, after a bot's change had merged; here they
 * fail the bot's pull request instead.
 */
const DESCRIPTION_RANGES: { files: RegExp; min?: number; max: number; why: string }[] = [
  {
    files: /^pages\/(buy|northwoods)\.ts$/,
    min: 70,
    max: 160,
    why: "long enough to say what the page is, short enough that a search result shows all of it (T-091)",
  },
  { files: /^site\/seo\.ts$/, max: 159, why: "the home page's description stays under 160 characters" },
  { files: /^newsletter\/issues\.ts$/, max: 160, why: "an issue's description fits a search result" },
];

/** The list files whose entries each carry a meta description, and the key of the list. */
const LISTS: Record<string, string> = { "blog/posts.ts": "posts", "newsletter/issues.ts": "issues" };

/**
 * Every meta description in a file, with its tokens filled: a page's `seo.description`, the
 * site's default in `site/seo.ts`, and each post's and issue's in its list.
 */
function descriptionsIn(name: string, data: unknown): { where: string; text: string }[] {
  const file = data as { seo?: { description?: unknown }; description?: unknown } & Record<string, unknown>;
  const out: { where: string; text: string }[] = [];
  if (typeof file.seo?.description === "string") out.push({ where: "seo.description", text: file.seo.description });
  if (name === "site/seo.ts" && typeof file.description === "string") out.push({ where: "the site", text: file.description });
  const list = LISTS[name] ? file[LISTS[name]] : undefined;
  if (Array.isArray(list)) {
    for (const entry of list as { slug?: string; description?: unknown }[]) {
      if (typeof entry.description === "string") out.push({ where: entry.slug ?? "an entry", text: entry.description });
    }
  }
  return out;
}

/**
 * Words a page must not say, each for its reason (T-221). Held by end to end tests until then,
 * which ran only after a bot's change had merged. `except` names the fields the rule skips, by
 * their path in the file, with what is under them.
 */
const BANNED_WORDS: { files: RegExp; words: RegExp; except?: string[]; why: string }[] = [
  {
    files: /^pages\/about\.ts$/,
    words: /instant|address-aware/i,
    why: "/about promises only what is live: a home value prepared by hand, and no address-aware search",
  },
  {
    files: /^pages\/home-value\.ts$/,
    words: /instant/i,
    // What shows only while the instant estimate is live (BNDRYIQ_LIVE in src/lib/home-value.ts).
    except: [
      "intro.live",
      "form.frameTitle",
      "form.poweredBy",
      "form.analysis",
      "form.done.withEstimate",
      "form.done.range",
      "form.done.rangeJoin",
      "form.done.comps",
    ],
    why: "/home-value promises no instant estimate while Anthony prepares each value by hand",
  },
  {
    files: /^pages\/home-value\.ts$/,
    words: /southeast Wisconsin/i,
    why: "/home-value names the counties it serves, not southeast Wisconsin",
  },
];

function bannedWords(name: string, data: unknown): string[] {
  const problems: string[] = [];
  for (const rule of BANNED_WORDS.filter((r) => r.files.test(name))) {
    const skipped = (at: string) => (rule.except ?? []).some((e) => at === e || at.startsWith(`${e}.`));
    for (const [at, text] of wordsAt(data)) {
      const found = text.match(rule.words);
      if (found && !skipped(at)) problems.push(`content/${name}: "${found[0]}" in ${at}; ${rule.why}`);
    }
  }
  return problems;
}

/** Every schema module under `src/content/schema/` that names the files it reads. */
async function readSchemas(schemaDir: string, problems: string[]): Promise<ContentSchema[]> {
  const out: ContentSchema[] = [];
  for (const file of await filesUnder(schemaDir)) {
    if (!file.endsWith(".ts")) continue;
    const mod = (await import(pathToFileURL(path.join(schemaDir, file)).href)) as Partial<ContentSchema>;
    if (mod.files === undefined && mod.schema === undefined) continue;
    if (!(mod.files instanceof RegExp) || !mod.schema) {
      problems.push(`src/content/schema/${file}: exports one of files and schema without the other`);
      continue;
    }
    out.push({ file, files: mod.files, schema: mod.schema });
  }
  return out;
}

async function filesUnder(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => []);
  return entries
    .filter((e) => e.isFile())
    .map((e) => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join("/"))
    .sort();
}

/** The copy rule in AGENTS.md: no em or en dashes. */
function dashes(name: string, data: unknown): string[] {
  return wordsAt(data)
    .map(([, w]) => w)
    .filter((w) => /[–—]/.test(w))
    .map((w) => `content/${name}: an em or en dash in copy; use a period or a comma: "${w}"`);
}

/**
 * The pages drawn from content's own lists: a post or an issue is a page only once its list names
 * it, so a link to one is checked against the list rather than taken on the route's word (T-221).
 */
const LISTED_ROUTES: Record<string, { file: string; what: string }> = {
  "blog/[slug]": { file: "blog/posts.ts", what: "a post in content/blog/posts.ts" },
  "newsletter/[slug]": { file: "newsletter/issues.ts", what: "an issue in content/newsletter/issues.ts" },
};

/**
 * Every href to a page of ours ("/...") names a route the app has, and a post's or an issue's
 * names one its list has.
 */
function unknownRoutes(name: string, data: unknown, routes: string[][], parsed: Map<string, unknown>): string[] {
  const problems: string[] = [];
  for (const href of hrefsIn(data)) {
    if (!href.startsWith("/")) continue;
    const segments = href.split(/[?#]/)[0].split("/").filter(Boolean);
    const matches = routes.filter(
      (r) => r.length === segments.length && r.every((part, i) => part === segments[i] || /^\[[^.]+\]$/.test(part)),
    );
    if (matches.length === 0) {
      problems.push(`content/${name}: "${href}" is not a page on the site`);
      continue;
    }
    if (matches.some((r) => r.every((part, i) => part === segments[i]))) continue;
    const listed = matches.map((r) => LISTED_ROUTES[r.join("/")]).find(Boolean);
    if (!listed) continue;
    const list = parsed.get(listed.file) as Record<string, { slug: string }[]> | undefined;
    const slugs = list ? (list[LISTS[listed.file]] ?? []).map((e) => e.slug) : [];
    if (!slugs.includes(segments[segments.length - 1])) {
      problems.push(`content/${name}: "${href}" is not ${listed.what}`);
    }
  }
  return problems;
}

/** The URL segments of each page and route under `src/app`, with route groups dropped. */
async function appRoutes(appDir: string): Promise<string[][]> {
  return (await filesUnder(appDir))
    .filter((f) => /(^|\/)(page|route)\.tsx?$/.test(f))
    .map((f) => f.split("/").slice(0, -1).filter((s) => !/^\(.*\)$/.test(s) && !s.startsWith("@")));
}

function hrefsIn(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(hrefsIn);
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([k, v]) => (k === "href" && typeof v === "string" ? [v] : hrefsIn(v)));
  }
  return [];
}

/** Every piece of copy in `data` with its path in the file, as "faq.items.2.a": every string but an href. */
function wordsAt(value: unknown, at = ""): [string, string][] {
  const key = at.split(".").pop();
  if (typeof value === "string") return key === "href" ? [] : [[at, value]];
  if (Array.isArray(value)) return value.flatMap((v, i) => wordsAt(v, at ? `${at}.${i}` : String(i)));
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([k, v]) => wordsAt(v, at ? `${at}.${k}` : k));
  }
  return [];
}

