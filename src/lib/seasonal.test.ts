import { describe, expect, test } from "bun:test";
import { SEASONAL_LINE, SEASONAL_UNTIL, seasonalLine } from "./seasonal";

// The line and its end are marketing's, in content/site/seasonal.ts (T-212), so
// the window is tested against whatever end that file gives.
const MINUTE = 60_000;

describe("the hero's seasonal line", () => {
  test("ends on the moment the content file names", () => {
    expect(SEASONAL_UNTIL.getTime()).not.toBeNaN();
  });
  test("shows the line before it ends", () => {
    expect(seasonalLine(new Date(SEASONAL_UNTIL.getTime() - MINUTE))).toBe(SEASONAL_LINE);
  });
  test("is gone from that moment on", () => {
    expect(seasonalLine(SEASONAL_UNTIL)).toBeNull();
    expect(seasonalLine(new Date(SEASONAL_UNTIL.getTime() + 60 * 24 * 60 * MINUTE))).toBeNull();
  });
});
