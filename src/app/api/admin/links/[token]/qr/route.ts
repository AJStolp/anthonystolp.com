import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { resolveToken, shortUrl } from "@/lib/link-tokens";
import { qrImageResponse } from "@/lib/qr-image";

// The QR code of one short link, as PNG or SVG (T-248), for sign and flyer
// proofs. It encodes the printed address, /n/<token>, never the target, so a
// sign never needs reprinting when the target changes. The query params are
// listed in src/lib/qr-image.ts.

export const dynamic = "force-dynamic";

const TOKEN_SHAPE = /^[A-Za-z0-9]{4,64}$/;

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const unauth = await requireAdmin(req);
  if (unauth) return unauth;

  const { token } = await params;
  if (!TOKEN_SHAPE.test(token) || !(await resolveToken(token))) {
    return NextResponse.json({ error: "Short link not found" }, { status: 404 });
  }

  return qrImageResponse(
    shortUrl(token),
    `qr-${token}`,
    req.nextUrl.searchParams,
    "private, no-store",
  );
}
