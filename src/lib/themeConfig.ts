export interface ThemeColors {
  background: string;       // --mythria-ivory (page background)
  foreground: string;       // --mythria-obsidian (primary text & primary buttons)
  secondaryText: string;    // --mythria-charcoal
  mutedText: string;        // --mythria-muted
  surface: string;          // --mythria-sand (cards/strips)
  border: string;           // --mythria-stone
  accent: string;           // --mythria-gold
  accentLight: string;      // --mythria-gold-light
  saleAccent: string;       // --mythria-terracotta
  successAccent: string;    // --mythria-sage
}

export const DEFAULT_THEME_COLORS: ThemeColors = {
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
};

export const THEME_PRESETS: Array<{ name: string; colors: ThemeColors }> = [
  {
    name: "Warm Ivory & Obsidian (Default)",
    colors: DEFAULT_THEME_COLORS,
  },
  {
    name: "Pure Crisp Gallery",
    colors: {
      ...DEFAULT_THEME_COLORS,
      background: "#FFFFFF",
      surface: "#F6F5F2",
      border: "#E2DFD9",
      foreground: "#111111",
    },
  },
  {
    name: "Sage & Sandstone",
    colors: {
      ...DEFAULT_THEME_COLORS,
      background: "#F4F5F0",
      surface: "#E7EAE0",
      border: "#D3D8C8",
      foreground: "#1B241E",
      accent: "#4C6352",
      accentLight: "#8BA893",
    },
  },
  {
    name: "Rosewood & Blush",
    colors: {
      ...DEFAULT_THEME_COLORS,
      background: "#FDF8F6",
      surface: "#F6EAE6",
      border: "#E8D4CE",
      foreground: "#2A1815",
      accent: "#9E4733",
      accentLight: "#D48C7B",
    },
  },
];

export function mergeThemeColors(raw?: Partial<ThemeColors> | null): ThemeColors {
  return {
    ...DEFAULT_THEME_COLORS,
    ...(raw || {}),
  };
}

export function hexToRgbString(hex: string, fallback: string): string {
  const clean = (hex || "").trim().replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    return hexToRgbString(fallback, "#141413");
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `${r} ${g} ${b}`;
}

export function buildThemeCssVars(colors?: Partial<ThemeColors> | null): string {
  const c = mergeThemeColors(colors);
  return `:root {
    --mythria-ivory: ${hexToRgbString(c.background, DEFAULT_THEME_COLORS.background)};
    --mythria-obsidian: ${hexToRgbString(c.foreground, DEFAULT_THEME_COLORS.foreground)};
    --mythria-charcoal: ${hexToRgbString(c.secondaryText, DEFAULT_THEME_COLORS.secondaryText)};
    --mythria-muted: ${hexToRgbString(c.mutedText, DEFAULT_THEME_COLORS.mutedText)};
    --mythria-sand: ${hexToRgbString(c.surface, DEFAULT_THEME_COLORS.surface)};
    --mythria-stone: ${hexToRgbString(c.border, DEFAULT_THEME_COLORS.border)};
    --mythria-gold: ${hexToRgbString(c.accent, DEFAULT_THEME_COLORS.accent)};
    --mythria-gold-light: ${hexToRgbString(c.accentLight, DEFAULT_THEME_COLORS.accentLight)};
    --mythria-terracotta: ${hexToRgbString(c.saleAccent, DEFAULT_THEME_COLORS.saleAccent)};
    --mythria-sage: ${hexToRgbString(c.successAccent, DEFAULT_THEME_COLORS.successAccent)};
  }`;
}
