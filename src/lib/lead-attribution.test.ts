import { beforeEach, describe, expect, test } from "bun:test";
import { fakeSupabase, type FakeSupabase } from "@/test/fake-supabase";
import { FORM_IDS, formIdFor, isRegisteredFormId } from "./form-ids";
import {
  attributionOf,
  attributionOfFunnelLead,
  cameFrom,
  lastTouch,
  saveAttribution,
  type AttributionFields,
} from "./lead-attribution";

const AT = "2026-12-19T12:00:00.000Z";

describe("form ids", () => {
  test("every lead form is named from its source", () => {
    expect(formIdFor("contact-form", undefined)).toBe("contact_home");
    expect(formIdFor("northwoods", undefined)).toBe("contact_northwoods");
    expect(formIdFor("home-value", undefined)).toBe("home_value");
    expect(formIdFor("open-house", undefined)).toBe("open_house_signin");
    expect(formIdFor("search-redirect", undefined)).toBeNull();
  });

  test("a River Report signup is named by its placement, and a lead form's box by that form", () => {
    expect(formIdFor("market-report-subscribe", "footer")).toBe("newsletter_footer");
    expect(formIdFor("market-report-subscribe", "home-value")).toBe("newsletter_home_value_checkbox");
    expect(formIdFor("market-report-subscribe", "somewhere")).toBe("unknown");
    expect(formIdFor("market-report-subscribe", undefined)).toBe("unknown");
  });

  test("every id the server can name is registered", () => {
    for (const id of ["contact_home", "newsletter_home", "newsletter_contact_northwoods_checkbox", "niche_address"]) {
      expect(isRegisteredFormId(id)).toBe(true);
    }
    expect(isRegisteredFormId("unknown")).toBe(false);
    expect([...FORM_IDS].every((id) => /^[a-z0-9_]+$/.test(id))).toBe(true);
  });
});

describe("a submission's attribution", () => {
  test("a tagged test submission keeps every field, first and last touch", () => {
    const a = attributionOf(
      {
        source: "contact-form",
        visitorId: "v1",
        pagePath: "/",
        entryCtaId: "about.note",
        utm: { source: "test-src", medium: "test", campaign: "e2e-attrib", content: "card" },
        click: { gclid: "abc", clickAt: AT },
        firstTouch: {
          landingPath: "/?utm_source=test-src",
          referrerHost: "facebook.com",
          utm: { source: "test-src", medium: "test", campaign: "e2e-attrib" },
          at: AT,
          from: "cookie",
        },
      },
      "f1",
    );
    expect(a).toEqual({
      funnel_lead_id: "f1",
      visitor_id: "v1",
      form_id: "contact_home",
      page_path: "/",
      entry_cta_id: "about.note",
      first_source: "test-src",
      first_medium: "test",
      first_campaign: "e2e-attrib",
      first_content: null,
      first_referrer_host: "facebook.com",
      first_landing_path: "/?utm_source=test-src",
      last_source: "test-src",
      last_medium: "test",
      last_campaign: "e2e-attrib",
      last_content: "card",
      click_id_type: "gclid",
    });
    expect(cameFrom(a)).toBe(
      "test-src / test / e2e-attrib · CTA about.note · form contact_home · landed on /?utm_source=test-src",
    );
    expect(lastTouch(a)).toBe("test-src / test / e2e-attrib · paid click (gclid)");
  });

  test("an organic Google visit with no tags keeps the referrer and the landing page", () => {
    const a = attributionOf(
      { source: "home-value", firstTouch: { referrerHost: "google.com", landingPath: "/sell", at: AT } },
      "f2",
    );
    expect(a).toMatchObject({ first_source: null, first_referrer_host: "google.com", first_landing_path: "/sell" });
    expect(cameFrom(a)).toBe("google.com (referrer) · form home_value · landed on /sell");
    expect(lastTouch(a)).toBeNull();
  });

  test("a click on hero.value before the home value form", () => {
    const a = attributionOf({ source: "home-value", entryCtaId: "hero.value", formId: "home_value" }, "f3");
    expect(a).toMatchObject({ entry_cta_id: "hero.value", form_id: "home_value" });
  });

  test("a row saved before T-240 uses its own arrival as the first touch, never this site as a referrer", () => {
    const old = attributionOf(
      { source: "contact-form", utm: { source: "gbp" }, referrer: "https://www.bing.com/search", landingPage: "/" },
      "f4",
    );
    expect(old).toMatchObject({ first_source: "gbp", first_referrer_host: "bing.com", first_landing_path: "/" });
    const ours = attributionOf({ source: "contact-form", referrer: "https://www.anthonystolp.com/buy" }, "f5");
    expect(ours.first_referrer_host).toBeNull();
    expect(cameFrom(attributionOf({ source: "contact-form" }, null))).toBe("first visit not recorded · form contact_home");
  });

  test("a stored raw that is not an object, or holds the wrong types, still reads", () => {
    expect(attributionOf(null, null).form_id).toBeNull();
    const odd = attributionOf({ source: "home-value", utm: "facebook", firstTouch: 7, entryCtaId: 3 }, null);
    expect(odd).toMatchObject({ form_id: "home_value", first_source: null, entry_cta_id: null });
  });
});

describe("saving it", () => {
  let db: FakeSupabase;
  const fields = (more: Partial<AttributionFields> = {}): AttributionFields => ({
    ...attributionOf({ source: "home-value", utm: { source: "gbp" } }, "f1"),
    ...more,
  });
  beforeEach(() => {
    db = fakeSupabase({ lead_attribution: [] });
  });

  test("a row is added for each submission, and none is ever changed", async () => {
    await saveAttribution(db.client, "p1", fields());
    await saveAttribution(db.client, "p1", fields({ funnel_lead_id: "f2", first_source: "facebook" }));
    expect(db.tables.lead_attribution).toMatchObject([
      { lead_id: "p1", funnel_lead_id: "f1", first_source: "gbp" },
      { lead_id: "p1", funnel_lead_id: "f2", first_source: "facebook" },
    ]);
  });

  test("the completed save of a partial lead reuses its row unless the attribution changed", async () => {
    await saveAttribution(db.client, "p1", fields());
    await saveAttribution(db.client, "p1", fields());
    expect(db.tables.lead_attribution).toHaveLength(1);
    await saveAttribution(db.client, "p1", fields({ entry_cta_id: "hero.value" }));
    expect(db.tables.lead_attribution).toHaveLength(2);
    expect(db.tables.lead_attribution![0]!.entry_cta_id).toBeNull();
  });

  test("is read from the submission's own row", async () => {
    db = fakeSupabase({
      funnel_leads: [{ id: "f9", source: "listing-alert", raw: { visitorId: "v9", utm: { source: "river-report" } } }],
    });
    expect(await attributionOfFunnelLead(db.client, "f9")).toMatchObject({
      funnel_lead_id: "f9",
      visitor_id: "v9",
      form_id: "listing_alert",
      first_source: "river-report",
    });
    expect(await attributionOfFunnelLead(db.client, "gone")).toBeNull();
  });
});
