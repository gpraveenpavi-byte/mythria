import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  InventoryChannel,
  InventoryMovementType,
  UserRole,
} from "@prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentUser, hasAdminPermission, logAdminAudit } from "@/lib/auth";
import { applyInventoryMutation } from "@/lib/inventory";
import { getClientIp, jsonError, verifySameOrigin } from "@/lib/security";

const movementActionSchema = z.object({
  type: z.enum([
    "OFFLINE_SALE",
    "RESTOCK",
    "RETURN_RESTOCK",
    "ADJUSTMENT",
    "DAMAGE_LOSS",
  ]),
  channel: z.enum(["ONLINE", "OFFLINE", "WAREHOUSE"]).optional(),
  storeLocationId: z.string().max(64).optional(),
  storeCity: z.string().max(80).optional(),
  reference: z.string().max(120).optional(),
  note: z.string().max(400).optional(),
  allowBelowZero: z.boolean().optional(),
  items: z
    .array(
      z
        .object({
          variantId: z.string().min(1).optional(),
          sku: z.string().min(1).optional(),
          quantity: z.number().int().min(1).max(10000).optional(),
          quantityDelta: z.number().int().min(-10000).max(10000).optional(),
          targetStock: z.number().int().min(0).max(100000).optional(),
          unitPriceRupees: z.number().min(0).max(1000000).optional(),
          lowStockThreshold: z.number().int().min(0).max(1000).optional(),
        })
        .refine((v) => Boolean(v.variantId || v.sku), {
          message: "Either variantId or sku is required.",
        })
    )
    .min(1)
    .max(100),
});

const thresholdPatchSchema = z
  .object({
    variantId: z.string().min(1).optional(),
    sku: z.string().min(1).optional(),
    lowStockThreshold: z.number().int().min(0).max(1000).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => Boolean(v.variantId || v.sku), {
    message: "Either variantId or sku is required.",
  });

async function requireInventoryActor(
  req: NextRequest,
  allowOrderOperator = false
): Promise<
  | { error: string; status: number }
  | { user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>; canCatalog: boolean; canOrders: boolean }
> {
  const user = await getCurrentUser(req);
  if (!user) return { error: "Authentication required", status: 401 };
  if (user.role !== UserRole.ADMIN) {
    return { error: "Insufficient permissions", status: 403 };
  }
  const canCatalog = hasAdminPermission(user, "products:write");
  const canOrders = hasAdminPermission(user, "orders:write");
  if (!canCatalog && !(allowOrderOperator && canOrders)) {
    return { error: "Insufficient permissions", status: 403 };
  }
  return { user, canCatalog, canOrders };
}

export async function GET(req: NextRequest) {
  const auth = await requireInventoryActor(req, true);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const sp = req.nextUrl.searchParams;
  const q = (sp.get("q") || "").trim().toLowerCase();
  const categoryId = (sp.get("categoryId") || "").trim();
  const stockStatus = (sp.get("stockStatus") || "all").toLowerCase();
  const channel = (sp.get("channel") || "all").toUpperCase();
  const movementType = (sp.get("movementType") || "all").toUpperCase();
  const storeCityFilter = (sp.get("storeCity") || "").trim();
  const movementLimit = Math.min(250, Math.max(10, Number(sp.get("movementLimit") || 80)));

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [allVariants, categories, stores, offlineTodayAgg, offline30dAgg, online30dAgg, citySalesAgg, movements] =
    await Promise.all([
      prisma.productVariant.findMany({
        orderBy: [{ stock: "asc" }, { product: { name: "asc" } }, { size: "asc" }],
        include: {
          product: {
            select: {
              id: true,
              name: true,
              slug: true,
              skuPrefix: true,
              status: true,
              sellingPricePaise: true,
              originalPricePaise: true,
              categoryId: true,
              category: {
                select: {
                  id: true,
                  name: true,
                  parentId: true,
                  parent: { select: { id: true, name: true } },
                },
              },
              images: {
                orderBy: { sortOrder: "asc" },
                take: 1,
                select: { url: true },
              },
            },
          },
        },
      }),
      prisma.category.findMany({
        orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
        select: {
          id: true,
          name: true,
          parentId: true,
          parent: { select: { name: true } },
        },
      }),
      prisma.storeLocation.findMany({
        where: { isActive: true },
        orderBy: [{ isDefault: "desc" }, { city: "asc" }, { name: "asc" }],
      }),
      prisma.inventoryMovement.aggregate({
        where: {
          type: InventoryMovementType.OFFLINE_SALE,
          createdAt: { gte: startOfToday },
        },
        _sum: { quantityDelta: true },
      }),
      prisma.inventoryMovement.aggregate({
        where: {
          type: InventoryMovementType.OFFLINE_SALE,
          createdAt: { gte: thirtyDaysAgo },
        },
        _sum: { quantityDelta: true },
      }),
      prisma.inventoryMovement.aggregate({
        where: {
          type: InventoryMovementType.ONLINE_ORDER,
          createdAt: { gte: thirtyDaysAgo },
        },
        _sum: { quantityDelta: true },
      }),
      prisma.inventoryMovement.groupBy({
        by: ["storeCity"],
        where: {
          type: InventoryMovementType.OFFLINE_SALE,
          createdAt: { gte: thirtyDaysAgo },
        },
        _sum: { quantityDelta: true },
      }),
      prisma.inventoryMovement.findMany({
        where: {
          ...(channel !== "ALL" && Object.values(InventoryChannel).includes(channel as InventoryChannel)
            ? { channel: channel as InventoryChannel }
            : {}),
          ...(movementType !== "ALL" &&
          Object.values(InventoryMovementType).includes(movementType as InventoryMovementType)
            ? { type: movementType as InventoryMovementType }
            : {}),
          ...(storeCityFilter
            ? { storeCity: { equals: storeCityFilter, mode: "insensitive" } }
            : {}),
          ...(q
            ? {
                OR: [
                  { reference: { contains: q, mode: "insensitive" } },
                  { note: { contains: q, mode: "insensitive" } },
                  { variant: { sku: { contains: q, mode: "insensitive" } } },
                  { product: { name: { contains: q, mode: "insensitive" } } },
                ],
              }
            : {}),
        },
        orderBy: { createdAt: "desc" },
        take: movementLimit,
        include: {
          variant: {
            select: {
              id: true,
              sku: true,
              size: true,
              colorName: true,
              colorHex: true,
            },
          },
          product: {
            select: {
              id: true,
              name: true,
              slug: true,
            },
          },
          order: {
            select: {
              orderNumber: true,
              customerName: true,
            },
          },
        },
      }),
    ]);

  let totalPhysicalUnits = 0;
  let totalReservedUnits = 0;
  let totalAvailableUnits = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let activeSkus = 0;
  let stockRetailValuePaise = 0;

  const enriched = allVariants.map((v) => {
    const availableStock = Math.max(0, v.stock - v.reservedStock);
    const stockState =
      availableStock <= 0
        ? ("OUT" as const)
        : availableStock <= v.lowStockThreshold
        ? ("LOW" as const)
        : ("HEALTHY" as const);
    const unitPricePaise = v.priceOverridePaise ?? v.product.sellingPricePaise;

    if (v.isActive) activeSkus += 1;
    totalPhysicalUnits += v.stock;
    totalReservedUnits += v.reservedStock;
    totalAvailableUnits += availableStock;
    if (stockState === "OUT") outOfStockCount += 1;
    else if (stockState === "LOW") lowStockCount += 1;
    stockRetailValuePaise += Math.max(0, v.stock) * unitPricePaise;

    return {
      id: v.id,
      sku: v.sku,
      size: v.size,
      colorName: v.colorName,
      colorHex: v.colorHex,
      stock: v.stock,
      reservedStock: v.reservedStock,
      availableStock,
      lowStockThreshold: v.lowStockThreshold,
      stockState,
      unitPricePaise,
      isActive: v.isActive,
      updatedAt: v.updatedAt,
      product: {
        id: v.product.id,
        name: v.product.name,
        slug: v.product.slug,
        skuPrefix: v.product.skuPrefix,
        status: v.product.status,
        categoryId: v.product.categoryId,
        categoryName: v.product.category.parent
          ? `${v.product.category.parent.name} → ${v.product.category.name}`
          : v.product.category.name,
        parentCategoryId: v.product.category.parentId,
        thumbnailUrl: v.product.images[0]?.url || null,
      },
    };
  });

  const filteredVariants = enriched.filter((v) => {
    if (categoryId) {
      const matchesCat =
        v.product.categoryId === categoryId || v.product.parentCategoryId === categoryId;
      if (!matchesCat) return false;
    }
    if (stockStatus === "out" && v.stockState !== "OUT") return false;
    if (stockStatus === "low" && v.stockState !== "LOW") return false;
    if (stockStatus === "attention" && v.stockState === "HEALTHY") return false;
    if (stockStatus === "healthy" && v.stockState !== "HEALTHY") return false;
    if (q) {
      const hay = `${v.sku} ${v.size} ${v.colorName} ${v.product.name} ${v.product.skuPrefix}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return NextResponse.json({
    summary: {
      totalSkus: allVariants.length,
      activeSkus,
      totalPhysicalUnits,
      totalReservedUnits,
      totalAvailableUnits,
      lowStockCount,
      outOfStockCount,
      stockRetailValuePaise,
      offlineUnitsSoldToday: Math.abs(offlineTodayAgg._sum.quantityDelta ?? 0),
      offlineUnitsSold30d: Math.abs(offline30dAgg._sum.quantityDelta ?? 0),
      onlineUnitsSold30d: Math.abs(online30dAgg._sum.quantityDelta ?? 0),
    },
    variants: filteredVariants,
    movements,
    stores,
    cityOfflineBreakdown: citySalesAgg.map((row) => ({
      city: row.storeCity || "Unspecified",
      unitsSold30d: Math.abs(row._sum.quantityDelta ?? 0),
    })),
    categories: categories.map((c) => ({
      id: c.id,
      name: c.parent ? `${c.parent.name} → ${c.name}` : c.name,
      parentId: c.parentId,
    })),
  });
}

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);

  try {
    const body = await req.json();
    const parsed = movementActionSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || "Invalid inventory payload.", 400);
    }

    const d = parsed.data;
    const isOperatorAllowed = d.type === "OFFLINE_SALE" || d.type === "RETURN_RESTOCK";
    const auth = await requireInventoryActor(req, isOperatorAllowed);
    if ("error" in auth) return jsonError(auth.error, auth.status);

    const resolvedChannel: InventoryChannel = d.channel
      ? (d.channel as InventoryChannel)
      : d.type === "OFFLINE_SALE"
      ? InventoryChannel.OFFLINE
      : InventoryChannel.WAREHOUSE;

    const resolvedStore = d.storeLocationId
      ? await prisma.storeLocation.findUnique({ where: { id: d.storeLocationId } })
      : null;
    const resolvedStoreCity = resolvedStore?.city || d.storeCity?.trim() || null;

    const results = await prisma.$transaction(async (tx) => {
      const createdMovements = [];

      for (const item of d.items) {
        const variant = item.variantId
          ? await tx.productVariant.findUnique({ where: { id: item.variantId } })
          : await tx.productVariant.findUnique({ where: { sku: item.sku!.trim().toUpperCase() } });

        if (!variant) {
          throw new Error(`SKU not found (${item.sku || item.variantId}).`);
        }

        if (typeof item.lowStockThreshold === "number") {
          await tx.productVariant.update({
            where: { id: variant.id },
            data: { lowStockThreshold: item.lowStockThreshold },
          });
        }

        let quantityDelta = 0;
        if (typeof item.targetStock === "number") {
          quantityDelta = item.targetStock - variant.stock;
        } else if (typeof item.quantityDelta === "number") {
          quantityDelta = item.quantityDelta;
        } else if (typeof item.quantity === "number") {
          quantityDelta =
            d.type === "OFFLINE_SALE" || d.type === "DAMAGE_LOSS"
              ? -Math.abs(item.quantity)
              : Math.abs(item.quantity);
        } else {
          throw new Error(`Quantity or targetStock is required for SKU ${variant.sku}.`);
        }

        if (quantityDelta === 0 && typeof item.lowStockThreshold === "number") {
          continue;
        }
        if (quantityDelta === 0) {
          throw new Error(`No stock change for SKU ${variant.sku}.`);
        }

        const applied = await applyInventoryMutation(tx, {
          variantId: variant.id,
          type: d.type as InventoryMovementType,
          channel: resolvedChannel,
          quantityDelta,
          reservedDelta: 0,
          storeLocationId: resolvedStore?.id || null,
          storeCity: resolvedStoreCity,
          actorId: auth.user.id,
          actorName: auth.user.name || auth.user.email || "Admin",
          unitPricePaise:
            typeof item.unitPriceRupees === "number"
              ? Math.round(item.unitPriceRupees * 100)
              : null,
          reference: d.reference?.trim() || null,
          note: d.note?.trim() || null,
          allowBelowZero: d.allowBelowZero ?? false,
          enforceAvailableCheck: d.type === "OFFLINE_SALE" || d.type === "DAMAGE_LOSS",
        });

        createdMovements.push(applied.movement);
      }

      return createdMovements;
    });

    await logAdminAudit({
      actorId: auth.user.id,
      action: `INVENTORY_${d.type}`,
      entityType: "InventoryMovement",
      entityId: results[0]?.id || "batch",
      metadata: {
        type: d.type,
        channel: resolvedChannel,
        reference: d.reference || null,
        itemCount: d.items.length,
      },
      ipAddress: getClientIp(req),
    });

    return NextResponse.json({
      success: true,
      movementsCount: results.length,
      movements: results,
    });
  } catch (err) {
    console.error("Inventory mutation error:", err);
    return jsonError(err instanceof Error ? err.message : "Could not update inventory.", 400);
  }
}

export async function PATCH(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireInventoryActor(req, false);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  try {
    const body = await req.json();
    const parsed = thresholdPatchSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || "Invalid variant settings.", 400);
    }

    const d = parsed.data;
    const existing = d.variantId
      ? await prisma.productVariant.findUnique({ where: { id: d.variantId } })
      : await prisma.productVariant.findUnique({ where: { sku: d.sku!.trim().toUpperCase() } });

    if (!existing) return jsonError("Variant not found.", 404);

    const updated = await prisma.productVariant.update({
      where: { id: existing.id },
      data: {
        ...(typeof d.lowStockThreshold === "number"
          ? { lowStockThreshold: d.lowStockThreshold }
          : {}),
        ...(typeof d.isActive === "boolean" ? { isActive: d.isActive } : {}),
      },
    });

    return NextResponse.json({ variant: updated });
  } catch (err) {
    console.error("Inventory patch error:", err);
    return jsonError("Could not update variant settings.", 400);
  }
}
