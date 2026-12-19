import { ThemeColors } from "@/lib/themeConfig";

export type FestivalThemeKey =
  | "NONE"
  | "DIWALI"
  | "PONGAL"
  | "TAMIL_NEW_YEAR"
  | "HOLI"
  | "ONAM"
  | "NAVRATRI"
  | "EID"
  | "RAKSHA_BANDHAN"
  | "INDEPENDENCE_DAY"
  | "CHRISTMAS"
  | "NEW_YEAR"
  | "VALENTINES_DAY"
  | "WOMENS_DAY";

export interface ActiveFestivalConfig {
  festivalKey: FestivalThemeKey;
  enabled?: boolean;
  overrideColors: boolean;
  interactiveEffects?: boolean;
  ambientEffects?: boolean;
  cursorEffects?: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
  festivalLogoUrl?: string | null;
  desktopBannerUrl?: string | null;
  mobileBannerUrl?: string | null;
  popupEnabled?: boolean;
  popupTitle?: string;
  popupCode?: string;
  customColors?: Partial<ThemeColors> | null;
  customHeadline?: string;
  customSubtext?: string;
  ctaLabel?: string;
  ctaHref?: string;
}

export interface ScheduledFestivalTheme {
  id: string;
  festivalKey: Exclude<FestivalThemeKey, "NONE">;
  name?: string;
  startsAt: string;
  endsAt: string;
  enabled: boolean;
  config: ActiveFestivalConfig;
}

export interface FestivalThemeSpec {
  key: FestivalThemeKey;
  name: string;
  shortTag: string;
  effectName: string;
  defaultHeadline: string;
  defaultSubtext: string;
  defaultCtaLabel: string;
  defaultCtaHref: string;
  motif:
    | "diya"
    | "harvest"
    | "toran"
    | "gulal"
    | "floral"
    | "crimson"
    | "crescent"
    | "rakhi"
    | "tricolor"
    | "star"
    | "sparkle"
    | "rose"
    | "empower";
  ribbonBg: string;
  ribbonText: string;
  accentStops: [string, string, string];
  colors: ThemeColors;
}

export const DEFAULT_FESTIVAL_CONFIG: ActiveFestivalConfig = {
  festivalKey: "NONE",
  enabled: false,
  overrideColors: true,
  interactiveEffects: true,
  ambientEffects: true,
  cursorEffects: true,
  startsAt: null,
  endsAt: null,
  festivalLogoUrl: null,
  desktopBannerUrl: null,
  mobileBannerUrl: null,
  popupEnabled: false,
  popupTitle: "",
  popupCode: "",
  customColors: null,
  customHeadline: "",
  customSubtext: "",
  ctaLabel: "",
  ctaHref: "/shop",
};

export const FESTIVAL_THEMES: Record<FestivalThemeKey, FestivalThemeSpec> = {
  NONE: {
    key: "NONE",
    name: "Standard Everyday Storefront (No Festival)",
    shortTag: "STANDARD",
    effectName: "None",
    defaultHeadline: "",
    defaultSubtext: "",
    defaultCtaLabel: "",
    defaultCtaHref: "/shop",
    motif: "sparkle",
    ribbonBg: "#141413",
    ribbonText: "#FAF8F5",
    accentStops: ["#141413", "#B8863B", "#E5DDD0"],
    colors: {
      background: "#FAF8F5",
      foreground: "#141413",
      secondaryText: "#2C2A27",
      mutedText: "#6F6A63",
      surface: "#F1ECE4",
      border: "#E5DDD0",
      accent: "#B8863B",
      accentLight: "#D4AE6A",
      saleAccent: "#9E4733",
      successAccent: "#4C6352",
    },
  },
  DIWALI: {
    key: "DIWALI",
    name: "Diwali — Festival of Lights",
    shortTag: "DEEPAVALI ATELIER",
    effectName: "Gold-Leaf Sparks & Chrysanthemum Bursts",
    defaultHeadline: "The Deepavali Edit • Handwoven Zari, Chanderi & Burnished Gold",
    defaultSubtext: "Limited-edition festive silhouettes crafted for luminous evenings.",
    defaultCtaLabel: "Explore Deepavali",
    defaultCtaHref: "/shop?category=ethnic-wear",
    motif: "diya",
    ribbonBg: "#1C130C",
    ribbonText: "#F8F1E5",
    accentStops: ["#9C6B28", "#D4AF6A", "#7A4B2A"],
    colors: {
      background: "#FBF8F2",
      foreground: "#1C130C",
      secondaryText: "#3A2B1F",
      mutedText: "#736252",
      surface: "#F4ECE0",
      border: "#E5D7C1",
      accent: "#A8742A",
      accentLight: "#D4AF6A",
      saleAccent: "#8E3B2E",
      successAccent: "#485E4C",
    },
  },
  PONGAL: {
    key: "PONGAL",
    name: "Pongal — Tamil Harvest Celebration",
    shortTag: "PONGAL HARVEST",
    effectName: "Sunlit Golden Grain Motes & Jasmine",
    defaultHeadline: "The Harvest Edit • Handloom Cottons & Sunlit Turmeric Silks",
    defaultSubtext: "Breathable heritage weaves celebrating craft and renewal.",
    defaultCtaLabel: "View Harvest Edit",
    defaultCtaHref: "/shop?category=ethnic-wear",
    motif: "harvest",
    ribbonBg: "#1B2418",
    ribbonText: "#F7F4EA",
    accentStops: ["#9A7B2C", "#5E734B", "#A3623A"],
    colors: {
      background: "#FAF8F1",
      foreground: "#1B2418",
      secondaryText: "#333E2E",
      mutedText: "#6B7263",
      surface: "#F0ECE0",
      border: "#DFDAC8",
      accent: "#A27C2A",
      accentLight: "#CEAE64",
      saleAccent: "#984B32",
      successAccent: "#4E6647",
    },
  },
  TAMIL_NEW_YEAR: {
    key: "TAMIL_NEW_YEAR",
    name: "Puthandu — Tamil New Year",
    shortTag: "PUTHANDU EDIT",
    effectName: "Temple Kolam Filigree & Gold-Dust",
    defaultHeadline: "Puthandu Atelier • Auspicious Heritage Borders & Temple Gold",
    defaultSubtext: "Timeless South Indian artistry reimagined in modern tailoring.",
    defaultCtaLabel: "Shop Puthandu",
    defaultCtaHref: "/shop?category=ethnic-wear",
    motif: "toran",
    ribbonBg: "#261210",
    ribbonText: "#F9F3EA",
    accentStops: ["#B38336", "#8B2E29", "#5C6E46"],
    colors: {
      background: "#FBF8F3",
      foreground: "#241311",
      secondaryText: "#422A27",
      mutedText: "#77615D",
      surface: "#F3EAE4",
      border: "#E4D5CD",
      accent: "#AC7B2E",
      accentLight: "#D6AE6C",
      saleAccent: "#8E2E2B",
      successAccent: "#4F6347",
    },
  },
  HOLI: {
    key: "HOLI",
    name: "Holi — Atelier Botanical Hues",
    shortTag: "SPRING BOTANICALS",
    effectName: "Ethereal Watercolor Silk Blooms",
    defaultHeadline: "Spring Botanicals • Pure Ivory Linens & Artisanal Natural Dyes",
    defaultSubtext: "Soft organic hues of rosewater, indigo, and marigold.",
    defaultCtaLabel: "Shop Spring Edit",
    defaultCtaHref: "/shop",
    motif: "gulal",
    ribbonBg: "#241826",
    ribbonText: "#FAF6FA",
    accentStops: ["#A65272", "#477880", "#C48A3A"],
    colors: {
      background: "#FCF9FA",
      foreground: "#221824",
      secondaryText: "#3F3142",
      mutedText: "#766979",
      surface: "#F5EDF1",
      border: "#E7DAE1",
      accent: "#9C4A68",
      accentLight: "#CA869E",
      saleAccent: "#9E4733",
      successAccent: "#456B69",
    },
  },
  ONAM: {
    key: "ONAM",
    name: "Onam — Kasavu Gold & Ivory",
    shortTag: "KASAVU ATELIER",
    effectName: "Woven Metallic Zari Filaments & Jasmine",
    defaultHeadline: "The Kasavu Capsule • Unbleached Ivory & Woven Temple Gold",
    defaultSubtext: "Quiet Kerala elegance woven in pure cotton and silk zari.",
    defaultCtaLabel: "Shop Kasavu",
    defaultCtaHref: "/shop?category=ethnic-wear",
    motif: "floral",
    ribbonBg: "#1A2119",
    ribbonText: "#FAF8EF",
    accentStops: ["#B58932", "#DEC078", "#4D664A"],
    colors: {
      background: "#FCFBF6",
      foreground: "#1A2018",
      secondaryText: "#343B31",
      mutedText: "#6E7266",
      surface: "#F4F0E3",
      border: "#E5DEC8",
      accent: "#B0842D",
      accentLight: "#D7B467",
      saleAccent: "#964E35",
      successAccent: "#486347",
    },
  },
  NAVRATRI: {
    key: "NAVRATRI",
    name: "Navratri & Durga Puja",
    shortTag: "UTSAV COUTURE",
    effectName: "Mirrorwork Aabhla Facets & Zari Glimmer",
    defaultHeadline: "Utsav Couture • Crimson Silks, Delicate Aabhla & Heritage Drapes",
    defaultSubtext: "Curated evening ensembles crafted for celebration.",
    defaultCtaLabel: "Explore Utsav",
    defaultCtaHref: "/shop?category=women",
    motif: "crimson",
    ribbonBg: "#2C1219",
    ribbonText: "#FAF3F4",
    accentStops: ["#9B2C3E", "#C4913B", "#3A6361"],
    colors: {
      background: "#FBF7F7",
      foreground: "#291218",
      secondaryText: "#472730",
      mutedText: "#7B5F66",
      surface: "#F4E9EB",
      border: "#E6D4D8",
      accent: "#912A3B",
      accentLight: "#C77D8A",
      saleAccent: "#9E4733",
      successAccent: "#3E615E",
    },
  },
  EID: {
    key: "EID",
    name: "Eid Mubarak — Emerald & Crescent Gold",
    shortTag: "CHANDNI ATELIER",
    effectName: "Chandni 8-Point Filigree Stars & Pearl Glow",
    defaultHeadline: "The Chandni Collection • Shadow Chikankari & Emerald Silks",
    defaultSubtext: "Refined evening tailoring illuminated in pearl ivory and deep sage.",
    defaultCtaLabel: "Shop Chandni",
    defaultCtaHref: "/shop",
    motif: "crescent",
    ribbonBg: "#11221C",
    ribbonText: "#F5F8F6",
    accentStops: ["#2B5B4A", "#C49E4E", "#1B3B2F"],
    colors: {
      background: "#F8FAF8",
      foreground: "#12211B",
      secondaryText: "#283D34",
      mutedText: "#61736B",
      surface: "#ECF1ED",
      border: "#D8E2DC",
      accent: "#2A5E4B",
      accentLight: "#C49E4E",
      saleAccent: "#9E4733",
      successAccent: "#2A5E4B",
    },
  },
  RAKSHA_BANDHAN: {
    key: "RAKSHA_BANDHAN",
    name: "Raksha Bandhan — Festive Gifting",
    shortTag: "HEIRLOOM GIFTING",
    effectName: "Gossamer Resham Silk Threads & Rose Gold",
    defaultHeadline: "Heirloom Gifting • Signature Kurtas, Stoles & Atelier Gift Boxes",
    defaultSubtext: "Complimentary linen keepsake wrapping for heartfelt gifting.",
    defaultCtaLabel: "Explore Gifts",
    defaultCtaHref: "/shop",
    motif: "rakhi",
    ribbonBg: "#2C191B",
    ribbonText: "#FAF4F2",
    accentStops: ["#A34E44", "#C89B54", "#7C4552"],
    colors: {
      background: "#FCF8F6",
      foreground: "#2A181A",
      secondaryText: "#483033",
      mutedText: "#796365",
      surface: "#F5EAE6",
      border: "#E8D7D1",
      accent: "#9C4E43",
      accentLight: "#CFA263",
      saleAccent: "#8F3733",
      successAccent: "#4C6352",
    },
  },
  INDEPENDENCE_DAY: {
    key: "INDEPENDENCE_DAY",
    name: "Independence Day — Khadi & Handloom Pride",
    shortTag: "KHADI HERITAGE",
    effectName: "Woven Khadi Warp & Weft Light Threads",
    defaultHeadline: "Woven in India • Handspun Khadi, Indigo & Contemporary Craft",
    defaultSubtext: "A tribute to Indian master weavers in timeless silhouettes.",
    defaultCtaLabel: "Shop Handloom",
    defaultCtaHref: "/shop",
    motif: "tricolor",
    ribbonBg: "#131D2B",
    ribbonText: "#F8F9FA",
    accentStops: ["#C2742B", "#E6E4DF", "#3E6B4C"],
    colors: {
      background: "#F9FAF8",
      foreground: "#141D29",
      secondaryText: "#2D3947",
      mutedText: "#636E7B",
      surface: "#EFF1EE",
      border: "#DCE0DB",
      accent: "#B87333",
      accentLight: "#D6A168",
      saleAccent: "#A85832",
      successAccent: "#3E6B4C",
    },
  },
  CHRISTMAS: {
    key: "CHRISTMAS",
    name: "Christmas & Winter Atelier",
    shortTag: "WINTER ATELIER",
    effectName: "6-Point Frost Snow Crystals & Champagne Shimmer",
    defaultHeadline: "Winter Atelier • Handwoven Wool Stoles, Velvets & Evening Tailoring",
    defaultSubtext: "Quiet winter luxury in deep evergreen, oxblood, and champagne silk.",
    defaultCtaLabel: "Shop Winter Edit",
    defaultCtaHref: "/shop",
    motif: "star",
    ribbonBg: "#12211A",
    ribbonText: "#F7F6F2",
    accentStops: ["#7D2929", "#C5A059", "#284B3A"],
    colors: {
      background: "#FAF9F6",
      foreground: "#14211B",
      secondaryText: "#2C3B34",
      mutedText: "#65706A",
      surface: "#F0EFEA",
      border: "#E0DFD7",
      accent: "#7D2929",
      accentLight: "#C5A059",
      saleAccent: "#7D2929",
      successAccent: "#284B3A",
    },
  },
  NEW_YEAR: {
    key: "NEW_YEAR",
    name: "New Year Soirée",
    shortTag: "SOIRÉE EDITION",
    effectName: "Rising Champagne Effervescence & Gold Sparks",
    defaultHeadline: "Midnight Soirée • Tailored Bandhgalas, Raw Silk & Gold Accents",
    defaultSubtext: "Architectural eveningwear designed for modern celebrations.",
    defaultCtaLabel: "Shop Eveningwear",
    defaultCtaHref: "/shop",
    motif: "sparkle",
    ribbonBg: "#111318",
    ribbonText: "#F6F4EE",
    accentStops: ["#B89446", "#E2CB92", "#475569"],
    colors: {
      background: "#F9F9F7",
      foreground: "#121419",
      secondaryText: "#2E323B",
      mutedText: "#696D76",
      surface: "#EFEFEA",
      border: "#DFDFD8",
      accent: "#A88438",
      accentLight: "#D6BE82",
      saleAccent: "#8F4032",
      successAccent: "#3E5C4E",
    },
  },
  VALENTINES_DAY: {
    key: "VALENTINES_DAY",
    name: "Valentine's Day Edit",
    shortTag: "ATELIER ROMANCE",
    effectName: "Fine-Line Rose Petals & Rose-Gold Dust",
    defaultHeadline: "The Romance Capsule • Blush Silk Drapes & Tailored Separates",
    defaultSubtext: "Understated romantic silhouettes crafted in mulberry silk & linen.",
    defaultCtaLabel: "Explore Edit",
    defaultCtaHref: "/shop",
    motif: "rose",
    ribbonBg: "#281319",
    ribbonText: "#FAF4F5",
    accentStops: ["#913B4F", "#C89D7C", "#5E2A37"],
    colors: {
      background: "#FCF8F8",
      foreground: "#261318",
      secondaryText: "#452A31",
      mutedText: "#796167",
      surface: "#F5ECEE",
      border: "#E8D8DC",
      accent: "#8E3A4E",
      accentLight: "#C78E9A",
      saleAccent: "#8E3A4E",
      successAccent: "#4C6352",
    },
  },
  WOMENS_DAY: {
    key: "WOMENS_DAY",
    name: "Women's Day Celebration",
    shortTag: "WOMEN OF CRAFT",
    effectName: "Floating Gossamer Silk Leaves & Pearl Shimmer",
    defaultHeadline: "Women of Craft • Celebrating Handloom Artisans & Effortless Grace",
    defaultSubtext: "Timeless silhouettes woven by master craftswomen across India.",
    defaultCtaLabel: "Shop Women",
    defaultCtaHref: "/shop?category=women",
    motif: "empower",
    ribbonBg: "#211626",
    ribbonText: "#FAF6FB",
    accentStops: ["#764A85", "#C49E59", "#9A526E"],
    colors: {
      background: "#FBF9FC",
      foreground: "#201624",
      secondaryText: "#3C2D42",
      mutedText: "#716477",
      surface: "#F2ECF5",
      border: "#E3DAE8",
      accent: "#6E457C",
      accentLight: "#B696C2",
      saleAccent: "#94455E",
      successAccent: "#4C6352",
    },
  },
};

export const FESTIVAL_THEME_LIST: FestivalThemeSpec[] = Object.values(FESTIVAL_THEMES);

export function mergeFestivalConfig(
  raw?: Partial<ActiveFestivalConfig> | null
): ActiveFestivalConfig {
  const key = raw?.festivalKey;
  const validKey: FestivalThemeKey =
    key && key in FESTIVAL_THEMES ? (key as FestivalThemeKey) : "NONE";

  const interactiveLegacy =
    raw?.interactiveEffects === undefined ? true : Boolean(raw.interactiveEffects);

  return {
    festivalKey: validKey,
    enabled:
      validKey === "NONE"
        ? false
        : raw?.enabled === undefined
        ? true
        : Boolean(raw.enabled),
    overrideColors: raw?.overrideColors === undefined ? true : Boolean(raw.overrideColors),
    interactiveEffects: interactiveLegacy,
    ambientEffects:
      raw?.ambientEffects === undefined ? interactiveLegacy : Boolean(raw.ambientEffects),
    cursorEffects:
      raw?.cursorEffects === undefined ? interactiveLegacy : Boolean(raw.cursorEffects),
    startsAt: typeof raw?.startsAt === "string" && raw.startsAt ? raw.startsAt : null,
    endsAt: typeof raw?.endsAt === "string" && raw.endsAt ? raw.endsAt : null,
    festivalLogoUrl:
      typeof raw?.festivalLogoUrl === "string" && raw.festivalLogoUrl ? raw.festivalLogoUrl : null,
    desktopBannerUrl:
      typeof raw?.desktopBannerUrl === "string" && raw.desktopBannerUrl ? raw.desktopBannerUrl : null,
    mobileBannerUrl:
      typeof raw?.mobileBannerUrl === "string" && raw.mobileBannerUrl ? raw.mobileBannerUrl : null,
    popupEnabled: Boolean(raw?.popupEnabled),
    popupTitle: typeof raw?.popupTitle === "string" ? raw.popupTitle : "",
    popupCode: typeof raw?.popupCode === "string" ? raw.popupCode : "",
    customColors:
      raw?.customColors && typeof raw.customColors === "object" ? raw.customColors : null,
    customHeadline: typeof raw?.customHeadline === "string" ? raw.customHeadline : "",
    customSubtext: typeof raw?.customSubtext === "string" ? raw.customSubtext : "",
    ctaLabel: typeof raw?.ctaLabel === "string" ? raw.ctaLabel : "",
    ctaHref: typeof raw?.ctaHref === "string" && raw.ctaHref ? raw.ctaHref : "/shop",
  };
}

function isWithinDateWindow(
  startsAt: string | null | undefined,
  endsAt: string | null | undefined,
  now: Date
): boolean {
  const nowMs = now.getTime();
  if (startsAt) {
    const s = new Date(startsAt.length === 10 ? `${startsAt}T00:00:00.000Z` : startsAt).getTime();
    if (Number.isFinite(s) && nowMs < s) return false;
  }
  if (endsAt) {
    const e = new Date(endsAt.length === 10 ? `${endsAt}T23:59:59.999Z` : endsAt).getTime();
    if (Number.isFinite(e) && nowMs > e) return false;
  }
  return true;
}

export function doDateRangesOverlap(
  aStart?: string | null,
  aEnd?: string | null,
  bStart?: string | null,
  bEnd?: string | null
): boolean {
  const aS = aStart
    ? new Date(aStart.length === 10 ? `${aStart}T00:00:00.000Z` : aStart).getTime()
    : -Infinity;
  const aE = aEnd
    ? new Date(aEnd.length === 10 ? `${aEnd}T23:59:59.999Z` : aEnd).getTime()
    : Infinity;
  const bS = bStart
    ? new Date(bStart.length === 10 ? `${bStart}T00:00:00.000Z` : bStart).getTime()
    : -Infinity;
  const bE = bEnd
    ? new Date(bEnd.length === 10 ? `${bEnd}T23:59:59.999Z` : bEnd).getTime()
    : Infinity;
  return aS <= bE && bS <= aE;
}

/**
 * Resolves which festival theme is active at `now`:
 * 1. If manual active `festivalTheme` is enabled and within its optional date window -> return it.
 * 2. Otherwise check `scheduledThemes` queue for any enabled schedule matching `now`.
 * 3. Otherwise automatically restore standard MYTHRIA theme (`NONE`).
 */
export function resolveEffectiveFestivalTheme(
  themeConfig: Record<string, unknown> | null | undefined,
  now = new Date()
): ActiveFestivalConfig {
  const primary = mergeFestivalConfig(
    (themeConfig?.festivalTheme as Partial<ActiveFestivalConfig>) || null
  );
  if (
    primary.festivalKey !== "NONE" &&
    primary.enabled !== false &&
    isWithinDateWindow(primary.startsAt, primary.endsAt, now)
  ) {
    return primary;
  }

  const queue = Array.isArray(themeConfig?.scheduledThemes)
    ? (themeConfig.scheduledThemes as ScheduledFestivalTheme[])
    : [];
  for (const item of queue) {
    if (!item?.enabled || !item.config) continue;
    const merged = mergeFestivalConfig(item.config);
    if (
      merged.festivalKey !== "NONE" &&
      isWithinDateWindow(item.startsAt || merged.startsAt, item.endsAt || merged.endsAt, now)
    ) {
      return {
        ...merged,
        enabled: true,
        startsAt: item.startsAt || merged.startsAt,
        endsAt: item.endsAt || merged.endsAt,
      };
    }
  }

  return { ...DEFAULT_FESTIVAL_CONFIG };
}
