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
    problems.push(...dashes(name, data), ...unknownRoutes(name, data, routes));
    const description = (data as { seo?: { description?: string } }).seo?.description;
    if (description && description.length > HARD_LIMIT) {
      problems.push(`content/${name}: the description is ${description.length} characters; the limit is ${HARD_LIMIT}`);
    } else if (description && description.length > CUT_OFF) {
      warn(`content/${name}: the description is ${description.length} characters; search results cut it off past about ${CUT_OFF}`);
    }
  }
  return problems;
}

/** Where a search result cuts a description off, and the length past which the check fails. */
const CUT_OFF = 160;
const HARD_LIMIT = 230;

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
  return wordsIn(data)
    .filter((w) => /[–—]/.test(w))
    .map((w) => `content/${name}: an em or en dash in copy; use a period or a comma: "${w}"`);
}

/** Every href to a page of ours ("/...") names a route the app has. */
function unknownRoutes(name: string, data: unknown, routes: string[][]): string[] {
  const problems: string[] = [];
  for (const href of hrefsIn(data)) {
    if (!href.startsWith("/")) continue;
    const segments = href.split(/[?#]/)[0].split("/").filter(Boolean);
    const known = routes.some(
      (r) => r.length === segments.length && r.every((part, i) => part === segments[i] || /^\[[^.]+\]$/.test(part)),
    );
    if (!known) problems.push(`content/${name}: "${href}" is not a page on the site`);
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

/** Every piece of copy in `data`: every string but an href. */
function wordsIn(value: unknown, key?: string): string[] {
  if (typeof value === "string") return key === "href" ? [] : [value];
  if (Array.isArray(value)) return value.flatMap((v) => wordsIn(v));
  if (value && typeof value === "object") return Object.entries(value).flatMap(([k, v]) => wordsIn(v, k));
  return [];
}
