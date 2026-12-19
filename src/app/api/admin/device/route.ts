import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { INTERNAL_COOKIE, internalCookieOptions } from "@/lib/internal-device";

// Marks this device as Anthony's, or clears the mark (T-241). The form on
// /admin/device posts here with mark=on or mark=off, and is sent back there.
// The admin session is not touched either way.
export async function POST(req: NextRequest) {
  const unauth = await requireAdmin(req);
  if (unauth) return unauth;

  let mark: FormDataEntryValue | null = null;
  try {
    mark = (await req.formData()).get("mark");
  } catch {
    return NextResponse.json({ error: "Expected a form" }, { status: 400 });
  }
  if (mark !== "on" && mark !== "off") {
    return NextResponse.json({ error: "mark must be on or off" }, { status: 400 });
  }

  const res = NextResponse.redirect(new URL("/admin/device", req.url), { status: 303 });
  if (mark === "on") {
    res.cookies.set(INTERNAL_COOKIE, "1", internalCookieOptions());
  } else {
    res.cookies.set(INTERNAL_COOKIE, "", { ...internalCookieOptions(), maxAge: 0 });
  }
  return res;
}
