import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ProductStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { logAdminAudit, requireAdmin } from "@/lib/auth";
import { getClientIp, jsonError, slugify, verifySameOrigin } from "@/lib/security";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin("products:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const q = req.nextUrl.searchParams.get("q")?.trim() || "";
  const status = req.nextUrl.searchParams.get("status") || "";

  const products = await prisma.product.findMany({
    where: {
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { skuPrefix: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
      ...(status ? { status: status as ProductStatus } : {}),
    },
    include: {
      category: {
        select: {
          id: true,
          name: true,
          slug: true,
          parentId: true,
          parent: { select: { id: true, name: true, slug: true } },
        },
      },
      images: { orderBy: { sortOrder: "asc" } },
      variants: { orderBy: { size: "asc" } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ products });
}

const createProductSchema = z.object({
  name: z.string().min(2).max(160),
  slug: z.string().optional(),
  skuPrefix: z.string().min(2).max(40),
  brand: z.string().default("MYTHRIA"),
  categoryId: z.string().min(1),
  shortDescription: z.string().max(300).optional(),
  description: z.string().min(5),
  specifications: z.record(z.string()).optional().default({}),
  originalPriceRupees: z.number().positive(),
  sellingPriceRupees: z.number().positive(),
  isFeatured: z.boolean().default(false),
  isBestSeller: z.boolean().default(false),
  isTrending: z.boolean().default(false),
  isNewArrival: z.boolean().default(true),
  status: z.enum(["DRAFT", "SCHEDULED", "PUBLISHED", "ARCHIVED"]).default("PUBLISHED"),
  publishAt: z.string().nullable().optional(),
  images: z
    .array(
      z.object({
        url: z.string().min(1),
        altText: z.string().optional(),
        isPrimary: z.boolean().optional(),
      })
    )
    .default([]),
  variants: z
    .array(
      z.object({
        sku: z.string().min(2),
        size: z.string().min(1),
        colorName: z.string().min(1),
        colorHex: z.string().default("#141413"),
        stock: z.number().int().min(0),
      })
    )
    .min(1),
});

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireAdmin("products:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  try {
    const body = await req.json();
    const parsed = createProductSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError("Please fill all required product fields and at least one variant.", 400);
    }

    const d = parsed.data;
    const baseSlug = slugify(d.slug || d.name);
    const existingSlug = await prisma.product.findUnique({ where: { slug: baseSlug } });
    const finalSlug = existingSlug ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

    // Guarantee unique skuPrefix across separate colour products
    let finalSkuPrefix = d.skuPrefix.trim().toUpperCase().slice(0, 40);
    const samePrefixCount = await prisma.product.count({
      where: { skuPrefix: finalSkuPrefix },
    });
    if (samePrefixCount > 0) {
      for (let seq = 2; seq <= 99; seq += 1) {
        const suffix = `-${seq}`;
        const candidate = `${finalSkuPrefix.slice(0, 40 - suffix.length)}${suffix}`;
        const taken = await prisma.product.count({ where: { skuPrefix: candidate } });
        if (taken === 0) {
          finalSkuPrefix = candidate;
          break;
        }
      }
    }

    // Guarantee unique variant SKUs so same-name / different-colour products never hit P2002
    const requestedSkus = d.variants.map((v) => v.sku.trim().toUpperCase());
    const existingVariantRows = await prisma.productVariant.findMany({
      where: { sku: { in: requestedSkus } },
      select: { sku: true },
    });
    const usedSkus = new Set(existingVariantRows.map((v) => v.sku.toUpperCase()));

    const resolvedVariants = d.variants.map((v) => {
      const baseSku = v.sku.trim().toUpperCase();
      let candidate = baseSku;
      let suffixNum = 2;
      while (usedSkus.has(candidate)) {
        candidate = `${baseSku}-${suffixNum}`;
        suffixNum += 1;
      }
      usedSkus.add(candidate);
      return {
        sku: candidate,
        size: v.size,
        colorName: v.colorName,
        colorHex: v.colorHex,
        stock: v.stock,
        isActive: true,
      };
    });

    const product = await prisma.product.create({
      data: {
        name: d.name,
        slug: finalSlug,
        skuPrefix: finalSkuPrefix,
        brand: d.brand,
        categoryId: d.categoryId,
        shortDescription: d.shortDescription,
        description: d.description,
        specifications: d.specifications,
        originalPricePaise: Math.round(d.originalPriceRupees * 100),
        sellingPricePaise: Math.round(d.sellingPriceRupees * 100),
        isFeatured: d.isFeatured,
        isBestSeller: d.isBestSeller,
        isTrending: d.isTrending,
        isNewArrival: d.isNewArrival,
        status: d.status as ProductStatus,
        publishAt: d.publishAt ? new Date(d.publishAt) : new Date(),
        images: {
          create: d.images.map((img, idx) => ({
            url: img.url,
            altText: img.altText || d.name,
            sortOrder: idx,
            isPrimary: img.isPrimary ?? idx === 0,
          })),
        },
        variants: {
          create: resolvedVariants,
        },
      },
      include: { images: true, variants: true, category: true },
    });

    await logAdminAudit({
      actorId: auth.user.id,
      action: "CREATE_PRODUCT",
      entityType: "Product",
      entityId: product.id,
      metadata: { name: product.name, skuPrefix: product.skuPrefix },
      ipAddress: getClientIp(req),
    });

    return NextResponse.json({ product }, { status: 201 });
  } catch (err) {
    console.error("Create product error:", err);
    return jsonError("Could not create product. Ensure SKUs are unique.", 400);
  }
}
