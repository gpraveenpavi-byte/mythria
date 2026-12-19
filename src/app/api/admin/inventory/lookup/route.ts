import { NextRequest, NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentUser, hasAdminPermission } from "@/lib/auth";
import { jsonError } from "@/lib/security";

function extractLookupCode(raw: string): { skuCandidate: string; slugCandidate: string | null } {
  const trimmed = raw.trim();
  if (!trimmed) return { skuCandidate: "", slugCandidate: null };

  // JSON payload e.g. {"sku":"MYT-MK-001-SLT-L"}
  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as { sku?: string };
      if (parsed.sku) return { skuCandidate: parsed.sku.trim().toUpperCase(), slugCandidate: null };
    } catch {
      // fall through
    }
  }

  // Prefixed QR format e.g. MYTHRIA:MYT-MK-001-SLT-L
  if (trimmed.toUpperCase().startsWith("MYTHRIA:")) {
    return { skuCandidate: trimmed.slice(8).trim().toUpperCase(), slugCandidate: null };
  }

  // Product URL e.g. https://mythria.in/product/slug?sku=MYT-...
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("/product/")) {
    try {
      const u = new URL(trimmed.startsWith("/") ? `https://mythria.in${trimmed}` : trimmed);
      const skuParam = u.searchParams.get("sku");
      const slugMatch = u.pathname.match(/\/product\/([^/?#]+)/i);
      return {
        skuCandidate: skuParam ? skuParam.trim().toUpperCase() : "",
        slugCandidate: slugMatch?.[1] || null,
      };
    } catch {
      // fall through
    }
  }

  return { skuCandidate: trimmed.toUpperCase(), slugCandidate: null };
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser(req);
  if (!user) return jsonError("Authentication required", 401);
  if (
    user.role !== UserRole.ADMIN ||
    (!hasAdminPermission(user, "products:write") &&
      !hasAdminPermission(user, "orders:write"))
  ) {
    return jsonError("Insufficient permissions", 403);
  }

  const rawCode = req.nextUrl.searchParams.get("code") || "";
  const { skuCandidate, slugCandidate } = extractLookupCode(rawCode);
  if (!skuCandidate && !slugCandidate) {
    return jsonError("Provide a SKU, QR payload, or product code.", 400);
  }

  const variantSelect = {
    id: true,
    sku: true,
    size: true,
    colorName: true,
    colorHex: true,
    stock: true,
    reservedStock: true,
    lowStockThreshold: true,
    priceOverridePaise: true,
    isActive: true,
    product: {
      select: {
        id: true,
        name: true,
        slug: true,
        skuPrefix: true,
        sellingPricePaise: true,
        originalPricePaise: true,
        status: true,
        category: {
          select: {
            id: true,
            name: true,
            parent: { select: { name: true } },
          },
        },
        images: {
          orderBy: { sortOrder: "asc" as const },
          take: 1,
          select: { url: true },
        },
      },
    },
  };

  if (skuCandidate) {
    const exactVariant = await prisma.productVariant.findUnique({
      where: { sku: skuCandidate },
      select: variantSelect,
    });

    if (exactVariant) {
      const availableStock = Math.max(0, exactVariant.stock - exactVariant.reservedStock);
      return NextResponse.json({
        matchType: "VARIANT",
        decodedCode: skuCandidate,
        variant: {
          id: exactVariant.id,
          sku: exactVariant.sku,
          size: exactVariant.size,
          colorName: exactVariant.colorName,
          colorHex: exactVariant.colorHex,
          stock: exactVariant.stock,
          reservedStock: exactVariant.reservedStock,
          availableStock,
          lowStockThreshold: exactVariant.lowStockThreshold,
          unitPricePaise:
            exactVariant.priceOverridePaise ?? exactVariant.product.sellingPricePaise,
          product: {
            id: exactVariant.product.id,
            name: exactVariant.product.name,
            slug: exactVariant.product.slug,
            skuPrefix: exactVariant.product.skuPrefix,
            categoryName: exactVariant.product.category.parent
              ? `${exactVariant.product.category.parent.name} → ${exactVariant.product.category.name}`
              : exactVariant.product.category.name,
            thumbnailUrl: exactVariant.product.images[0]?.url || null,
          },
        },
      });
    }
  }

  // Fallback: match by product skuPrefix, slug, or partial SKU
  const product = await prisma.product.findFirst({
    where: slugCandidate
      ? { slug: slugCandidate }
      : {
          OR: [
            { skuPrefix: { equals: skuCandidate, mode: "insensitive" } },
            { variants: { some: { sku: { contains: skuCandidate, mode: "insensitive" } } } },
          ],
        },
    select: {
      id: true,
      name: true,
      slug: true,
      skuPrefix: true,
      sellingPricePaise: true,
      category: {
        select: { name: true, parent: { select: { name: true } } },
      },
      images: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } },
      variants: {
        orderBy: { size: "asc" },
        select: {
          id: true,
          sku: true,
          size: true,
          colorName: true,
          colorHex: true,
          stock: true,
          reservedStock: true,
          lowStockThreshold: true,
          priceOverridePaise: true,
        },
      },
    },
  });

  if (!product) {
    return NextResponse.json({
      matchType: "NONE",
      decodedCode: skuCandidate || slugCandidate,
      variant: null,
      variants: [],
    });
  }

  const mappedVariants = product.variants.map((v) => ({
    id: v.id,
    sku: v.sku,
    size: v.size,
    colorName: v.colorName,
    colorHex: v.colorHex,
    stock: v.stock,
    reservedStock: v.reservedStock,
    availableStock: Math.max(0, v.stock - v.reservedStock),
    lowStockThreshold: v.lowStockThreshold,
    unitPricePaise: v.priceOverridePaise ?? product.sellingPricePaise,
    product: {
      id: product.id,
      name: product.name,
      slug: product.slug,
      skuPrefix: product.skuPrefix,
      categoryName: product.category.parent
        ? `${product.category.parent.name} → ${product.category.name}`
        : product.category.name,
      thumbnailUrl: product.images[0]?.url || null,
    },
  }));

  return NextResponse.json({
    matchType: "PRODUCT_VARIANTS",
    decodedCode: skuCandidate || slugCandidate,
    variant: mappedVariants[0] || null,
    variants: mappedVariants,
  });
}
