"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  Instagram,
  ShieldCheck,
  Sparkles,
  Truck,
  RotateCcw,
} from "lucide-react";
import { ProductCard, ProductCardData } from "@/components/store/ProductCard";
import { expandProductsByColor } from "@/lib/productColors";
import { normalizeExternalUrl } from "@/lib/footerConfig";
import { useStore } from "@/components/providers/StoreProvider";

export interface HomepageBanner {
  id: string;
  title: string;
  subtitle: string | null;
  promoText: string | null;
  ctaText: string | null;
  ctaLink: string | null;
  desktopImageUrl: string;
  mobileImageUrl: string | null;
  placement: string;
}

export interface HomepageSectionItem {
  id: string;
  key: string;
  title: string;
  subtitle: string | null;
  type: string;
  config: Record<string, unknown>;
}

export interface CategoryTile {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
}

export interface ActiveCampaign {
  id: string;
  name: string;
  slug?: string;
  festivalType: string;
  description: string | null;
  badgeText: string | null;
  bannerImageDesktop: string | null;
  discountType?: "PERCENTAGE" | "FLAT";
  discountValue?: number;
  couponCode?: string | null;
  coupons: Array<{
    id: string;
    code: string;
    title: string;
    description: string | null;
  }>;
}

interface HomepageRendererProps {
  sections: HomepageSectionItem[];
  banners: HomepageBanner[];
  categories: CategoryTile[];
  campaigns: ActiveCampaign[];
  products: ProductCardData[];
  marqueeConfig?: {
    enabled: boolean;
    text: string;
    link: string;
  };
  instagramUrl?: string;
}

export function isVideoAsset(url?: string | null): boolean {
  if (!url) return false;
  const clean = url.split("?")[0].toLowerCase();
  return clean.endsWith(".mp4") || clean.endsWith(".webm") || clean.endsWith(".mov");
}

const DEFAULT_MARQUEE_PHRASES = [
  "SHOP MYTHRIA",
  "NEW SEASON ARRIVALS",
  "SHOP THE COLLECTION",
  "HANDLOOM & PURE LINEN",
  "SHOP NOW",
  "CONTEMPORARY INDIAN CRAFT",
  "SHOP FESTIVE EDITS",
  "EXPRESS PAN-INDIA DELIVERY",
];

export function HomepageRenderer({
  sections,
  banners,
  categories,
  campaigns,
  products,
  marqueeConfig,
  instagramUrl,
}: HomepageRendererProps) {
  const { recentlyViewedIds } = useStore();
  const [heroIdx, setHeroIdx] = useState(0);
  const [recentProducts, setRecentProducts] = useState<ProductCardData[]>([]);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [newsletterEmail, setNewsletterEmail] = useState("");
  const [newsletterStatus, setNewsletterStatus] = useState<string | null>(null);

  const heroBanners = banners.filter((b) => b.placement === "HERO");
  const festivalBanners = banners.filter((b) => b.placement === "FESTIVAL" || b.placement === "PROMO_MID");

  useEffect(() => {
    if (heroBanners.length <= 1) return;
    const t = setInterval(() => {
      setHeroIdx((i) => (i + 1) % heroBanners.length);
    }, 6000);
    return () => clearInterval(t);
  }, [heroBanners.length]);

  useEffect(() => {
    if (recentlyViewedIds.length === 0) return;
    fetch(`/api/products?ids=${encodeURIComponent(recentlyViewedIds.join(","))}&limit=4`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.products) setRecentProducts(d.products);
      })
      .catch(() => null);
  }, [recentlyViewedIds]);

  const handleCopyCoupon = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => null);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/newsletter", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: newsletterEmail }),
    });
    const data = await res.json();
    setNewsletterStatus(data.message || data.error);
    if (res.ok) setNewsletterEmail("");
  };

  const renderProductGrid = (
    section: HomepageSectionItem,
    list: ProductCardData[],
    fallbackHref: string
  ) => {
    const colorExpanded = expandProductsByColor(list);
    const items = colorExpanded.slice(0, Number(section.config?.maxItems || 4));
    if (items.length === 0) return null;
    const ctaHref = String(section.config?.ctaHref || fallbackHref);

    return (
      <section key={section.id} className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="mb-7 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h2 className="font-editorial text-3xl font-medium text-mythria-obsidian sm:text-4xl">
              {section.title}
            </h2>
            {section.subtitle && (
              <p className="mt-1 text-sm text-mythria-muted">{section.subtitle}</p>
            )}
          </div>
          <Link
            href={ctaHref}
            className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-mythria-obsidian hover:text-mythria-gold"
          >
            Explore All <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
          {items.map((p) => (
            <div key={p.cardKey || p.id} className="transition-transform duration-300 hover:-translate-y-1">
              <ProductCard product={p} />
            </div>
          ))}
        </div>
      </section>
    );
  };

  return (
    <div className="pb-10">
      {sections.map((section) => {
        switch (section.type) {
          case "HERO_CAROUSEL": {
            if (heroBanners.length === 0) return null;
            const active = heroBanners[heroIdx % heroBanners.length];
            const desktopIsVideo = isVideoAsset(active.desktopImageUrl);
            const mobileIsVideo = isVideoAsset(active.mobileImageUrl);
            return (
              <section key={section.id} className="relative overflow-hidden bg-mythria-obsidian">
                <div className="relative h-[460px] w-full sm:h-[540px] lg:h-[600px]">
                  {desktopIsVideo ? (
                    <video
                      key={active.id + "-desktop"}
                      autoPlay
                      muted
                      loop
                      playsInline
                      className="hidden h-full w-full object-cover opacity-90 sm:block"
                    >
                      <source src={active.desktopImageUrl} />
                    </video>
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={active.desktopImageUrl}
                      alt={active.title}
                      className="hidden h-full w-full object-cover opacity-90 animate-mythria-hero sm:block"
                    />
                  )}

                  {mobileIsVideo || (desktopIsVideo && !active.mobileImageUrl) ? (
                    <video
                      key={active.id + "-mobile"}
                      autoPlay
                      muted
                      loop
                      playsInline
                      className="block h-full w-full object-cover opacity-90 sm:hidden"
                    >
                      <source src={active.mobileImageUrl || active.desktopImageUrl} />
                    </video>
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={active.mobileImageUrl || active.desktopImageUrl}
                      alt={active.title}
                      className="block h-full w-full object-cover opacity-90 animate-mythria-hero sm:hidden"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />

                  <div className="absolute inset-0 mx-auto flex max-w-7xl flex-col justify-end px-5 pb-12 sm:px-8 lg:pb-16">
                    {active.promoText && (
                      <span className="mb-3 inline-block w-fit border border-mythria-gold-light/60 bg-black/40 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.25em] text-mythria-gold-light backdrop-blur">
                        {active.promoText}
                      </span>
                    )}
                    <h1 className="max-w-2xl font-editorial text-4xl font-medium leading-tight text-white sm:text-5xl lg:text-6xl">
                      {active.title}
                    </h1>
                    {active.subtitle && (
                      <p className="mt-3 max-w-xl text-sm text-mythria-stone/90 sm:text-base">
                        {active.subtitle}
                      </p>
                    )}
                    <div className="mt-6 flex flex-wrap gap-3">
                      <Link
                        href={active.ctaLink || "/shop"}
                        className="inline-flex items-center gap-2 rounded bg-mythria-ivory px-7 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-mythria-obsidian transition hover:bg-mythria-gold hover:text-white"
                      >
                        {active.ctaText || "Shop Collection"}
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </div>
                  </div>

                  {heroBanners.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setHeroIdx((i) => (i - 1 + heroBanners.length) % heroBanners.length)
                        }
                        aria-label="Previous banner"
                        className="absolute right-14 top-4 rounded-full bg-black/45 p-2 text-white backdrop-blur hover:bg-black/70 sm:right-16 sm:top-6"
                      >
                        <ChevronLeft className="h-5 w-5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setHeroIdx((i) => (i + 1) % heroBanners.length)}
                        aria-label="Next banner"
                        className="absolute right-4 top-4 rounded-full bg-black/45 p-2 text-white backdrop-blur hover:bg-black/70 sm:right-5 sm:top-6"
                      >
                        <ChevronRight className="h-5 w-5" />
                      </button>
                      <div className="absolute bottom-4 right-6 flex gap-2">
                        {heroBanners.map((b, idx) => (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => setHeroIdx(idx)}
                            aria-label={`Slide ${idx + 1}`}
                            className={`h-1.5 rounded-full transition-all ${
                              idx === heroIdx ? "w-7 bg-mythria-gold-light" : "w-2 bg-white/40"
                            }`}
                          />
                        ))}
                      </div>
                    </>
                  )}
                </div>

                {/* Editorial Left-to-Right Moving SHOP Marquee Strip */}
                {(marqueeConfig?.enabled ?? true) && (
                  <div className="pause-on-hover overflow-hidden border-y border-mythria-gold/30 bg-mythria-obsidian py-2.5 text-mythria-ivory">
                    <div className="animate-mythria-ltr">
                      {(() => {
                        const rawPhrases = (marqueeConfig?.text || "")
                          .split(/[|·•\n]+/)
                          .map((s) => s.trim())
                          .filter(Boolean);
                        const basePhrases =
                          rawPhrases.length > 0 ? rawPhrases : DEFAULT_MARQUEE_PHRASES;
                        const filledPhrases =
                          basePhrases.length < 6
                            ? Array.from(
                                { length: 6 },
                                (_, k) => basePhrases[k % basePhrases.length]
                              )
                            : basePhrases;
                        const targetHref = marqueeConfig?.link || "/shop";
                        return [0, 1].map((dup) => (
                          <div key={dup} className="flex shrink-0 items-center">
                            {filledPhrases.map((phrase, i) => (
                              <Link
                                key={`${dup}-${i}`}
                                href={targetHref}
                                className="inline-flex items-center gap-5 px-5 text-[11px] font-semibold uppercase tracking-[0.26em] text-mythria-ivory/95 transition hover:text-mythria-gold-light whitespace-nowrap"
                              >
                                <span>{phrase}</span>
                                <span className="text-mythria-gold-light/80" aria-hidden="true">
                                  &#10022;
                                </span>
                              </Link>
                            ))}
                          </div>
                        ));
                      })()}
                    </div>
                  </div>
                )}
              </section>
            );
          }

          case "PROMO_STRIP": {
            const expandedShowcase = expandProductsByColor(products).slice(0, 12);
            const glideSeed =
              expandedShowcase.length > 0 && expandedShowcase.length < 6
                ? Array.from(
                    { length: 6 },
                    (_, idx) => expandedShowcase[idx % expandedShowcase.length]
                  )
                : expandedShowcase;

            return (
              <React.Fragment key={section.id}>
                <section className="border-b border-mythria-stone bg-mythria-sand/60 animate-mythria-reveal">
                  <div className="mx-auto grid max-w-7xl grid-cols-2 gap-4 px-4 py-5 sm:px-6 md:grid-cols-4 lg:px-8">
                    <div className="flex items-center gap-3">
                      <Truck className="h-5 w-5 shrink-0 text-mythria-gold" />
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider">Free Delivery</p>
                        <p className="text-[11px] text-mythria-muted">Above ₹1,999 Pan-India</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <RotateCcw className="h-5 w-5 shrink-0 text-mythria-gold" />
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider">14-Day Exchange</p>
                        <p className="text-[11px] text-mythria-muted">Hassle-free doorstep pickup</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <Sparkles className="h-5 w-5 shrink-0 text-mythria-gold" />
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider">Quality Fabrics</p>
                        <p className="text-[11px] text-mythria-muted">Pure Linen &amp; Chanderi</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <ShieldCheck className="h-5 w-5 shrink-0 text-mythria-gold" />
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider">Secure Payments</p>
                        <p className="text-[11px] text-mythria-muted">Razorpay UPI, Cards &amp; COD</p>
                      </div>
                    </div>
                  </div>
                </section>

                {glideSeed.length > 0 && (
                  <section className="overflow-hidden border-b border-mythria-stone/70 bg-mythria-ivory py-10">
                    <div className="mx-auto mb-6 flex max-w-7xl items-end justify-between gap-4 px-4 sm:px-6 lg:px-8">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-mythria-gold">
                          COLLECTION IN MOTION
                        </p>
                        <h2 className="mt-1 font-editorial text-3xl font-medium text-mythria-obsidian sm:text-4xl">
                          Curated Styles Showcase
                        </h2>
                      </div>
                      <Link
                        href="/shop"
                        className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-mythria-obsidian hover:text-mythria-gold"
                      >
                        Shop All <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>

                    <div className="pause-on-hover relative w-full overflow-hidden py-1">
                      <div className="animate-mythria-cards">
                        {[0, 1].map((dup) => (
                          <div key={dup} className="flex shrink-0 gap-4 pr-4 sm:gap-6 sm:pr-6">
                            {glideSeed.map((p, idx) => (
                              <div
                                key={`${dup}-${p.cardKey || p.id}-${idx}`}
                                className="w-[205px] shrink-0 transition-transform duration-300 hover:-translate-y-1 sm:w-[245px]"
                              >
                                <ProductCard product={p} />
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                    </div>
                  </section>
                )}
              </React.Fragment>
            );
          }

          case "FEATURED_COLLECTIONS":
            return (
              <section key={section.id} className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
                <div className="mb-7 text-center">
                  <h2 className="font-editorial text-3xl font-medium sm:text-4xl">
                    {section.title}
                  </h2>
                  {section.subtitle && (
                    <p className="mt-1 text-sm text-mythria-muted">{section.subtitle}</p>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                  {categories.slice(0, 4).map((cat) => (
                    <Link
                      key={cat.id}
                      href={`/shop?category=${encodeURIComponent(cat.slug)}`}
                      className="group relative aspect-[4/5] overflow-hidden rounded-md bg-mythria-obsidian"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={cat.imageUrl || "/images/placeholders/cat-men.svg"}
                        alt={cat.name}
                        className="h-full w-full object-cover opacity-90 transition-transform duration-700 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                      <div className="absolute inset-x-4 bottom-4">
                        <h3 className="font-editorial text-2xl font-medium text-white">
                          {cat.name}
                        </h3>
                        <p className="mt-0.5 text-[11px] uppercase tracking-[0.18em] text-mythria-gold-light">
                          Shop Now →
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            );

          case "FESTIVAL_OFFERS": {
            const promoBanner = festivalBanners[0];
            if (!promoBanner && campaigns.length === 0) return null;
            return (
              <section key={section.id} className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
                <div className="overflow-hidden rounded-lg border border-mythria-stone bg-mythria-obsidian text-white">
                  <div className="grid items-center lg:grid-cols-12">
                    <div className="p-7 sm:p-10 lg:col-span-7 space-y-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-block rounded border border-mythria-gold-light/50 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-mythria-gold-light">
                          {campaigns[0]?.badgeText || promoBanner?.promoText || "FESTIVAL OFFER"}
                        </span>
                        {campaigns[0]?.discountValue && campaigns[0].discountValue > 0 && (
                          <span className="inline-block rounded bg-mythria-gold px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                            {campaigns[0].discountType === "FLAT"
                              ? `₹${Math.round(campaigns[0].discountValue / 100)} OFF`
                              : `${campaigns[0].discountValue}% OFF`}
                          </span>
                        )}
                      </div>
                      <h2 className="font-editorial text-3xl font-medium sm:text-4xl">
                        {campaigns[0]?.name || promoBanner?.title || section.title}
                      </h2>
                      <p className="text-sm text-mythria-stone/85">
                        {campaigns[0]?.description || promoBanner?.subtitle || section.subtitle}
                      </p>

                      {(campaigns[0]?.couponCode || campaigns.flatMap((c) => c.coupons).length > 0) && (
                        <div className="flex flex-wrap gap-3 pt-2">
                          {campaigns[0]?.couponCode && (
                            <button
                              type="button"
                              onClick={() => handleCopyCoupon(campaigns[0].couponCode!)}
                              className="flex items-center gap-2 rounded border border-dashed border-mythria-gold-light bg-white/10 px-4 py-2 text-xs font-semibold tracking-wider text-mythria-gold-light hover:bg-white/20"
                            >
                              <span>CODE: {campaigns[0].couponCode}</span>
                              {copiedCode === campaigns[0].couponCode ? (
                                <Check className="h-3.5 w-3.5" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          )}
                          {campaigns
                            .flatMap((c) => c.coupons)
                            .filter((c) => c.code !== campaigns[0]?.couponCode)
                            .slice(0, 2)
                            .map((coupon) => (
                              <button
                                key={coupon.id}
                                type="button"
                                onClick={() => handleCopyCoupon(coupon.code)}
                                className="flex items-center gap-2 rounded border border-dashed border-mythria-gold-light bg-white/10 px-4 py-2 text-xs font-semibold tracking-wider text-mythria-gold-light hover:bg-white/20"
                              >
                                <span>CODE: {coupon.code}</span>
                                {copiedCode === coupon.code ? (
                                  <Check className="h-3.5 w-3.5" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>
                            ))}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-3 pt-2">
                        <Link
                          href={
                            campaigns[0]?.slug
                              ? `/offers?campaign=${encodeURIComponent(campaigns[0].slug)}`
                              : "/offers"
                          }
                          className="inline-flex items-center gap-2 rounded bg-mythria-gold px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-white hover:bg-mythria-gold-light"
                        >
                          Shop Eligible Offer Products <ArrowRight className="h-4 w-4" />
                        </Link>
                        {campaigns.length > 1 && (
                          <Link
                            href="/offers"
                            className="text-xs font-semibold uppercase tracking-wider text-mythria-gold-light underline underline-offset-4 hover:text-white"
                          >
                            View All {campaigns.length} Campaigns &rarr;
                          </Link>
                        )}
                      </div>
                    </div>

                    {promoBanner && (
                      <div className="h-56 lg:col-span-5 lg:h-full">
                        {isVideoAsset(promoBanner.desktopImageUrl) ? (
                          <video
                            autoPlay
                            muted
                            loop
                            playsInline
                            className="h-full w-full object-cover"
                          >
                            <source src={promoBanner.desktopImageUrl} />
                          </video>
                        ) : (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={promoBanner.desktopImageUrl}
                            alt={promoBanner.title}
                            className="h-full w-full object-cover"
                          />
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </section>
            );
          }

          case "NEW_ARRIVALS":
            return renderProductGrid(
              section,
              products.filter((p) => p.isNewArrival),
              "/shop?sort=newest"
            );

          case "TRENDING":
            return renderProductGrid(
              section,
              products.filter((p) => (p as unknown as { isTrending?: boolean }).isTrending),
              "/shop?sort=popularity"
            );

          case "BEST_SELLERS":
            return renderProductGrid(
              section,
              products.filter((p) => p.isBestSeller),
              "/shop?sort=popularity"
            );

          case "MENS_FASHION": {
            const targetSlug = String(section.config?.categorySlug || "men").toLowerCase();
            return renderProductGrid(
              section,
              products.filter((p) => {
                const slug = (
                  (p as unknown as { categorySlugPath?: string }).categorySlugPath ||
                  p.category?.slug ||
                  ""
                ).toLowerCase();
                return slug.split("/").some((seg) => seg === targetSlug || seg.startsWith(`${targetSlug}-`));
              }),
              `/shop?category=${encodeURIComponent(targetSlug)}`
            );
          }

          case "WOMENS_FASHION": {
            const targetSlug = String(section.config?.categorySlug || "women").toLowerCase();
            return renderProductGrid(
              section,
              products.filter((p) => {
                const slug = (
                  (p as unknown as { categorySlugPath?: string }).categorySlugPath ||
                  p.category?.slug ||
                  ""
                ).toLowerCase();
                return (
                  slug.split("/").some((seg) => seg === targetSlug || seg.startsWith(`${targetSlug}-`)) ||
                  slug.includes("ethnic")
                );
              }),
              `/shop?category=${encodeURIComponent(targetSlug)}`
            );
          }

          case "ACCESSORIES": {
            const targetSlug = String(section.config?.categorySlug || "accessories").toLowerCase();
            return renderProductGrid(
              section,
              products.filter((p) => {
                const slug = (
                  (p as unknown as { categorySlugPath?: string }).categorySlugPath ||
                  p.category?.slug ||
                  ""
                ).toLowerCase();
                return (
                  slug.split("/").some((seg) => seg === targetSlug || seg.startsWith(`${targetSlug}-`)) ||
                  slug.includes("stole")
                );
              }),
              `/shop?category=${encodeURIComponent(targetSlug)}`
            );
          }

          case "SPECIAL_OFFERS":
            return renderProductGrid(
              section,
              products.filter(
                (p) =>
                  p.originalPricePaise > p.sellingPricePaise &&
                  ((p.originalPricePaise - p.sellingPricePaise) / p.originalPricePaise) * 100 >= 15
              ),
              "/shop?discount=15"
            );

          case "RECENTLY_VIEWED":
            if (recentProducts.length === 0) return null;
            return renderProductGrid(section, recentProducts, "/shop");

          case "INSTAGRAM_FEED": {
            const igHref = normalizeExternalUrl(instagramUrl) || "https://www.instagram.com/";
            return (
              <section key={section.id} className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
                <div className="mb-7 flex flex-col items-center text-center">
                  <a
                    href={igHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-mythria-gold hover:underline"
                  >
                    <Instagram className="h-4 w-4" /> MYTHRIA COMMUNITY
                  </a>
                  <h2 className="mt-1 font-editorial text-3xl font-medium sm:text-4xl">
                    {section.title}
                  </h2>
                  {section.subtitle && (
                    <p className="mt-1 text-sm text-mythria-muted">{section.subtitle}</p>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    "/images/placeholders/prod-coord-1.svg",
                    "/images/placeholders/prod-kurta-1.svg",
                    "/images/placeholders/prod-dress-1.svg",
                    "/images/placeholders/prod-overshirt-1.svg",
                  ].map((img, i) => (
                    <a
                      key={i}
                      href={igHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group relative aspect-square overflow-hidden rounded bg-mythria-sand"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={img}
                        alt={`MYTHRIA Style ${i + 1}`}
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                      />
                    </a>
                  ))}
                </div>
                <div className="mt-5 text-center">
                  <a
                    href={igHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-full border border-mythria-obsidian px-5 py-2 text-xs font-semibold uppercase tracking-widest text-mythria-obsidian transition hover:bg-mythria-obsidian hover:text-white"
                  >
                    <Instagram className="h-3.5 w-3.5" /> Follow Us on Instagram &rarr;
                  </a>
                </div>
              </section>
            );
          }

          case "NEWSLETTER":
            return (
              <section
                key={section.id}
                className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8"
              >
                <div className="rounded-lg border border-mythria-stone bg-mythria-sand/70 px-6 py-12 text-center sm:px-12">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-mythria-gold">
                    UPDATES &amp; OFFERS
                  </p>
                  <h2 className="mt-2 font-editorial text-3xl font-medium sm:text-4xl">
                    {section.title}
                  </h2>
                  {section.subtitle && (
                    <p className="mx-auto mt-2 max-w-lg text-sm text-mythria-muted">
                      {section.subtitle}
                    </p>
                  )}
                  <form
                    onSubmit={handleNewsletterSubmit}
                    className="mx-auto mt-6 flex max-w-md flex-col gap-2.5 sm:flex-row"
                  >
                    <input
                      type="email"
                      required
                      value={newsletterEmail}
                      onChange={(e) => setNewsletterEmail(e.target.value)}
                      placeholder="Enter your email address"
                      className="flex-1 rounded border border-mythria-stone bg-white px-4 py-3 text-sm focus:border-mythria-gold focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="rounded bg-mythria-obsidian px-7 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-white hover:bg-mythria-charcoal"
                    >
                      Subscribe
                    </button>
                  </form>
                  {newsletterStatus && (
                    <p className="mt-3 text-xs font-medium text-mythria-sage">
                      {newsletterStatus}
                    </p>
                  )}
                </div>
              </section>
            );

          default:
            return null;
        }
      })}
    </div>
  );
}
