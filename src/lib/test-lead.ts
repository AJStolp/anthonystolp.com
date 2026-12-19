// Whether a submission to /api/lead is a test (T-217). Decided here, on the
// server, from what a real visitor never sends, and never from a flag the
// browser sets. A test submission is still saved and still alerts Anthony, so
// a check of the live forms proves the whole path, but its row and its person
// carry is_test, and it gets no AI draft.
//
// A submission is a test when any of these holds:
//
// 1. Its email is at resend.dev. Those are Resend's test inboxes
//    (delivered@, bounced@, and any +label on them); no person has one, and
//    every address the Playwright suite types is one (tests/e2e/test-email.ts).
// 2. Its email is the agent's own address with a + tag that starts with the
//    word e2e or test, as anthony+e2e-contact@exsellexperts.com. That is how
//    a check of the live site submits from Anthony's address (T-218).
// 3. Its utm_campaign starts with the word e2e or test (TEST_PREFIX), as the
//    2026-12-07 contact form check's e2e-test-20261207 did. The tracking flag
//    reads the same prefix (T-241), so a row and its events agree.
//
// Case never matters. A plain address of Anthony's, with no tag, is real: he
// may fill a form in for a client.

import { getAgentProfile } from "@/lib/agent-profile";

/**
 * The word a + tag or a utm_campaign starts with to mark a test: e2e or test,
 * not followed by another letter, so "test-december" and "e2e2" are tests and
 * a "testimonials" campaign is not.
 */
export const TEST_PREFIX = /^(e2e|test)(?![a-z])/i;

const RESEND_TEST_DOMAIN = "resend.dev";

export type Submission = {
  email?: string | null;
  utmCampaign?: string | null;
  agentId?: string | null;
};

function parts(email: string): { local: string; tag: string | null; domain: string } | null {
  const at = email.lastIndexOf("@");
  if (at <= 0) return null;
  const local = email.slice(0, at);
  const plus = local.indexOf("+");
  return {
    local: plus === -1 ? local : local.slice(0, plus),
    tag: plus === -1 ? null : local.slice(plus + 1),
    domain: email.slice(at + 1),
  };
}

export function isTestEmail(email: string | null | undefined, agentId?: string | null): boolean {
  const address = parts((email ?? "").trim().toLowerCase());
  if (!address) return false;
  if (address.domain === RESEND_TEST_DOMAIN) return true;
  if (address.tag === null || !TEST_PREFIX.test(address.tag)) return false;
  const own = parts(getAgentProfile(agentId).replyToEmail.toLowerCase());
  return own !== null && address.local === own.local && address.domain === own.domain;
}

export function isTestCampaign(campaign: string | null | undefined): boolean {
  return TEST_PREFIX.test((campaign ?? "").trim());
}

export function isTestSubmission({ email, utmCampaign, agentId }: Submission): boolean {
  return isTestEmail(email, agentId) || isTestCampaign(utmCampaign);
}
