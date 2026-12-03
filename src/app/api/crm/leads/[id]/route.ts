import { NextResponse } from "next/server";
import { z } from "zod";
import { crmRoute, leadIdSchema, notFound } from "@/lib/crm-api";
import { OPT_OUTS, STAGES } from "@/lib/lead-fields";
import { leadExists, updateLead } from "@/lib/leads";
import { getSupabase } from "@/lib/supabase-server";

// An opt out can be turned on here and never off, so `optOuts` is a list of
// the ones to turn on.

const schema = z
  .object({
    stage: z.enum(STAGES).optional(),
    score: z.number().int().min(0).max(1000).nullable().optional(),
    grade: z.string().trim().min(1).max(10).nullable().optional(),
    tags: z.array(z.string().trim().min(1).max(64)).max(60).optional(),
    optOuts: z.array(z.enum(OPT_OUTS)).min(1).optional(),
  })
  .strict()
  .refine((v) => Object.values(v).some((value) => value !== undefined), "Nothing to change");

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  return crmRoute(req, schema, async (changes) => {
    const { id } = await params;
    const db = getSupabase();
    if (!leadIdSchema.safeParse(id).success || !(await leadExists(db, id))) return notFound();
    await updateLead(db, id, changes);
    return NextResponse.json({ ok: true });
  });
}
