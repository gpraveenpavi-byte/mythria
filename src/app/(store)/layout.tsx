import React from "react";
import { prisma } from "@/lib/db";
import { Header } from "@/components/store/Header";
import { Footer } from "@/components/store/Footer";
import { FestivalBannerStrip } from "@/components/store/FestivalBannerStrip";
import { FestivalInteractiveCanvas } from "@/components/store/FestivalInteractiveCanvas";
import { FestivalPromoPopup } from "@/components/store/FestivalPromoPopup";
import { FooterConfig } from "@/lib/footerConfig";
import {
  FESTIVAL_THEMES,
  resolveEffectiveFestivalTheme,
} from "@/lib/festivalThemes";
import { buildThemeCssVars, ThemeColors } from "@/lib/themeConfig";
import { CartDrawer } from "@/components/store/CartDrawer";
import { AuthModal } from "@/components/store/AuthModal";

export const dynamic = "force-dynamic";

export default async function StorefrontLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [categories, settings] = await Promise.all([
    prisma.category.findMany({
      where: { isActive: true, showInNav: true, parentId: null },
      include: {
        children: {
          where: { isActive: true, showInNav: true },
          orderBy: { displayOrder: "asc" },
          select: { id: true, name: true, slug: true },
        },
      },
      orderBy: { displayOrder: "asc" },
    }).catch(() => []),
    prisma.siteSetting.findUnique({ where: { id: "default" } }).catch(() => null),
  ]);

  const themeConfig = (settings?.themeConfig as Record<string, unknown>) || {};
  const festivalConfig = resolveEffectiveFestivalTheme(themeConfig);
  const isFestivalActive = festivalConfig.festivalKey !== "NONE" && festivalConfig.enabled !== false;
  const effectiveColors =
    isFestivalActive && festivalConfig.overrideColors
      ? {
          ...FESTIVAL_THEMES[festivalConfig.festivalKey].colors,
          ...(festivalConfig.customColors || {}),
        }
      : (themeConfig.colors as Partial<ThemeColors>) || null;
  const themeCss = buildThemeCssVars(effectiveColors);

  return (
    <div className="flex min-h-screen w-full max-w-full flex-col overflow-x-clip bg-mythria-ivory text-mythria-obsidian">
      <style dangerouslySetInnerHTML={{ __html: themeCss }} />
      <Header
        categories={categories}
        storeName={settings?.storeName || "MYTHRIA"}
        logoUrl={settings?.logoUrl}
        festivalKey={festivalConfig.festivalKey}
        festivalLogoUrl={festivalConfig.festivalLogoUrl}
        announcementEnabled={
          themeConfig.announcementEnabled === undefined
            ? true
            : Boolean(themeConfig.announcementEnabled)
        }
        announcementText={
          typeof themeConfig.announcementText === "string"
            ? themeConfig.announcementText
            : undefined
        }
        announcementHighlightCode={
          typeof themeConfig.announcementHighlightCode === "string"
            ? themeConfig.announcementHighlightCode
            : undefined
        }
        announcementLink={
          typeof themeConfig.announcementLink === "string"
            ? themeConfig.announcementLink
            : undefined
        }
        announcementBgColor={
          typeof themeConfig.announcementBgColor === "string"
            ? themeConfig.announcementBgColor
            : undefined
        }
        announcementTextColor={
          typeof themeConfig.announcementTextColor === "string"
            ? themeConfig.announcementTextColor
            : undefined
        }
        allCatalogEnabled={themeConfig.allCatalogEnabled !== false}
        allCatalogLabel={
          typeof themeConfig.allCatalogLabel === "string"
            ? themeConfig.allCatalogLabel
            : undefined
        }
        allCatalogLink={
          typeof themeConfig.allCatalogLink === "string" && themeConfig.allCatalogLink
            ? themeConfig.allCatalogLink
            : undefined
        }
        searchPlaceholder={
          typeof themeConfig.searchPlaceholder === "string"
            ? themeConfig.searchPlaceholder
            : undefined
        }
      />
      <FestivalBannerStrip config={festivalConfig} />
      <main className="flex-1 min-w-0 w-full">{children}</main>
      <Footer
        categories={categories}
        storeName={settings?.storeName || "MYTHRIA"}
        logoUrl={settings?.logoUrl}
        festivalKey={festivalConfig.festivalKey}
        festivalLogoUrl={festivalConfig.festivalLogoUrl}
        supportEmail={settings?.supportEmail}
        supportPhone={settings?.supportPhone}
        footerConfig={(themeConfig.footer as Partial<FooterConfig>) || null}
      />
      <CartDrawer />
      <AuthModal />
      <FestivalPromoPopup config={festivalConfig} />
      <FestivalInteractiveCanvas
        festivalKey={festivalConfig.festivalKey}
        enabled={isFestivalActive && festivalConfig.interactiveEffects !== false}
        ambientEnabled={festivalConfig.ambientEffects !== false}
        cursorEnabled={festivalConfig.cursorEffects !== false}
      />
    </div>
  );
}
