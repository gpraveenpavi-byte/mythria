export function formatINR(paise: number): string {
  const rupees = Math.round(paise) / 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: rupees % 1 === 0 ? 0 : 2,
  }).format(rupees);
}

export function getDiscountPercent(originalPaise: number, sellingPaise: number): number {
  if (!originalPaise || originalPaise <= sellingPaise) return 0;
  return Math.round(((originalPaise - sellingPaise) / originalPaise) * 100);
}
