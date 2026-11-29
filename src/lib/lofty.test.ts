import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { fakeLofty } from "./fake-lofty";
import { createLoftyLead, LOFTY_SOURCE } from "./lofty";

// T-137: every lead goes in under an anthonystolp.com source, and the two
// tags a Lofty rule can assign on are added to every lead they apply to,
// whatever the form. The request body asserted on is the one the real
// createLoftyLead built and handed to fetch.
const lofty = fakeLofty();
afterAll(() => lofty.restore());
beforeEach(() => {
  lofty.posts.length = 0;
});

const base = {
  firstName: "Sam",
  email: "sam@example.com",
  source: LOFTY_SOURCE.contact,
  tags: ["Contact form"],
};

describe("the source names", () => {
  test("are one per form, all starting anthonystolp.com", () => {
    expect(Object.values(LOFTY_SOURCE).sort()).toEqual([
      "anthonystolp.com Contact",
      "anthonystolp.com Home Value",
      "anthonystolp.com Listing Alert",
      "anthonystolp.com Newsletter",
      "anthonystolp.com Northwoods",
      "anthonystolp.com Open House",
      "anthonystolp.com Saved Home",
      "anthonystolp.com Similar Homes",
    ]);
  });

  test("go to Lofty as the lead's source", async () => {
    await createLoftyLead({ ...base, source: LOFTY_SOURCE.openHouse });
    expect(lofty.posts[0].source).toBe("anthonystolp.com Open House");
  });
});

describe("the No phone tag", () => {
  test("is added when there is no phone, after the form's own tags", async () => {
    for (const phone of [undefined, null, "", "   "]) {
      lofty.posts.length = 0;
      await createLoftyLead({ ...base, phone });
      expect(lofty.posts[0].tags).toEqual(["Contact form", "No phone"]);
      expect(lofty.posts[0].phones).toBeUndefined();
    }
  });

  test("is not added when there is a phone", async () => {
    await createLoftyLead({ ...base, phone: "262-555-0100" });
    expect(lofty.posts[0].tags).toEqual(["Contact form"]);
    expect(lofty.posts[0].phones).toEqual(["262-555-0100"]);
  });

  test("is added to a lead with no tags of its own", async () => {
    await createLoftyLead({ firstName: "Sam", source: LOFTY_SOURCE.newsletter });
    expect(lofty.posts[0].tags).toEqual(["No phone"]);
  });
});

describe("the SMS consent tag", () => {
  test("is added only when smsConsent is true", async () => {
    await createLoftyLead({ ...base, phone: "262-555-0100", smsConsent: true });
    expect(lofty.posts[0].tags).toEqual(["Contact form", "SMS consent"]);
  });

  test("is never added when smsConsent is false or missing", async () => {
    for (const smsConsent of [false, null, undefined]) {
      lofty.posts.length = 0;
      await createLoftyLead({ ...base, phone: "262-555-0100", smsConsent });
      expect(lofty.posts[0].tags).toEqual(["Contact form"]);
    }
  });

  test("sits beside No phone on a lead with both", async () => {
    await createLoftyLead({ ...base, smsConsent: true });
    expect(lofty.posts[0].tags).toEqual(["Contact form", "No phone", "SMS consent"]);
  });
});
