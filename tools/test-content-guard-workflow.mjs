/**
 * Tests for tools/content-guard.mjs's output and its workflow (T-208): paths and reasons are quoted
 * so a PR cannot write a workflow command into the log, and the workflow runs the base branch's
 * guard and nothing from the PR head.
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

// A PR that edits the guard or its workflow must not change its own verdict. That holds only while
// the workflow runs the base branch's copy and touches nothing from the head, so these are the
// properties checked.
describe("workflow: the base branch's guard decides", () => {
  const text = readFileSync(resolve(ROOT, ".github/workflows/content-guard.yml"), "utf8");
  const wf = Bun.YAML.parse(text);
  // Bun.YAML may read the bare key `on` as `true`, as YAML 1.1 does; GitHub reads it as "on".
  const on = wf.on ?? wf.true;
  const jobs = Object.entries(wf.jobs);
  const steps = jobs.flatMap(([, j]) => j.steps);

  test("triggers on pull_request_target into dev only, for the four PR events", () => {
    expect(Object.keys(on)).toEqual(["pull_request_target"]);
    expect(on.pull_request_target.branches).toEqual(["dev"]);
    expect(on.pull_request_target.types).toEqual(["opened", "synchronize", "reopened", "edited"]);
  });

  test("starts only for a PR that touches the lane's folders", () => {
    expect(on.pull_request_target.paths).toEqual(["content/**", "drafts/**"]);
    expect(on.pull_request_target["paths-ignore"]).toBeUndefined();
  });

  test("its one job is named content-guard, the check the bot and headspace's release bar read", () => {
    expect(jobs.map(([id]) => id)).toEqual(["content-guard"]);
    expect(wf.jobs["content-guard"].name).toBe("content-guard");
    expect(text).toMatch(/headspace's poller and its release bar/);
  });

  test("runs only for a head branch under marketing-content/", () => {
    expect(wf.jobs["content-guard"].if).toBe("startsWith(github.event.pull_request.head.ref, 'marketing-content/')");
  });

  test("stops within five minutes", () => {
    expect(wf.jobs["content-guard"]["timeout-minutes"]).toBe(5);
  });

  test("permissions are read only at the top and absent on every job", () => {
    expect(wf.permissions).toEqual({ contents: "read", "pull-requests": "read" });
    for (const [, job] of jobs) expect(job.permissions).toBeUndefined();
  });

  test("the one checkout takes the base sha, leaves no credentials behind, and fetches only the guard", () => {
    const checkouts = steps.filter((s) => s.uses?.startsWith("actions/checkout@"));
    expect(checkouts.length).toBe(1);
    expect(checkouts[0].with).toEqual({
      ref: "${{ github.event.pull_request.base.sha }}",
      "persist-credentials": false,
      "sparse-checkout": "tools/content-guard.mjs",
      "sparse-checkout-cone-mode": false,
    });
  });

  test("the PR head appears only in the branch filter, never in a checkout or a step", () => {
    const job = { ...wf.jobs["content-guard"] };
    delete job.if;
    expect(JSON.stringify({ ...wf, jobs: { "content-guard": job } })).not.toMatch(/\bhead|merge_commit|refs\/pull\//i);
  });

  test("installs nothing and runs only the guard, with no expression in the run line", () => {
    for (const s of steps) {
      if (s.uses) expect(s.uses).toMatch(/^actions\/checkout@[0-9a-f]{40}$/);
      if (s.run) expect(s.run).toBe("node tools/content-guard.mjs");
    }
    expect(steps.filter((s) => s.run)).toHaveLength(1);
    expect(text).not.toMatch(/\b(npm|bun|yarn|pnpm|npx|bunx)\b|setup-node/);
  });

  test("the guard step gets the run's own token and the kill switch, and no secret", () => {
    const guard = steps.find((s) => s.run);
    expect(guard.env).toEqual({ GITHUB_TOKEN: "${{ github.token }}", CONTENT_AUTOMERGE: "${{ vars.CONTENT_AUTOMERGE }}" });
    expect(text).not.toMatch(/\$\{\{[^}]*secrets/);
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
