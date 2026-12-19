import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { afterAll, beforeEach, describe, expect, test } from "bun:test";

// A page on the site, so track() has a window, a cookie jar and storage.
GlobalRegistrator.register({ url: "https://anthonystolp.com/" });
afterAll(() => GlobalRegistrator.unregister());

const { firePixels } = await import("./track");
const { rememberCta } = await import("./attribution");
const {
  firstInvalidField,
  formContext,
  leadFormError,
  leadFormInvalid,
  leadFormStart,
  leadFormStep,
  leadFormSubmit,
  onLeadFormStart,
} = await import("./lead-form-events");
const { FORM_IDS, formIdFor, isRegisteredFormId, newsletterCheckboxId, newsletterFormId, sourceFormId } =
  await import("./form-ids");
import type { FormId } from "./form-ids";

type Sent = { event: string; properties: Record<string, unknown> };
let gtag: unknown[][];
let fbq: unknown[][];
let beacons: Sent[];

beforeEach(() => {
  gtag = [];
  fbq = [];
  beacons = [];
  window.gtag = (...args: unknown[]) => void gtag.push(args);
  window.fbq = (...args: unknown[]) => void fbq.push(args);
  Object.defineProperty(window.navigator, "sendBeacon", {
    configurable: true,
    value: (_url: string, body: Blob) => {
      void body.text().then((t) => beacons.push(JSON.parse(t)));
      return true;
    },
  });
  window.sessionStorage.clear();
  window.history.replaceState(null, "", "/");
});

const flush = () => new Promise((r) => setTimeout(r, 0));

// T-243: the four form events, each with the standard context.
describe("the form events", () => {
  test("lead_form_start names the form, where it sits and whether it opened filled in", async () => {
    leadFormStart("contact_home", "home", false);
    await flush();
    expect(beacons).toHaveLength(1);
    expect(beacons[0]!.event).toBe("lead_form_start");
    expect(beacons[0]!.properties).toMatchObject({
      form_id: "contact_home",
      placement: "home",
      has_prefill: false,
      page_path: "/",
      page_group: "home",
    });
  });

  test("lead_form_start goes once per form on a page view, on focus or input", async () => {
    const onStart = onLeadFormStart("listing_alert", "town_page", () => true);
    const first = document.createElement("form");
    const second = document.createElement("form");
    onStart({ currentTarget: first });
    onStart({ currentTarget: first });
    onStart({ currentTarget: second });
    window.history.replaceState(null, "", "/buy");
    onStart({ currentTarget: first });
    await flush();
    expect(beacons.map((b) => [b.properties.page_path, b.properties.has_prefill])).toEqual([
      ["/", true],
      ["/", true],
      ["/buy", true],
    ]);
  });

  test("lead_form_step names the step and its place in the form", async () => {
    leadFormStep("home_value", "contact", 1);
    await flush();
    expect(beacons[0]!.properties).toMatchObject({ form_id: "home_value", step_name: "contact", step_index: 1 });
  });

  test("lead_form_submit names the step only when the form has steps", async () => {
    leadFormSubmit("home_value", "home_value", "contact");
    leadFormSubmit("listing_alert", "buy");
    await flush();
    expect(beacons.map((b) => b.properties.step_name)).toEqual(["contact", undefined]);
    expect(beacons[1]!.properties).toMatchObject({ form_id: "listing_alert", placement: "buy" });
  });

  test("lead_form_error names the field, never its value", async () => {
    leadFormInvalid("contact_home", {
      email: { type: "invalid_string", message: "Valid email required", ref: { value: "sam@" } },
      termsConsent: { type: "custom", message: "You must agree to continue" },
    });
    leadFormError("save_home", "server");
    leadFormError("save_home", "rate_limit");
    await flush();
    expect(beacons.map((b) => b.properties)).toEqual([
      expect.objectContaining({ form_id: "contact_home", error_type: "validation", field: "email" }),
      expect.objectContaining({ form_id: "save_home", error_type: "server" }),
      expect.objectContaining({ form_id: "save_home", error_type: "rate_limit" }),
    ]);
    const sent = JSON.stringify(beacons);
    expect(sent).not.toContain("sam@");
    expect(sent).not.toContain("Valid email required");
    expect(beacons[1]!.properties).not.toHaveProperty("field");
  });

  test("the first refused field is the first the form draws", () => {
    expect(firstInvalidField({ name: { message: "Required" }, email: { message: "x" } })).toBe("name");
    // The schema lists email before the address; the page draws the address first.
    const form = document.createElement("form");
    form.innerHTML = '<input name="homeAddress"><input name="email">';
    const [homeAddress, email] = Array.from(form.querySelectorAll("input"));
    expect(firstInvalidField({ email: { message: "x", ref: email }, homeAddress: { message: "x", ref: homeAddress } })).toBe(
      "homeAddress",
    );
    expect(firstInvalidField({ name: undefined, homeAddress: { message: "x" } })).toBe("homeAddress");
    expect(firstInvalidField({})).toBeUndefined();
  });
});

describe("what a success event carries", () => {
  test("the form, where it sits, and the last call to action", () => {
    expect(formContext("contact_northwoods", "northwoods")).toEqual({
      form_id: "contact_northwoods",
      placement: "northwoods",
    });
    rememberCta("hero.value");
    expect(formContext("home_value", "home_value")).toEqual({
      form_id: "home_value",
      placement: "home_value",
      cta_id: "hero.value",
    });
  });

  test("the home page and Northwoods contact forms are told apart", () => {
    expect(sourceFormId("contact-form")).toBe("contact_home");
    expect(sourceFormId("northwoods")).toBe("contact_northwoods");
  });
});

// GA4 gets the form begun, a failed submit and the success events, each with
// only the allow-listed params. The step and the submit stay ours.
describe("the GA4 mirror", () => {
  test("lead_form_start goes to GA4 without has_prefill, and never to Meta", () => {
    firePixels("lead_form_start", {
      form_id: "contact_home",
      placement: "home",
      has_prefill: true,
      page_group: "home",
      page_path: "/",
    });
    expect(gtag).toEqual([["event", "lead_form_start", { form_id: "contact_home", placement: "home", page_group: "home" }]]);
    expect(fbq).toEqual([]);
  });

  test("lead_form_error goes to GA4 with form_id and error_type, never field", () => {
    firePixels("lead_form_error", { form_id: "contact_home", error_type: "validation", field: "email" });
    expect(gtag).toEqual([["event", "lead_form_error", { form_id: "contact_home", error_type: "validation" }]]);
    expect(fbq).toEqual([]);
  });

  test.each(["lead_form_step", "lead_form_submit"] as const)("%s goes to no pixel", (name) => {
    firePixels(name, { form_id: "home_value", step_name: "contact", step_index: 1, placement: "home_value" });
    expect(gtag).toEqual([]);
    expect(fbq).toEqual([]);
  });

  test("a success event sends GA4 its form_id, placement and cta_id", () => {
    firePixels("contact_form_lead", {
      form_id: "contact_northwoods",
      placement: "northwoods",
      cta_id: "northwoods.contact",
      intent: "buy",
      page_path: "/northwoods",
    });
    expect(gtag[0]).toEqual([
      "event",
      "contact_form_lead",
      { form_id: "contact_northwoods", placement: "northwoods", cta_id: "northwoods.contact", intent: "buy" },
    ]);
  });
});

describe("the form id registry", () => {
  test("holds the nine forms the ticket names, every signup placement and every River Report box", () => {
    for (const id of [
      "contact_home",
      "contact_northwoods",
      "home_value",
      "listing_alert",
      "save_home",
      "similar_homes",
      "open_house_signin",
      "newsletter_footer",
      "niche_address",
    ]) {
      expect(isRegisteredFormId(id)).toBe(true);
    }
    expect(newsletterFormId("blog_post")).toBe("newsletter_blog_post");
    expect(newsletterCheckboxId("listing_alert")).toBe("newsletter_listing_alert_checkbox");
    expect(isRegisteredFormId("newsletter_contact_home_checkbox")).toBe(true);
    expect(isRegisteredFormId("unknown")).toBe(false);
    expect(isRegisteredFormId("contact_form")).toBe(false);
    expect([...FORM_IDS].every((id) => /^[a-z0-9_]+$/.test(id))).toBe(true);
  });

  test("a submission's form is read from its source, and a signup's from its placement", () => {
    expect(formIdFor("open-house", undefined)).toBe("open_house_signin");
    expect(formIdFor("market-report-subscribe", "footer")).toBe("newsletter_footer");
    expect(formIdFor("market-report-subscribe", "home-value")).toBe("newsletter_home_value_checkbox");
    expect(formIdFor("market-report-subscribe", "somewhere")).toBe("unknown");
    expect(formIdFor("search-redirect", undefined)).toBeNull();
  });

  test("an unknown form id fails type-check", () => {
    // @ts-expect-error: "contact_form" is not a registered form id. If it ever
    // type-checks, tsc reports this directive as unused and the gate fails.
    const id: FormId = "contact_form";
    expect(isRegisteredFormId(id)).toBe(false);
  });
});
