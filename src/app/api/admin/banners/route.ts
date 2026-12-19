import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { BannerPlacement } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { jsonError, verifySameOrigin } from "@/lib/security";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin("banners:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const banners = await prisma.banner.findMany({
    orderBy: [{ placement: "asc" }, { sortOrder: "asc" }],
  });
  return NextResponse.json({ banners });
}

const bannerSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(2).max(160),
  subtitle: z.string().max(300).nullable().optional(),
  promoText: z.string().max(100).nullable().optional(),
  ctaText: z.string().max(40).nullable().optional(),
  ctaLink: z.string().max(240).nullable().optional(),
  desktopImageUrl: z.string().min(1),
  mobileImageUrl: z.string().nullable().optional(),
  placement: z.enum(["HERO", "PROMO_TOP", "PROMO_MID", "FESTIVAL", "CATEGORY"]).default("HERO"),
  targetCategoryId: z.string().nullable().optional(),
  targetProductId: z.string().nullable().optional(),
  sortOrder: z.number().int().default(0),
  startsAt: z.string().nullable().optional(),
  endsAt: z.string().nullable().optional(),
  isActive: z.boolean().default(true),
});

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireAdmin("banners:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const body = await req.json();
  const parsed = bannerSchema.safeParse(body);
  if (!parsed.success) return jsonError("Invalid banner payload.", 400);
  const d = parsed.data;

  const banner = await prisma.banner.create({
    data: {
      title: d.title,
      subtitle: d.subtitle || null,
      promoText: d.promoText || null,
      ctaText: d.ctaText || "Shop Now",
      ctaLink: d.ctaLink || "/shop",
      desktopImageUrl: d.desktopImageUrl,
      mobileImageUrl: d.mobileImageUrl || null,
      placement: d.placement as BannerPlacement,
      targetCategoryId: d.targetCategoryId || null,
      targetProductId: d.targetProductId || null,
      sortOrder: d.sortOrder,
      startsAt: d.startsAt ? new Date(d.startsAt) : null,
      endsAt: d.endsAt ? new Date(d.endsAt) : null,
      isActive: d.isActive,
    },
  });

  return NextResponse.json({ banner }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireAdmin("banners:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const body = await req.json();
  const parsed = bannerSchema.partial().extend({ id: z.string().min(1) }).safeParse(body);
  if (!parsed.success) return jsonError("Invalid banner update.", 400);

  const { id, startsAt, endsAt, placement, ...rest } = parsed.data;
  const banner = await prisma.banner.update({
    where: { id },
    data: {
      ...rest,
      ...(placement ? { placement: placement as BannerPlacement } : {}),
      ...(startsAt !== undefined ? { startsAt: startsAt ? new Date(startsAt) : null } : {}),
      ...(endsAt !== undefined ? { endsAt: endsAt ? new Date(endsAt) : null } : {}),
    },
  });

  return NextResponse.json({ banner });
}

export async function DELETE(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireAdmin("banners:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const id = req.nextUrl.searchParams.get("id");
  if (!id) return jsonError("Banner ID required", 400);

  await prisma.banner.delete({ where: { id } });
  return NextResponse.json({ deleted: true });
}
