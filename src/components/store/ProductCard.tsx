"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Heart, Play } from "lucide-react";
import { formatINR, getDiscountPercent } from "@/lib/currency";
import { isVideoAsset } from "@/lib/mediaCriteria";
import { sortSizeStrings } from "@/lib/sizes";
import { useStore } from "@/components/providers/StoreProvider";

export interface ProductCardData {
  id: string;
  cardKey?: string;
  name: string;
  slug: string;
  href?: string;
  displayColorName?: string;
  displayColorHex?: string;
  brand: string;
  originalPricePaise: number;
  sellingPricePaise: number;
  isFeatured?: boolean;
  isBestSeller?: boolean;
  isNewArrival?: boolean;
  category?: { name: string; slug: string } | null;
  images: Array<{ url: string; altText?: string | null }>;
  variants: Array<{
    id: string;
    size: string;
    colorName: string;
    colorHex: string;
    stock: number;
  }>;
}

export function ProductCard({ product }: { product: ProductCardData }) {
  const { wishlistIds, toggleWishlist } = useStore();
  const [hovered, setHovered] = useState(false);

  const isWishlisted = wishlistIds.includes(product.id);
  const productHref = product.href || `/product/${product.slug}`;
  const discountPct = getDiscountPercent(
    product.originalPricePaise,
    product.sellingPricePaise
  );

  const imageOnly = product.images.filter((m) => !isVideoAsset(m.url));
  const firstVideo = product.images.find((m) => isVideoAsset(m.url));
  const primaryImg =
    imageOnly[0]?.url || "/images/placeholders/prod-kurta-1.svg";
  const secondaryImg = imageOnly[1]?.url || primaryImg;

  const uniqueColors = Array.from(
    new Map(product.variants.map((v) => [v.colorName, v.colorHex])).entries()
  );
  const activeColorName = product.displayColorName || uniqueColors[0]?.[0] || "";
  const activeColorHex = product.displayColorHex || uniqueColors[0]?.[1] || "";
  const availableSizes = sortSizeStrings(
    Array.from(
      new Set(product.variants.filter((v) => v.stock > 0).map((v) => v.size))
    )
  );

  const badge = product.isBestSeller
    ? "Best Seller"
    : product.isNewArrival
    ? "New Arrival"
    : discountPct >= 15
    ? "Sale"
    : null;

  return (
    <div
      className="group relative flex flex-col"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-md bg-mythria-sand">
        <Link href={productHref} className="block h-full w-full">
          {hovered && firstVideo ? (
            <video
              src={firstVideo.url}
              autoPlay
              muted
              loop
              playsInline
              className="h-full w-full object-cover"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={hovered ? secondaryImg : primaryImg}
              alt={product.name}
              className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
            />
          )}
        </Link>

        {firstVideo && !hovered && (
          <span className="pointer-events-none absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-white backdrop-blur">
            <Play className="h-2.5 w-2.5 fill-white" /> Video
          </span>
        )}

        {/* Badges */}
        {badge && (
          <span
            className={`absolute left-2.5 top-2.5 rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] ${
              badge === "Sale"
                ? "bg-mythria-terracotta text-white"
                : badge === "Best Seller"
                ? "bg-mythria-obsidian text-mythria-gold-light"
                : "bg-white/90 text-mythria-obsidian"
            }`}
          >
            {badge}
          </span>
        )}

        {/* Wishlist Toggle */}
        <button
          type="button"
          onClick={() => toggleWishlist(product.id)}
          aria-label="Toggle wishlist"
          className="absolute right-2.5 top-2.5 rounded-full bg-white/85 p-2 text-mythria-obsidian shadow-sm backdrop-blur transition hover:scale-105"
        >
          <Heart
            className={`h-4 w-4 ${
              isWishlisted ? "fill-mythria-terracotta text-mythria-terracotta" : ""
            }`}
          />
        </button>

        {/* Quick Size Hover Bar */}
        {availableSizes.length > 0 && (
          <div className="pointer-events-none absolute inset-x-2 bottom-2 hidden translate-y-2 rounded border border-black/10 bg-white/95 px-2.5 py-1.5 opacity-0 shadow-md backdrop-blur transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 sm:block">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#55524C]">
              Sizes: <span className="font-bold text-[#141413]">{availableSizes.join(" · ")}</span>
            </p>
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-1 flex-col justify-between space-y-1.5">
        <div>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-mythria-muted truncate">
              {product.category?.name || product.brand}
            </p>
            {activeColorName && (
              <div className="flex shrink-0 items-center gap-1.5" title={activeColorName}>
                <span
                  className="h-2.5 w-2.5 rounded-full border border-mythria-stone"
                  style={{ backgroundColor: activeColorHex }}
                />
                <span className="max-w-[76px] truncate text-[10px] font-medium text-mythria-charcoal">
                  {activeColorName}
                </span>
              </div>
            )}
          </div>

          <Link
            href={productHref}
            className="mt-0.5 block text-sm font-medium text-mythria-obsidian transition hover:text-mythria-gold line-clamp-1"
          >
            {product.name}
            {activeColorName &&
            !product.name.toLowerCase().includes(activeColorName.toLowerCase())
              ? ` (${activeColorName})`
              : ""}
          </Link>
        </div>

        <div className="flex items-baseline gap-2">
          <span className="text-sm font-bold text-mythria-obsidian">
            {formatINR(product.sellingPricePaise)}
          </span>
          {discountPct > 0 && (
            <>
              <span className="text-xs text-mythria-muted line-through">
                {formatINR(product.originalPricePaise)}
              </span>
              <span className="text-xs font-semibold text-mythria-terracotta">
                ({discountPct}% OFF)
              </span>
            </>
          )}
        </div>

        {availableSizes.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {availableSizes.map((sz) => (
              <span
                key={sz}
                className="rounded border border-mythria-stone bg-white/80 px-1.5 py-0.5 text-[10px] font-semibold text-mythria-charcoal"
              >
                {sz}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
