import { describe, expect, test } from "bun:test";
import { landingPath, normalizeUtmValue, siteHost } from "./landing-path";

// T-240: a stored page address keeps its path, its UTM tags and its click ids,
// and nothing a visitor could have typed.
describe("landingPath", () => {
  test("drops address, lat and lng and keeps the tags and click ids", () => {
    expect(
      landingPath("https://anthonystolp.com/home-value?address=123+Main+St&lat=43.29&lng=-87.98&utm_source=niche&gclid=Cj0K"),
    ).toBe("/home-value?utm_source=niche&gclid=Cj0K");
  });

  test("reads a bare path as well as a full address", () => {
    expect(landingPath("/sell?zip=53012&utm_campaign=Fall")).toBe("/sell?utm_campaign=fall");
    expect(landingPath("/")).toBe("/");
  });

  test("keeps every UTM tag and click id, and no other key", () => {
    const all = "utm_source=a&utm_medium=b&utm_campaign=c&utm_term=d&utm_content=e&gclid=1&wbraid=2&gbraid=3&msclkid=4&fbclid=5";
    expect(landingPath(`/x?${all}&q=hello&email=a%40b.c`)).toBe(`/x?${all}`);
  });

  test("normalizes UTM values but never a click id", () => {
    expect(landingPath("/?utm_source=%20FaceBook%20&gclid=AbC")).toBe("/?utm_source=facebook&gclid=AbC");
  });

  test("is at most 512 characters", () => {
    expect(landingPath(`/${"a".repeat(600)}`)!.length).toBe(512);
  });
});

describe("normalizeUtmValue", () => {
  test("trims, lowercases and caps at 100 characters", () => {
    expect(normalizeUtmValue("  River-Report ")).toBe("river-report");
    expect(normalizeUtmValue("X".repeat(150))).toBe("x".repeat(100));
    expect(normalizeUtmValue("   ")).toBeUndefined();
  });
});

describe("siteHost", () => {
  test("is the host without www, and null for anything that is not a web address", () => {
    expect(siteHost("https://www.google.com/")).toBe("google.com");
    expect(siteHost("https://M.Facebook.com/path?x=1")).toBe("m.facebook.com");
    expect(siteHost("android-app://com.google.android.gm/")).toBeNull();
    expect(siteHost("not a url")).toBeNull();
  });
});
