import { describe, expect, test } from "bun:test";
import { isTestCampaign, isTestEmail } from "@/lib/test-lead";
import {
  LIVE_SOURCES,
  liveCampaign,
  liveEmail,
  liveRunProblem,
  passed,
  resultsTable,
  runStamp,
  type LiveResult,
} from "../live/check";

// T-218: the live lead check's plain parts. The check itself submits real
// forms and runs only when a person asks for it (playwright.live.config.ts).

const OK: LiveResult = {
  source: "contact-form",
  how: "form",
  status: 200,
  accepted: true,
  funnelLeadId: "f-1",
  rowIsTest: true,
  crmLeadId: "l-1",
  crmIsTest: true,
  notificationId: "re-1",
  note: "",
};

describe("what the check submits", () => {
  test("every source the lead route labels, the River Report included", () => {
    expect<string[]>([...LIVE_SOURCES].sort()).toEqual(
      [
        "contact-form",
        "home-value",
        "listing-alert",
        "market-report-subscribe",
        "northwoods",
        "open-house",
        "save-home",
        "similar-homes",
      ].sort(),
    );
  });

  test("from Anthony's address with an e2e tag, which /api/lead marks as a test", () => {
    const stamp = runStamp(new Date("2026-12-18T15:30:42Z"));
    expect(stamp).toBe("202612181530");
    for (const source of LIVE_SOURCES) {
      const email = liveEmail(stamp, source);
      expect(email).toBe(`anthony+e2e-202612181530-${source}@exsellexperts.com`);
      expect(isTestEmail(email)).toBe(true);
    }
    expect(isTestCampaign(liveCampaign(stamp))).toBe(true);
  });
});

describe("when the check may run", () => {
  const dir = "/Users/someone/Dev/anthonystolp";
  const asked = { E2E_LIVE: "1", PLAYWRIGHT_BASE_URL: "http://localhost:3000" };

  test("only with E2E_LIVE=1 and a target named", () => {
    expect(liveRunProblem(asked, dir)).toBeNull();
    expect(liveRunProblem({ PLAYWRIGHT_BASE_URL: "http://localhost:3000" }, dir)).toContain("E2E_LIVE=1");
    expect(liveRunProblem({ E2E_LIVE: "1" }, dir)).toContain("PLAYWRIGHT_BASE_URL");
  });

  test("never in CI or a factory checkout, even when asked", () => {
    expect(liveRunProblem({ ...asked, CI: "true" }, dir)).toContain("CI");
    expect(liveRunProblem(asked, "/Users/someone/Dev/anthonystolp/.worktrees/T-218/tests/live")).toContain(
      "factory checkout",
    );
  });
});

describe("the results", () => {
  test("a table with a row per source, for a note on the ticket", () => {
    const table = resultsTable("202612181530", "http://localhost:3000", [
      OK,
      { ...OK, source: "market-report-subscribe", crmLeadId: null, crmIsTest: null, note: "a | b" },
    ]);
    const lines = table.split("\n");
    expect(lines[0]).toBe("Live lead check 202612181530 against http://localhost:3000");
    expect(lines[2]).toContain("| source | how | status | accepted | funnel_leads id |");
    expect(lines[4]).toBe("| contact-form | form | 200 | yes | f-1 | true | l-1 | true | re-1 | none |");
    expect(lines[5]).toBe(
      "| market-report-subscribe | form | 200 | yes | f-1 | true | none | none | re-1 | a \\| b |",
    );
  });

  test("a source passes only with its row, its person, both marked, and the email", () => {
    expect(passed(OK)).toBe(true);
    expect(passed({ ...OK, how: "api" })).toBe(true);
    expect(passed({ ...OK, how: "skipped" })).toBe(false);
    expect(passed({ ...OK, rowIsTest: false })).toBe(false);
    expect(passed({ ...OK, crmLeadId: null })).toBe(false);
    expect(passed({ ...OK, crmIsTest: false })).toBe(false);
    expect(passed({ ...OK, notificationId: null })).toBe(false);
    expect(passed({ ...OK, accepted: false })).toBe(false);
  });
});
