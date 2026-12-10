import { describe, expect, test } from "bun:test";
import { z } from "zod";
import { fillHref, load } from "./load";
import { Runs } from "./schema/shared";
import { getAgentProfile } from "@/lib/agent-profile";
import { smsHref, telHref } from "@/lib/phone";

// T-221: a call or text link in copy is one run, `{ text: "{cell}", href: "tel:{cell}" }`, and
// load() writes its number out the way every call and text link on the site is written.
const profile = getAgentProfile();

describe("fillHref", () => {
  test("a call link to {cell} or {office} is the number's tel: link", () => {
    expect(fillHref("tel:{cell}")).toBe(telHref(profile.mobilePhone));
    expect(fillHref("tel:{office}")).toBe(telHref(profile.phone));
  });

  test("a number written out is kept, with or without its country code", () => {
    expect(fillHref("tel:(262) 885-3310")).toBe("tel:+12628853310");
    expect(fillHref("tel:+12628853310")).toBe("tel:+12628853310");
  });

  test("a text link opens with its body, written plainly or already escaped", () => {
    const opening = "Hi Anthony, my street is ";
    expect(fillHref(`sms:{cell}?body=${opening}`)).toBe(smsHref(profile.mobilePhone, opening));
    expect(fillHref(`sms:{cell}?&body=${encodeURIComponent(opening)}`)).toBe(smsHref(profile.mobilePhone, opening));
    expect(fillHref("sms:{cell}")).toBe(smsHref(profile.mobilePhone));
  });

  test("every other link is left as it is written", () => {
    for (const href of ["/home-value", "https://example.com/{cell}", "mailto:anthony@exsellexperts.com"]) {
      expect(fillHref(href)).toBe(href);
    }
  });
});

test("load() fills a run's words and its call link", () => {
  const runs = load(Runs, ["Call ", { text: "{cell}", href: "tel:{cell}" }, "."], "test");
  expect(runs).toEqual(["Call ", { text: profile.mobilePhone, href: telHref(profile.mobilePhone) }, "."]);
  expect(load(z.strictObject({ href: z.string() }), { href: "/sell" }, "test")).toEqual({ href: "/sell" });
});
