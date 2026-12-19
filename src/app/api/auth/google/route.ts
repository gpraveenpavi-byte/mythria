import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import { createUserSession, setSessionCookie } from "@/lib/auth";
import { getClientIp, jsonError, verifySameOrigin } from "@/lib/security";

const googleAuthSchema = z.object({
  idToken: z.string().min(20),
});

export async function GET(req: NextRequest) {
  const clientId = process.env.GOOGLE_CLIENT_ID || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  if (!clientId) {
    return NextResponse.redirect(new URL("/?auth_error=google_not_configured", req.url));
  }

  const origin = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;
  const redirectUri = `${origin.replace(/\/$/, "")}/api/auth/google/callback`;
  const nextPath = req.nextUrl.searchParams.get("next") || "/";

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("access_type", "online");
  authUrl.searchParams.set("prompt", "select_account");
  authUrl.searchParams.set("state", nextPath.startsWith("/") ? nextPath : "/");

  return NextResponse.redirect(authUrl.toString());
}

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return jsonError("Invalid request origin", 403);
  }

  try {
    const body = await req.json();
    const parsed = googleAuthSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError("Invalid Google token payload.", 400);
    }

    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    if (!clientId) {
      return jsonError("Google Sign-In is not configured on this server yet.", 501);
    }

    const verifyRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(parsed.data.idToken)}`
    );
    if (!verifyRes.ok) {
      return jsonError("Unable to verify Google identity token.", 401);
    }

    const tokenInfo = (await verifyRes.json()) as {
      aud?: string;
      sub?: string;
      email?: string;
      email_verified?: string;
      name?: string;
      picture?: string;
    };

    if (tokenInfo.aud !== clientId || !tokenInfo.sub || !tokenInfo.email || tokenInfo.email_verified !== "true") {
      return jsonError("Google token audience or email verification mismatch.", 401);
    }

    let user = await prisma.user.findFirst({
      where: { OR: [{ googleId: tokenInfo.sub }, { email: tokenInfo.email }] },
    });

    if (!user) {
      user = await prisma.user.create({
        data: {
          email: tokenInfo.email,
          googleId: tokenInfo.sub,
          name: tokenInfo.name || tokenInfo.email.split("@")[0],
          avatarUrl: tokenInfo.picture || null,
          role: UserRole.CUSTOMER,
          isActive: true,
        },
      });
    } else {
      if (!user.isActive) return jsonError("Account is inactive.", 403);
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          googleId: user.googleId || tokenInfo.sub,
          avatarUrl: user.avatarUrl || tokenInfo.picture || null,
          name: user.name || tokenInfo.name || null,
        },
      });
    }

    const { token, expiresAt } = await createUserSession(user.id, {
      userAgent: req.headers.get("user-agent") || undefined,
      ipAddress: getClientIp(req),
    });
    await setSessionCookie(token, expiresAt);

    return NextResponse.json({
      accessToken: token,
      expiresAt: expiresAt.toISOString(),
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
      },
    });
  } catch (err) {
    console.error("Google sign-in error:", err);
    return jsonError("Google authentication failed.", 500);
  }
}
