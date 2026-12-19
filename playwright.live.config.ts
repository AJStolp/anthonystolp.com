import { defineConfig, devices } from "@playwright/test";
import { liveRunProblem } from "./tests/live/check";

// The live lead check, tests/live/lead-check.spec.ts (T-218). It submits a
// real form for every lead source, so it has its own config: the ordinary
// suite (playwright.config.ts, testDir tests/e2e) never loads it, and this one
// refuses to start unless a person asks for it by name, with E2E_LIVE=1 and
// the site named in PLAYWRIGHT_BASE_URL, outside CI and outside a factory
// checkout. It starts no server: run `bun dev` first to check locally.
//
//   E2E_LIVE=1 PLAYWRIGHT_BASE_URL=http://localhost:3000 bun run check:live-leads
//
// Production only with Anthony's go ahead (D2), run and watched by a person.
const problem = liveRunProblem(process.env, __dirname);
if (problem) throw new Error(problem);

export default defineConfig({
  testDir: "./tests/live",
  testMatch: "lead-check.spec.ts",
  // Loads .env.local the way the ordinary suite does: real env vars win.
  globalSetup: "./tests/e2e/global-setup.ts",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  // A retry would submit the form a second time.
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
    actionTimeout: 10_000,
    navigationTimeout: 30_000,
  },
  // One browser only: a second would submit every form twice.
  projects: [{ name: "chromium-desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
});
