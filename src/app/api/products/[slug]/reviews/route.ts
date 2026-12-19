import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { jsonError, verifySameOrigin } from "@/lib/security";

const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().min(2).max(120).optional(),
  comment: z.string().min(8).max(1000),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const user = await getCurrentUser(req);
  if (!user) return jsonError("Please sign in to post a review.", 401);

  const { slug } = await context.params;
  const product = await prisma.product.findUnique({ where: { slug } });
  if (!product) return jsonError("Product not found", 404);

  try {
    const body = await req.json();
    const parsed = reviewSchema.safeParse(body);
    if (!parsed.success) return jsonError("Please enter a valid rating and comment.", 400);

    const hasPurchased = await prisma.orderItem.findFirst({
      where: {
        productId: product.id,
        order: { userId: user.id, paymentStatus: "PAID" },
      },
    });

    const review = await prisma.review.create({
      data: {
        productId: product.id,
        userId: user.id,
        rating: parsed.data.rating,
        title: parsed.data.title,
        comment: parsed.data.comment,
        isVerifiedPurchase: Boolean(hasPurchased),
        isApproved: true,
      },
      include: { user: { select: { name: true } } },
    });

    return NextResponse.json({ review }, { status: 201 });
  } catch (err) {
    console.error("Create review error:", err);
    return jsonError("Failed to submit review.", 500);
  }
}
