import { describe, expect, test } from "bun:test";
import { isSafeTargetPath, redirectUrl, scanEventName, ShortLinkInput } from "./short-links";

// T-248: a printed short link only ever sends a visitor to a page of ours,
// with the token's four UTM tags on it.
const REQUEST = "https://anthonystolp.com/n/abc123";
const UTMS = {
  kind: "print",
  utm_source: "sign",
  utm_medium: "print",
  utm_campaign: "yard-sell",
  utm_content: "sign-014",
};

describe("a short link's target", () => {
  test.each(["/", "/sell", "/search/cedarburg-homes", "/sell?ref=sign#faq"])("%s is a path on this site", (path) => {
    expect(isSafeTargetPath(path)).toBe(true);
  });

  test.each([
    "//evil.example",
    "/\\evil.example",
    "\\\\evil.example",
    "/\\/evil.example",
    "https://evil.example/sell",
    "https://anthonystolp.com/sell",
    "javascript:alert(1)",
    "evil.example",
    "sell",
    " /sell",
    "/sell\n",
    "/\t/evil.example",
    "",
    `/${"a".repeat(600)}`,
  ])("%p is refused", (target) => {
    expect(isSafeTargetPath(target)).toBe(false);
  });
});

describe("the redirect", () => {
  test("carries all four UTM tags to the target", () => {
    const url = redirectUrl("/sell", UTMS, REQUEST);
    expect(url.origin).toBe("https://anthonystolp.com");
    expect(url.pathname).toBe("/sell");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      utm_source: "sign",
      utm_medium: "print",
      utm_campaign: "yard-sell",
      utm_content: "sign-014",
    });
  });

  test("keeps the target's own query and fragment, and the token's tags win", () => {
    const url = redirectUrl("/sell?ref=x&utm_source=old#faq", UTMS, REQUEST);
    expect(url.searchParams.get("ref")).toBe("x");
    expect(url.searchParams.get("utm_source")).toBe("sign");
    expect(url.searchParams.getAll("utm_source")).toHaveLength(1);
    expect(url.hash).toBe("#faq");
  });

  test.each(["//evil.example", "/\\evil.example", "https://evil.example"])(
    "a stored target of %p lands on the home page, with no tags",
    (target) => {
      const url = redirectUrl(target, UTMS, REQUEST);
      expect(url.href).toBe("https://anthonystolp.com/");
    },
  );

  test("an unknown token lands on the home page", () => {
    expect(redirectUrl(null, null, REQUEST).href).toBe("https://anthonystolp.com/");
  });

  test("a token without all four tags adds none", () => {
    const url = redirectUrl("/sell", { kind: "farm", farm_target_id: "t1" }, REQUEST);
    expect(url.href).toBe("https://anthonystolp.com/sell");
  });
});

describe("the scan's event", () => {
  test("a farm postcard is a farm_visit, anything else a campaign_landing", () => {
    expect(scanEventName({ kind: "farm" })).toBe("farm_visit");
    expect(scanEventName(UTMS)).toBe("campaign_landing");
    expect(scanEventName(null)).toBe("campaign_landing");
  });
});

describe("the admin's input", () => {
  test("is trimmed and lowercased", () => {
    const parsed = ShortLinkInput.parse({
      targetPath: " /sell ",
      utm_source: "Sign",
      utm_medium: "print",
      utm_campaign: "yard-sell",
      utm_content: "SIGN-014",
    });
    expect(parsed).toEqual({
      targetPath: "/sell",
      utm_source: "sign",
      utm_medium: "print",
      utm_campaign: "yard-sell",
      utm_content: "sign-014",
    });
  });

  test("refuses an off site target and a tag that is not a slug", () => {
    const base = { utm_source: "sign", utm_medium: "print", utm_campaign: "yard-sell", utm_content: "sign-014" };
    expect(ShortLinkInput.safeParse({ ...base, targetPath: "//evil.example" }).success).toBe(false);
    expect(ShortLinkInput.safeParse({ ...base, targetPath: "/\\evil.example" }).success).toBe(false);
    expect(ShortLinkInput.safeParse({ ...base, targetPath: "/sell", utm_content: "pat@example.com" }).success).toBe(false);
    expect(ShortLinkInput.safeParse({ ...base, targetPath: "/sell", utm_campaign: "" }).success).toBe(false);
  });
});
