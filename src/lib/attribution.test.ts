import { afterAll, describe, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

// T-248: a QR scan arrives with no Referer, so the landing page after
// /n/<token> has an empty document.referrer. Its UTM tags must still be banked.
GlobalRegistrator.register({
  url: "http://localhost:3000/sell?utm_source=sign&utm_medium=print&utm_campaign=yard-sell&utm_content=sign-014",
});
afterAll(() => GlobalRegistrator.unregister());

const { captureAttribution, persistAttribution } = await import("./attribution");

describe("a short link's landing page", () => {
  test("stores the token's UTM tags when the referrer is empty", () => {
    expect(document.referrer).toBe("");
    persistAttribution();
    expect(document.cookie).toContain("anthonystolp_attr=");

    // Later, on another page with no query string, the form still has them.
    window.history.replaceState(null, "", "/contact");
    const attribution = captureAttribution();
    expect(attribution.utm).toEqual({
      source: "sign",
      medium: "print",
      campaign: "yard-sell",
      content: "sign-014",
    });
    expect(attribution.referrer).toBeUndefined();
  });
});
