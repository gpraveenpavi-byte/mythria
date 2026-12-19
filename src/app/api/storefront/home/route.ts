import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  const now = new Date();

  const [categories, banners, sections, campaigns, settings] = await Promise.all([
    prisma.category.findMany({
      where: { isActive: true, showInNav: true, parentId: null },
      include: {
        children: {
          where: { isActive: true },
          orderBy: { displayOrder: "asc" },
        },
      },
      orderBy: { displayOrder: "asc" },
    }),
    prisma.banner.findMany({
      where: {
        isActive: true,
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
        ],
      },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.homepageSection.findMany({
      where: { isEnabled: true },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.campaign.findMany({
      where: {
        isActive: true,
        startsAt: { lte: now },
        endsAt: { gte: now },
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
    prisma.siteSetting.findUnique({ where: { id: "default" } }),
  ]);

  return NextResponse.json({
    categories,
    banners,
    sections,
    campaigns,
    settings,
  });
}
