import { NextRequest, NextResponse } from "next/server";
import { ProductStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/security";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const now = new Date();

  const product = await prisma.product.findUnique({
    where: { slug },
    include: {
      category: { include: { parent: true } },
      images: { orderBy: { sortOrder: "asc" } },
      variants: { where: { isActive: true }, orderBy: { createdAt: "asc" } },
      reviews: {
        where: { isApproved: true },
        include: { user: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        take: 20,
      },
    },
  });

  if (
    !product ||
    (product.status !== ProductStatus.PUBLISHED &&
      !(product.status === ProductStatus.SCHEDULED && product.publishAt && product.publishAt <= now))
  ) {
    return jsonError("Product not found", 404);
  }

  const related = await prisma.product.findMany({
    where: {
      id: { not: product.id },
      status: ProductStatus.PUBLISHED,
      categoryId: product.categoryId,
    },
    include: {
      category: { select: { name: true, slug: true } },
      images: { orderBy: { sortOrder: "asc" }, take: 2 },
      variants: { where: { isActive: true } },
    },
    take: 4,
  });

  const avgRating =
    product.reviews.length > 0
      ? Number(
          (
            product.reviews.reduce((sum, r) => sum + r.rating, 0) /
            product.reviews.length
          ).toFixed(1)
        )
      : 5.0;

  return NextResponse.json({
    product,
    related,
    ratingSummary: {
      average: avgRating,
      count: product.reviews.length,
    },
  });
}
