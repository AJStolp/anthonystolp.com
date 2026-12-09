/**
 * Tests for tools/content-guard.mjs's run() (T-208): against a fake GitHub API, it pages the file
 * list, takes modes and text from the head tree, and fails closed on anything it cannot read whole.
 *
 *   bun test ./tools/test-content-guard*.mjs
 */
import { describe, test, expect } from "bun:test";
import { run, MAX_FILES, MAX_COPY_BYTES } from "./content-guard.mjs";

const REPO = "AJStolp/anthonystolp.com";
const BRANCH = "marketing-content/T-230-sell-page-title";
const TITLE = "Content: The sell page has a shorter title (T-230)";
const PAGE = `import type { Page } from "@/content/schema/page";

export default {
  seo: { title: "Sell", description: "Selling a home in Cedarburg, with Anthony Stolp." },
} satisfies Page;
`;
const reasons = (verdict) => verdict.problems.map((p) => `${p.path}: ${p.reason}`);
const copy = (body) => `import type { Page } from "@/content/schema/page";\nexport default ${body} satisfies Page;\n`;

describe("run(): reading the PR from the API", () => {
  function event({ headRef = BRANCH, changed_files = 1, headRepo = REPO, title = TITLE } = {}) {
    return {
      pull_request: {
        number: 7,
        title,
        changed_files,
        base: { ref: "dev", sha: "base000", repo: { full_name: REPO } },
        head: { ref: headRef, sha: "abc123", repo: headRepo ? { full_name: headRepo } : null },
      },
    };
  }

  /** A fake GitHub API: routes keyed by path, recording every call. */
  function fakeApi(routes) {
    const calls = [];
    const fetchImpl = async (url, init) => {
      const path = url.replace("https://api.github.com", "");
      calls.push({ path, auth: init.headers.Authorization });
      if (!(path in routes)) return { ok: false, status: 404, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => routes[path] };
    };
    return { fetchImpl, calls };
  }
  const filesPath = (page) => `/repos/${REPO}/pulls/7/files?per_page=100&page=${page}`;
  const prPath = `/repos/${REPO}/pulls/7`;
  const treePath = `/repos/${REPO}/git/trees/abc123?recursive=1`;
  const blobPath = (sha) => `/repos/${REPO}/git/blobs/${sha}`;
  const blob = (text) => ({ encoding: "base64", content: Buffer.from(text).toString("base64").replace(/(.{60})/g, "$1\n"), size: Buffer.byteLength(text) });
  const prNow = (changed_files = 1, sha = "abc123") => ({ head: { sha }, changed_files });

  /** One copy file at the head, with `text`, and the routes that serve it. */
  function oneCopyFile(text, { mode = "100644", size } = {}) {
    return {
      [filesPath(1)]: [{ filename: "content/pages/sell.ts", status: "modified" }],
      [prPath]: prNow(),
      [treePath]: { truncated: false, tree: [{ path: "content/pages/sell.ts", mode, type: "blob", sha: "b1", size: size ?? Buffer.byteLength(text) }] },
      [blobPath("b1")]: blob(text),
    };
  }

  test("pages through the file list, reads each copy file's blob, and passes a clean PR", async () => {
    const page1 = Array.from({ length: 100 }, (_, i) => ({ filename: `drafts/d${i}.md`, status: "added" }));
    const page2 = [{ filename: "content/pages/sell.ts", status: "modified" }];
    const tree = {
      truncated: false,
      tree: [
        ...page1.map((f) => ({ path: f.filename, mode: "100644", type: "blob", sha: "d", size: 10 })),
        { path: "content/pages/sell.ts", mode: "100644", type: "blob", sha: "b1", size: Buffer.byteLength(PAGE) },
        { path: "src/app/page.tsx", mode: "100644", type: "blob", sha: "x", size: 10 },
      ],
    };
    const { fetchImpl, calls } = fakeApi({
      [filesPath(1)]: page1,
      [filesPath(2)]: page2,
      [prPath]: prNow(101),
      [treePath]: tree,
      [blobPath("b1")]: blob(PAGE),
    });

    const v = await run({ event: event({ changed_files: 101 }), token: "t", fetchImpl });
    expect(v).toEqual({ ok: true, problems: [] });
    expect(calls.map((c) => c.path)).toEqual([filesPath(1), filesPath(2), prPath, treePath, blobPath("b1")]);
    expect(calls.every((c) => c.auth === "Bearer t")).toBe(true);
  });

  test("reads the copy file's text from its blob, so code in it fails", async () => {
    const { fetchImpl } = fakeApi(oneCopyFile(copy('{ a: require("fs") }')));
    const v = await run({ event: event(), token: "t", fetchImpl });
    expect(reasons(v)[0]).toBe("content/pages/sell.ts: not plain copy: `require` at line 2");
  });

  test("takes each file's mode from the head tree, so a symlink fails without its blob read", async () => {
    const { fetchImpl, calls } = fakeApi(oneCopyFile(PAGE, { mode: "120000" }));
    const v = await run({ event: event(), token: "t", fetchImpl });
    expect(reasons(v)).toEqual(["content/pages/sell.ts: must be a regular file, but is a symlink"]);
    expect(calls.map((c) => c.path)).not.toContain(blobPath("b1"));
  });

  test.each([
    ["100755", "an executable"],
    ["160000", "a submodule"],
  ])("a head tree mode of %s fails as %s", async (mode, what) => {
    const { fetchImpl } = fakeApi(oneCopyFile(PAGE, { mode }));
    expect(reasons(await run({ event: event(), token: "t", fetchImpl }))).toEqual([`content/pages/sell.ts: must be a regular file, but is ${what}`]);
  });

  test("passes rename sources through, so moving code into the lane fails", async () => {
    const { fetchImpl } = fakeApi({
      [filesPath(1)]: [{ filename: "drafts/x.md", previous_filename: "src/x.md", status: "renamed" }],
      [prPath]: prNow(),
      [treePath]: { truncated: false, tree: [{ path: "drafts/x.md", mode: "100644", type: "blob", sha: "d", size: 1 }] },
    });
    const v = await run({ event: event(), token: "t", fetchImpl });
    expect(v.problems.map((p) => p.path)).toEqual(["src/x.md"]);
  });

  test("fails closed when the file list is shorter than the PR says", async () => {
    const { fetchImpl } = fakeApi({ [filesPath(1)]: [{ filename: "drafts/x.md", status: "added" }], [prPath]: prNow(2) });
    await expect(run({ event: event({ changed_files: 2 }), token: "t", fetchImpl })).rejects.toThrow(/listed 1 changed files but the PR reports 2/);
  });

  test("fails closed when the PR moved to a newer push while it was read", async () => {
    const { fetchImpl } = fakeApi({ [filesPath(1)]: [{ filename: "drafts/x.md", status: "added" }], [prPath]: prNow(1, "def456") });
    await expect(run({ event: event(), token: "t", fetchImpl })).rejects.toThrow(/moved from abc123 to def456/);
  });

  test("fails closed when the head tree is truncated", async () => {
    const routes = oneCopyFile(PAGE);
    routes[treePath] = { ...routes[treePath], truncated: true };
    const { fetchImpl } = fakeApi(routes);
    await expect(run({ event: event(), token: "t", fetchImpl })).rejects.toThrow(/truncated/);
  });

  test("fails closed when the API errors", async () => {
    const { fetchImpl } = fakeApi({});
    await expect(run({ event: event(), token: "t", fetchImpl })).rejects.toThrow(/returned 404/);
  });

  test("fails closed when a blob cannot be read", async () => {
    const routes = oneCopyFile(PAGE);
    delete routes[blobPath("b1")];
    const { fetchImpl } = fakeApi(routes);
    await expect(run({ event: event(), token: "t", fetchImpl })).rejects.toThrow(/git\/blobs\/b1 returned 404/);
  });

  test("fails closed when a blob is not UTF-8", async () => {
    const routes = oneCopyFile(PAGE);
    routes[blobPath("b1")] = { encoding: "base64", content: Buffer.from([0xff, 0xfe, 0x00]).toString("base64"), size: 3 };
    const { fetchImpl } = fakeApi(routes);
    await expect(run({ event: event(), token: "t", fetchImpl })).rejects.toThrow(/not UTF-8/);
  });

  test("fails closed when a blob decodes to a different size than the tree says", async () => {
    const routes = oneCopyFile(PAGE);
    routes[blobPath("b1")] = { ...blob(PAGE), size: 9999 };
    const { fetchImpl } = fakeApi(routes);
    await expect(run({ event: event(), token: "t", fetchImpl })).rejects.toThrow(/decoded to/);
  });

  test("refuses to read a copy file past the size limit", async () => {
    const { fetchImpl, calls } = fakeApi(oneCopyFile(PAGE, { size: MAX_COPY_BYTES + 1 }));
    await expect(run({ event: event(), token: "t", fetchImpl })).rejects.toThrow(/over the 262144 the guard reads/);
    expect(calls.map((c) => c.path)).not.toContain(blobPath("b1"));
  });

  test("refuses a PR with more files than a content PR has, before listing them", async () => {
    const { fetchImpl, calls } = fakeApi({});
    await expect(run({ event: event({ changed_files: MAX_FILES + 1 }), token: "t", fetchImpl })).rejects.toThrow(new RegExp(`changes ${MAX_FILES + 1} files`));
    expect(calls).toEqual([]);
  });

  test("the kill switch fails the PR with no API call", async () => {
    const { fetchImpl, calls } = fakeApi({});
    const v = await run({ event: event(), token: "t", automerge: "off", fetchImpl });
    expect(v.ok).toBe(false);
    expect(v.problems[0].path).toBe("(lane)");
    expect(calls).toEqual([]);
  });

  test("a branch with no ticket id fails with no API call", async () => {
    const { fetchImpl, calls } = fakeApi({});
    const v = await run({ event: event({ headRef: "marketing-content/about" }), token: "t", fetchImpl });
    expect(v.ok).toBe(false);
    expect(calls).toEqual([]);
  });

  test("a title naming another ticket fails with no API call", async () => {
    const { fetchImpl, calls } = fakeApi({});
    const v = await run({ event: event({ title: "Content: sell (T-1)" }), token: "t", fetchImpl });
    expect(v.problems.map((p) => p.path)).toEqual(["(title)"]);
    expect(calls).toEqual([]);
  });

  test("a PR from a deleted fork fails with no API call", async () => {
    const { fetchImpl, calls } = fakeApi({});
    const v = await run({ event: event({ headRepo: null }), token: "t", fetchImpl });
    expect(v.problems.map((p) => p.path)).toEqual(["(branch)"]);
    expect(calls).toEqual([]);
  });
});
