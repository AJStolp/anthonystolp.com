import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { adminBodyRoute, adminRoute, personId, personNotFound } from "@/lib/admin-api";
import { changePerson, getPerson, setPhoneStatus } from "@/lib/lead-admin";
import { PHONE_STATUSES, STAGES } from "@/lib/lead-fields";
import { getSupabase } from "@/lib/supabase-server";

type Context = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: Context): Promise<Response> {
  return adminRoute(req, async () => {
    const { id } = await params;
    const person = personId.safeParse(id).success ? await getPerson(getSupabase(), id) : null;
    if (!person) return personNotFound();
    return NextResponse.json({ person }, { headers: { "cache-control": "no-store" } });
  });
}

const schema = z
  .object({
    stage: z.enum(STAGES).optional(),
    tags: z.array(z.string().trim().min(1).max(64)).max(60).optional(),
    do_not_contact: z.boolean().optional(),
    do_not_call: z.boolean().optional(),
    do_not_text: z.boolean().optional(),
    do_not_email: z.boolean().optional(),
    phone: z.object({ id: z.string().uuid(), status: z.enum(PHONE_STATUSES) }).strict().optional(),
  })
  .strict()
  .refine((v) => Object.values(v).some((value) => value !== undefined), "Nothing to change");

export async function PATCH(req: NextRequest, { params }: Context): Promise<Response> {
  return adminBodyRoute(req, schema, async ({ phone, ...changes }) => {
    const { id } = await params;
    if (!personId.safeParse(id).success) return personNotFound();
    const db = getSupabase();
    if (phone && !(await setPhoneStatus(db, id, phone.id, phone.status))) return personNotFound();
    if (Object.keys(changes).length && !(await changePerson(db, id, changes))) return personNotFound();
    return NextResponse.json({ ok: true });
  });
}
