import { NextResponse } from "next/server";
import { z } from "zod";
import { authorSchema, crmRoute, leadIdSchema, notFound } from "@/lib/crm-api";
import { addNote, leadExists } from "@/lib/leads";
import { getSupabase } from "@/lib/supabase-server";

const schema = z
  .object({ body: z.string().trim().min(1).max(10_000), author: authorSchema })
  .strict();

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  return crmRoute(req, schema, async ({ body, author }) => {
    const { id } = await params;
    const db = getSupabase();
    if (!leadIdSchema.safeParse(id).success || !(await leadExists(db, id))) return notFound();
    return NextResponse.json({ id: await addNote(db, id, body, author) }, { status: 201 });
  });
}
