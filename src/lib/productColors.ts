import type { ProductCardData } from "@/components/store/ProductCard";

/**
 * Normalizes a colour label for comparison and key generation.
 */
function normalizeColorKey(colorName: string): string {
  return colorName.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Extracts a shared style base name so separate per-colour Product records
 * can still discover and cross-link each other on the Product Detail Page.
 */
export function getBaseStyleTitle(productName: string): string {
  return productName
    .replace(/\s*\([^)]+\)\s*$/u, "")
    .replace(/\s+[-–—]\s+[A-Za-z0-9 &/]+$/u, "")
    .trim()
    .toLowerCase();
}

/**
 * Splits multi-colour DB products into one distinct storefront card per colour.
 * If a product already represents a single colour, enriches it cleanly with its
 * colour badge and link.
 */
export function expandProductsByColor<T extends ProductCardData>(
  products: T[],
  activeColorFilter?: string
): T[] {
  const filterNorm = activeColorFilter?.trim().toLowerCase() || "";
  const expanded: T[] = [];

  for (const product of products) {
    const groups = new Map<
      string,
      { colorName: string; colorHex: string; variants: T["variants"] }
    >();

    for (const v of product.variants || []) {
      const key = normalizeColorKey(v.colorName || "Default");
      const existing = groups.get(key);
      if (existing) {
        existing.variants.push(v);
      } else {
        groups.set(key, {
          colorName: v.colorName.trim(),
          colorHex: v.colorHex || "#141413",
          variants: [v],
        });
      }
    }

    const entries = Array.from(groups.entries());
    if (entries.length <= 1) {
      const single = entries[0]?.[1];
      if (filterNorm && single && !single.colorName.toLowerCase().includes(filterNorm)) {
        continue;
      }
      expanded.push({
        ...product,
        cardKey: product.id,
        displayColorName: single?.colorName,
        displayColorHex: single?.colorHex,
        href: `/product/${product.slug}`,
      });
      continue;
    }

    for (const [colorKey, group] of entries) {
      if (filterNorm && !group.colorName.toLowerCase().includes(filterNorm)) {
        continue;
      }

      const colorToken = group.colorName.toLowerCase();
      const sortedImages = [...(product.images || [])].sort((a, b) => {
        const aMatch =
          (a.altText || "").toLowerCase().includes(colorToken) ||
          a.url.toLowerCase().includes(colorToken.replace(/\s+/g, "-"));
        const bMatch =
          (b.altText || "").toLowerCase().includes(colorToken) ||
          b.url.toLowerCase().includes(colorToken.replace(/\s+/g, "-"));
        if (aMatch === bMatch) return 0;
        return aMatch ? -1 : 1;
      });

      expanded.push({
        ...product,
        cardKey: `${product.id}::${colorKey}`,
        displayColorName: group.colorName,
        displayColorHex: group.colorHex,
        href: `/product/${product.slug}?color=${encodeURIComponent(group.colorName)}`,
        images: sortedImages,
        variants: group.variants,
      });
    }
  }

  return expanded;
}
