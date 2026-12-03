import type { NextRequest } from "next/server";
import { adminRoute } from "@/lib/admin-api";
import { listPeople, peopleCsv } from "@/lib/lead-admin";
import { getSupabase } from "@/lib/supabase-server";

export async function GET(req: NextRequest): Promise<Response> {
  return adminRoute(req, async () => {
    const csv = peopleCsv(await listPeople(getSupabase()));
    const day = new Date().toISOString().slice(0, 10);
    return new Response(csv, {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="leads-${day}.csv"`,
        "cache-control": "no-store",
      },
    });
  });
}
