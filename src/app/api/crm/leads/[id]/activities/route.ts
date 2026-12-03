import { NextResponse } from "next/server";
import { z } from "zod";
import { authorSchema, crmRoute, leadIdSchema, notFound } from "@/lib/crm-api";
import { ACTIVITY_TYPES, OUTCOMES } from "@/lib/lead-fields";
import { leadExists, logActivity } from "@/lib/leads";
import { getSupabase } from "@/lib/supabase-server";

const schema = z
  .object({
    type: z.enum(ACTIVITY_TYPES),
    outcome: z.enum(OUTCOMES).optional(),
    direction: z.enum(["in", "out"]).optional(),
    body: z.string().trim().max(10_000).optional(),
    happenedAt: z.string().datetime({ offset: true }).optional(),
    author: authorSchema,
  })
  .strict();

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  return crmRoute(req, schema, async ({ author, ...activity }) => {
    const { id } = await params;
    const db = getSupabase();
    if (!leadIdSchema.safeParse(id).success || !(await leadExists(db, id))) return notFound();
    return NextResponse.json({ id: await logActivity(db, id, activity, author) }, { status: 201 });
  });
}
