import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { FAKE_RELAY_SECRET, FAKE_RELAY_URL, fakeLofty } from "./fake-lofty";
import { createLoftyLead, LOFTY_SOURCE } from "./lofty";

// T-137: the two tags a Lofty rule can assign on are added to every lead
// they apply to, whatever the form, and T-141 adds the form's anthonystolp.com
// name after them. The request body asserted on is the one the real
// createLoftyLead built and handed to fetch.
const lofty = fakeLofty();
afterAll(() => lofty.restore());
beforeEach(() => {
  lofty.posts.length = 0;
  lofty.headers.length = 0;
  lofty.mode = "ok";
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
});

// T-141: Lofty files a lead under a source only when it knows the name, and
// any other name reads Source: Other. So each form goes in as Open House or
// Website, and its anthonystolp.com name rides along as a tag of its own.
describe("each form in Lofty", () => {
  const FORMS = [
    [LOFTY_SOURCE.contact, "Website"],
    [LOFTY_SOURCE.northwoods, "Website"],
    [LOFTY_SOURCE.homeValue, "Website"],
    [LOFTY_SOURCE.listingAlert, "Website"],
    [LOFTY_SOURCE.savedHome, "Website"],
    [LOFTY_SOURCE.similarHomes, "Website"],
    [LOFTY_SOURCE.openHouse, "Open House"],
    [LOFTY_SOURCE.newsletter, "Website"],
  ] as const;

  test("covers every form name", () => {
    expect(FORMS.map(([form]) => form).sort()).toEqual(Object.values(LOFTY_SOURCE).sort());
  });

  for (const [form, loftySource] of FORMS) {
    test(`${form}: source ${loftySource}, its name as the last tag after today's tags`, async () => {
      await createLoftyLead({ ...base, source: form, smsConsent: true });
      expect(lofty.posts[0].source).toBe(loftySource);
      expect(lofty.posts[0].tags).toEqual(["Contact form", "No phone", "SMS consent", form]);
    });
  }
});

describe("the No phone tag", () => {
  test("is added when there is no phone, after the form's own tags", async () => {
    for (const phone of [undefined, null, "", "   "]) {
      lofty.posts.length = 0;
      await createLoftyLead({ ...base, phone });
      expect(lofty.posts[0].tags).toEqual(["Contact form", "No phone", "anthonystolp.com Contact"]);
      expect(lofty.posts[0].phones).toBeUndefined();
    }
  });

  test("is not added when there is a phone", async () => {
    await createLoftyLead({ ...base, phone: "262-555-0100" });
    expect(lofty.posts[0].tags).toEqual(["Contact form", "anthonystolp.com Contact"]);
    expect(lofty.posts[0].phones).toEqual(["262-555-0100"]);
  });

  test("is added to a lead with no tags of its own", async () => {
    await createLoftyLead({ firstName: "Sam", source: LOFTY_SOURCE.newsletter });
    expect(lofty.posts[0].tags).toEqual(["No phone", "anthonystolp.com Newsletter"]);
  });
});

describe("the SMS consent tag", () => {
  test("is added only when smsConsent is true", async () => {
    await createLoftyLead({ ...base, phone: "262-555-0100", smsConsent: true });
    expect(lofty.posts[0].tags).toEqual(["Contact form", "SMS consent", "anthonystolp.com Contact"]);
  });

  test("is never added when smsConsent is false or missing", async () => {
    for (const smsConsent of [false, null, undefined]) {
      lofty.posts.length = 0;
      await createLoftyLead({ ...base, phone: "262-555-0100", smsConsent });
      expect(lofty.posts[0].tags).toEqual(["Contact form", "anthonystolp.com Contact"]);
    }
  });

  test("sits beside No phone on a lead with both", async () => {
    await createLoftyLead({ ...base, smsConsent: true });
    expect(lofty.posts[0].tags).toEqual([
      "Contact form",
      "No phone",
      "SMS consent",
      "anthonystolp.com Contact",
    ]);
  });
});

// T-139: the lead goes to the n8n relay, never to api.lofty.com, because
// Lofty refuses the key from Vercel's changing IPs.
describe("the n8n relay", () => {
  // Runs fn with console[level] captured, and hands back what it printed.
  async function capture(level: "warn" | "error", fn: () => Promise<unknown>) {
    const real = console[level];
    const lines: string[] = [];
    console[level] = (...args: unknown[]) => void lines.push(args.map(String).join(" "));
    try {
      return { result: await fn(), lines };
    } finally {
      console[level] = real;
    }
  }

  // Runs fn with one relay variable deleted, then puts it back.
  async function without<T>(name: "LOFTY_RELAY_URL" | "LOFTY_RELAY_SECRET", fn: () => Promise<T>) {
    const value = process.env[name];
    delete process.env[name];
    try {
      return await fn();
    } finally {
      process.env[name] = value;
    }
  }

  test("gets the lead as JSON with the shared secret in the header, and its id comes back", async () => {
    const id = await createLoftyLead({
      firstName: "Samantha Josephine Alexandra Quinn",
      lastName: "Tester",
      email: "sam@example.com",
      phone: " 262-555-0100 ",
      source: LOFTY_SOURCE.homeValue,
      tags: ["Seller", "x".repeat(70)],
      note: "Wants a valuation.",
      smsConsent: true,
    });
    expect(id).toBe("L1");
    expect(lofty.posts).toEqual([
      {
        firstName: "Samantha Josephine Alexandra Q",
        lastName: "Tester",
        emails: ["sam@example.com"],
        phones: ["262-555-0100"],
        source: "Website",
        tags: ["Seller", "x".repeat(64), "SMS consent", "anthonystolp.com Home Value"],
        content: "Wants a valuation.",
      },
    ]);
    const headers = lofty.headers[0];
    expect(headers.get("x-lofty-relay-secret")).toBe(FAKE_RELAY_SECRET);
    expect(headers.get("content-type")).toBe("application/json");
    expect(headers.get("authorization")).toBeNull();
    expect(process.env.LOFTY_RELAY_URL).toBe(FAKE_RELAY_URL);
  });

  for (const name of ["LOFTY_RELAY_URL", "LOFTY_RELAY_SECRET"] as const) {
    test(`with ${name} unset: no call, null, and one warning naming it`, async () => {
      const { result, lines } = await without(name, () =>
        capture("warn", () => createLoftyLead(base)),
      );
      expect(result).toBeNull();
      expect(lofty.posts).toHaveLength(0);
      expect(lines).toHaveLength(1);
      expect(lines[0]).toContain(name);
    });
  }

  test("answering non-2xx: null, logged, nothing thrown", async () => {
    lofty.mode = "error";
    const { result, lines } = await capture("error", () => createLoftyLead(base));
    expect(result).toBeNull();
    expect(lofty.posts).toHaveLength(1);
    expect(lines.some((l) => l.includes("500"))).toBe(true);
  });

  test("unreachable: null, logged, nothing thrown", async () => {
    lofty.mode = "reject";
    const { result, lines } = await capture("error", () => createLoftyLead(base));
    expect(result).toBeNull();
    expect(lofty.posts).toHaveLength(1);
    expect(lines.some((l) => l.includes("fetch failed"))).toBe(true);
  });
});
