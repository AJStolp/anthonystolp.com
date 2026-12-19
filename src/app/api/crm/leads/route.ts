import { NextResponse } from "next/server";
import { z } from "zod";
import { authorSchema, crmRoute } from "@/lib/crm-api";
import { addNote, saveLead } from "@/lib/leads";
import { phoneDigits } from "@/lib/phone";
import { getSupabase } from "@/lib/supabase-server";

// Finds the person by email or phone, or adds them.

const text = (max: number) => z.string().trim().max(max).optional();

const schema = z
  .object({
    firstName: text(60),
    lastName: text(60),
    email: z.string().trim().email().optional(),
    phone: z
      .string()
      .max(32)
      .refine((value) => phoneDigits(value) !== null, "Not a phone number")
      .optional(),
    source: z.string().trim().min(1).max(100),
    tags: z.array(z.string().trim().min(1).max(64)).max(30).optional(),
    address: text(200),
    city: text(100),
    state: text(100),
    postalCode: text(20),
    county: text(100),
    mlsNumber: text(40),
    listingStatus: text(40),
    note: z.string().trim().min(1).max(10_000).optional(),
    author: authorSchema,
  })
  .strict()
  .refine((v) => v.firstName || v.lastName || v.email || v.phone, "A name, email or phone is required");

export async function POST(req: Request): Promise<Response> {
  return crmRoute(req, schema, async ({ note, author, ...details }) => {
    const db = getSupabase();
    const saved = await saveLead(db, details);
    if (note) await addNote(db, saved.id, note, author);
    return NextResponse.json(saved, { status: saved.created ? 201 : 200 });
  });
}
