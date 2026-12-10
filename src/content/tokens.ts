import { getAgentProfile } from "@/lib/agent-profile";

const profile = getAgentProfile();

/**
 * What a {name} in copy becomes (T-207). The copy names the value and the agent profile holds it,
 * so a phone number or licence number is typed once, in `src/lib/agent-profile.ts`, and never goes
 * stale in a sentence.
 */
export const TOKENS: Record<string, string> = {
  name: profile.name,
  cell: profile.mobilePhone,
  office: profile.phone,
  brokerage: profile.brokerage,
  license: profile.licenseNumber,
};

/** `text` with every token filled. The schema has already refused an unknown one. */
export function fillTokens(text: string): string {
  return text.replace(/\{([^}]*)\}/g, (whole, name: string) => TOKENS[name] ?? whole);
}
