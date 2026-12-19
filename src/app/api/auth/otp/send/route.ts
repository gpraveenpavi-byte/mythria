import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { generateNumericOtp, hashOtp } from "@/lib/auth";
import { sendOtpWhatsApp } from "@/lib/integrations/whatsapp";
import {
  checkRateLimit,
  getClientIp,
  jsonError,
  normalizeIndianPhone,
  verifySameOrigin,
} from "@/lib/security";

const sendOtpSchema = z.object({
  phone: z.string().min(10).max(20),
  purpose: z.enum(["LOGIN", "RECOVERY"]).default("LOGIN"),
});

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return jsonError("Invalid request origin", 403);
  }

  try {
    const body = await req.json();
    const parsed = sendOtpSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError("Please enter a valid 10-digit Indian mobile number.", 400);
    }

    const phone = normalizeIndianPhone(parsed.data.phone);
    if (!phone) {
      return jsonError("Please enter a valid Indian mobile number.", 400);
    }

    const ip = getClientIp(req);
    const ipLimit = checkRateLimit(`otp:ip:${ip}`, 10, 15 * 60 * 1000);
    if (!ipLimit.allowed) {
      return jsonError(
        `Too many OTP requests. Try again in ${ipLimit.retryAfterSeconds}s.`,
        429
      );
    }

    const phoneLimit = checkRateLimit(`otp:phone:${phone}`, 3, 5 * 60 * 1000);
    if (!phoneLimit.allowed) {
      return jsonError(
        `Please wait ${phoneLimit.retryAfterSeconds}s before requesting another OTP.`,
        429
      );
    }

    const otp = generateNumericOtp();
    const codeHash = hashOtp(phone, otp);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    await prisma.otpChallenge.create({
      data: {
        phone,
        codeHash,
        purpose: parsed.data.purpose,
        ipAddress: ip,
        expiresAt,
      },
    });

    await sendOtpWhatsApp(phone, otp);

    return NextResponse.json({
      success: true,
      phone,
      expiresInSeconds: 300,
      // Only expose devOtp in non-production environments when WhatsApp is on console fallback
      ...(process.env.NODE_ENV !== "production" && process.env.WHATSAPP_PROVIDER !== "meta_cloud"
        ? { devOtp: otp }
        : {}),
    });
  } catch (err) {
    console.error("Send OTP error:", err);
    return jsonError("Unable to send OTP at the moment.", 500);
  }
}
