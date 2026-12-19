import { afterEach, describe, expect, test } from "bun:test";
import { HONEYPOT_FIELD, leadErrorType, postLead, readLeadReply } from "./lead-submit";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

// T-217: the one check every form makes before it shows success.
describe("reading /api/lead's answer", () => {
  test("accepted only on an ok status with accepted: true", async () => {
    expect(await readLeadReply(json({ ok: true, leadId: "l1", accepted: true }))).toEqual({
      accepted: true,
      leadId: "l1",
    });
    expect(await readLeadReply(json({ ok: true, leadId: null, accepted: true }))).toEqual({
      accepted: true,
      leadId: null,
    });
  });

  test.each([
    ["the honeypot's silent 200", json({ ok: true }), 200],
    ["a 200 with accepted false", json({ ok: true, accepted: false }), 200],
    ["a 200 with accepted as a string", json({ ok: true, accepted: "true" }), 200],
    ["a 200 that is not JSON", new Response("<html>", { status: 200 }), 200],
    ["a 200 with no body", new Response(null, { status: 200 }), 200],
    ["a 400", json({ error: "Invalid form data" }, 400), 400],
    ["a 429", json({ error: "Too many requests. Please try again in a minute." }, 429), 429],
    ["a 502 that says accepted", json({ accepted: true }, 502), 502],
  ])("%s is not accepted", async (_name, res, status) => {
    expect(await readLeadReply(res)).toEqual({ accepted: false, status });
  });
});

// T-243: a refused submit's lead_form_error says why.
describe("why a submit failed", () => {
  test("a 429 is the rate limit", () => {
    expect(leadErrorType({ accepted: false, status: 429 })).toBe("rate_limit");
  });

  test.each([
    ["a 500", { accepted: false, status: 500 } as const],
    ["a 400", { accepted: false, status: 400 } as const],
    ["the honeypot's silent 200", { accepted: false, status: 200 } as const],
    ["a request that never answered", null],
  ])("%s is the server", (_name, reply) => {
    expect(leadErrorType(reply)).toBe("server");
  });
});

describe("posting a form", () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  test("sends the fields and the honeypot under its own name, as JSON", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return json({ ok: true, accepted: true, leadId: "l1" });
    }) as unknown as typeof fetch;
    expect(await postLead({ source: "contact-form", formId: "contact_home", email: "sam@example.com" }, "")).toEqual({
      accepted: true,
      leadId: "l1",
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("/api/lead");
    expect(calls[0]!.init.method).toBe("POST");
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({
      source: "contact-form",
      formId: "contact_home",
      email: "sam@example.com",
      [HONEYPOT_FIELD]: "",
    });
  });

  test("the trap field is not one autofill knows", () => {
    expect(HONEYPOT_FIELD).toBe("hp_ref_x7");
  });
});
