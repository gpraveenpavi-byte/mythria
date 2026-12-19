export const STANDARD_APPAREL_SIZES = ["XS", "S", "M", "L", "XL", "XXL", "3XL"] as const;

const SIZE_ORDER = [
  "XXS",
  "XS",
  "S",
  "M",
  "L",
  "XL",
  "XXL",
  "2XL",
  "3XL",
  "4XL",
  "5XL",
  "26",
  "28",
  "30",
  "32",
  "34",
  "36",
  "38",
  "40",
  "42",
  "44",
  "ONE SIZE",
];

export function compareSizes(a: string, b: string): number {
  const ia = SIZE_ORDER.indexOf(a.trim().toUpperCase());
  const ib = SIZE_ORDER.indexOf(b.trim().toUpperCase());
  if (ia !== -1 && ib !== -1) return ia - ib;
  if (ia !== -1) return -1;
  if (ib !== -1) return 1;
  return a.localeCompare(b, undefined, { numeric: true });
}

export function sortSizeStrings(sizes: string[]): string[] {
  return [...sizes].sort(compareSizes);
}
