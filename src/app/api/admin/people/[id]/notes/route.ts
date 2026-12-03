import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { adminBodyRoute, personId, personNotFound } from "@/lib/admin-api";
import { addNote, leadExists } from "@/lib/leads";
import { getSupabase } from "@/lib/supabase-server";

const schema = z.object({ body: z.string().trim().min(1, "Write a note first").max(10_000) }).strict();

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  return adminBodyRoute(req, schema, async ({ body }) => {
    const { id } = await params;
    const db = getSupabase();
    if (!personId.safeParse(id).success || !(await leadExists(db, id))) return personNotFound();
    return NextResponse.json({ id: await addNote(db, id, body, "Anthony") }, { status: 201 });
  });
}
