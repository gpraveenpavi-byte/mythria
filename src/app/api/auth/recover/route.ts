import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { generateNumericOtp, hashOtp } from "@/lib/auth";
import { sendTransactionalEmail } from "@/lib/integrations/email";
import { checkRateLimit, getClientIp, jsonError, verifySameOrigin } from "@/lib/security";

const recoverSchema = z.object({
  email: z.string().email(),
});

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);

  try {
    const body = await req.json();
    const parsed = recoverSchema.safeParse(body);
    if (!parsed.success) return jsonError("Please enter a valid email address.", 400);

    const ip = getClientIp(req);
    const rate = checkRateLimit(`recover:${ip}`, 5, 15 * 60 * 1000);
    if (!rate.allowed) return jsonError("Too many recovery requests. Please wait.", 429);

    const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
    // Always return generic success message to prevent account enumeration
    if (user && user.phone) {
      const otp = generateNumericOtp();
      await prisma.otpChallenge.create({
        data: {
          phone: user.phone,
          codeHash: hashOtp(user.phone, otp),
          purpose: "RECOVERY",
          ipAddress: ip,
          expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        },
      });
      await sendTransactionalEmail({
        to: parsed.data.email,
        subject: "MYTHRIA Account Recovery Code",
        html: `<p>Your MYTHRIA recovery code is <strong>${otp}</strong>. Use it with your registered mobile number (${user.phone}) to regain access. Valid for 10 minutes.</p>`,
      });
    }

    return NextResponse.json({
      success: true,
      message: "If an account matches this email, recovery instructions have been sent.",
    });
  } catch (err) {
    console.error("Recover error:", err);
    return jsonError("Unable to process recovery request.", 500);
  }
}
