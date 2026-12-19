import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { adminBodyRoute } from "@/lib/admin-api";
import { addNote, saveLead } from "@/lib/leads";
import { phoneDigits } from "@/lib/phone";
import { getSupabase } from "@/lib/supabase-server";

// Adds a person, or finds them when the email or phone is already here.

const text = (max: number) =>
  z.string().trim().max(max).transform((value) => value || undefined).optional();

const schema = z
  .object({
    firstName: text(60),
    lastName: text(60),
    email: text(200).refine((v) => !v || z.string().email().safeParse(v).success, "That email is not complete"),
    phone: text(32).refine((v) => !v || phoneDigits(v) !== null, "That is not a phone number"),
    address: text(200),
    city: text(100),
    state: text(100),
    postalCode: text(20),
    county: text(100),
    mlsNumber: text(40),
    listingStatus: text(40),
    source: text(100),
    note: text(10_000),
  })
  .strict()
  .refine((v) => v.firstName || v.lastName || v.email || v.phone, "Enter a name, email or phone");

export async function POST(req: NextRequest): Promise<Response> {
  return adminBodyRoute(req, schema, async ({ note, source, ...details }) => {
    const db = getSupabase();
    const saved = await saveLead(db, { ...details, source: source ?? "Added by hand" });
    if (note) await addNote(db, saved.id, note, "Anthony");
    return NextResponse.json(saved, { status: saved.created ? 201 : 200 });
  });
}
