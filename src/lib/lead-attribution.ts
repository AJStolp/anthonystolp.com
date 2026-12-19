// Where a CRM lead came from (T-242): one lead_attribution row for each form
// submission that saves a person, set when it is saved and never changed. A
// person is one row in `leads`, found again by email or phone, so a second
// submission by them adds a second attribution row and leaves the first as it
// was.
//
// Every row is built from what the submission's own funnel_leads row kept in
// `raw`: the payload /api/lead accepted, with the first touch it resolved. So
// a River Report signup confirmed days later gets the signup's attribution,
// never the confirm click's, and the one off backfill reads the same fields.

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { CLICK_ID_PARAMS, siteHost } from "./landing-path";
import { formIdFor } from "./form-ids";
import { SITE_URL } from "./json-ld";

// The columns of a lead_attribution row this code writes. how_heard is left
// null until the "how did you hear" field exists (T-249).
export type AttributionFields = {
  funnel_lead_id: string | null;
  visitor_id: string | null;
  form_id: string | null;
  page_path: string | null;
  entry_cta_id: string | null;
  first_source: string | null;
  first_medium: string | null;
  first_campaign: string | null;
  first_content: string | null;
  first_referrer_host: string | null;
  first_landing_path: string | null;
  last_source: string | null;
  last_medium: string | null;
  last_campaign: string | null;
  last_content: string | null;
  click_id_type: string | null;
};

export const ATTRIBUTION_COLUMNS: (keyof AttributionFields)[] = [
  "funnel_lead_id",
  "visitor_id",
  "form_id",
  "page_path",
  "entry_cta_id",
  "first_source",
  "first_medium",
  "first_campaign",
  "first_content",
  "first_referrer_host",
  "first_landing_path",
  "last_source",
  "last_medium",
  "last_campaign",
  "last_content",
  "click_id_type",
];

const text = z.string().optional().catch(undefined);
const utm = z
  .object({ source: text, medium: text, campaign: text, content: text })
  .optional()
  .catch(undefined);

// A funnel_leads row's `raw`, read leniently: a row saved before a field
// existed simply has none of it.
const submissionSchema = z.object({
  source: z.string().catch("unknown"),
  placement: text,
  formId: text,
  entryCtaId: text,
  pagePath: text,
  visitorId: text,
  utm,
  click: z.record(z.string(), z.unknown()).optional().catch(undefined),
  referrer: text,
  landingPage: text,
  firstTouch: z
    .object({ referrerHost: text, landingPath: text, utm })
    .nullable()
    .optional()
    .catch(undefined),
});

export type Submission = z.infer<typeof submissionSchema>;

const OWN_HOST = siteHost(SITE_URL);

const or = (value: string | null | undefined): string | null => value || null;

/** Another site's host, or null for none, an unreadable one or this site. */
function outsideHost(address: string | undefined): string | null {
  const host = address ? siteHost(address) : null;
  return host && host !== OWN_HOST ? host : null;
}

/**
 * The attribution row for one submission. The first touch is the one the
 * server resolved; a submission that has none, as one saved before T-240,
 * falls back to its own arrival, which is the earliest touch on record.
 */
export function attributionOf(raw: unknown, funnelLeadId: string | null): AttributionFields {
  const s = submissionSchema.parse(raw && typeof raw === "object" ? raw : {});
  const first = s.firstTouch
    ? {
        utm: s.firstTouch.utm,
        referrerHost: or(s.firstTouch.referrerHost),
        landingPath: or(s.firstTouch.landingPath),
      }
    : { utm: s.utm, referrerHost: outsideHost(s.referrer), landingPath: or(s.landingPage) };
  const clickIdType = CLICK_ID_PARAMS.find((key) => {
    const value = s.click?.[key];
    return typeof value === "string" && value !== "";
  });

  return {
    funnel_lead_id: funnelLeadId,
    visitor_id: or(s.visitorId),
    form_id: or(s.formId) ?? formIdFor(s.source, s.placement),
    page_path: or(s.pagePath),
    entry_cta_id: or(s.entryCtaId),
    first_source: or(first.utm?.source),
    first_medium: or(first.utm?.medium),
    first_campaign: or(first.utm?.campaign),
    first_content: or(first.utm?.content),
    first_referrer_host: first.referrerHost,
    first_landing_path: first.landingPath,
    last_source: or(s.utm?.source),
    last_medium: or(s.utm?.medium),
    last_campaign: or(s.utm?.campaign),
    last_content: or(s.utm?.content),
    click_id_type: clickIdType ?? null,
  };
}

/**
 * The first touch's source as reports read it: the UTM source, else the site
 * that referred them, else null for a direct visit or one not recorded.
 */
export function firstSourceOf(a: Pick<AttributionFields, "first_source" | "first_referrer_host">): string | null {
  return a.first_source ?? a.first_referrer_host ?? null;
}

/**
 * The "Came from" line in the admin and the new lead email: the first touch's
 * source / medium / campaign, the CTA clicked before the form, the form, and
 * the page they first landed on.
 */
export function cameFrom(a: AttributionFields): string {
  const source = a.first_source
    ? [a.first_source, a.first_medium, a.first_campaign].filter(Boolean).join(" / ")
    : a.first_referrer_host
      ? `${a.first_referrer_host} (referrer)`
      : a.first_landing_path
        ? "direct"
        : "first visit not recorded";
  return [
    source,
    a.entry_cta_id && `CTA ${a.entry_cta_id}`,
    a.form_id && `form ${a.form_id}`,
    a.first_landing_path && `landed on ${a.first_landing_path}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** The last touch, when it carried UTM tags or a click id, else null. */
export function lastTouch(a: AttributionFields): string | null {
  const tags = [a.last_source, a.last_medium, a.last_campaign].filter(Boolean).join(" / ");
  const click = a.click_id_type ? `paid click (${a.click_id_type})` : "";
  return [tags, click].filter(Boolean).join(" · ") || null;
}

const sameTouch = (a: Record<string, unknown>, b: AttributionFields): boolean =>
  ATTRIBUTION_COLUMNS.every((column) => (a[column] ?? null) === b[column]);

/**
 * Adds the lead's attribution row for one submission. A row is never updated.
 * When this submission already has a row for this lead with the same
 * attribution, as a partial save followed by the completed one (T-216), that
 * row is the one kept and nothing is added.
 */
export async function saveAttribution(
  db: SupabaseClient,
  leadId: string,
  fields: AttributionFields,
): Promise<void> {
  if (fields.funnel_lead_id) {
    const { data, error } = await db
      .from("lead_attribution")
      .select(ATTRIBUTION_COLUMNS.join(","))
      .eq("lead_id", leadId)
      .eq("funnel_lead_id", fields.funnel_lead_id)
      .order("created_at", { ascending: false })
      .limit(1);
    if (error) throw new Error(`reading the attribution: ${error.message}`);
    const latest = (data as unknown as Record<string, unknown>[] | null)?.[0];
    if (latest && sameTouch(latest, fields)) return;
  }
  const { error } = await db.from("lead_attribution").insert({ lead_id: leadId, ...fields });
  if (error) throw new Error(`saving the attribution: ${error.message}`);
}

/** The attribution a stored submission carries, or null when there is no such row. */
export async function attributionOfFunnelLead(
  db: SupabaseClient,
  funnelLeadId: string,
): Promise<AttributionFields | null> {
  const { data, error } = await db
    .from("funnel_leads")
    .select("id,source,raw")
    .eq("id", funnelLeadId)
    .maybeSingle();
  if (error) throw new Error(`reading the submission: ${error.message}`);
  if (!data) return null;
  const row = data as { source: string; raw: unknown };
  const raw = row.raw && typeof row.raw === "object" ? row.raw : {};
  return attributionOf({ source: row.source, ...raw }, funnelLeadId);
}
