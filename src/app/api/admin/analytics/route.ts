import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getAdminAnalyticsData } from "@/lib/analyticsService";
import { jsonError } from "@/lib/security";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin("analytics:read", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const sp = req.nextUrl.searchParams;
  const preset = sp.get("preset") || "30d";
  const data = await getAdminAnalyticsData(
    preset,
    sp.get("from"),
    sp.get("to"),
    {
      month: sp.get("month"),
      year: sp.get("year"),
    }
  );
  return NextResponse.json(data);
}
