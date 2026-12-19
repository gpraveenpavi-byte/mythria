import { NextRequest, NextResponse } from "next/server";
import { ProductStatus } from "@prisma/client";
import { prisma } from "@/lib/db";

export async function GET(req: NextRequest) {
  const now = new Date();
  const slugFilter = req.nextUrl.searchParams.get("campaign")?.trim() || "";

  const [campaigns, allCategories] = await Promise.all([
    prisma.campaign.findMany({
      where: {
        isActive: true,
        startsAt: { lte: now },
        endsAt: { gte: now },
        ...(slugFilter ? { slug: slugFilter } : {}),
      },
      include: {
        coupons: {
          where: {
            isActive: true,
            startsAt: { lte: now },
            endsAt: { gte: now },
          },
        },
      },
      orderBy: { startsAt: "desc" },
    }),
    prisma.category.findMany({
      where: { isActive: true },
      select: { id: true, name: true, slug: true, parentId: true },
    }),
  ]);

  const enriched = await Promise.all(
    campaigns.map(async (c) => {
      const hasCategoryScope = c.applicableCategoryIds.length > 0;
      const hasProductScope = c.applicableProductIds.length > 0;

      // Expand parent category IDs to include their child subcategories
      const expandedCategoryIds = new Set<string>(c.applicableCategoryIds);
      for (const cat of allCategories) {
        if (cat.parentId && expandedCategoryIds.has(cat.parentId)) {
          expandedCategoryIds.add(cat.id);
        }
      }

      const scopeOr: Array<Record<string, unknown>> = [];
      if (hasProductScope) {
        scopeOr.push({ id: { in: c.applicableProductIds } });
      }
      if (hasCategoryScope) {
        scopeOr.push({ categoryId: { in: Array.from(expandedCategoryIds) } });
      }

      const products = await prisma.product.findMany({
        where: {
          AND: [
            {
              OR: [
                { status: ProductStatus.PUBLISHED },
                { status: ProductStatus.SCHEDULED, publishAt: { lte: now } },
              ],
            },
            ...(scopeOr.length > 0 ? [{ OR: scopeOr }] : []),
          ],
        },
        include: {
          category: { select: { id: true, name: true, slug: true } },
          images: { orderBy: { sortOrder: "asc" } },
          variants: { where: { isActive: true }, orderBy: { size: "asc" } },
        },
        orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
        take: 48,
      });

      return {
        ...c,
        eligibleCategories: allCategories.filter((cat) =>
          c.applicableCategoryIds.includes(cat.id)
        ),
        eligibleProducts: products,
      };
    })
  );

  return NextResponse.json({ campaigns: enriched });
}
