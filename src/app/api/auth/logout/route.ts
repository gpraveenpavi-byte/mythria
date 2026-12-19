import { NextRequest, NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const bearer = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : undefined;
  const token = bearer || req.cookies.get("mythria_session")?.value;
  await clearSessionCookie(token);
  return NextResponse.json({ success: true });
}
