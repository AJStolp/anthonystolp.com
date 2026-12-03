// What the /api/crm routes share (T-193). The bots and n8n call them with
// `Authorization: Bearer <CRM_API_KEY>`. With no CRM_API_KEY set, every call
// is refused.

import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";

const digest = (value: string) => createHash("sha256").update(value).digest();

export function hasCrmKey(req: Request): boolean {
  const key = process.env.CRM_API_KEY;
  if (!key) return false;
  const given = /^Bearer (.+)$/.exec(req.headers.get("authorization") ?? "")?.[1] ?? "";
  // Hashed first, so both sides are the same length and the comparison takes
  // the same time whatever was sent.
  return timingSafeEqual(digest(given), digest(key));
}

export const leadIdSchema = z.string().uuid();
export const authorSchema = z.string().trim().min(1).max(60).default("bot");

const say = (error: string, status: number, more: object = {}) =>
  NextResponse.json({ error, ...more }, { status });

export const notFound = () => say("Lead not found", 404);

/**
 * Checks the key and the body, then runs the work. Anything thrown is logged
 * and answered with a plain 500, so no database message leaves the server.
 */
export async function crmRoute<S extends z.ZodType>(
  req: Request,
  schema: S,
  work: (body: z.infer<S>) => Promise<Response>,
): Promise<Response> {
  if (!hasCrmKey(req)) return say("Unauthorized", 401);
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return say("Invalid JSON", 400);
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return say("Invalid data", 400, { issues: parsed.error.issues });
  try {
    return await work(parsed.data);
  } catch (err) {
    console.error("[crm]", err);
    return say("Something went wrong", 500);
  }
}
