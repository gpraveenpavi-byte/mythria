"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  Heart,
  Menu,
  Search,
  ShoppingBag,
  User,
  X,
  ChevronDown,
  Sparkles,
} from "lucide-react";
import { useStore } from "@/components/providers/StoreProvider";
import { BrandLogo } from "@/components/store/BrandLogo";
import { LaunchingSoonBanner } from "@/components/store/LaunchingSoonBanner";
import type { FestivalThemeKey } from "@/lib/festivalThemes";

export interface NavCategory {
  id: string;
  name: string;
  slug: string;
  children?: Array<{ id: string; name: string; slug: string }>;
}

interface HeaderProps {
  categories: NavCategory[];
  storeName?: string;
  logoUrl?: string | null;
  festivalKey?: FestivalThemeKey;
  festivalLogoUrl?: string | null;
  announcementEnabled?: boolean;
  announcementText?: string;
  announcementHighlightCode?: string;
  announcementLink?: string;
  announcementBgColor?: string;
  announcementTextColor?: string;
  allCatalogEnabled?: boolean;
  allCatalogLabel?: string;
  allCatalogLink?: string;
  searchPlaceholder?: string;
}

export function Header({
  categories,
  storeName = "MYTHRIA",
  logoUrl,
  festivalKey = "NONE",
  festivalLogoUrl,
  announcementEnabled = true,
  announcementText = "COMPLIMENTARY EXPRESS SHIPPING ABOVE ₹1,999 · USE CODE MYTHRIA15 FOR FESTIVE SAVINGS",
  announcementHighlightCode = "MYTHRIA15",
  announcementLink = "",
  announcementBgColor = "#141413",
  announcementTextColor = "#FAF8F5",
  allCatalogEnabled = true,
  allCatalogLabel = "Shop All",
  allCatalogLink = "/shop",
  searchPlaceholder = "Search linen, Chanderi, kurtas...",
}: HeaderProps) {
  const router = useRouter();
  const { user, cart, wishlistIds, setIsBagOpen, setIsAuthOpen } = useStore();
  const [searchQuery, setSearchQuery] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [hoveredCatId, setHoveredCatId] = useState<string | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<
    Array<{
      id: string;
      title: string;
      body: string;
      couponCode?: string | null;
      ctaUrl?: string | null;
      createdAt: string;
    }>
  >([]);

  useEffect(() => {
    fetch("/api/notifications")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.notifications) setNotifications(d.notifications);
      })
      .catch(() => null);
  }, [user?.id]);

  const totalItems = cart.items.reduce((acc, i) => acc + i.quantity, 0);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setMobileSearchOpen(false);
    router.push(`/shop?q=${encodeURIComponent(q)}`);
  };

  return (
    <>
    <header className="sticky top-0 z-40 border-b border-mythria-stone bg-mythria-ivory/95 backdrop-blur-md">
      {/* Launching Soon Preview Banner (desktop & mobile) */}
      <LaunchingSoonBanner variant="bar" />
      {/* Top Announcement Strip */}
      {announcementEnabled && (
        <div
          style={{ backgroundColor: announcementBgColor, color: announcementTextColor }}
          className="px-3 py-2 text-center text-[10px] sm:text-[11px] font-medium tracking-[0.12em] sm:tracking-[0.18em] break-words"
        >
          {(() => {
            const code = announcementHighlightCode.trim();
            const content =
              code && announcementText.includes(code) ? (
                <>
                  {announcementText.split(code)[0]}
                  <span className="font-semibold text-mythria-gold-light">{code}</span>
                  {announcementText.split(code).slice(1).join(code)}
                </>
              ) : (
                announcementText
              );

            const inner = (
              <span className="inline-flex items-center gap-2">
                <Sparkles className="h-3 w-3 text-mythria-gold-light shrink-0" />
                <span>{content}</span>
              </span>
            );

            return announcementLink ? (
              <Link href={announcementLink} className="hover:underline">
                {inner}
              </Link>
            ) : (
              inner
            );
          })()}
        </div>
      )}

      {/* Main Nav Bar */}
      <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 lg:px-8">
        {/* Left: Mobile Menu + Brand Wordmark */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="rounded-md p-1.5 sm:p-2 text-mythria-obsidian hover:bg-mythria-sand lg:hidden"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <Link href="/" className="flex shrink-0 items-center gap-2">
            <BrandLogo
              storeName={storeName}
              logoUrl={logoUrl}
              festivalKey={festivalKey}
              festivalLogoUrl={festivalLogoUrl}
            />
          </Link>
        </div>

        {/* Center: Dynamic Desktop Mega-Menu */}
        <nav className="hidden lg:flex lg:flex-1 lg:min-w-0 lg:flex-wrap lg:items-center lg:justify-center lg:gap-x-4 lg:gap-y-1 xl:gap-x-5">
          {allCatalogEnabled && (
            <Link
              href={allCatalogLink || "/shop"}
              className="whitespace-nowrap py-2 text-[11px] xl:text-xs font-semibold uppercase tracking-[0.12em] xl:tracking-[0.15em] text-mythria-charcoal transition hover:text-mythria-gold"
            >
              {allCatalogLabel}
            </Link>
          )}
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="relative py-3"
              onMouseEnter={() => setHoveredCatId(cat.id)}
              onMouseLeave={() => setHoveredCatId(null)}
            >
              <Link
                href={`/shop?category=${encodeURIComponent(cat.slug)}`}
                className="whitespace-nowrap flex items-center gap-1 text-[11px] xl:text-xs font-semibold uppercase tracking-[0.12em] xl:tracking-[0.15em] text-mythria-charcoal transition hover:text-mythria-gold"
              >
                {cat.name}
                {cat.children && cat.children.length > 0 && (
                  <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                )}
              </Link>

              {cat.children && cat.children.length > 0 && hoveredCatId === cat.id && (
                <div className="absolute left-0 top-full w-60 border border-mythria-stone bg-white p-4 shadow-luxury">
                  <p className="mb-2.5 border-b border-mythria-stone pb-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-mythria-muted">
                    {cat.name} Collection
                  </p>
                  <ul className="space-y-2">
                    {cat.children.map((sub) => (
                      <li key={sub.id}>
                        <Link
                          href={`/shop?category=${encodeURIComponent(sub.slug)}`}
                          className="block text-sm text-mythria-charcoal transition hover:translate-x-1 hover:text-mythria-gold"
                        >
                          {sub.name}
                        </Link>
                      </li>
                    ))}
                    <li className="pt-1 border-t border-mythria-sand">
                      <Link
                        href={`/shop?category=${encodeURIComponent(cat.slug)}`}
                        className="text-xs font-semibold uppercase tracking-wider text-mythria-terracotta"
                      >
                        View All {cat.name} →
                      </Link>
                    </li>
                  </ul>
                </div>
              )}
            </div>
          ))}
          <Link
            href="/offers"
            className="whitespace-nowrap py-2 flex items-center gap-1 text-[11px] xl:text-xs font-semibold uppercase tracking-[0.12em] xl:tracking-[0.15em] text-mythria-gold transition hover:text-mythria-obsidian"
          >
            Offers
          </Link>
        </nav>

        {/* Right: Search, Account, Wishlist, Bag */}
        <div className="flex shrink-0 items-center gap-0.5 sm:gap-2">
          <form onSubmit={handleSearch} className="relative hidden 2xl:block">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-48 rounded-full border border-mythria-stone bg-white/80 py-1.5 pl-8 pr-3 text-xs text-mythria-obsidian placeholder:text-mythria-muted focus:border-mythria-gold focus:outline-none"
            />
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-mythria-muted" />
          </form>

          <button
            type="button"
            onClick={() => setMobileSearchOpen((v) => !v)}
            className="rounded-full p-1.5 sm:p-2 text-mythria-obsidian hover:bg-mythria-sand 2xl:hidden"
            aria-label="Search"
          >
            <Search className="h-4 w-4 sm:h-5 sm:w-5" />
          </button>

          {user ? (
            <Link
              href="/account"
              className="flex items-center gap-1.5 rounded-full px-1.5 py-1.5 sm:px-2.5 text-xs font-medium text-mythria-obsidian hover:bg-mythria-sand"
              title="My Account"
            >
              <User className="h-4 w-4" />
              <span className="hidden sm:inline max-w-[80px] truncate">
                {user.name || "Account"}
              </span>
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => setIsAuthOpen(true)}
              className="flex items-center gap-1.5 rounded-full px-1.5 py-1.5 sm:px-2.5 text-xs font-medium text-mythria-obsidian hover:bg-mythria-sand"
              title="Sign In"
            >
              <User className="h-4 w-4" />
              <span className="hidden sm:inline">Sign In</span>
            </button>
          )}

          <div className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              className="relative rounded-full p-1.5 sm:p-2 text-mythria-obsidian hover:bg-mythria-sand"
              aria-label="Offers & Alerts"
              title="Offers & Alerts"
            >
              <Bell className="h-4 w-4 sm:h-5 sm:w-5" />
              {notifications.length > 0 && (
                <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-mythria-gold" />
              )}
            </button>
            {notifOpen && (
              <div className="absolute right-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-mythria-stone bg-white p-4 shadow-xl">
                <div className="mb-3 flex items-center justify-between border-b border-mythria-stone/60 pb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-mythria-obsidian">
                    Offers &amp; Updates
                  </span>
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    className="text-xs text-mythria-muted hover:text-mythria-obsidian"
                  >
                    Close
                  </button>
                </div>
                {notifications.length === 0 ? (
                  <p className="py-4 text-center text-xs text-mythria-muted">
                    No active offer alerts right now. Check back soon!
                  </p>
                ) : (
                  <div className="max-h-72 space-y-2.5 overflow-y-auto">
                    {notifications.slice(0, 8).map((n) => (
                      <Link
                        key={n.id}
                        href={n.ctaUrl || "/shop"}
                        onClick={() => setNotifOpen(false)}
                        className="block rounded-xl border border-mythria-stone/60 bg-mythria-ivory/60 p-3 hover:border-mythria-gold"
                      >
                        <p className="text-xs font-semibold text-mythria-obsidian">{n.title}</p>
                        <p className="mt-0.5 text-[11px] leading-snug text-mythria-muted">{n.body}</p>
                        {n.couponCode && (
                          <span className="mt-1.5 inline-block rounded bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-mythria-gold border border-mythria-stone">
                            CODE: {n.couponCode}
                          </span>
                        )}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <Link
            href="/account?tab=wishlist"
            className="relative rounded-full p-1.5 sm:p-2 text-mythria-obsidian hover:bg-mythria-sand"
            aria-label="Wishlist"
          >
            <Heart className="h-4 w-4 sm:h-5 sm:w-5" />
            {wishlistIds.length > 0 && (
              <span className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-mythria-terracotta text-[10px] font-bold text-white">
                {wishlistIds.length}
              </span>
            )}
          </Link>

          <button
            type="button"
            onClick={() => setIsBagOpen(true)}
            className="relative flex items-center gap-1 rounded-full bg-mythria-obsidian px-2.5 py-1.5 sm:gap-1.5 sm:px-3.5 sm:py-2 text-xs font-semibold text-mythria-ivory transition hover:bg-mythria-charcoal"
            aria-label="Open Shopping Bag"
          >
            <ShoppingBag className="h-4 w-4" />
            <span className="hidden sm:inline">Bag</span>
            <span className="rounded-full bg-mythria-gold px-1.5 py-0.5 text-[10px] font-bold text-white">
              {totalItems}
            </span>
          </button>
        </div>
      </div>

      {/* Expandable Search Bar (Mobile & Laptop < 1536px) */}
      {mobileSearchOpen && (
        <div className="border-t border-mythria-stone bg-white px-4 py-3 2xl:hidden">
          <form onSubmit={handleSearch} className="relative">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search kurtas, dresses, fabrics..."
              autoFocus
              className="w-full rounded-full border border-mythria-stone bg-mythria-ivory py-2 pl-10 pr-4 text-sm focus:border-mythria-gold focus:outline-none"
            />
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-mythria-muted" />
          </form>
        </div>
      )}
    </header>

      {/* Mobile Navigation Drawer (rendered outside header so backdrop-blur cannot clip fixed positioning) */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex h-[100dvh] w-80 max-w-[85vw] flex-col bg-mythria-ivory p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-mythria-stone pb-4">
              <span className="font-editorial text-2xl font-semibold tracking-[0.2em]">
                {storeName}
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-full p-1.5 hover:bg-mythria-sand"
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 flex-1 space-y-4 overflow-y-auto">
              <form onSubmit={(e) => { handleSearch(e); setMobileMenuOpen(false); }} className="relative">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search kurtas, dresses, fabrics..."
                  className="w-full rounded-full border border-mythria-stone bg-white py-2 pl-9 pr-4 text-sm focus:border-mythria-gold focus:outline-none"
                />
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mythria-muted" />
              </form>

              {allCatalogEnabled && (
                <Link
                  href={allCatalogLink || "/shop"}
                  onClick={() => setMobileMenuOpen(false)}
                  className="block rounded-lg px-2 py-2 text-sm font-semibold uppercase tracking-[0.16em] text-mythria-obsidian hover:bg-mythria-sand/60"
                >
                  {allCatalogLabel}
                </Link>
              )}
              {categories.map((cat) => (
                <div key={cat.id} className="space-y-2 border-t border-mythria-stone/70 pt-3">
                  <Link
                    href={`/shop?category=${encodeURIComponent(cat.slug)}`}
                    onClick={() => setMobileMenuOpen(false)}
                    className="block px-2 text-sm font-semibold uppercase tracking-[0.16em] text-mythria-obsidian"
                  >
                    {cat.name}
                  </Link>
                  {cat.children && cat.children.length > 0 && (
                    <div className="space-y-1.5 pl-4">
                      {cat.children.map((sub) => (
                        <Link
                          key={sub.id}
                          href={`/shop?category=${encodeURIComponent(sub.slug)}`}
                          onClick={() => setMobileMenuOpen(false)}
                          className="block py-1 text-sm text-mythria-muted hover:text-mythria-obsidian"
                        >
                          {sub.name}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              <div className="space-y-2 border-t border-mythria-stone/70 pt-3">
                <Link
                  href="/offers"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block px-2 py-1 text-sm font-semibold uppercase tracking-[0.16em] text-mythria-gold"
                >
                  Festive &amp; Campaign Offers
                </Link>
                <Link
                  href="/account?tab=wishlist"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block px-2 py-1 text-sm text-mythria-obsidian hover:text-mythria-gold"
                >
                  Wishlist ({wishlistIds.length})
                </Link>
                <Link
                  href="/account?tab=orders"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block px-2 py-1 text-sm text-mythria-obsidian hover:text-mythria-gold"
                >
                  Track Order &amp; Invoices
                </Link>
              </div>
            </div>

            <div className="border-t border-mythria-stone pt-4 space-y-2">
              {user ? (
                <Link
                  href="/account"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block w-full rounded-md bg-mythria-obsidian py-2.5 text-center text-xs font-semibold uppercase tracking-widest text-white"
                >
                  My Account &amp; Orders
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setIsAuthOpen(true);
                  }}
                  className="block w-full rounded-md bg-mythria-obsidian py-2.5 text-center text-xs font-semibold uppercase tracking-widest text-white"
                >
                  Sign In with Google
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
