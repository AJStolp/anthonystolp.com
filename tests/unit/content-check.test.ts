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

// A copy of content/pages/sell.ts with `change` applied to its text. The
// folder sits inside the repo so the file's `@/` import resolves.
function sellWith(change: (text: string) => string): string {
  const dir = mkdtempSync(path.join(ROOT, "tests/unit/.content-fixture-"));
  made.push(dir);
  mkdirSync(path.join(dir, "pages"));
  const real = readFileSync(path.join(ROOT, "content/pages/sell.ts"), "utf8");
  writeFileSync(path.join(dir, "pages/sell.ts"), change(real));
  return dir;
}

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

  test("an unchanged copy passes, warning only about the long /sell description", async () => {
    const { problems, warnings } = await check(sellWith((t) => t));
    expect(problems).toEqual([]);
    expect(warnings.join("\n")).toContain("177 characters");
  });

  test("refuses an unknown token", async () => {
    const { problems } = await check(sellWith((t) => t.replace("Call or text {cell}", "Call or text {phone}")));
    expect(problems.join("\n")).toContain("unknown token {phone}");
  });

  test("refuses an em dash and an en dash", async () => {
    for (const dash of ["—", "–"]) {
      const { problems } = await check(sellWith((t) => t.replace("Sellers", `Sellers ${dash} welcome`)));
      expect(problems.join("\n")).toContain("an em or en dash in copy");
    }
  });

  test("refuses a description past 230 characters", async () => {
    const { problems } = await check(sellWith((t) => t.replace("Call or text {cell}.", `Call or text {cell}. ${"Honest. ".repeat(10)}`)));
    expect(problems.join("\n")).toMatch(/the description is \d+ characters; the limit is 230/);
  });

  test("refuses a link to a page the site does not have", async () => {
    const { problems } = await check(sellWith((t) => t.replace('href: "/property/521-alta-loma"', 'href: "/no-such-page"')));
    expect(problems.join("\n")).toContain('"/no-such-page" is not a page on the site');
  });

  test("refuses a key no code reads, and a missing one", async () => {
    const extra = await check(sellWith((t) => t.replace('eyebrow: "Sellers",', 'eyebrow: "Sellers",\n  subtitle: "x",')));
    expect(extra.problems.join("\n")).toContain("subtitle");
    const missing = await check(sellWith((t) => t.replace('eyebrow: "Sellers",', "")));
    expect(missing.problems.join("\n")).toContain("eyebrow");
  });

  test("refuses an updated that is not a date", async () => {
    const { problems } = await check(sellWith((t) => t.replace('updated: "2026-12-01"', 'updated: "December 1"')));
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
