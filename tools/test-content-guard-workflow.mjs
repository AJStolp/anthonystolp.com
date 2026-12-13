/**
 * Tests for tools/content-guard.mjs's output (T-208): paths and reasons are quoted so a PR cannot
 * write a command into the log, and ci.yml runs these tests. The guard itself is run by the headspace
 * factory from the PR's base (T-255), not by a workflow here.
 *
 *   bun test ./tools/test-content-guard*.mjs
 */
/* global Bun */
import { describe, test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { decide, report } from "./content-guard.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const REPO = "AJStolp/anthonystolp.com";

describe("report(): safe quoting", () => {
  test("quotes paths, so a newline in a filename cannot start a workflow command", () => {
    const text = report({ ok: false, problems: [{ path: "drafts/a\n::error::forged.md", reason: "outside" }] });
    expect(text.split("\n")).toEqual(["Content guard: fail.", '  - "drafts/a\\n::error::forged.md": outside']);
  });

  test("escapes any control character left in a reason", () => {
    const text = report({ ok: false, problems: [{ path: "(branch)", reason: "x\n::error::y\r z" }] });
    expect(text.split("\n")).toEqual(["Content guard: fail.", '  - "(branch)": x\\u000a::error::y\\u000d\\u2028z']);
  });

  test("a branch name with a newline is quoted in its reason", () => {
    const v = decide({
      baseRef: "dev",
      baseRepo: REPO,
      headRef: "marketing-content/T-1-a\n::error::x",
      headRepo: REPO,
      title: "Content: x (T-1)",
      files: [{ filename: "drafts/x.md", status: "added", mode: "100644" }],
    });
    expect(report(v).split("\n")).toHaveLength(2);
  });

  test("a pass is one line", () => {
    expect(report({ ok: true, problems: [] })).toBe("Content guard: pass.");
  });
});

describe("ci.yml runs these tests", () => {
  const ci = Bun.YAML.parse(readFileSync(resolve(ROOT, ".github/workflows/ci.yml"), "utf8"));

  test("as a named step of the job Lint, type-check, build, whose name is unchanged", () => {
    const jobs = Object.values(ci.jobs);
    expect(jobs.map((j) => j.name)).toEqual(["Lint, type-check, build"]);
    const step = jobs[0].steps.find((s) => s.name === "Content guard tests");
    expect(step?.run).toBe("bun test ./tools/test-content-guard*.mjs");
  });
});
