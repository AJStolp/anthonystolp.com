import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { adminBodyRoute, personId, personNotFound } from "@/lib/admin-api";
import { ACTIVITY_TYPES, OUTCOMES } from "@/lib/lead-fields";
import { leadExists, logActivity } from "@/lib/leads";
import { getSupabase } from "@/lib/supabase-server";

const schema = z
  .object({
    type: z.enum(ACTIVITY_TYPES),
    outcome: z.enum(OUTCOMES).optional(),
    body: z.string().trim().max(10_000).optional(),
  })
  .strict();

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  return adminBodyRoute(req, schema, async (activity) => {
    const { id } = await params;
    const db = getSupabase();
    if (!personId.safeParse(id).success || !(await leadExists(db, id))) return personNotFound();
    const saved = await logActivity(db, id, { ...activity, direction: "out" }, "Anthony");
    return NextResponse.json({ id: saved }, { status: 201 });
  });
}
