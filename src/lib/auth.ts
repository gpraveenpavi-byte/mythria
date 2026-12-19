import crypto from "crypto";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { SignJWT, jwtVerify } from "jose";
import { AdminPermissionRole, UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getServerEnv } from "@/lib/env";

export const SESSION_COOKIE_NAME = "mythria_session";
export const GUEST_CART_COOKIE_NAME = "mythria_guest_cart";

import {
  AdminPermission,
  RBAC_MATRIX,
  resolveUserPermissions,
} from "@/lib/rbac";

export type { AdminPermission };

export type PermissionSubject =
  | AdminPermissionRole
  | {
      adminRole?: AdminPermissionRole | null;
      permissions?: AdminPermission[] | null;
    }
  | null
  | undefined;

export function hasAdminPermission(
  subject: PermissionSubject,
  permission: AdminPermission
): boolean {
  if (!subject) return false;
  if (typeof subject === "string") {
    return RBAC_MATRIX[subject]?.includes(permission) ?? false;
  }
  if (Array.isArray(subject.permissions) && subject.permissions.length > 0) {
    return subject.permissions.includes(permission);
  }
  if (subject.adminRole) {
    return RBAC_MATRIX[subject.adminRole]?.includes(permission) ?? false;
  }
  return false;
}

function getJwtKey(): Uint8Array {
  const secret = getServerEnv().AUTH_JWT_SECRET;
  return new TextEncoder().encode(secret);
}

export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function generateNumericOtp(): string {
  return String(crypto.randomInt(100000, 999999));
}

export function hashOtp(phone: string, otp: string): string {
  const secret = getServerEnv().OTP_HMAC_SECRET;
  return crypto
    .createHmac("sha256", secret)
    .update(`${phone}:${otp}`)
    .digest("hex");
}

export function verifyOtpHash(phone: string, otp: string, storedHash: string): boolean {
  const computed = hashOtp(phone, otp);
  const a = Buffer.from(computed, "hex");
  const b = Buffer.from(storedHash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface SessionUser {
  id: string;
  email: string | null;
  phone: string | null;
  name: string | null;
  role: UserRole;
  adminRole: AdminPermissionRole | null;
  customRoleId: string | null;
  customRoleName: string | null;
  permissions: AdminPermission[];
  avatarUrl: string | null;
}

export async function createUserSession(
  userId: string,
  meta?: { userAgent?: string; ipAddress?: string }
): Promise<{ token: string; expiresAt: Date }> {
  const rawId = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days

  await prisma.session.create({
    data: {
      userId,
      tokenHash: hashToken(rawId),
      userAgent: meta?.userAgent?.slice(0, 250),
      ipAddress: meta?.ipAddress?.slice(0, 64),
      expiresAt,
    },
  });

  await prisma.user.update({
    where: { id: userId },
    data: { lastLoginAt: new Date() },
  });

  const jwt = await new SignJWT({ sub: userId, sid: rawId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(getJwtKey());

  return { token: jwt, expiresAt };
}

export async function setSessionCookie(token: string, expiresAt: Date) {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie(token?: string) {
  const cookieStore = await cookies();
  const current = token ?? cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (current) {
    try {
      const verified = await jwtVerify(current, getJwtKey());
      const sid = verified.payload.sid;
      if (typeof sid === "string") {
        await prisma.session.deleteMany({ where: { tokenHash: hashToken(sid) } });
      }
    } catch {
      // Ignore expired/invalid JWT during logout
    }
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getCurrentUser(req?: NextRequest): Promise<SessionUser | null> {
  try {
    let token: string | undefined;
    if (req) {
      const authHeader = req.headers.get("authorization");
      if (authHeader && authHeader.startsWith("Bearer ")) {
        token = authHeader.slice(7).trim();
      } else {
        token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
      }
    } else {
      const cookieStore = await cookies();
      token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    }
    if (!token) return null;

    const { payload } = await jwtVerify(token, getJwtKey());
    const userId = payload.sub;
    const sid = payload.sid;
    if (typeof userId !== "string" || typeof sid !== "string") return null;

    const session = await prisma.session.findUnique({
      where: { tokenHash: hashToken(sid) },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            phone: true,
            name: true,
            role: true,
            adminRole: true,
            customRoleId: true,
            customRole: {
              select: {
                id: true,
                name: true,
                permissions: true,
              },
            },
            avatarUrl: true,
            isActive: true,
          },
        },
      },
    });

    if (!session || session.expiresAt < new Date() || !session.user.isActive) {
      return null;
    }

    return {
      id: session.user.id,
      email: session.user.email,
      phone: session.user.phone,
      name: session.user.name,
      role: session.user.role,
      adminRole: session.user.adminRole,
      customRoleId: session.user.customRoleId ?? null,
      customRoleName: session.user.customRole?.name ?? null,
      permissions:
        session.user.role === UserRole.ADMIN
          ? resolveUserPermissions(session.user.adminRole, session.user.customRole?.permissions)
          : [],
      avatarUrl: session.user.avatarUrl,
    };
  } catch {
    return null;
  }
}

export async function requireAdmin(
  permission: AdminPermission,
  req?: NextRequest
): Promise<{ user: SessionUser } | { error: string; status: number }> {
  const user = await getCurrentUser(req);
  if (!user) {
    return { error: "Authentication required", status: 401 };
  }
  if (user.role !== UserRole.ADMIN || !hasAdminPermission(user, permission)) {
    return { error: "Insufficient permissions", status: 403 };
  }
  return { user };
}

export async function getOrCreateGuestCartToken(): Promise<string> {
  const cookieStore = await cookies();
  const existing = cookieStore.get(GUEST_CART_COOKIE_NAME)?.value;
  if (existing && existing.length >= 16) {
    return existing;
  }
  const token = crypto.randomBytes(24).toString("hex");
  cookieStore.set(GUEST_CART_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return token;
}

export async function logAdminAudit(params: {
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}) {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: params.actorId,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId,
        metadata: (params.metadata ?? {}) as object,
        ipAddress: params.ipAddress,
      },
    });
  } catch (err) {
    console.error("Failed to write audit log:", err);
  }
}
