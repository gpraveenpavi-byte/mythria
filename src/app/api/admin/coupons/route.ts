import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { CustomerEligibility, DiscountType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { jsonError, verifySameOrigin } from "@/lib/security";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin("campaigns:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const coupons = await prisma.coupon.findMany({
    include: { campaign: { select: { id: true, name: true, festivalType: true } } },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ coupons });
}

const couponSchema = z.object({
  code: z.string().min(3).max(32),
  title: z.string().min(2).max(120),
  description: z.string().max(300).optional(),
  campaignId: z.string().nullable().optional(),
  discountType: z.nativeEnum(DiscountType),
  discountValue: z.number().int().positive(), // % (1-90) or flat rupees (converted to paise if passed as rupees)
  isFlatInRupees: z.boolean().default(true),
  minOrderRupees: z.number().min(0).default(0),
  maxDiscountRupees: z.number().positive().nullable().optional(),
  usageLimit: z.number().int().positive().nullable().optional(),
  perUserLimit: z.number().int().positive().default(1),
  customerEligibility: z.nativeEnum(CustomerEligibility).default(CustomerEligibility.ALL),
  applicableCategoryIds: z.array(z.string()).default([]),
  applicableProductIds: z.array(z.string()).default([]),
  startsAt: z.string(),
  endsAt: z.string(),
  isActive: z.boolean().default(true),
});

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireAdmin("campaigns:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const body = await req.json();
  const parsed = couponSchema.safeParse(body);
  if (!parsed.success) return jsonError("Invalid coupon configuration.", 400);

  const d = parsed.data;
  const discountValue =
    d.discountType === DiscountType.FLAT && d.isFlatInRupees
      ? d.discountValue * 100
      : d.discountValue;

  const coupon = await prisma.coupon.create({
    data: {
      code: d.code.trim().toUpperCase(),
      title: d.title,
      description: d.description || null,
      campaignId: d.campaignId || null,
      discountType: d.discountType,
      discountValue,
      minOrderPaise: Math.round(d.minOrderRupees * 100),
      maxDiscountPaise: d.maxDiscountRupees ? Math.round(d.maxDiscountRupees * 100) : null,
      usageLimit: d.usageLimit || null,
      perUserLimit: d.perUserLimit,
      customerEligibility: d.customerEligibility,
      applicableCategoryIds: d.applicableCategoryIds,
      applicableProductIds: d.applicableProductIds,
      startsAt: new Date(d.startsAt),
      endsAt: new Date(d.endsAt),
      isActive: d.isActive,
    },
  });

  return NextResponse.json({ coupon }, { status: 201 });
}

const couponPatchSchema = z.object({
  id: z.string().min(1),
  code: z.string().min(3).max(32).optional(),
  title: z.string().min(2).max(120).optional(),
  description: z.string().max(300).nullable().optional(),
  campaignId: z.string().nullable().optional(),
  discountType: z.nativeEnum(DiscountType).optional(),
  discountValue: z.number().int().positive().optional(),
  isFlatInRupees: z.boolean().optional(),
  minOrderRupees: z.number().min(0).optional(),
  maxDiscountRupees: z.number().positive().nullable().optional(),
  usageLimit: z.number().int().positive().nullable().optional(),
  perUserLimit: z.number().int().positive().optional(),
  customerEligibility: z.nativeEnum(CustomerEligibility).optional(),
  applicableCategoryIds: z.array(z.string()).optional(),
  applicableProductIds: z.array(z.string()).optional(),
  startsAt: z.string().optional(),
  endsAt: z.string().optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireAdmin("campaigns:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  try {
    const body = await req.json();
    const parsed = couponPatchSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || "Invalid coupon update.", 400);
    }

    const d = parsed.data;
    const existing = await prisma.coupon.findUnique({ where: { id: d.id } });
    if (!existing) return jsonError("Coupon not found.", 404);

    const nextType = d.discountType ?? existing.discountType;
    const nextVal =
      d.discountValue !== undefined
        ? nextType === DiscountType.FLAT && d.isFlatInRupees !== false
          ? d.discountValue * 100
          : d.discountValue
        : undefined;

    const coupon = await prisma.coupon.update({
      where: { id: d.id },
      data: {
        ...(d.code !== undefined ? { code: d.code.trim().toUpperCase() } : {}),
        ...(d.title !== undefined ? { title: d.title.trim() } : {}),
        ...(d.description !== undefined ? { description: d.description?.trim() || null } : {}),
        ...(d.campaignId !== undefined ? { campaignId: d.campaignId || null } : {}),
        ...(d.discountType !== undefined ? { discountType: d.discountType } : {}),
        ...(nextVal !== undefined ? { discountValue: nextVal } : {}),
        ...(d.minOrderRupees !== undefined
          ? { minOrderPaise: Math.round(d.minOrderRupees * 100) }
          : {}),
        ...(d.maxDiscountRupees !== undefined
          ? {
              maxDiscountPaise: d.maxDiscountRupees
                ? Math.round(d.maxDiscountRupees * 100)
                : null,
            }
          : {}),
        ...(d.usageLimit !== undefined ? { usageLimit: d.usageLimit } : {}),
        ...(d.perUserLimit !== undefined ? { perUserLimit: d.perUserLimit } : {}),
        ...(d.customerEligibility !== undefined
          ? { customerEligibility: d.customerEligibility }
          : {}),
        ...(d.applicableCategoryIds !== undefined
          ? { applicableCategoryIds: d.applicableCategoryIds }
          : {}),
        ...(d.applicableProductIds !== undefined
          ? { applicableProductIds: d.applicableProductIds }
          : {}),
        ...(d.startsAt ? { startsAt: new Date(d.startsAt) } : {}),
        ...(d.endsAt ? { endsAt: new Date(d.endsAt) } : {}),
        ...(d.isActive !== undefined ? { isActive: d.isActive } : {}),
      },
    });
    return NextResponse.json({ coupon });
  } catch (err) {
    console.error("Patch coupon error:", err);
    return jsonError("Could not update coupon (code may already exist).", 400);
  }
}

export async function DELETE(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireAdmin("campaigns:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const id = req.nextUrl.searchParams.get("id");
  if (!id) return jsonError("Coupon ID required", 400);
  await prisma.coupon.delete({ where: { id } });
  return NextResponse.json({ deleted: true });
}
