import type { AdminPermissionRole } from "@prisma/client";

export type AdminPermission =
  | "analytics:read"
  | "products:write"
  | "categories:write"
  | "banners:write"
  | "campaigns:write"
  | "orders:write"
  | "users:manage"
  | "settings:write";

export const ALL_ADMIN_PERMISSIONS: AdminPermission[] = [
  "analytics:read",
  "products:write",
  "categories:write",
  "banners:write",
  "campaigns:write",
  "orders:write",
  "users:manage",
  "settings:write",
];

export const ADMIN_PERMISSION_META: Array<{
  key: AdminPermission;
  label: string;
  description: string;
}> = [
  {
    key: "analytics:read",
    label: "Overview & Reports",
    description: "View dashboard overview, charts, analytics & export PDF/Excel reports",
  },
  {
    key: "products:write",
    label: "Products & Inventory",
    description: "Add/edit products, pricing, variants, stock, bulk CSV & inventory ledger",
  },
  {
    key: "categories:write",
    label: "Categories & Navigation",
    description: "Create/edit main categories, subcategories & header links",
  },
  {
    key: "banners:write",
    label: "Banners, Homepage & Theme",
    description: "Manage banners, homepage sections, colors, festival effects & footer",
  },
  {
    key: "campaigns:write",
    label: "Promotions, Ads & Feedback",
    description: "Manage festival campaigns, coupons, bulk marketing & customer feedback",
  },
  {
    key: "orders:write",
    label: "Orders, POS Billing & Shipping",
    description: "Manage customer orders, POS counter bills, invoices, returns & dispatch",
  },
  {
    key: "users:manage",
    label: "Team & Custom Roles",
    description: "Create custom combined roles, invite staff, change roles & reset passwords",
  },
  {
    key: "settings:write",
    label: "Store Settings, GST & COD Fee",
    description: "Update brand name, logo, GST billing, COD toggle & COD shipping charges",
  },
];

export const BUILTIN_ROLE_LABELS: Record<AdminPermissionRole, string> = {
  SUPER_ADMIN: "Super Admin (Full Control)",
  MANAGER: "Manager (Catalog, Orders & Promos)",
  CATALOG_EDITOR: "Catalog Editor (Products & Categories)",
  ORDER_OPERATOR: "Order & Billing Operator (Orders & POS)",
  MARKETING: "Marketing (Banners, Promos & Ads)",
};

export const RBAC_MATRIX: Record<AdminPermissionRole, AdminPermission[]> = {
  SUPER_ADMIN: [...ALL_ADMIN_PERMISSIONS],
  MANAGER: [
    "analytics:read",
    "products:write",
    "categories:write",
    "banners:write",
    "campaigns:write",
    "orders:write",
  ],
  CATALOG_EDITOR: ["analytics:read", "products:write", "categories:write"],
  ORDER_OPERATOR: ["analytics:read", "orders:write"],
  MARKETING: ["analytics:read", "banners:write", "campaigns:write"],
};

const VALID_PERMS = new Set<string>(ALL_ADMIN_PERMISSIONS);

export function resolveUserPermissions(
  adminRole?: AdminPermissionRole | null,
  customPermissions?: string[] | null
): AdminPermission[] {
  const set = new Set<AdminPermission>();
  if (adminRole && RBAC_MATRIX[adminRole]) {
    for (const p of RBAC_MATRIX[adminRole]) set.add(p);
  }
  if (Array.isArray(customPermissions)) {
    for (const p of customPermissions) {
      if (VALID_PERMS.has(p)) set.add(p as AdminPermission);
    }
  }
  return Array.from(set);
}
