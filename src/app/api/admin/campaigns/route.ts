import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { CustomerEligibility, DiscountType, FestivalType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { jsonError, slugify, verifySameOrigin } from "@/lib/security";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin("campaigns:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const [campaigns, categories, products] = await Promise.all([
    prisma.campaign.findMany({
      include: { coupons: true },
      orderBy: { startsAt: "desc" },
    }),
    prisma.category.findMany({
      where: { isActive: true },
      orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        slug: true,
        parentId: true,
        parent: { select: { name: true } },
      },
    }),
    prisma.product.findMany({
      where: { status: { in: ["PUBLISHED", "SCHEDULED", "DRAFT"] } },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        skuPrefix: true,
        sellingPricePaise: true,
        categoryId: true,
        category: { select: { name: true } },
      },
    }),
  ]);

  return NextResponse.json({
    campaigns,
    categories: categories.map((c) => ({
      id: c.id,
      name: c.parent ? `${c.parent.name} → ${c.name}` : c.name,
      slug: c.slug,
      parentId: c.parentId,
    })),
    products,
  });
}

const campaignSchema = z.object({
  name: z.string().min(2).max(120),
  festivalType: z.nativeEnum(FestivalType),
  description: z.string().max(400).optional(),
  badgeText: z.string().max(40).optional(),
  bannerImageDesktop: z.string().optional(),
  bannerImageMobile: z.string().optional(),
  discountType: z.enum(["PERCENTAGE", "FLAT"]).default("PERCENTAGE"),
  discountValue: z.number().min(0).max(100000).default(0),
  couponCode: z.string().max(40).optional().or(z.literal("")),
  minOrderRupees: z.number().min(0).optional().default(0),
  maxDiscountRupees: z.number().positive().nullable().optional().default(null),
  usageLimit: z.number().int().positive().nullable().optional().default(null),
  perUserLimit: z.number().int().positive().optional().default(1),
  customerEligibility: z.nativeEnum(CustomerEligibility).optional().default(CustomerEligibility.ALL),
  applicableCategoryIds: z.array(z.string()).optional().default([]),
  applicableProductIds: z.array(z.string()).optional().default([]),
  startsAt: z.string(),
  endsAt: z.string(),
  isActive: z.boolean().default(true),
});

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireAdmin("campaigns:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  try {
    const body = await req.json();
    const parsed = campaignSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || "Invalid campaign payload.", 400);
    }

    const d = parsed.data;
    const slug = `${slugify(d.name)}-${Date.now().toString().slice(-4)}`;
    const normalizedCode = d.couponCode?.trim().toUpperCase() || null;
    const storedDiscountValue =
      d.discountType === "FLAT" ? Math.round(d.discountValue * 100) : Math.round(d.discountValue);

    const campaign = await prisma.campaign.create({
      data: {
        name: d.name.trim(),
        slug,
        festivalType: d.festivalType,
        description: d.description?.trim() || null,
        badgeText: d.badgeText?.trim() || null,
        bannerImageDesktop: d.bannerImageDesktop || "/images/placeholders/promo-festive.svg",
        bannerImageMobile: d.bannerImageMobile || "/images/placeholders/promo-festive.svg",
        discountType: d.discountType as DiscountType,
        discountValue: storedDiscountValue,
        couponCode: normalizedCode,
        applicableCategoryIds: d.applicableCategoryIds,
        applicableProductIds: d.applicableProductIds,
        startsAt: new Date(d.startsAt),
        endsAt: new Date(d.endsAt),
        isActive: d.isActive,
      },
    });

    // If campaign includes a promo code and discount value, auto-create/link matching Coupon
    if (normalizedCode && storedDiscountValue > 0) {
      const minOrderPaise = Math.round((d.minOrderRupees || 0) * 100);
      const maxDiscountPaise = d.maxDiscountRupees ? Math.round(d.maxDiscountRupees * 100) : null;
      await prisma.coupon.upsert({
        where: { code: normalizedCode },
        update: {
          title: d.name.trim(),
          campaignId: campaign.id,
          discountType: d.discountType as DiscountType,
          discountValue: storedDiscountValue,
          minOrderPaise,
          maxDiscountPaise,
          usageLimit: d.usageLimit,
          perUserLimit: d.perUserLimit,
          customerEligibility: d.customerEligibility,
          applicableCategoryIds: d.applicableCategoryIds,
          applicableProductIds: d.applicableProductIds,
          startsAt: new Date(d.startsAt),
          endsAt: new Date(d.endsAt),
          isActive: d.isActive,
        },
        create: {
          code: normalizedCode,
          title: d.name.trim(),
          description: d.description?.trim() || `Offer code for ${d.name}`,
          campaignId: campaign.id,
          discountType: d.discountType as DiscountType,
          discountValue: storedDiscountValue,
          minOrderPaise,
          maxDiscountPaise,
          usageLimit: d.usageLimit,
          perUserLimit: d.perUserLimit,
          customerEligibility: d.customerEligibility,
          applicableCategoryIds: d.applicableCategoryIds,
          applicableProductIds: d.applicableProductIds,
          startsAt: new Date(d.startsAt),
          endsAt: new Date(d.endsAt),
          isActive: d.isActive,
        },
      });
    }

    return NextResponse.json({ campaign }, { status: 201 });
  } catch (err) {
    console.error("Create campaign error:", err);
    return jsonError("Could not create campaign.", 400);
  }
}

export async function PATCH(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireAdmin("campaigns:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  try {
    const body = await req.json();
    const id = String(body.id || "");
    if (!id) return jsonError("Campaign ID required", 400);

    const discountType =
      body.discountType === "FLAT" || body.discountType === "PERCENTAGE"
        ? (body.discountType as DiscountType)
        : undefined;
    const rawVal =
      body.discountValue !== undefined ? Number(body.discountValue) : undefined;
    const storedDiscountValue =
      rawVal !== undefined && Number.isFinite(rawVal)
        ? discountType === "FLAT"
          ? Math.round(rawVal * 100)
          : Math.round(rawVal)
        : undefined;
    const normalizedCode =
      body.couponCode !== undefined
        ? String(body.couponCode || "").trim().toUpperCase() || null
        : undefined;

    const campaign = await prisma.campaign.update({
      where: { id },
      data: {
        ...(body.isActive !== undefined ? { isActive: Boolean(body.isActive) } : {}),
        ...(body.name ? { name: String(body.name).trim() } : {}),
        ...(body.festivalType ? { festivalType: body.festivalType as FestivalType } : {}),
        ...(body.description !== undefined
          ? { description: String(body.description || "").trim() || null }
          : {}),
        ...(body.badgeText !== undefined
          ? { badgeText: String(body.badgeText || "").trim() || null }
          : {}),
        ...(body.bannerImageDesktop !== undefined
          ? { bannerImageDesktop: String(body.bannerImageDesktop || "").trim() || null }
          : {}),
        ...(body.bannerImageMobile !== undefined
          ? { bannerImageMobile: String(body.bannerImageMobile || "").trim() || null }
          : {}),
        ...(discountType !== undefined ? { discountType } : {}),
        ...(storedDiscountValue !== undefined ? { discountValue: storedDiscountValue } : {}),
        ...(normalizedCode !== undefined ? { couponCode: normalizedCode } : {}),
        ...(Array.isArray(body.applicableCategoryIds)
          ? { applicableCategoryIds: body.applicableCategoryIds }
          : {}),
        ...(Array.isArray(body.applicableProductIds)
          ? { applicableProductIds: body.applicableProductIds }
          : {}),
        ...(body.startsAt ? { startsAt: new Date(body.startsAt) } : {}),
        ...(body.endsAt ? { endsAt: new Date(body.endsAt) } : {}),
      },
    });

    if (campaign.couponCode && campaign.discountValue > 0) {
      const hasLimitFields =
        body.minOrderRupees !== undefined ||
        body.maxDiscountRupees !== undefined ||
        body.usageLimit !== undefined ||
        body.perUserLimit !== undefined ||
        body.customerEligibility !== undefined;
      const minOrderPaise =
        body.minOrderRupees !== undefined ? Math.round(Number(body.minOrderRupees) * 100) : undefined;
      const maxDiscountPaise =
        body.maxDiscountRupees !== undefined
          ? body.maxDiscountRupees
            ? Math.round(Number(body.maxDiscountRupees) * 100)
            : null
          : undefined;
      const usageLimit =
        body.usageLimit !== undefined
          ? body.usageLimit
            ? Math.max(1, Math.round(Number(body.usageLimit)))
            : null
          : undefined;
      const perUserLimit =
        body.perUserLimit !== undefined
          ? Math.max(1, Math.round(Number(body.perUserLimit)))
          : undefined;
      const customerEligibility = body.customerEligibility as CustomerEligibility | undefined;

      await prisma.coupon.upsert({
        where: { code: campaign.couponCode },
        update: {
          title: campaign.name,
          campaignId: campaign.id,
          discountType: campaign.discountType,
          discountValue: campaign.discountValue,
          ...(minOrderPaise !== undefined ? { minOrderPaise } : {}),
          ...(maxDiscountPaise !== undefined ? { maxDiscountPaise } : {}),
          ...(usageLimit !== undefined ? { usageLimit } : {}),
          ...(perUserLimit !== undefined ? { perUserLimit } : {}),
          ...(customerEligibility !== undefined ? { customerEligibility } : {}),
          applicableCategoryIds: campaign.applicableCategoryIds,
          applicableProductIds: campaign.applicableProductIds,
          startsAt: campaign.startsAt,
          endsAt: campaign.endsAt,
          isActive: campaign.isActive,
        },
        create: {
          code: campaign.couponCode,
          title: campaign.name,
          campaignId: campaign.id,
          discountType: campaign.discountType,
          discountValue: campaign.discountValue,
          ...(hasLimitFields
            ? {
                minOrderPaise: minOrderPaise ?? 0,
                maxDiscountPaise: maxDiscountPaise ?? null,
                usageLimit: usageLimit ?? null,
                perUserLimit: perUserLimit ?? 1,
                customerEligibility: customerEligibility ?? CustomerEligibility.ALL,
              }
            : {}),
          applicableCategoryIds: campaign.applicableCategoryIds,
          applicableProductIds: campaign.applicableProductIds,
          startsAt: campaign.startsAt,
          endsAt: campaign.endsAt,
          isActive: campaign.isActive,
        },
      });
    }

    return NextResponse.json({ campaign });
  } catch (err) {
    console.error("Patch campaign error:", err);
    return jsonError("Could not update campaign.", 400);
  }
}

export async function DELETE(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireAdmin("campaigns:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const id = req.nextUrl.searchParams.get("id");
  if (!id) return jsonError("Campaign ID required", 400);

  await prisma.campaign.delete({ where: { id } });
  return NextResponse.json({ deleted: true });
}
