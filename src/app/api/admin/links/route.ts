import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { createToken } from "@/lib/link-tokens";
import { ShortLinkInput } from "@/lib/short-links";

// Creates a short link for a printed piece (T-248). The UTM tags live in the
// token's context, which /n/<token> appends to the target.
export async function POST(req: NextRequest) {
  const unauth = await requireAdmin(req);
  if (unauth) return unauth;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = ShortLinkInput.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const field = first?.path.join(".") ?? "";
    return NextResponse.json(
      { error: field ? `${field}: ${first?.message}` : "Invalid input", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { targetPath, ...utms } = parsed.data;
  try {
    const link = await createToken({
      targetUrl: targetPath,
      context: { kind: "print", ...utms },
    });
    return NextResponse.json(link);
  } catch (err) {
    console.error("[admin/links] create failed:", err);
    return NextResponse.json({ error: "That did not save." }, { status: 500 });
  }
}
