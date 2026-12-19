// The three flags every tracking_events row carries (T-241), so a report can
// leave out what is not a visitor without losing the row. A rule that changes
// later can flag the kept rows again; nothing here drops an event.
//
// - is_internal: the device carries the as_internal mark (src/lib/internal-device.ts).
// - is_bot: the user agent names an automated client (BOT_USER_AGENT).
// - is_test: the page is the Playwright property fixture, or the visit's
//   utm_campaign starts with the word e2e or test, by T-217's TEST_PREFIX, so
//   a test lead and its events agree.
//
// The view public.tracking_events_clean (supabase/migrations/0021) is the
// rows with all three false. supabase/one-off/2026-12-19_T-241_flag_existing_events.sql
// applies the same rules to the rows written before the flags existed, and
// must match these.

import { hasInternalMark } from "./internal-device";
import { isTestCampaign } from "./test-lead";

/**
 * Automated clients, by a token in the user agent, case ignored: headless
 * browsers and their drivers, audit tools, command line HTTP clients, and the
 * words crawlers and link previews name themselves with (Googlebot, bingbot,
 * AhrefsBot, Slackbot, Google Web Preview). A real Chrome, Safari, Firefox or
 * Edge carries none of them.
 */
export const BOT_USER_AGENT =
  /headlesschrome|playwright|puppeteer|lighthouse|phantomjs|python-requests|curl|wget|bot|crawler|spider|preview/i;

export function isBotUserAgent(userAgent: string | null | undefined): boolean {
  return BOT_USER_AGENT.test(userAgent ?? "");
}

/** The property page Playwright's suite runs on, and any like it. */
const TEST_PATH = /^\/property\/e2e-fixture/;

/**
 * The utm_campaign a path's query string carries. A page_view sends its path
 * with the query string and no properties, so this is where its campaign is.
 */
export function campaignInPath(path: string | null | undefined): string | null {
  if (!path) return null;
  const query = path.indexOf("?");
  if (query === -1) return null;
  return new URLSearchParams(path.slice(query + 1)).get("utm_campaign");
}

export function isTestTraffic(path: string | null | undefined, utmCampaign: string | null | undefined): boolean {
  if (path && TEST_PATH.test(path)) return true;
  return isTestCampaign(utmCampaign) || isTestCampaign(campaignInPath(path));
}

export type TrafficFlags = { is_internal: boolean; is_bot: boolean; is_test: boolean };

export function trafficFlags({
  userAgent,
  cookieHeader,
  path,
  utmCampaign,
}: {
  userAgent: string | null | undefined;
  cookieHeader: string | null | undefined;
  path: string | null | undefined;
  utmCampaign: string | null | undefined;
}): TrafficFlags {
  return {
    is_internal: hasInternalMark(cookieHeader),
    is_bot: isBotUserAgent(userAgent),
    is_test: isTestTraffic(path, utmCampaign),
  };
}
