export const EXPENSE_CATEGORY_META = [
  { key: "FABRIC_INVENTORY", label: "Raw Fabric & Stock Purchase", color: "#141413" },
  { key: "MANUFACTURING_TAILORING", label: "Tailoring & Manufacturing", color: "#B8860B" },
  { key: "PACKAGING_SUPPLIES", label: "Packaging, Boxes & Labels", color: "#4F6B5A" },
  { key: "SHIPPING_COURIER", label: "Shipping & Courier Charges", color: "#3B4D6B" },
  { key: "MARKETING_ADS", label: "Marketing, Meta & Google Ads", color: "#9E4733" },
  { key: "PHOTOSHOOT_CREATIVE", label: "Models, Photoshoot & Creative", color: "#7C4D6B" },
  { key: "STORE_RENT_UTILITIES", label: "Store Rent & Electricity", color: "#8C6D46" },
  { key: "STAFF_PAYROLL", label: "Staff Salaries & Wages", color: "#2C5E50" },
  { key: "SOFTWARE_GATEWAY_FEES", label: "Software, Gateway & Hosting", color: "#57534E" },
  { key: "OTHER", label: "Other Business Expenses", color: "#6F6A63" },
] as const;

export type ExpenseCategoryKey = (typeof EXPENSE_CATEGORY_META)[number]["key"];

export function getExpenseCategoryMeta(key: string) {
  return (
    EXPENSE_CATEGORY_META.find((c) => c.key === key) || {
      key: "OTHER",
      label: key.replace(/_/g, " "),
      color: "#6F6A63",
    }
  );
}
