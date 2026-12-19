import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser, hasAdminPermission, requireAdmin } from "@/lib/auth";
import { jsonError, verifySameOrigin } from "@/lib/security";
import { doDateRangesOverlap } from "@/lib/festivalThemes";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin("analytics:read", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const settings = await prisma.siteSetting.findUnique({ where: { id: "default" } });
  return NextResponse.json({ settings });
}

const FESTIVAL_KEYS_ENUM = z.enum([
  "NONE",
  "DIWALI",
  "PONGAL",
  "TAMIL_NEW_YEAR",
  "HOLI",
  "ONAM",
  "NAVRATRI",
  "EID",
  "RAKSHA_BANDHAN",
  "INDEPENDENCE_DAY",
  "CHRISTMAS",
  "NEW_YEAR",
  "VALENTINES_DAY",
  "WOMENS_DAY",
]);

const festivalConfigSchema = z.object({
  festivalKey: FESTIVAL_KEYS_ENUM,
  enabled: z.boolean().optional(),
  overrideColors: z.boolean().optional(),
  interactiveEffects: z.boolean().optional(),
  ambientEffects: z.boolean().optional(),
  cursorEffects: z.boolean().optional(),
  startsAt: z.string().max(40).nullable().optional(),
  endsAt: z.string().max(40).nullable().optional(),
  festivalLogoUrl: z.string().max(600).nullable().optional(),
  desktopBannerUrl: z.string().max(600).nullable().optional(),
  mobileBannerUrl: z.string().max(600).nullable().optional(),
  popupEnabled: z.boolean().optional(),
  popupTitle: z.string().max(180).optional(),
  popupCode: z.string().max(40).optional(),
  customColors: z
    .object({
      background: z.string().max(20).optional(),
      foreground: z.string().max(20).optional(),
      surface: z.string().max(20).optional(),
      border: z.string().max(20).optional(),
      accent: z.string().max(20).optional(),
      accentLight: z.string().max(20).optional(),
      saleAccent: z.string().max(20).optional(),
    })
    .nullable()
    .optional(),
  customHeadline: z.string().max(180).optional(),
  customSubtext: z.string().max(240).optional(),
  ctaLabel: z.string().max(50).optional(),
  ctaHref: z.string().max(200).optional(),
});

const settingsSchema = z.object({
  storeName: z.string().min(2).max(60).optional(),
  tagline: z.string().max(160).optional(),
  logoUrl: z.string().nullable().optional(),
  supportEmail: z.string().email().optional(),
  supportPhone: z.string().min(8).max(20).optional(),
  sellerState: z.string().min(2).max(60).optional(),
  sellerGstin: z.string().max(20).optional(),
  gstEnabled: z.boolean().optional(),
  festivalTheme: festivalConfigSchema.optional(),
  scheduledThemes: z
    .array(
      z.object({
        id: z.string().min(1),
        festivalKey: FESTIVAL_KEYS_ENUM.exclude(["NONE"]),
        name: z.string().max(100).optional(),
        startsAt: z.string().min(4),
        endsAt: z.string().min(4),
        enabled: z.boolean(),
        config: festivalConfigSchema,
      })
    )
    .optional(),
  sellerAddress: z.string().max(300).optional(),
  freeShippingEnabled: z.boolean().optional(),
  freeShippingThresholdRupees: z.number().min(0).optional(),
  flatShippingRupees: z.number().min(0).optional(),
  codEnabled: z.boolean().optional(),
  codShippingEnabled: z.boolean().optional(),
  codExtraFeeRupees: z.number().min(0).optional(),
  codFreeThresholdEnabled: z.boolean().optional(),
  shippingMode: z.enum(["MANUAL", "SHIPROCKET"]).optional(),
  announcementEnabled: z.boolean().optional(),
  announcementText: z.string().max(240).optional(),
  announcementHighlightCode: z.string().max(40).optional(),
  announcementLink: z.string().max(240).optional(),
  announcementBgColor: z.string().max(20).optional(),
  announcementTextColor: z.string().max(20).optional(),
  marqueeEnabled: z.boolean().optional(),
  marqueeText: z.string().max(400).optional(),
  marqueeLink: z.string().max(240).optional(),
  allCatalogEnabled: z.boolean().optional(),
  allCatalogLabel: z.string().min(1).max(40).optional(),
  allCatalogLink: z.string().max(240).optional(),
  searchPlaceholder: z.string().max(120).optional(),
  chatbotEnabled: z.boolean().optional(),
  chatbotTitle: z.string().min(1).max(60).optional(),
  chatbotSubtitle: z.string().max(100).optional(),
  chatbotButtonLabel: z.string().min(1).max(40).optional(),
  chatbotWelcome: z.string().max(300).optional(),
  chatbotKnowledge: z.string().max(4000).optional(),
  themeColors: z
    .object({
      background: z.string().max(20).optional(),
      foreground: z.string().max(20).optional(),
      secondaryText: z.string().max(20).optional(),
      mutedText: z.string().max(20).optional(),
      surface: z.string().max(20).optional(),
      border: z.string().max(20).optional(),
      accent: z.string().max(20).optional(),
      accentLight: z.string().max(20).optional(),
      saleAccent: z.string().max(20).optional(),
      successAccent: z.string().max(20).optional(),
    })
    .optional(),
  footerConfig: z
    .object({
      brandBio: z.string().max(500).optional(),
      originLine: z.string().max(160).optional(),
      col1Title: z.string().max(80).optional(),
      newArrivalsLabel: z.string().max(80).optional(),
      offersLabel: z.string().max(80).optional(),
      col2Title: z.string().max(80).optional(),
      conciergeLinks: z
        .array(z.object({ label: z.string().min(1).max(100), href: z.string().min(1).max(240) }))
        .optional(),
      col3Title: z.string().max(80).optional(),
      supportHours: z.string().max(120).optional(),
      trustBadges: z.array(z.string().min(1).max(60)).optional(),
      copyrightText: z.string().max(200).optional(),
      bottomTagline: z.string().max(240).optional(),
      socialLinks: z
        .object({
          instagramUrl: z.string().max(400).optional(),
          facebookUrl: z.string().max(400).optional(),
          youtubeUrl: z.string().max(400).optional(),
          whatsappUrl: z.string().max(400).optional(),
        })
        .optional(),
      androidAppEnabled: z.boolean().optional(),
      androidAppLabel: z.string().max(80).optional(),
      androidAppSubtext: z.string().max(120).optional(),
      androidAppUrl: z.string().max(400).optional(),
    })
    .optional(),
});

export async function PATCH(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const currentUser = await getCurrentUser(req);
  if (!currentUser || currentUser.role !== "ADMIN") {
    return jsonError("Authentication required", 401);
  }

  const body = await req.json();
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) return jsonError("Invalid settings payload.", 400);

  const storefrontContentOnlyKeys = new Set([
    "announcementEnabled",
    "announcementText",
    "announcementHighlightCode",
    "announcementLink",
    "announcementBgColor",
    "announcementTextColor",
    "marqueeEnabled",
    "marqueeText",
    "marqueeLink",
    "footerConfig",
    "supportEmail",
    "supportPhone",
    "chatbotEnabled",
    "chatbotTitle",
    "chatbotSubtitle",
    "chatbotButtonLabel",
    "chatbotWelcome",
    "chatbotKnowledge",
    "themeColors",
    "festivalTheme",
    "scheduledThemes",
  ]);
  const isContentOnly = Object.keys(parsed.data).every((k) =>
    storefrontContentOnlyKeys.has(k)
  );

  const canWrite = isContentOnly
    ? hasAdminPermission(currentUser, "banners:write") ||
      hasAdminPermission(currentUser, "settings:write")
    : hasAdminPermission(currentUser, "settings:write");

  if (!canWrite) {
    return jsonError("Insufficient permissions", 403);
  }

  const {
    freeShippingEnabled,
    freeShippingThresholdRupees,
    flatShippingRupees,
    gstEnabled,
    codShippingEnabled,
    codExtraFeeRupees,
    codFreeThresholdEnabled,
    shippingMode,
    festivalTheme,
    scheduledThemes,
    announcementEnabled,
    announcementText,
    announcementHighlightCode,
    announcementLink,
    announcementBgColor,
    announcementTextColor,
    marqueeEnabled,
    marqueeText,
    marqueeLink,
    allCatalogEnabled,
    allCatalogLabel,
    allCatalogLink,
    searchPlaceholder,
    chatbotEnabled,
    chatbotTitle,
    chatbotSubtitle,
    chatbotButtonLabel,
    chatbotWelcome,
    chatbotKnowledge,
    themeColors,
    footerConfig,
    ...rest
  } = parsed.data;

  if (scheduledThemes !== undefined) {
    const activeEntries = scheduledThemes.filter((s) => s.enabled);
    for (let i = 0; i < activeEntries.length; i++) {
      if (activeEntries[i].startsAt > activeEntries[i].endsAt) {
        return jsonError(
          `Scheduled theme "${activeEntries[i].festivalKey}" has end date before start date.`,
          400
        );
      }
      for (let j = i + 1; j < activeEntries.length; j++) {
        if (
          doDateRangesOverlap(
            activeEntries[i].startsAt,
            activeEntries[i].endsAt,
            activeEntries[j].startsAt,
            activeEntries[j].endsAt
          )
        ) {
          return jsonError(
            `Conflicting theme dates: ${activeEntries[i].festivalKey} and ${activeEntries[j].festivalKey} overlap. Only one global festival theme may be active at a time.`,
            400
          );
        }
      }
    }
  }

  const existing = await prisma.siteSetting.findUnique({ where: { id: "default" } });
  const prevTheme = (existing?.themeConfig as Record<string, unknown>) || {};
  const nextTheme = {
    ...prevTheme,
    ...(gstEnabled !== undefined ? { gstEnabled } : {}),
    ...(freeShippingEnabled !== undefined ? { freeShippingEnabled } : {}),
    ...(codShippingEnabled !== undefined ? { codShippingEnabled } : {}),
    ...(codExtraFeeRupees !== undefined ? { codExtraFeeRupees } : {}),
    ...(codFreeThresholdEnabled !== undefined ? { codFreeThresholdEnabled } : {}),
    ...(shippingMode !== undefined ? { shippingMode } : {}),
    ...(festivalTheme !== undefined ? { festivalTheme } : {}),
    ...(scheduledThemes !== undefined ? { scheduledThemes } : {}),
    ...(announcementEnabled !== undefined ? { announcementEnabled } : {}),
    ...(announcementText !== undefined ? { announcementText } : {}),
    ...(announcementHighlightCode !== undefined ? { announcementHighlightCode } : {}),
    ...(announcementLink !== undefined ? { announcementLink } : {}),
    ...(announcementBgColor !== undefined ? { announcementBgColor } : {}),
    ...(announcementTextColor !== undefined ? { announcementTextColor } : {}),
    ...(marqueeEnabled !== undefined ? { marqueeEnabled } : {}),
    ...(marqueeText !== undefined ? { marqueeText } : {}),
    ...(marqueeLink !== undefined ? { marqueeLink } : {}),
    ...(allCatalogEnabled !== undefined ? { allCatalogEnabled } : {}),
    ...(allCatalogLabel !== undefined ? { allCatalogLabel } : {}),
    ...(allCatalogLink !== undefined ? { allCatalogLink } : {}),
    ...(searchPlaceholder !== undefined ? { searchPlaceholder } : {}),
    ...(chatbotEnabled !== undefined ? { chatbotEnabled } : {}),
    ...(chatbotTitle !== undefined ? { chatbotTitle } : {}),
    ...(chatbotSubtitle !== undefined ? { chatbotSubtitle } : {}),
    ...(chatbotButtonLabel !== undefined ? { chatbotButtonLabel } : {}),
    ...(chatbotWelcome !== undefined ? { chatbotWelcome } : {}),
    ...(chatbotKnowledge !== undefined ? { chatbotKnowledge } : {}),
    ...(themeColors !== undefined
      ? {
          colors: {
            ...((prevTheme.colors as Record<string, unknown>) || {}),
            ...themeColors,
          },
        }
      : {}),
    ...(footerConfig !== undefined
      ? {
          footer: {
            ...((prevTheme.footer as Record<string, unknown>) || {}),
            ...footerConfig,
          },
        }
      : {}),
  };

  const settings = await prisma.siteSetting.upsert({
    where: { id: "default" },
    update: {
      ...rest,
      themeConfig: nextTheme,
      ...(freeShippingThresholdRupees !== undefined
        ? { freeShippingThresholdPaise: Math.round(freeShippingThresholdRupees * 100) }
        : {}),
      ...(flatShippingRupees !== undefined
        ? { flatShippingPaise: Math.round(flatShippingRupees * 100) }
        : {}),
    },
    create: {
      id: "default",
      ...rest,
      themeConfig: nextTheme,
      freeShippingThresholdPaise:
        freeShippingThresholdRupees !== undefined
          ? Math.round(freeShippingThresholdRupees * 100)
          : 199900,
      flatShippingPaise:
        flatShippingRupees !== undefined ? Math.round(flatShippingRupees * 100) : 9900,
    },
  });

  return NextResponse.json({ settings });
}
