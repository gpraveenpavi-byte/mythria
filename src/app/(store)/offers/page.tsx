"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, Copy, Sparkles, Tag } from "lucide-react";
import { ProductCard, ProductCardData } from "@/components/store/ProductCard";
import { formatINR } from "@/lib/currency";
import { expandProductsByColor } from "@/lib/productColors";

interface OfferCampaign {
  id: string;
  name: string;
  slug: string;
  festivalType: string;
  description: string | null;
  badgeText: string | null;
  discountType: "PERCENTAGE" | "FLAT";
  discountValue: number;
  couponCode: string | null;
  applicableCategoryIds: string[];
  applicableProductIds: string[];
  startsAt: string;
  endsAt: string;
  coupons: Array<{
    id: string;
    code: string;
    title: string;
    discountType: "PERCENTAGE" | "FLAT";
    discountValue: number;
  }>;
  eligibleCategories: Array<{ id: string; name: string; slug: string }>;
  eligibleProducts: ProductCardData[];
}

function OffersContent() {
  const sp = useSearchParams();
  const campaignSlug = sp.get("campaign") || "";

  const [campaigns, setCampaigns] = useState<OfferCampaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    const url = campaignSlug
      ? `/api/offers?campaign=${encodeURIComponent(campaignSlug)}`
      : "/api/offers";
    fetch(url, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { campaigns: [] }))
      .then((d) => setCampaigns(d.campaigns || []))
      .finally(() => setLoading(false));
  }, [campaignSlug]);

  const handleCopy = (code: string) => {
    navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 space-y-12">
      <div className="border-b border-mythria-stone pb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-mythria-gold">
            Festive &amp; Special Offers
          </p>
          <h1 className="mt-2 font-editorial text-4xl font-medium text-mythria-obsidian">
            Festive &amp; Campaign Offers
          </h1>
          <p className="mt-1.5 text-sm text-mythria-muted">
            Browse all active MYTHRIA discounts and eligible products included in each offer.
          </p>
        </div>
        {campaignSlug && (
          <Link
            href="/offers"
            className="rounded-full border border-mythria-stone bg-white px-4 py-2 text-xs font-semibold hover:bg-mythria-sand"
          >
            View All Active Offers
          </Link>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-80 animate-pulse rounded-lg bg-mythria-sand" />
          ))}
        </div>
      ) : campaigns.length === 0 ? (
        <div className="rounded-2xl border border-mythria-stone bg-white p-14 text-center space-y-4">
          <Sparkles className="mx-auto h-8 w-8 text-mythria-gold" />
          <h2 className="font-editorial text-2xl">No Active Festival Campaigns Right Now</h2>
          <p className="text-xs text-mythria-muted">
            Explore our full catalog and current markdowns in the main shop.
          </p>
          <Link
            href="/shop"
            className="inline-block rounded-full bg-mythria-obsidian px-6 py-2.5 text-xs font-semibold uppercase tracking-widest text-white"
          >
            Browse Full Collection
          </Link>
        </div>
      ) : (
        <div className="space-y-14">
          {campaigns.map((camp) => {
            const discountLabel =
              camp.discountValue > 0
                ? camp.discountType === "PERCENTAGE"
                  ? `${camp.discountValue}% OFF`
                  : `${formatINR(camp.discountValue)} OFF`
                : null;
            const activeCode = camp.couponCode || camp.coupons[0]?.code || null;

            return (
              <section key={camp.id} className="space-y-6">
                {/* Campaign Banner Card */}
                <div className="rounded-2xl border border-mythria-stone bg-mythria-obsidian p-7 text-white sm:p-10">
                  <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                    <div className="space-y-3 max-w-2xl">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded border border-mythria-gold-light/50 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-mythria-gold-light">
                          {camp.badgeText || camp.festivalType.replace(/_/g, " ")}
                        </span>
                        {discountLabel && (
                          <span className="rounded bg-mythria-gold px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
                            {discountLabel}
                          </span>
                        )}
                      </div>

                      <h2 className="font-editorial text-3xl font-medium sm:text-4xl">
                        {camp.name}
                      </h2>
                      {camp.description && (
                        <p className="text-sm text-mythria-stone/85">{camp.description}</p>
                      )}

                      <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-mythria-stone/75">
                        <span>
                          Valid till {new Date(camp.endsAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                        </span>
                        <span>·</span>
                        <span>
                          {camp.eligibleProducts.length} eligible product(s)
                          {camp.eligibleCategories.length > 0
                            ? ` across ${camp.eligibleCategories.map((c) => c.name).join(", ")}`
                            : camp.applicableProductIds.length > 0
                            ? " (selected products)"
                            : " (all products)"}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col items-start gap-3 lg:items-end">
                      {activeCode && (
                        <button
                          type="button"
                          onClick={() => handleCopy(activeCode)}
                          className="inline-flex items-center gap-2 rounded-lg border border-dashed border-mythria-gold-light bg-white/10 px-4 py-2.5 text-xs font-semibold tracking-wider text-mythria-gold-light hover:bg-white/20"
                        >
                          <Tag className="h-3.5 w-3.5" />
                          <span>USE CODE: {activeCode}</span>
                          {copiedCode === activeCode ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                      <Link
                        href={`/shop?campaign=${encodeURIComponent(camp.slug)}`}
                        className="text-xs font-semibold uppercase tracking-wider text-mythria-gold-light underline underline-offset-4 hover:text-white"
                      >
                        Filter in Full Shop &rarr;
                      </Link>
                    </div>
                  </div>
                </div>

                {/* Eligible Products Grid */}
                {camp.eligibleProducts.length === 0 ? (
                  <p className="rounded-lg border border-mythria-stone bg-white p-6 text-center text-xs text-mythria-muted">
                    No published products currently match this campaign&apos;s category/product selection.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                    {expandProductsByColor(camp.eligibleProducts).map((product) => (
                      <ProductCard key={product.cardKey || product.id} product={product} />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function OffersPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-xs text-mythria-muted">
          Loading active offers...
        </div>
      }
    >
      <OffersContent />
    </Suspense>
  );
}
