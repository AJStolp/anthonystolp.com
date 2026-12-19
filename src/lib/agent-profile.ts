// Per-agent profile data. v1 is single-tenant (AJ only) with all values
// hardcoded here. v2 will move this to an `agents` table keyed by agent_id
// so the same code serves multiple agents (Dan's team scale-out).
//
// When multi-tenanting, replace getAgentProfile() with a DB lookup keyed by
// agent_id. Every consumer of this module already passes/derives agent_id
// from the request context, so the swap is local to this file.

export type AgentProfile = {
  agentId: string;
  name: string;                    // "Anthony Stolp"
  shortName: string;               // "Anthony"
  brokerage: string;               // "ExSell Experts | Epique Realty"
  phone: string;                   // "(262) 885-3310"
  mobilePhone: string;             // "(262) 483-7932" — direct cell, shown on the digital business card / vCard
  // The call assistant's line, unset until T-238 switches the site to it. Its
  // taps report number_label ai_line (src/lib/number-labels.ts).
  assistantPhone?: string;
  websiteDomain: string;           // "anthonystolp.com"
  fromEmail: string;               // Resend sender, verified domain
  replyToEmail: string;            // where replies route
  licenseNumber: string;           // "114204-94"
  licenseState: string;            // "WI"
  mailingAddress: string;          // physical postal address for CAN-SPAM footer
  serviceArea: string;             // human-readable area
  targetZips: string[];            // zips covered for market reports
  voiceNotes: string;              // brand voice rules for Claude prompts
  // Default financing partner. Shown on every property page unless that
  // property overrides it with its own lender fields.
  preferredLender: {
    name: string;
    title: string;
    company: string;
    nmls: string;
    email: string;
    phone: string;                 // call/text line
    cellPhone: string;
    applyUrl: string;              // his branded loan application, opens in a new tab
  };
};

const AJ_PROFILE: AgentProfile = {
  agentId: "5e259344-5cf2-4179-a56b-15e2f69fe1fb",
  name: "Anthony Stolp",
  shortName: "Anthony",
  brokerage: "ExSell Experts | Epique Realty",
  phone: "(262) 885-3310",
  mobilePhone: "(262) 483-7932",
  websiteDomain: "anthonystolp.com",
  fromEmail: process.env.LEAD_FROM_EMAIL ?? "hello@anthonystolp.com",
  replyToEmail: process.env.LEAD_TO_EMAIL ?? "anthony@exsellexperts.com",
  licenseNumber: "114204-94",
  licenseState: "WI",
  mailingAddress:
    "ExSell Experts | Epique Realty, W193N10980 Kleinmann Dr, Germantown, WI 53022",
  serviceArea: "Ozaukee County, Wisconsin",
  targetZips: [
    "53012", "53092", "53097", "53024", "53074", "53080",
    // Washington County
    "53090", "53095", "53027", "53022", "53037", "53086",
  ],
  // Per-agent voice rules for any Claude-drafted content
  voiceNotes: `Calm, honest, no marketing fluff. Direct but warm, conversational, first-person. Write like a person, not a brand. "I" not "we". NEVER use em dashes (use periods or commas instead). No exclamation points except where genuinely natural. Sign off "Talk soon, Anthony" on personal correspondence.`,
  preferredLender: {
    name: "Daniel Bellomy",
    title: "National Sales Manager",
    company: "Power Lending",
    nmls: "168320",
    email: "dbellomy@power-lending.com",
    phone: "(832) 925-3260",
    cellPhone: "(949) 616-2271",
    applyUrl:
      "https://canopymortgage.nanolos.com/loan-application/#/config/start?organization=DanielBellomy2227",
  },
};

/**
 * Look up an agent profile by ID. v1 returns AJ for any input (single-tenant).
 * v2 will query an `agents` table.
 */
export function getAgentProfile(_agentId?: string | null): AgentProfile {
  // Single-tenant fallback. Multi-tenant version will look up by ID.
  return AJ_PROFILE;
}

export const DEFAULT_AGENT_ID = AJ_PROFILE.agentId;
