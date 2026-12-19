import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { afterAll, beforeEach, describe, expect, test } from "bun:test";

// T-241: which pages and browsers get a tag, and how GA4 is told a device is
// Anthony's. The component itself is a thin shell over these two.
GlobalRegistrator.register({ url: "https://anthonystolp.com/" });
afterAll(() => GlobalRegistrator.unregister());

const { gtagInitScript, pixelsAllowed } = await import("./Pixels");

describe("where a tag may load", () => {
  test("every public page, in a person's browser", () => {
    for (const path of ["/", "/sell", "/property/521-alta-loma", "/administration", "/apiary"]) {
      expect(pixelsAllowed(path, false)).toBe(true);
    }
  });

  test("never on /admin or /api", () => {
    for (const path of ["/admin", "/admin/leads", "/admin/login", "/admin/device", "/api", "/api/track"]) {
      expect(pixelsAllowed(path, false)).toBe(false);
    }
  });

  test("never in a browser driven by automation", () => {
    expect(pixelsAllowed("/", true)).toBe(false);
  });
});

type Win = Window & { dataLayer?: ArrayLike<unknown>[]; gtag?: unknown };

// Runs the snippet as the page would, and returns each gtag('config', ...) call.
function configs(script: string): unknown[][] {
  const w = window as Win;
  delete w.dataLayer;
  delete w.gtag;
  new Function(script).call(window);
  return (w.dataLayer ?? []).map((args) => Array.from(args)).filter((args) => args[0] === "config");
}

describe("the gtag snippet", () => {
  beforeEach(() => {
    document.cookie = "as_internal=; Max-Age=0; Path=/";
  });

  test("an unmarked device configures GA4 with no traffic_type", () => {
    expect(configs(gtagInitScript({ ga4Id: "G-TEST000001" }))).toEqual([["config", "G-TEST000001", {}]]);
  });

  test("a marked device configures GA4 with traffic_type internal, and clearing the mark reverses it", () => {
    document.cookie = "as_internal=1; Path=/";
    expect(configs(gtagInitScript({ ga4Id: "G-TEST000001" }))).toEqual([
      ["config", "G-TEST000001", { traffic_type: "internal" }],
    ]);
    document.cookie = "as_internal=; Max-Age=0; Path=/";
    expect(configs(gtagInitScript({ ga4Id: "G-TEST000001" }))).toEqual([["config", "G-TEST000001", {}]]);
  });

  test("Google Ads is configured as before, and only the tags that are set", () => {
    document.cookie = "as_internal=1; Path=/";
    expect(configs(gtagInitScript({ ga4Id: "G-TEST000001", gadsId: "AW-1234" }))).toEqual([
      ["config", "G-TEST000001", { traffic_type: "internal" }],
      ["config", "AW-1234"],
    ]);
    expect(configs(gtagInitScript({ gadsId: "AW-1234" }))).toEqual([["config", "AW-1234"]]);
  });
});
