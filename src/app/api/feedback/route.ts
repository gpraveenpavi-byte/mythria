import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { FeedbackCategory } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { jsonError, verifySameOrigin } from "@/lib/security";

const submitFeedbackSchema = z.object({
  customerName: z.string().min(2).max(100),
  email: z.string().email("Please enter a valid email address."),
  phone: z.string().max(24).optional().or(z.literal("")),
  category: z
    .enum(["GENERAL", "PRODUCT", "ORDER_DELIVERY", "STORE_EXPERIENCE", "SUGGESTION"])
    .default("GENERAL"),
  rating: z.number().int().min(1).max(5).default(5),
  subject: z.string().min(3).max(140),
  message: z.string().min(5).max(3000),
  orderNumber: z.string().max(40).optional().or(z.literal("")),
});

export async function GET(req: NextRequest) {
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({
      myFeedbacks: [],
      prefill: null,
    });
  }

  const [myFeedbacks, recentOrders] = await Promise.all([
    prisma.customerFeedback.findMany({
      where: {
        OR: [
          { userId: user.id },
          ...(user.email ? [{ email: { equals: user.email, mode: "insensitive" as const } }] : []),
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.order.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { orderNumber: true },
    }),
  ]);

  return NextResponse.json({
    myFeedbacks,
    prefill: {
      name: user.name || "",
      email: user.email || "",
      phone: user.phone || "",
      recentOrderNumbers: recentOrders.map((o) => o.orderNumber),
    },
  });
}

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);

  try {
    const user = await getCurrentUser(req);
    const body = await req.json();
    const parsed = submitFeedbackSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || "Invalid feedback details.", 400);
    }

    const d = parsed.data;
    const feedback = await prisma.customerFeedback.create({
      data: {
        userId: user?.id ?? null,
        customerName: d.customerName.trim(),
        email: d.email.trim().toLowerCase(),
        phone: d.phone?.trim() || null,
        category: d.category as FeedbackCategory,
        rating: d.rating,
        subject: d.subject.trim(),
        message: d.message.trim(),
        orderNumber: d.orderNumber?.trim() || null,
      },
    });

    return NextResponse.json({ success: true, feedback }, { status: 201 });
  } catch (err) {
    console.error("Submit feedback error:", err);
    return jsonError("Could not submit feedback.", 400);
  }
}
