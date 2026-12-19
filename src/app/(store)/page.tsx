import React from "react";
import { ProductStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { HomepageRenderer } from "@/components/store/HomepageRenderer";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const now = new Date();

  const [sections, banners, categories, campaigns, products, siteSetting] = await Promise.all([
    prisma.homepageSection
      .findMany({ where: { isEnabled: true }, orderBy: { sortOrder: "asc" } })
      .catch(() => []),
    prisma.banner
      .findMany({
        where: {
          isActive: true,
          AND: [
            { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
            { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
          ],
        },
        orderBy: { sortOrder: "asc" },
      })
      .catch(() => []),
    prisma.category
      .findMany({
        where: { isActive: true, parentId: null },
        orderBy: { displayOrder: "asc" },
      })
      .catch(() => []),
    prisma.campaign
      .findMany({
        where: { isActive: true, startsAt: { lte: now }, endsAt: { gte: now } },
        include: {
          coupons: {
            where: { isActive: true, startsAt: { lte: now }, endsAt: { gte: now } },
          },
        },
      })
      .catch(() => []),
    prisma.product
      .findMany({
        where: {
          OR: [
            { status: ProductStatus.PUBLISHED },
            { status: ProductStatus.SCHEDULED, publishAt: { lte: now } },
          ],
        },
        include: {
          category: { include: { parent: { select: { slug: true } } } },
          images: { orderBy: { sortOrder: "asc" } },
          variants: { where: { isActive: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 40,
      })
      .catch(() => []),
    prisma.siteSetting.findUnique({ where: { id: "default" } }).catch(() => null),
  ]);

  const enrichedProducts = products.map((p) => ({
    ...p,
    categorySlugPath: `${p.category.parent?.slug || ""}/${p.category.slug}`,
  }));

  const themeCfg = (siteSetting?.themeConfig as Record<string, unknown>) || {};
  const marqueeConfig = {
    enabled: themeCfg.marqueeEnabled === undefined ? true : Boolean(themeCfg.marqueeEnabled),
    text: typeof themeCfg.marqueeText === "string" ? themeCfg.marqueeText : "",
    link: typeof themeCfg.marqueeLink === "string" ? themeCfg.marqueeLink : "/shop",
  };
  const footerCfg = (themeCfg.footer as Record<string, unknown>) || {};
  const socialLinksCfg = (footerCfg.socialLinks as Record<string, string>) || {};
  const instagramProfileUrl =
    typeof socialLinksCfg.instagramUrl === "string" ? socialLinksCfg.instagramUrl : "";

  return (
    <HomepageRenderer
      sections={sections.map((s) => ({
        ...s,
        config: (s.config as Record<string, unknown>) || {},
      }))}
      banners={banners}
      categories={categories}
      campaigns={campaigns}
      products={enrichedProducts}
      marqueeConfig={marqueeConfig}
      instagramUrl={instagramProfileUrl}
    />
  );
}
