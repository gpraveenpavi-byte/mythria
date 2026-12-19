import { NextRequest, NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import { createUserSession, setSessionCookie } from "@/lib/auth";
import { getClientIp } from "@/lib/security";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const error = req.nextUrl.searchParams.get("error");
  const state = req.nextUrl.searchParams.get("state") || "/";
  const safeNext = state.startsWith("/") && !state.startsWith("//") ? state : "/";

  if (error || !code) {
    return NextResponse.redirect(new URL("/?auth_error=google_cancelled", req.url));
  }

  const clientId = process.env.GOOGLE_CLIENT_ID || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const origin = (process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin).replace(/\/$/, "");
  const redirectUri = `${origin}/api/auth/google/callback`;

  if (!clientId || !clientSecret) {
    return NextResponse.redirect(new URL("/?auth_error=google_not_configured", req.url));
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      console.error("Google token exchange failed:", tokenRes.status, await tokenRes.text());
      return NextResponse.redirect(new URL("/?auth_error=google_token_failed", req.url));
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      return NextResponse.redirect(new URL("/?auth_error=google_no_token", req.url));
    }

    const profileRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (!profileRes.ok) {
      return NextResponse.redirect(new URL("/?auth_error=google_profile_failed", req.url));
    }

    const profile = (await profileRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    if (!profile.sub || !profile.email || profile.email_verified === false) {
      return NextResponse.redirect(new URL("/?auth_error=google_unverified_email", req.url));
    }

    let user = await prisma.user.findFirst({
      where: { OR: [{ googleId: profile.sub }, { email: profile.email }] },
    });

    if (!user) {
      user = await prisma.user.create({
        data: {
          email: profile.email,
          googleId: profile.sub,
          name: profile.name || profile.email.split("@")[0],
          avatarUrl: profile.picture || null,
          role: UserRole.CUSTOMER,
          isActive: true,
        },
      });
    } else if (!user.isActive) {
      return NextResponse.redirect(new URL("/?auth_error=account_inactive", req.url));
    } else {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          googleId: user.googleId || profile.sub,
          avatarUrl: user.avatarUrl || profile.picture || null,
          name: user.name || profile.name || null,
        },
      });
    }

    const { token, expiresAt } = await createUserSession(user.id, {
      userAgent: req.headers.get("user-agent") || undefined,
      ipAddress: getClientIp(req),
    });
    await setSessionCookie(token, expiresAt);

    return NextResponse.redirect(new URL(safeNext, origin));
  } catch (err) {
    console.error("Google OAuth callback error:", err);
    return NextResponse.redirect(new URL("/?auth_error=google_server_error", req.url));
  }
}
