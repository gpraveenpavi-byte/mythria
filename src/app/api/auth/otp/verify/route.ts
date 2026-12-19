import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  GUEST_CART_COOKIE_NAME,
  createUserSession,
  setSessionCookie,
  verifyOtpHash,
} from "@/lib/auth";
import {
  checkRateLimit,
  getClientIp,
  jsonError,
  normalizeIndianPhone,
  verifySameOrigin,
} from "@/lib/security";

const verifyOtpSchema = z.object({
  phone: z.string().min(10).max(20),
  otp: z.string().regex(/^\d{6}$/),
  name: z.string().min(2).max(80).optional(),
  email: z.string().email().optional(),
});

async function mergeGuestCartIntoUser(guestToken: string | undefined, userId: string) {
  if (!guestToken) return;
  const guestCart = await prisma.cart.findUnique({
    where: { guestToken },
    include: { items: true },
  });
  if (!guestCart || guestCart.items.length === 0) return;

  const userCart = await prisma.cart.upsert({
    where: { userId },
    update: {},
    create: { userId, couponCode: guestCart.couponCode },
  });

  for (const item of guestCart.items) {
    await prisma.cartItem.upsert({
      where: {
        cartId_variantId: { cartId: userCart.id, variantId: item.variantId },
      },
      update: { quantity: { increment: item.quantity } },
      create: {
        cartId: userCart.id,
        variantId: item.variantId,
        quantity: item.quantity,
      },
    });
  }

  await prisma.cart.delete({ where: { id: guestCart.id } });
}

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return jsonError("Invalid request origin", 403);
  }

  try {
    const body = await req.json();
    const parsed = verifyOtpSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError("Invalid OTP format.", 400);
    }

    const phone = normalizeIndianPhone(parsed.data.phone);
    if (!phone) {
      return jsonError("Invalid phone number.", 400);
    }

    const ip = getClientIp(req);
    const rate = checkRateLimit(`otp:verify:${phone}:${ip}`, 8, 10 * 60 * 1000);
    if (!rate.allowed) {
      return jsonError("Too many failed verification attempts. Try again later.", 429);
    }

    const challenge = await prisma.otpChallenge.findFirst({
      where: {
        phone,
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
    });

    if (!challenge) {
      return jsonError("OTP has expired or was not requested.", 400);
    }

    if (challenge.attempts >= 5) {
      return jsonError("Maximum OTP attempts exceeded. Please request a new OTP.", 400);
    }

    const isValid = verifyOtpHash(phone, parsed.data.otp, challenge.codeHash);
    if (!isValid) {
      await prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { attempts: { increment: 1 } },
      });
      return jsonError("Incorrect OTP. Please try again.", 400);
    }

    await prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: new Date() },
    });

    let user = await prisma.user.findUnique({ where: { phone } });
    if (!user) {
      user = await prisma.user.create({
        data: {
          phone,
          name: parsed.data.name || null,
          email: parsed.data.email || null,
          role: UserRole.CUSTOMER,
          isActive: true,
        },
      });
    } else if (!user.isActive) {
      return jsonError("This account has been deactivated.", 403);
    }

    const guestToken = req.cookies.get(GUEST_CART_COOKIE_NAME)?.value;
    await mergeGuestCartIntoUser(guestToken, user.id);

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
        phone: user.phone,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    console.error("Verify OTP error:", err);
    return jsonError("Verification failed.", 500);
  }
}
