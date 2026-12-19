import { describe, expect, test } from "bun:test";
import { RUN_STAMP, testEmail } from "../../tests/e2e/test-email";
import { isTestCampaign, isTestEmail, isTestSubmission } from "./test-lead";

// T-217: the one rule for a test submission, read on the server.
describe("a test submission", () => {
  test.each([
    "delivered@resend.dev",
    "delivered+pw-1-contact@resend.dev",
    "Bounced@Resend.dev",
    testEmail("contact"),
  ])("%p is a Resend test inbox", (email) => {
    expect(isTestEmail(email)).toBe(true);
  });

  test.each([
    "anthony+e2e@exsellexperts.com",
    "anthony+e2e-contact-20261218@exsellexperts.com",
    "Anthony+TEST-home-value@ExSellExperts.com",
  ])("%p is Anthony's address with a test tag", (email) => {
    expect(isTestEmail(email)).toBe(true);
  });

  test.each([
    // Anthony's own address, with no tag, may be a form he fills for a client.
    "anthony@exsellexperts.com",
    "anthony+clients@exsellexperts.com",
    "anthony+testimonials@exsellexperts.com",
    // A tag on anyone else's address is theirs.
    "jane+test@gmail.com",
    "e2e@example.com",
    "anthony+e2e@gmail.com",
    "sam@resend.dev.example.com",
    "",
    "not an email",
  ])("%p is a real one", (email) => {
    expect(isTestEmail(email)).toBe(false);
  });

  test("a utm_campaign starting with the word e2e or test, in any case", () => {
    for (const c of ["e2e-test-20261207", "E2E", "test", "Test-December", "test_2", "e2e2"]) {
      expect(isTestCampaign(c)).toBe(true);
    }
    for (const c of ["", null, undefined, "spring-sellers", "latest", "contest", "my-e2e", "testimonials", "testing"]) {
      expect(isTestCampaign(c)).toBe(false);
    }
  });

  test("is a test when the email or the campaign says so", () => {
    expect(isTestSubmission({ email: "sam@example.com", utmCampaign: "e2e-test-20261207" })).toBe(true);
    expect(isTestSubmission({ email: `delivered+${RUN_STAMP}-x@resend.dev` })).toBe(true);
    expect(isTestSubmission({ email: "sam@example.com", utmCampaign: "spring" })).toBe(false);
    expect(isTestSubmission({})).toBe(false);
  });
});
