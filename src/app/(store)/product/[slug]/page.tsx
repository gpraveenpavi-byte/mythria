import React from "react";
import { notFound } from "next/navigation";
import { ProductStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { expandProductsByColor, getBaseStyleTitle } from "@/lib/productColors";
import { isVideoAsset } from "@/lib/mediaCriteria";
import { ProductDetailClient } from "@/components/store/ProductDetailClient";

export const dynamic = "force-dynamic";

export default async function ProductPage(context: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ color?: string }>;
}) {
  const [{ slug }, sp] = await Promise.all([context.params, context.searchParams]);
  const now = new Date();

  const product = await prisma.product.findUnique({
    where: { slug },
    include: {
      category: true,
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
    notFound();
  }

  const sameCategoryProducts = await prisma.product.findMany({
    where: {
      id: { not: product.id },
      status: ProductStatus.PUBLISHED,
      categoryId: product.categoryId,
    },
    include: {
      category: { select: { name: true, slug: true } },
      images: { orderBy: { sortOrder: "asc" }, take: 3 },
      variants: { where: { isActive: true } },
    },
    take: 32,
  });

  const ownSpecs = (product.specifications as Record<string, string>) || {};
  const ownStyleGroup = (ownSpecs.__styleGroup || "").trim().toLowerCase();
  const ownBaseTitle = getBaseStyleTitle(product.name);

  const siblingColorProducts = sameCategoryProducts
    .filter((cand) => {
      const candSpecs = (cand.specifications as Record<string, string>) || {};
      const candGroup = (candSpecs.__styleGroup || "").trim().toLowerCase();
      if (ownStyleGroup && candGroup) return ownStyleGroup === candGroup;
      return ownBaseTitle.length >= 4 && getBaseStyleTitle(cand.name) === ownBaseTitle;
    })
    .map((cand) => {
      const firstVar = cand.variants[0];
      const cover = cand.images.find((i) => !isVideoAsset(i.url))?.url;
      return {
        id: cand.id,
        slug: cand.slug,
        name: cand.name,
        colorName: firstVar?.colorName || cand.name,
        colorHex: firstVar?.colorHex || "#141413",
        imageUrl: cover,
      };
    });

  const siblingIds = new Set(siblingColorProducts.map((s) => s.id));
  const related = expandProductsByColor(
    sameCategoryProducts.filter((p) => !siblingIds.has(p.id))
  ).slice(0, 4);

  const avgRating =
    product.reviews.length > 0
      ? Number(
          (
            product.reviews.reduce((sum, r) => sum + r.rating, 0) /
            product.reviews.length
          ).toFixed(1)
        )
      : 5.0;

  const cleanSpecifications = Object.fromEntries(
    Object.entries(ownSpecs).filter(([k]) => !k.startsWith("__"))
  );

  return (
    <ProductDetailClient
      product={{
        ...product,
        specifications: cleanSpecifications,
        reviews: product.reviews.map((r) => ({
          ...r,
          createdAt: r.createdAt.toISOString(),
        })),
      }}
      related={related}
      siblingColors={siblingColorProducts}
      initialColor={sp.color}
      ratingSummary={{ average: avgRating, count: product.reviews.length }}
    />
  );
}
