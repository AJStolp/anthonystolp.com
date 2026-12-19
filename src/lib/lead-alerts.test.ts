import { describe, expect, test } from "bun:test";
import { fakeSupabase } from "@/test/fake-supabase";
import {
  alertKey,
  alertMail,
  describeError,
  raiseLeadAlert,
  type AlertMail,
  type LeadAlert,
} from "./lead-alerts";

const ALERT: LeadAlert = {
  failure: "save",
  source: "home-value",
  sourceLabel: "Home value request",
  error: { code: "23505", message: "duplicate key value" },
  isTest: false,
  visitorId: "visitor-1",
  name: "Sam Tester",
  email: "sam@example.com",
};

function deps(opts: { allow?: (key: string) => Promise<boolean>; sendFails?: boolean; dbDown?: boolean } = {}) {
  const db = fakeSupabase({}, opts.dbDown ? { failTables: ["tracking_events"] } : {});
  const mails: AlertMail[] = [];
  const counts: Record<string, number> = {};
  return {
    db,
    mails,
    deps: {
      getDb: () => db.client,
      send: async (mail: AlertMail) => {
        if (opts.sendFails) throw new Error("Resend is down");
        mails.push(mail);
      },
      allow:
        opts.allow ??
        (async (key: string) => (counts[key] = (counts[key] ?? 0) + 1) === 1),
      now: () => new Date("2026-12-18T15:00:00Z"),
    },
  };
}

const quietly = async (run: () => Promise<void>) => {
  const error = console.error;
  console.error = () => {};
  try {
    await run();
  } finally {
    console.error = error;
  }
};

describe("raiseLeadAlert", () => {
  test("emails Anthony once and records the failure", () =>
    quietly(async () => {
      const { db, mails, deps: d } = deps();
      await raiseLeadAlert(ALERT, d);
      expect(mails).toHaveLength(1);
      expect(mails[0]!.subject).toBe("[ALERT] Lead not saved: Home value request");
      expect(db.tables.tracking_events).toMatchObject([
        {
          event: "lead_alert",
          visitor_id: "visitor-1",
          lead_id: null,
          properties: { failure: "save", source: "home-value", error: "23505: duplicate key value", emailed: true },
        },
      ]);
    }));

  test("inside the window: a row for each, one email", () =>
    quietly(async () => {
      const { db, mails, deps: d } = deps();
      for (let i = 0; i < 4; i++) await raiseLeadAlert(ALERT, d);
      expect(mails).toHaveLength(1);
      expect(db.tables.tracking_events!.map((r) => (r.properties as { emailed: boolean }).emailed)).toEqual([
        true,
        false,
        false,
        false,
      ]);
    }));

  test("a window that cannot be read alerts rather than stays silent", () =>
    quietly(async () => {
      const { mails, deps: d } = deps({
        allow: async () => {
          throw new Error("no counter");
        },
      });
      await raiseLeadAlert(ALERT, d);
      expect(mails).toHaveLength(1);
    }));

  test("Resend down: the row still says what happened", () =>
    quietly(async () => {
      const { db, mails, deps: d } = deps({ sendFails: true });
      await raiseLeadAlert(ALERT, d);
      expect(mails).toHaveLength(0);
      expect(db.tables.tracking_events).toMatchObject([{ properties: { emailed: false } }]);
    }));

  test("Supabase down: the email still goes, and nothing throws", () =>
    quietly(async () => {
      const { mails, deps: d } = deps({ dbDown: true });
      await raiseLeadAlert(ALERT, d);
      expect(mails).toHaveLength(1);
    }));

  test("a visitor with no id is filed as unknown", () =>
    quietly(async () => {
      const { db, deps: d } = deps();
      await raiseLeadAlert({ ...ALERT, visitorId: undefined }, d);
      expect(db.tables.tracking_events![0]!.visitor_id).toBe("unknown");
    }));
});

describe("the alert email", () => {
  test("names the failure, the form, the error and who sent it", () => {
    const mail = alertMail({ ...ALERT, failure: "email", leadId: "lead-1", phone: "262-555-0100" }, new Date("2026-12-18T15:00:00Z"));
    expect(mail.subject).toBe("[ALERT] Lead email failed: Home value request");
    for (const part of ["2026-12-18T15:00:00.000Z", "23505: duplicate key value", "lead-1", "Sam Tester", "sam@example.com", "262-555-0100", "15 minutes"]) {
      expect(mail.text).toContain(part);
    }
  });

  test("a test submission says so in the subject", () => {
    expect(alertMail({ ...ALERT, isTest: true }, new Date()).subject).toBe(
      "[ALERT] Lead not saved: Home value request (test submission)",
    );
  });
});

describe("alertKey", () => {
  test("one count per source, and tests apart", () => {
    expect(alertKey({ source: "home-value", isTest: false })).toBe("lead_alert:home-value");
    expect(alertKey({ source: "home-value", isTest: true })).toBe("lead_alert:test:home-value");
  });
});

describe("describeError", () => {
  test("an Error, a Supabase error, a Resend error and anything else", () => {
    expect(describeError(new TypeError("fetch failed"))).toBe("TypeError: fetch failed");
    expect(describeError({ code: "PGRST301", message: "JWT expired" })).toBe("PGRST301: JWT expired");
    expect(describeError({ name: "validation_error", statusCode: 422, message: "bad from" })).toBe(
      "validation_error 422: bad from",
    );
    expect(describeError("plain")).toBe("plain");
  });

  test("one line, at most 300 characters", () => {
    const text = describeError(new Error(`line one\nline two ${"x".repeat(400)}`));
    expect(text).not.toContain("\n");
    expect(text.length).toBe(300);
  });
});
