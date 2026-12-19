import { NextResponse } from "next/server";
import { slugExists } from "@/lib/properties";
import { qrImageResponse } from "@/lib/qr-image";

// Per-property QR code for the open-house poster. Points at the public
// property page. The query params are listed in src/lib/qr-image.ts.

export const dynamic = "force-dynamic";

type RouteParams = Promise<{ slug: string }>;

export async function GET(req: Request, { params }: { params: RouteParams }) {
  const { slug } = await params;

  if (!(await slugExists(slug))) {
    return NextResponse.json({ error: "Property not found" }, { status: 404 });
  }

  const base = (process.env.SITE_URL ?? "https://anthonystolp.com").replace(
    /\/$/,
    "",
  );
  const target = `${base}/property/${slug}`;

  return qrImageResponse(
    target,
    `qr-${slug}`,
    new URL(req.url).searchParams,
    "public, max-age=3600",
  );
}
