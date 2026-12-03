// What the /api/admin/people routes share (T-194).

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-auth";

const say = (error: string, status: number) => NextResponse.json({ error }, { status });
export const personNotFound = () => say("Lead not found", 404);
export const personId = z.string().uuid();

/** Checks the session, then runs the work. A thrown error is a plain 500. */
export async function adminRoute(
  req: NextRequest,
  work: () => Promise<Response>,
): Promise<Response> {
  const unauth = await requireAdmin(req);
  if (unauth) return unauth;
  try {
    return await work();
  } catch (err) {
    console.error("[admin/people]", err);
    return say("Something went wrong", 500);
  }
}

/** The same, for a route that takes a JSON body. */
export async function adminBodyRoute<S extends z.ZodType>(
  req: NextRequest,
  schema: S,
  work: (body: z.infer<S>) => Promise<Response>,
): Promise<Response> {
  return adminRoute(req, async () => {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return say("Invalid JSON", 400);
    }
    const parsed = schema.safeParse(body);
    if (!parsed.success) return say(parsed.error.issues[0]?.message ?? "Invalid data", 400);
    return work(parsed.data);
  });
}
