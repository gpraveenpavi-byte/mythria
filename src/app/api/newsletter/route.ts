import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, verifySameOrigin } from "@/lib/security";

const subscribeSchema = z.object({ email: z.string().email() });

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);

  try {
    const body = await req.json();
    const parsed = subscribeSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError("Please enter a valid email address.", 400);
    }

    await prisma.newsletterSubscriber.upsert({
      where: { email: parsed.data.email.toLowerCase() },
      update: { isActive: true },
      create: { email: parsed.data.email.toLowerCase(), isActive: true },
    });

    return NextResponse.json({
      success: true,
      message: "Welcome to the MYTHRIA Inner Circle.",
    });
  } catch (err) {
    console.error("Newsletter error:", err);
    return jsonError("Unable to subscribe right now.", 500);
  }
}
