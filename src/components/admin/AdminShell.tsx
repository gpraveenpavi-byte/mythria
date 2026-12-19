"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Boxes,
  ExternalLink,
  FolderTree,
  LayoutTemplate,
  Lock,
  LogOut,
  Megaphone,
  MessageSquareHeart,
  PackageCheck,
  Palette,
  Receipt,
  Sparkles,
  Users,
  Wallet,
  Warehouse,
} from "lucide-react";

import type { AdminPermission } from "@/lib/rbac";

interface AdminUser {
  id: string;
  name: string | null;
  email: string | null;
  role: string;
  adminRole: string | null;
  customRoleId?: string | null;
  customRoleName?: string | null;
  permissions?: AdminPermission[];
}

const NAV_ITEMS: Array<{
  href: string;
  label: string;
  icon: typeof BarChart3;
  roles: string[];
  anyPermission: AdminPermission[];
}> = [
  { href: "/admin", label: "Overview", icon: BarChart3, roles: ["SUPER_ADMIN", "MANAGER", "CATALOG_EDITOR", "ORDER_OPERATOR", "MARKETING"], anyPermission: ["analytics:read"] },
  { href: "/admin/expenses", label: "Expenses & Profit", icon: Wallet, roles: ["SUPER_ADMIN", "MANAGER"], anyPermission: ["analytics:read"] },
  { href: "/admin/products", label: "Products & Stock", icon: Boxes, roles: ["SUPER_ADMIN", "MANAGER", "CATALOG_EDITOR"], anyPermission: ["products:write"] },
  { href: "/admin/inventory", label: "Inventory & Ledger", icon: Warehouse, roles: ["SUPER_ADMIN", "MANAGER", "CATALOG_EDITOR", "ORDER_OPERATOR"], anyPermission: ["products:write", "orders:write"] },
  { href: "/admin/categories", label: "Categories", icon: FolderTree, roles: ["SUPER_ADMIN", "MANAGER", "CATALOG_EDITOR"], anyPermission: ["categories:write"] },
  { href: "/admin/homepage", label: "Banners & Homepage", icon: LayoutTemplate, roles: ["SUPER_ADMIN", "MANAGER", "MARKETING"], anyPermission: ["banners:write"] },
  { href: "/admin/seasonal-theme", label: "Seasonal Theme Manager", icon: Palette, roles: ["SUPER_ADMIN", "MANAGER", "MARKETING"], anyPermission: ["banners:write"] },
  { href: "/admin/promotions", label: "Festival Offers", icon: Sparkles, roles: ["SUPER_ADMIN", "MANAGER", "MARKETING"], anyPermission: ["campaigns:write"] },
  { href: "/admin/branding", label: "Branding & Ads", icon: Megaphone, roles: ["SUPER_ADMIN", "MANAGER", "MARKETING"], anyPermission: ["campaigns:write"] },
  { href: "/admin/feedback", label: "Customer Feedback", icon: MessageSquareHeart, roles: ["SUPER_ADMIN", "MANAGER", "ORDER_OPERATOR", "MARKETING"], anyPermission: ["orders:write", "campaigns:write"] },
  { href: "/admin/orders", label: "Orders & Returns", icon: PackageCheck, roles: ["SUPER_ADMIN", "MANAGER", "ORDER_OPERATOR"], anyPermission: ["orders:write"] },
  { href: "/admin/billing", label: "Billing & Invoices", icon: Receipt, roles: ["SUPER_ADMIN", "MANAGER", "ORDER_OPERATOR"], anyPermission: ["orders:write"] },
  { href: "/admin/users", label: "Customers & Visitors", icon: Users, roles: ["SUPER_ADMIN", "MANAGER"], anyPermission: ["users:manage"] },
  { href: "/admin/team", label: "Team & Settings", icon: Users, roles: ["SUPER_ADMIN"], anyPermission: ["users:manage", "settings:write"] },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const checkSession = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (data.user?.role === "ADMIN") {
          setAdminUser(data.user);
        } else {
          setAdminUser(null);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    checkSession();
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSigningIn(true);
    setLoginError(null);
    try {
      const res = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.error || "Invalid credentials");
      } else {
        setAdminUser(data.user);
      }
    } catch {
      setLoginError("Network error");
    } finally {
      setSigningIn(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setAdminUser(null);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-mythria-ivory text-sm">
        Verifying MYTHRIA Studio access...
      </div>
    );
  }

  if (!adminUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-mythria-obsidian px-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-md rounded-lg border border-white/10 bg-mythria-ivory p-8 shadow-2xl space-y-5"
        >
          <div className="text-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-mythria-gold">
              MYTHRIA STUDIO
            </p>
            <h1 className="mt-1 font-editorial text-3xl font-medium">Admin Portal</h1>
            <p className="mt-1 text-xs text-mythria-muted">
              Authorized administrators and team members only
            </p>
          </div>

          {loginError && (
            <div className="rounded border border-mythria-terracotta/40 bg-mythria-terracotta/10 p-3 text-xs text-mythria-terracotta">
              {loginError}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider">
              Admin Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@mythria.in"
              className="w-full rounded border border-mythria-stone bg-white px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full rounded border border-mythria-stone bg-white px-3.5 py-2.5 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={signingIn}
            className="flex w-full items-center justify-center gap-2 rounded bg-mythria-obsidian py-3 text-xs font-semibold uppercase tracking-[0.18em] text-white hover:bg-mythria-charcoal"
          >
            <Lock className="h-4 w-4" />
            {signingIn ? "Signing In..." : "Enter Admin Studio"}
          </button>

          <div className="text-center">
            <Link href="/" className="text-xs text-mythria-muted underline">
              ← Return to Customer Storefront
            </Link>
          </div>
        </form>
      </div>
    );
  }

  const visibleNav = NAV_ITEMS.filter((item) => {
    if (Array.isArray(adminUser.permissions) && adminUser.permissions.length > 0) {
      return item.anyPermission.some((perm) => adminUser.permissions!.includes(perm));
    }
    return !adminUser.adminRole || item.roles.includes(adminUser.adminRole);
  });

  return (
    <div className="flex min-h-screen w-full max-w-full overflow-x-clip bg-[#F5F2EC]">
      {/* Sidebar */}
      <aside className="no-print hidden w-56 lg:w-60 shrink-0 flex-col border-r border-mythria-stone bg-mythria-obsidian text-mythria-ivory md:flex">
        <div className="border-b border-white/10 px-6 py-5">
          <p className="font-editorial text-2xl font-semibold tracking-[0.22em]">MYTHRIA</p>
          <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-mythria-gold-light">
            {adminUser.customRoleName || adminUser.adminRole?.replace(/_/g, " ") || "ADMIN"}
          </p>
        </div>

        <nav className="flex-1 space-y-1 p-4">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-md px-3.5 py-2.5 text-xs font-semibold tracking-wide transition ${
                  active
                    ? "bg-mythria-gold text-white"
                    : "text-mythria-stone/85 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4 space-y-2">
          <Link
            href="/"
            target="_blank"
            className="flex items-center justify-between rounded px-3 py-2 text-xs text-mythria-stone/80 hover:bg-white/10"
          >
            <span>View Live Storefront</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2 rounded px-3 py-2 text-xs text-mythria-terracotta hover:bg-white/10"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 max-w-full">
        {/* Mobile Top Nav */}
        <div className="no-print flex items-center justify-between gap-3 border-b border-mythria-stone bg-white px-4 py-3 md:hidden">
          <span className="shrink-0 font-editorial text-lg font-semibold tracking-[0.14em]">
            MYTHRIA
          </span>
          <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto">
            {visibleNav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`whitespace-nowrap rounded px-2.5 py-1 text-[11px] font-semibold ${
                  pathname === item.href ? "bg-mythria-obsidian text-white" : "bg-mythria-sand"
                }`}
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>

        <main className="flex-1 min-w-0 max-w-full p-4 sm:p-6 lg:p-7">{children}</main>
      </div>
    </div>
  );
}
