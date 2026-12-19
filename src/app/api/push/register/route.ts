import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { jsonError, verifySameOrigin } from "@/lib/security";

const registerSchema = z.object({
  token: z.string().min(8).max(512),
  platform: z.enum(["WEB", "IOS", "ANDROID", "EXPO"]).default("WEB"),
});

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);

  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) return jsonError("Invalid push token payload.", 400);

    const user = await getCurrentUser(req);
    const saved = await prisma.pushDeviceToken.upsert({
      where: { token: parsed.data.token.trim() },
      update: {
        platform: parsed.data.platform,
        userId: user?.id ?? undefined,
        isActive: true,
      },
      create: {
        token: parsed.data.token.trim(),
        platform: parsed.data.platform,
        userId: user?.id ?? null,
        isActive: true,
      },
    });

    return NextResponse.json({ success: true, deviceId: saved.id });
  } catch (err) {
    console.error("Push register error:", err);
    return jsonError("Could not register push token.", 400);
  }
}

export async function DELETE(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  try {
    const body = (await req.json()) as { token?: string };
    if (!body?.token) return jsonError("Token required", 400);
    await prisma.pushDeviceToken.updateMany({
      where: { token: body.token.trim() },
      data: { isActive: false },
    });
    return NextResponse.json({ success: true });
  } catch {
    return jsonError("Could not deactivate token.", 400);
  }
}
