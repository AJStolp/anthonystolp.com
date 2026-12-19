import { randomBytes } from "node:crypto";
import { isSafeTargetPath } from "./short-links";
import { getSupabase } from "./supabase-server";

// URL-safe alphabet with visually ambiguous characters removed (0/O, 1/I/l).
const SLUG_ALPHABET =
  "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const SITE_URL = process.env.SITE_URL ?? "https://anthonystolp.com";
const MAX_INSERT_RETRIES = 5;

/** The printed address of a token, on the site's public origin. */
export function shortUrl(token: string): string {
  return `${SITE_URL.replace(/\/$/, "")}/n/${token}`;
}

function generateSlug(length = 10): string {
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += SLUG_ALPHABET[bytes[i]! % SLUG_ALPHABET.length];
  }
  return out;
}

export type LinkTokenKind =
  | "farm"
  | "ad"
  | "card"
  | "open-house"
  | "print"
  | "other";

export type LinkTokenContext = {
  kind: LinkTokenKind;
  farm_target_id?: string;
  niche_slug?: string;
} & Record<string, unknown>;

export type CreateTokenInput = {
  targetUrl: string;
  context?: LinkTokenContext;
  agentId?: string | null;
  expiresAt?: Date | null;
};

export type LinkTokenRow = {
  token: string;
  target_url: string;
  context: LinkTokenContext | null;
  agent_id: string | null;
  expires_at: string | null;
};

export async function createToken(
  input: CreateTokenInput,
): Promise<{ token: string; fullUrl: string }> {
  // Only a path on this site, never a host, so no token can become an
  // off-site open redirect at /n/[token] (which checks again).
  if (!isSafeTargetPath(input.targetUrl)) {
    throw new Error(
      `createToken: target_url must be a path on this site, got "${input.targetUrl}"`,
    );
  }

  const supabase = getSupabase();
  for (let attempt = 0; attempt < MAX_INSERT_RETRIES; attempt++) {
    const token = generateSlug(10);
    const { error } = await supabase.from("link_tokens").insert({
      token,
      target_url: input.targetUrl,
      context: input.context ?? null,
      agent_id: input.agentId ?? process.env.DEFAULT_AGENT_ID ?? null,
      expires_at: input.expiresAt?.toISOString() ?? null,
    });
    if (!error) return { token, fullUrl: shortUrl(token) };
    if (error.code !== "23505") {
      throw new Error(`createToken failed: ${error.message}`);
    }
  }
  throw new Error("createToken: exhausted slug-collision retries");
}

export async function resolveToken(token: string): Promise<LinkTokenRow | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("link_tokens")
    .select("token, target_url, context, agent_id, expires_at")
    .eq("token", token)
    .maybeSingle();
  if (error || !data) return null;
  if (data.expires_at && new Date(data.expires_at) < new Date()) return null;
  return data as LinkTokenRow;
}

export async function bumpHit(token: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.rpc("bump_link_token_hit", { p_token: token });
  if (error) throw new Error(`bumpHit failed: ${error.message}`);
}

export type LinkTokenSummary = LinkTokenRow & {
  hit_count: number;
  last_hit_at: string | null;
  created_at: string;
  /** Form submissions made while the visitor carried this token's cookie. */
  submissions: number;
  /** Distinct people in the CRM those submissions became. */
  people: number;
};

/**
 * Every token, newest first, with its scans and the leads it produced. A lead
 * is credited to a token when /api/lead found the token's cookie and wrote it
 * into funnel_leads.raw.link_token; crm_lead_id is the person it became.
 */
export async function listTokens(): Promise<LinkTokenSummary[]> {
  const supabase = getSupabase();
  const { data: tokens, error } = await supabase
    .from("link_tokens")
    .select("token, target_url, context, agent_id, expires_at, hit_count, last_hit_at, created_at")
    .order("created_at", { ascending: false });
  if (error) throw new Error(`listTokens failed: ${error.message}`);

  const { data: leads, error: leadsError } = await supabase
    .from("funnel_leads")
    .select("crm_lead_id, token:raw->link_token->>token")
    .not("raw->link_token", "is", null);
  if (leadsError) throw new Error(`listTokens leads failed: ${leadsError.message}`);

  const submissions = new Map<string, number>();
  const people = new Map<string, Set<string>>();
  for (const lead of (leads ?? []) as Array<{ token: string | null; crm_lead_id: string | null }>) {
    if (!lead.token) continue;
    submissions.set(lead.token, (submissions.get(lead.token) ?? 0) + 1);
    if (lead.crm_lead_id) {
      const set = people.get(lead.token) ?? new Set<string>();
      set.add(lead.crm_lead_id);
      people.set(lead.token, set);
    }
  }

  return ((tokens ?? []) as Array<Omit<LinkTokenSummary, "submissions" | "people">>).map((t) => ({
    ...t,
    submissions: submissions.get(t.token) ?? 0,
    people: people.get(t.token)?.size ?? 0,
  }));
}
