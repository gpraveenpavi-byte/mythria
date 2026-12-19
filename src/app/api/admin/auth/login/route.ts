import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import { createUserSession, setSessionCookie } from "@/lib/auth";
import { resolveUserPermissions } from "@/lib/rbac";
import { checkRateLimit, getClientIp, jsonError, verifySameOrigin } from "@/lib/security";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);

  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`admin:login:${ip}`, 8, 15 * 60 * 1000);
    if (!rate.allowed) {
      return jsonError("Too many login attempts. Please wait 15 minutes.", 429);
    }

    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) return jsonError("Invalid email or password format.", 400);

    const user = await prisma.user.findUnique({
      where: { email: parsed.data.email.toLowerCase() },
      include: {
        customRole: { select: { id: true, name: true, permissions: true } },
      },
    });

    if (
      !user ||
      user.role !== UserRole.ADMIN ||
      !user.isActive ||
      !user.passwordHash
    ) {
      return jsonError("Invalid admin credentials.", 401);
    }

    const match = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!match) return jsonError("Invalid admin credentials.", 401);

    const { token, expiresAt } = await createUserSession(user.id, {
      userAgent: req.headers.get("user-agent") || undefined,
      ipAddress: ip,
    });
    await setSessionCookie(token, expiresAt);

    return NextResponse.json({
      accessToken: token,
      expiresAt: expiresAt.toISOString(),
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        adminRole: user.adminRole,
        customRoleId: user.customRoleId ?? null,
        customRoleName: user.customRole?.name ?? null,
        permissions: resolveUserPermissions(user.adminRole, user.customRole?.permissions),
      },
    });
  } catch (err) {
    console.error("Admin login error:", err);
    return jsonError("Login failed.", 500);
  }
}
