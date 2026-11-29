import { describe, expect, test } from "bun:test";
import { resolve } from "node:path";
import {
  isFactoryCheckout,
  resolvePlaywrightTarget,
} from "../playwright-target";

const REPO = "/Users/aj/Dev/anthonystolp";
const TICKET = `${REPO}/.worktrees/T-142`;
const NO_ENV = {};

describe("resolvePlaywrightTarget", () => {
  test("a ticket checkout gets 4000 plus its ticket number", () => {
    expect(resolvePlaywrightTarget(TICKET, NO_ENV)).toEqual({
      baseURL: "http://localhost:4142",
      startServer: true,
      port: 4142,
    });
  });

  test("two ticket checkouts get two ports", () => {
    const a = resolvePlaywrightTarget(`${REPO}/.worktrees/T-7`, NO_ENV);
    const b = resolvePlaywrightTarget(`${REPO}/.worktrees/T-118`, NO_ENV);
    expect(a).toMatchObject({ port: 4007, baseURL: "http://localhost:4007" });
    expect(b).toMatchObject({ port: 4118, baseURL: "http://localhost:4118" });
  });

  test("the main checkout stays on 3000", () => {
    expect(resolvePlaywrightTarget(REPO, NO_ENV)).toEqual({
      baseURL: "http://localhost:3000",
      startServer: true,
      port: 3000,
    });
  });

  test("a suffixed ticket directory, and one nested below it, resolve the same way", () => {
    for (const dir of [
      `${REPO}/.worktrees/T-142-notes`,
      `${REPO}/.worktrees/T-142-notes/tests/e2e`,
      `${TICKET}/tests/e2e`,
    ]) {
      expect(resolvePlaywrightTarget(dir, NO_ENV)).toMatchObject({ port: 4142 });
    }
  });

  test("a production PLAYWRIGHT_BASE_URL wins and starts no server", () => {
    const env = { PLAYWRIGHT_BASE_URL: "https://anthonystolp.com" };
    for (const dir of [REPO, TICKET]) {
      expect(resolvePlaywrightTarget(dir, env)).toEqual({
        baseURL: "https://anthonystolp.com",
        startServer: false,
      });
    }
  });

  test("a local PLAYWRIGHT_BASE_URL wins inside a ticket checkout", () => {
    const env = { PLAYWRIGHT_BASE_URL: "http://localhost:3000" };
    expect(resolvePlaywrightTarget(TICKET, env)).toEqual({
      baseURL: "http://localhost:3000",
      startServer: false,
    });
  });

  // The ways a path can look like a ticket checkout and not be one. Each must
  // fall back to 3000 rather than invent a port.
  test("paths that are not a ticket checkout fall back to 3000", () => {
    for (const dir of [
      `${REPO}/.worktrees/scratch`,
      `${REPO}/.worktrees/T-abc`,
      `${REPO}/.worktrees/T-142abc`,
      `${REPO}/.claude/worktrees/T-142`,
      `${REPO}/worktrees/T-142`,
      `${REPO}/tests/T-142`,
    ]) {
      expect(resolvePlaywrightTarget(dir, NO_ENV)).toMatchObject({
        port: 3000,
        baseURL: "http://localhost:3000",
      });
    }
  });
});

describe("isFactoryCheckout", () => {
  test("is true inside a ticket checkout, at any depth", () => {
    expect(isFactoryCheckout(TICKET)).toBe(true);
    expect(isFactoryCheckout(`${TICKET}/tests/e2e`)).toBe(true);
  });

  test("is false in the main checkout and in look-alike paths", () => {
    expect(isFactoryCheckout(REPO)).toBe(false);
    expect(isFactoryCheckout(`${REPO}/tests/e2e`)).toBe(false);
    expect(isFactoryCheckout(`${REPO}/.worktrees/scratch`)).toBe(false);
    expect(isFactoryCheckout(`${REPO}/.claude/worktrees/T-142`)).toBe(false);
  });
});

// The config itself, not only the helper: it must hand Playwright the target
// the helper resolves for the directory the config lives in.
describe("playwright.config.ts", () => {
  test("starts next dev on the port resolved for its own checkout", async () => {
    const saved = process.env.PLAYWRIGHT_BASE_URL;
    delete process.env.PLAYWRIGHT_BASE_URL;
    try {
      const { default: config } = await import("../../playwright.config");
      const expected = resolvePlaywrightTarget(resolve(import.meta.dir, "../.."), {});
      if (!expected.startServer) throw new Error("expected a local server");
      expect(config.use?.baseURL).toBe(expected.baseURL);
      expect(config.webServer).toMatchObject({
        command: `bun run dev -p ${expected.port}`,
        url: expected.baseURL,
      });
    } finally {
      if (saved !== undefined) process.env.PLAYWRIGHT_BASE_URL = saved;
    }
  });
});
