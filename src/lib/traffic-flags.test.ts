import { describe, expect, test } from "bun:test";
import { hasInternalMark, INTERNAL_COOKIE, INTERNAL_COOKIE_MAX_AGE, internalCookieOptions } from "./internal-device";
import { campaignInPath, isBotUserAgent, isTestTraffic, trafficFlags } from "./traffic-flags";

// T-241: what keeps admin, internal, bot and test traffic out of the reports.

const SAFARI_MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
const SAFARI_IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const CHROME_WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const CHROME_ANDROID =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const FIREFOX = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0";
const EDGE =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0";
const FACEBOOK_APP =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/490.0.0.38.109;FBBV/662347498]";

describe("the bot user agents", () => {
  test.each([
    ["HeadlessChrome", "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36"],
    ["Playwright", "Mozilla/5.0 Playwright/1.60"],
    ["Puppeteer", "Mozilla/5.0 Puppeteer"],
    ["Lighthouse", "Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 Chrome-Lighthouse"],
    ["PhantomJS", "Mozilla/5.0 (Unknown; Linux x86_64) AppleWebKit/538.1 (KHTML, like Gecko) PhantomJS/2.1.1 Safari/538.1"],
    ["python-requests", "python-requests/2.32.3"],
    ["curl", "curl/8.7.1"],
    ["wget", "Wget/1.24.5"],
    ["Googlebot", "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"],
    ["bingbot", "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)"],
    ["a crawler", "SomeCrawler/1.0"],
    ["a spider", "Baiduspider/2.0"],
    ["a link preview", "Mozilla/5.0 (compatible; Google Web Preview)"],
  ])("%s is a bot", (_name, userAgent) => {
    expect(isBotUserAgent(userAgent)).toBe(true);
    expect(isBotUserAgent(userAgent.toUpperCase())).toBe(true);
  });

  test.each([
    ["Safari on a Mac", SAFARI_MAC],
    ["Safari on an iPhone", SAFARI_IPHONE],
    ["Chrome on Windows", CHROME_WINDOWS],
    ["Chrome on Android", CHROME_ANDROID],
    ["Firefox", FIREFOX],
    ["Edge", EDGE],
    ["Facebook's in app browser", FACEBOOK_APP],
  ])("%s is not", (_name, userAgent) => {
    expect(isBotUserAgent(userAgent)).toBe(false);
  });

  test("no user agent is not flagged as a bot", () => {
    expect(isBotUserAgent(null)).toBe(false);
    expect(isBotUserAgent(undefined)).toBe(false);
  });
});

describe("the internal mark", () => {
  test("is read from a Cookie header wherever it sits", () => {
    expect(hasInternalMark("as_internal=1")).toBe(true);
    expect(hasInternalMark("anthonystolp_vid=abc; as_internal=1")).toBe(true);
    expect(hasInternalMark("as_internal=1; anthonystolp_vid=abc")).toBe(true);
  });

  test("anything else is not the mark", () => {
    expect(hasInternalMark(null)).toBe(false);
    expect(hasInternalMark("")).toBe(false);
    expect(hasInternalMark("as_internal=0")).toBe(false);
    expect(hasInternalMark("as_internal=")).toBe(false);
    expect(hasInternalMark("as_internal=10")).toBe(false);
    expect(hasInternalMark("not_as_internal=1")).toBe(false);
  });

  test("lasts 400 days, is readable by the page, and is not the admin session", () => {
    expect(INTERNAL_COOKIE).toBe("as_internal");
    expect(INTERNAL_COOKIE_MAX_AGE).toBe(400 * 24 * 60 * 60);
    expect(internalCookieOptions()).toMatchObject({ httpOnly: false, path: "/", sameSite: "lax", maxAge: INTERNAL_COOKIE_MAX_AGE });
  });
});

describe("test traffic", () => {
  test("the Playwright property fixture is a test", () => {
    expect(isTestTraffic("/property/e2e-fixture-active", null)).toBe(true);
    expect(isTestTraffic("/property/e2e-fixture-sold?x=1", null)).toBe(true);
    expect(isTestTraffic("/property/521-alta-loma", null)).toBe(false);
  });

  test("a campaign starting with the word e2e or test is a test, in the properties or the query", () => {
    expect(isTestTraffic("/", "e2e-test-20261207")).toBe(true);
    expect(isTestTraffic("/", "TEST-december")).toBe(true);
    expect(isTestTraffic("/sell?utm_source=x&utm_campaign=test_run", null)).toBe(true);
    expect(campaignInPath("/sell?utm_campaign=e2e")).toBe("e2e");
  });

  test("a real campaign is not, even one that starts with the letters", () => {
    expect(isTestTraffic("/", "testimonials")).toBe(false);
    expect(isTestTraffic("/?utm_campaign=testimonials", null)).toBe(false);
    expect(isTestTraffic("/?utm_campaign=spring-listing", "fall-open-house")).toBe(false);
    expect(isTestTraffic(null, null)).toBe(false);
  });
});

describe("trafficFlags", () => {
  test("a visitor in Safari with no mark is clean", () => {
    expect(
      trafficFlags({ userAgent: SAFARI_IPHONE, cookieHeader: "anthonystolp_vid=abc", path: "/sell", utmCampaign: "spring" }),
    ).toEqual({ is_internal: false, is_bot: false, is_test: false });
  });

  test("each rule sets its own flag", () => {
    expect(
      trafficFlags({
        userAgent: "HeadlessChrome/131",
        cookieHeader: "as_internal=1",
        path: "/property/e2e-fixture-active",
        utmCampaign: null,
      }),
    ).toEqual({ is_internal: true, is_bot: true, is_test: true });
  });
});
