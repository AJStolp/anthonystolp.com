import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-auth";
import {
  YEAR_MONTH,
  approveZipSection,
  saveZipSection,
  zipNumbersSchema,
} from "@/lib/newsletter-zip-sections";
import { getSupabase } from "@/lib/supabase-server";

const Approve = z.strictObject({ action: z.literal("approve"), zip: z.string(), revision: z.uuid() });
const Save = z.strictObject({ action: z.literal("save"), numbers: zipNumbersSchema });
const Body = z.discriminatedUnion("action", [Save, Approve]);

type RouteParams = { params: Promise<{ slug: string }> };

// Saves or approves one zip's numbers for a River Report issue. The issue does
// not have to exist yet: numbers are entered before its words are written.
export async function POST(req: NextRequest, { params }: RouteParams) {
  const unauth = await requireAdmin(req);
  if (unauth) return unauth;

  const { slug } = await params;
  if (!YEAR_MONTH.test(slug)) {
    return NextResponse.json({ error: "Nothing was changed. The issue must look like 2027-01." }, { status: 400 });
  }
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const { path, message } = parsed.error.issues[0];
    const field = String(path.at(-1) ?? "").replaceAll("_", " ");
    return NextResponse.json({ error: `Nothing was changed. ${field}: ${message}.` }, { status: 400 });
  }
  const body = parsed.data;

  try {
    const db = getSupabase();
    if (body.action === "save") {
      await saveZipSection(db, slug, body.numbers);
    } else if (!(await approveZipSection(db, slug, body.zip, body.revision))) {
      return NextResponse.json(
        { error: "Not approved. These numbers changed after this page loaded. Check the new ones first." },
        { status: 409 },
      );
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[newsletter] zip section write failed:", err);
    return NextResponse.json(
      {
        error:
          "The database did not confirm this. Reload to see what is stored. If it keeps failing, check that migration 0018_newsletter_zip_sections.sql is applied.",
      },
      { status: 503 },
    );
  }
}
