import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { jsonError, normalizeIndianPhone, verifySameOrigin } from "@/lib/security";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ user: null });
  }
  return NextResponse.json({ user });
}

const updateProfileSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().min(10).max(20).optional(),
});

export async function PATCH(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const current = await getCurrentUser(req);
  if (!current) return jsonError("Unauthorized", 401);

  try {
    const body = await req.json();
    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) return jsonError("Invalid profile input", 400);

    const data: Record<string, string | null> = {};
    if (parsed.data.name !== undefined) data.name = parsed.data.name.trim();
    if (parsed.data.email !== undefined) data.email = parsed.data.email || null;
    if (parsed.data.phone !== undefined) {
      const normalized = normalizeIndianPhone(parsed.data.phone);
      if (!normalized) return jsonError("Invalid mobile number", 400);
      data.phone = normalized;
    }

    const updated = await prisma.user.update({
      where: { id: current.id },
      data,
      select: { id: true, name: true, email: true, phone: true, role: true, adminRole: true },
    });

    return NextResponse.json({ user: updated });
  } catch (err) {
    console.error("Update profile error:", err);
    return jsonError("Could not update profile (email or phone may already be in use).", 400);
  }
}
