import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import {
  generateAiExecutiveSummary,
  getAdminAnalyticsData,
} from "@/lib/analyticsService";
import { jsonError, verifySameOrigin } from "@/lib/security";

const summaryReqSchema = z.object({
  preset: z.string().default("30d"),
  from: z.string().nullable().optional(),
  to: z.string().nullable().optional(),
  question: z.string().max(400).optional(),
});

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireAdmin("analytics:read", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  try {
    const body = await req.json();
    const parsed = summaryReqSchema.safeParse(body);
    if (!parsed.success) return jsonError("Invalid summary request.", 400);

    const data = await getAdminAnalyticsData(
      parsed.data.preset,
      parsed.data.from,
      parsed.data.to
    );
    const summary = await generateAiExecutiveSummary(data, parsed.data.question);

    return NextResponse.json({ summary });
  } catch (err) {
    console.error("AI summary error:", err);
    return jsonError("Unable to generate AI executive summary.", 500);
  }
}
