import { NextRequest, NextResponse } from "next/server";
import { Prisma, ProductStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { sortSizeStrings } from "@/lib/sizes";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = sp.get("q")?.trim() || "";
  const categorySlug = sp.get("category")?.trim() || "";
  const campaignSlug = sp.get("campaign")?.trim() || "";
  const minPrice = sp.get("minPrice") ? Number(sp.get("minPrice")) * 100 : null;
  const maxPrice = sp.get("maxPrice") ? Number(sp.get("maxPrice")) * 100 : null;
  const size = sp.get("size")?.trim() || "";
  const color = sp.get("color")?.trim() || "";
  const brand = sp.get("brand")?.trim() || "";
  const minDiscount = sp.get("discount") ? Number(sp.get("discount")) : 0;
  const inStockOnly = sp.get("inStock") === "true";
  const sort = sp.get("sort") || "newest";
  const ids = sp.get("ids")?.split(",").filter(Boolean) || [];
  const page = Math.max(1, Number(sp.get("page") || "1"));
  const limit = Math.min(48, Math.max(1, Number(sp.get("limit") || "16")));

  const now = new Date();
  const where: Prisma.ProductWhereInput = {
    OR: [
      { status: ProductStatus.PUBLISHED },
      { status: ProductStatus.SCHEDULED, publishAt: { lte: now } },
    ],
  };

  if (ids.length > 0) {
    where.id = { in: ids };
  }

  let activeCampaign: {
    id: string;
    name: string;
    slug: string;
    discountType: string;
    discountValue: number;
    couponCode: string | null;
  } | null = null;

  if (campaignSlug) {
    const camp = await prisma.campaign.findUnique({
      where: { slug: campaignSlug },
    });
    if (camp) {
      activeCampaign = {
        id: camp.id,
        name: camp.name,
        slug: camp.slug,
        discountType: camp.discountType,
        discountValue: camp.discountValue,
        couponCode: camp.couponCode,
      };
      const hasCats = camp.applicableCategoryIds.length > 0;
      const hasProds = camp.applicableProductIds.length > 0;
      if (hasCats || hasProds) {
        const allCats = hasCats
          ? await prisma.category.findMany({ select: { id: true, parentId: true } })
          : [];
        const expandedCatIds = new Set<string>(camp.applicableCategoryIds);
        for (const c of allCats) {
          if (c.parentId && expandedCatIds.has(c.parentId)) expandedCatIds.add(c.id);
        }
        const scopeOr: Prisma.ProductWhereInput[] = [];
        if (hasProds) scopeOr.push({ id: { in: camp.applicableProductIds } });
        if (hasCats) scopeOr.push({ categoryId: { in: Array.from(expandedCatIds) } });
        where.AND = [...(Array.isArray(where.AND) ? where.AND : []), { OR: scopeOr }];
      }
    }
  }

  if (q) {
    where.AND = [
      {
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { shortDescription: { contains: q, mode: "insensitive" } },
          { description: { contains: q, mode: "insensitive" } },
          { brand: { contains: q, mode: "insensitive" } },
          { category: { name: { contains: q, mode: "insensitive" } } },
        ],
      },
    ];
  }

  if (categorySlug) {
    const cat = await prisma.category.findUnique({
      where: { slug: categorySlug },
      include: { children: { select: { id: true } } },
    });
    if (cat) {
      const catIds = [cat.id, ...cat.children.map((c) => c.id)];
      where.categoryId = { in: catIds };
    }
  }

  if (brand) {
    where.brand = { equals: brand, mode: "insensitive" };
  }

  if (minPrice !== null || maxPrice !== null) {
    where.sellingPricePaise = {
      ...(minPrice !== null && !Number.isNaN(minPrice) ? { gte: minPrice } : {}),
      ...(maxPrice !== null && !Number.isNaN(maxPrice) ? { lte: maxPrice } : {}),
    };
  }

  const variantFilter: Prisma.ProductVariantWhereInput = { isActive: true };
  let hasVariantFilter = false;

  if (size) {
    variantFilter.size = { equals: size, mode: "insensitive" };
    hasVariantFilter = true;
  }
  if (color) {
    variantFilter.colorName = { contains: color, mode: "insensitive" };
    hasVariantFilter = true;
  }
  if (inStockOnly) {
    variantFilter.stock = { gt: 0 };
    hasVariantFilter = true;
  }
  if (hasVariantFilter) {
    where.variants = { some: variantFilter };
  }

  let orderBy: Prisma.ProductOrderByWithRelationInput[] = [{ createdAt: "desc" }];
  if (sort === "price_asc") orderBy = [{ sellingPricePaise: "asc" }];
  else if (sort === "price_desc") orderBy = [{ sellingPricePaise: "desc" }];
  else if (sort === "popularity") orderBy = [{ popularityScore: "desc" }, { createdAt: "desc" }];

  const allMatching = await prisma.product.findMany({
    where,
    include: {
      category: { select: { id: true, name: true, slug: true } },
      images: { orderBy: { sortOrder: "asc" } },
      variants: { where: { isActive: true }, orderBy: { size: "asc" } },
    },
    orderBy,
  });

  // Discount filter and sort by discount percentage
  const filtered = allMatching.filter((p) => {
    if (minDiscount <= 0) return true;
    const pct =
      p.originalPricePaise > p.sellingPricePaise
        ? Math.round(((p.originalPricePaise - p.sellingPricePaise) / p.originalPricePaise) * 100)
        : 0;
    return pct >= minDiscount;
  });

  if (sort === "discount") {
    filtered.sort((a, b) => {
      const da =
        a.originalPricePaise > a.sellingPricePaise
          ? (a.originalPricePaise - a.sellingPricePaise) / a.originalPricePaise
          : 0;
      const db =
        b.originalPricePaise > b.sellingPricePaise
          ? (b.originalPricePaise - b.sellingPricePaise) / b.originalPricePaise
          : 0;
      return db - da;
    });
  }

  const total = filtered.length;
  const paginated = filtered.slice((page - 1) * limit, page * limit);

  // Available facet values for filter UI
  const facetSizes = sortSizeStrings(
    Array.from(new Set(allMatching.flatMap((p) => p.variants.map((v) => v.size))))
  );
  const facetColors = Array.from(
    new Map(
      allMatching.flatMap((p) =>
        p.variants.map((v) => [v.colorName, { name: v.colorName, hex: v.colorHex }])
      )
    ).values()
  );
  const facetBrands = Array.from(new Set(allMatching.map((p) => p.brand)));

  return NextResponse.json({
    campaign: activeCampaign,
    products: paginated,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    facets: {
      sizes: facetSizes,
      colors: facetColors,
      brands: facetBrands,
    },
  });
}
