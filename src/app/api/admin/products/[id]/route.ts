import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ProductStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { logAdminAudit, requireAdmin } from "@/lib/auth";
import { getClientIp, jsonError, verifySameOrigin } from "@/lib/security";

const patchProductSchema = z.object({
  name: z.string().min(2).max(160).optional(),
  skuPrefix: z.string().min(2).max(40).optional(),
  brand: z.string().min(1).max(80).optional(),
  categoryId: z.string().optional(),
  shortDescription: z.string().max(300).optional(),
  description: z.string().optional(),
  specifications: z.record(z.string()).optional(),
  originalPriceRupees: z.number().positive().optional(),
  sellingPriceRupees: z.number().positive().optional(),
  isFeatured: z.boolean().optional(),
  isBestSeller: z.boolean().optional(),
  isTrending: z.boolean().optional(),
  isNewArrival: z.boolean().optional(),
  status: z.enum(["DRAFT", "SCHEDULED", "PUBLISHED", "ARCHIVED"]).optional(),
  publishAt: z.string().nullable().optional(),
  images: z
    .array(
      z.object({
        url: z.string().min(1),
        altText: z.string().optional(),
        isPrimary: z.boolean().optional(),
      })
    )
    .optional(),
  variants: z
    .array(
      z.object({
        id: z.string().optional(),
        sku: z.string().min(2),
        size: z.string().min(1),
        colorName: z.string().min(1),
        colorHex: z.string().default("#141413"),
        stock: z.number().int().min(0),
        isActive: z.boolean().default(true),
      })
    )
    .optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireAdmin("products:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const { id } = await context.params;
  try {
    const body = await req.json();
    const parsed = patchProductSchema.safeParse(body);
    if (!parsed.success) return jsonError("Invalid product update payload.", 400);

    const d = parsed.data;
    const updateData: Record<string, unknown> = {};
    if (d.name !== undefined) updateData.name = d.name;
    if (d.skuPrefix !== undefined) updateData.skuPrefix = d.skuPrefix;
    if (d.brand !== undefined) updateData.brand = d.brand;
    if (d.categoryId !== undefined) updateData.categoryId = d.categoryId;
    if (d.shortDescription !== undefined) updateData.shortDescription = d.shortDescription;
    if (d.description !== undefined) updateData.description = d.description;
    if (d.specifications !== undefined) updateData.specifications = d.specifications;
    if (d.originalPriceRupees !== undefined)
      updateData.originalPricePaise = Math.round(d.originalPriceRupees * 100);
    if (d.sellingPriceRupees !== undefined)
      updateData.sellingPricePaise = Math.round(d.sellingPriceRupees * 100);
    if (d.isFeatured !== undefined) updateData.isFeatured = d.isFeatured;
    if (d.isBestSeller !== undefined) updateData.isBestSeller = d.isBestSeller;
    if (d.isTrending !== undefined) updateData.isTrending = d.isTrending;
    if (d.isNewArrival !== undefined) updateData.isNewArrival = d.isNewArrival;
    if (d.status !== undefined) updateData.status = d.status as ProductStatus;
    if (d.publishAt !== undefined)
      updateData.publishAt = d.publishAt ? new Date(d.publishAt) : null;

    const updated = await prisma.$transaction(async (tx) => {
      await tx.product.update({ where: { id }, data: updateData });

      if (d.images) {
        await tx.productImage.deleteMany({ where: { productId: id } });
        await tx.productImage.createMany({
          data: d.images.map((img, idx) => ({
            productId: id,
            url: img.url,
            altText: img.altText || "",
            sortOrder: idx,
            isPrimary: img.isPrimary ?? idx === 0,
          })),
        });
      }

      if (d.variants) {
        const existing = await tx.productVariant.findMany({
          where: { productId: id },
          select: { id: true, sku: true, _count: { select: { orderItems: true } } },
        });
        const keptIds = new Set(d.variants.map((v) => v.id).filter(Boolean) as string[]);
        const keptSkus = new Set(d.variants.map((v) => v.sku));

        for (const oldVar of existing) {
          if (!keptIds.has(oldVar.id) && !keptSkus.has(oldVar.sku)) {
            if (oldVar._count.orderItems === 0) {
              await tx.productVariant.delete({ where: { id: oldVar.id } });
            } else {
              await tx.productVariant.update({
                where: { id: oldVar.id },
                data: { isActive: false },
              });
            }
          }
        }

        for (const v of d.variants) {
          const cleanSku = v.sku.trim().toUpperCase();
          if (v.id) {
            await tx.productVariant.update({
              where: { id: v.id },
              data: {
                sku: cleanSku,
                size: v.size,
                colorName: v.colorName,
                colorHex: v.colorHex,
                stock: v.stock,
                isActive: v.isActive,
              },
            });
          } else {
            const conflicting = await tx.productVariant.findUnique({
              where: { sku: cleanSku },
              select: { id: true, productId: true },
            });
            if (conflicting && conflicting.productId === id) {
              await tx.productVariant.update({
                where: { id: conflicting.id },
                data: {
                  size: v.size,
                  colorName: v.colorName,
                  colorHex: v.colorHex,
                  stock: v.stock,
                  isActive: v.isActive,
                },
              });
            } else {
              let safeSku = cleanSku;
              if (conflicting) {
                let seq = 2;
                while (
                  await tx.productVariant.findUnique({
                    where: { sku: safeSku },
                    select: { id: true },
                  })
                ) {
                  safeSku = `${cleanSku}-${seq}`;
                  seq += 1;
                }
              }
              await tx.productVariant.create({
                data: {
                  productId: id,
                  sku: safeSku,
                  size: v.size,
                  colorName: v.colorName,
                  colorHex: v.colorHex,
                  stock: v.stock,
                  isActive: v.isActive,
                },
              });
            }
          }
        }
      }

      return tx.product.findUnique({
        where: { id },
        include: { images: true, variants: true, category: true },
      });
    });

    await logAdminAudit({
      actorId: auth.user.id,
      action: "UPDATE_PRODUCT",
      entityType: "Product",
      entityId: id,
      ipAddress: getClientIp(req),
    });

    return NextResponse.json({ product: updated });
  } catch (err) {
    console.error("Update product error:", err);
    return jsonError("Could not update product.", 400);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireAdmin("products:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const { id } = await context.params;

  const orderCount = await prisma.orderItem.count({ where: { productId: id } });
  if (orderCount > 0) {
    // Archive safely instead of breaking historical order records
    await prisma.product.update({
      where: { id },
      data: { status: ProductStatus.ARCHIVED },
    });
    return NextResponse.json({ archived: true });
  }

  await prisma.product.delete({ where: { id } });
  await logAdminAudit({
    actorId: auth.user.id,
    action: "DELETE_PRODUCT",
    entityType: "Product",
    entityId: id,
    ipAddress: getClientIp(req),
  });
  return NextResponse.json({ deleted: true });
}
