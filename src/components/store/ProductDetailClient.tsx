"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Heart,
  MapPin,
  Play,
  Ruler,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
  X,
  ZoomIn,
} from "lucide-react";
import { formatINR, getDiscountPercent } from "@/lib/currency";
import { isVideoAsset } from "@/lib/mediaCriteria";
import { compareSizes } from "@/lib/sizes";
import { useStore } from "@/components/providers/StoreProvider";
import { ProductCard, ProductCardData } from "@/components/store/ProductCard";

interface VariantItem {
  id: string;
  sku: string;
  size: string;
  colorName: string;
  colorHex: string;
  stock: number;
  reservedStock: number;
  priceOverridePaise: number | null;
}

interface ReviewItem {
  id: string;
  rating: number;
  title: string | null;
  comment: string;
  isVerifiedPurchase: boolean;
  createdAt: string;
  user: { name: string | null };
}

interface SiblingColorOption {
  id: string;
  slug: string;
  name: string;
  colorName: string;
  colorHex: string;
  imageUrl?: string;
}

interface ProductDetailProps {
  product: {
    id: string;
    name: string;
    slug: string;
    brand: string;
    shortDescription: string | null;
    description: string;
    specifications: Record<string, string>;
    originalPricePaise: number;
    sellingPricePaise: number;
    category: { name: string; slug: string };
    images: Array<{ id: string; url: string; altText: string | null }>;
    variants: VariantItem[];
    reviews: ReviewItem[];
  };
  related: ProductCardData[];
  siblingColors?: SiblingColorOption[];
  initialColor?: string;
  ratingSummary: { average: number; count: number };
}

export function ProductDetailClient({
  product,
  related,
  siblingColors = [],
  initialColor,
  ratingSummary,
}: ProductDetailProps) {
  const router = useRouter();
  const { addToCart, toggleWishlist, wishlistIds, recordRecentlyViewed, user, setIsAuthOpen } =
    useStore();

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [zoomPos, setZoomPos] = useState({ x: 50, y: 50 });

  const colors = Array.from(
    new Map(product.variants.map((v) => [v.colorName, v.colorHex])).entries()
  );
  const resolvedInitialColor =
    (initialColor &&
      colors.find(([name]) => name.toLowerCase() === initialColor.trim().toLowerCase())?.[0]) ||
    colors[0]?.[0] ||
    "";
  const [selectedColor, setSelectedColor] = useState(resolvedInitialColor);

  useEffect(() => {
    if (!initialColor) return;
    const match = colors.find(
      ([name]) => name.toLowerCase() === initialColor.trim().toLowerCase()
    )?.[0];
    if (match) {
      setSelectedColor(match);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialColor, product.id]);

  const variantsForColor = product.variants
    .filter((v) => v.colorName === selectedColor)
    .sort((a, b) => compareSizes(a.size, b.size));
  const [selectedSize, setSelectedSize] = useState(
    variantsForColor.find((v) => v.stock - v.reservedStock > 0)?.size ||
      variantsForColor[0]?.size ||
      ""
  );
  const [qty, setQty] = useState(1);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);

  // Delivery PIN code checker
  const [pincode, setPincode] = useState("");
  const [deliveryInfo, setDeliveryInfo] = useState<{
    estimatedDeliveryDate: string;
    courierName: string;
    cityHint: string;
    codAvailable: boolean;
  } | null>(null);
  const [pincodeError, setPincodeError] = useState<string | null>(null);

  // Review state
  const [reviews, setReviews] = useState<ReviewItem[]>(product.reviews);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState("");
  const [reviewComment, setReviewComment] = useState("");
  const [reviewMsg, setReviewMsg] = useState<string | null>(null);

  useEffect(() => {
    recordRecentlyViewed(product.id);
  }, [product.id, recordRecentlyViewed]);

  const activeVariant =
    product.variants.find(
      (v) => v.colorName === selectedColor && v.size === selectedSize
    ) || product.variants[0];

  const availableStock = activeVariant
    ? Math.max(0, activeVariant.stock - activeVariant.reservedStock)
    : 0;
  const sellingPrice = activeVariant?.priceOverridePaise ?? product.sellingPricePaise;
  const discountPct = getDiscountPercent(product.originalPricePaise, sellingPrice);
  const isWishlisted = wishlistIds.includes(product.id);

  const handleColorSwitch = (colorName: string) => {
    setSelectedColor(colorName);
    const matching = product.variants.filter((v) => v.colorName === colorName);
    if (!matching.some((v) => v.size === selectedSize)) {
      setSelectedSize(matching[0]?.size || "");
    }
  };

  const handleAddToBag = async () => {
    if (!activeVariant || availableStock <= 0) return;
    await addToCart(activeVariant.id, qty, true);
  };

  const handleBuyNow = async () => {
    if (!activeVariant || availableStock <= 0) return;
    const ok = await addToCart(activeVariant.id, qty, false);
    if (ok) router.push("/checkout");
  };

  const handleCheckPincode = async (e: React.FormEvent) => {
    e.preventDefault();
    setPincodeError(null);
    setDeliveryInfo(null);
    const res = await fetch(`/api/shipping/serviceability?pincode=${encodeURIComponent(pincode)}`);
    const data = await res.json();
    if (!res.ok) setPincodeError(data.error || "Invalid PIN code");
    else setDeliveryInfo(data);
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setIsAuthOpen(true);
      return;
    }
    const res = await fetch(`/api/products/${product.slug}/reviews`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        rating: reviewRating,
        title: reviewTitle,
        comment: reviewComment,
      }),
    });
    const data = await res.json();
    if (res.ok && data.review) {
      setReviews((prev) => [data.review, ...prev]);
      setReviewTitle("");
      setReviewComment("");
      setReviewMsg("Thank you for sharing your review.");
    } else {
      setReviewMsg(data.error || "Could not submit review.");
    }
  };

  const images =
    product.images.length > 0
      ? product.images
      : [{ id: "fallback", url: "/images/placeholders/prod-kurta-1.svg", altText: product.name }];
  const activeMedia = images[activeImageIdx] || images[0];
  const activeIsVideo = isVideoAsset(activeMedia?.url);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Main 2-column PDP */}
      <div className="grid gap-10 lg:grid-cols-12">
        {/* Left: Gallery + Video + Zoom */}
        <div className="lg:col-span-7 flex flex-col-reverse gap-4 sm:flex-row">
          {images.length > 1 && (
            <div className="flex gap-3 sm:flex-col">
              {images.map((img, idx) => {
                const thumbIsVideo = isVideoAsset(img.url);
                return (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    className={`relative h-20 w-16 overflow-hidden rounded border-2 transition ${
                      idx === activeImageIdx ? "border-mythria-obsidian" : "border-transparent opacity-70"
                    }`}
                  >
                    {thumbIsVideo ? (
                      <>
                        <video
                          src={img.url}
                          muted
                          playsInline
                          preload="metadata"
                          className="h-full w-full object-cover bg-black"
                        />
                        <span className="absolute inset-0 flex items-center justify-center bg-black/35 text-white">
                          <Play className="h-4 w-4 fill-white" />
                        </span>
                      </>
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={img.url} alt={img.altText || product.name} className="h-full w-full object-cover" />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {activeIsVideo ? (
            <div className="relative aspect-[3/4] flex-1 overflow-hidden rounded-lg bg-black">
              <video
                key={activeMedia.url}
                src={activeMedia.url}
                controls
                autoPlay
                muted
                loop
                playsInline
                className="h-full w-full object-cover"
              />
              <span className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/70 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-white backdrop-blur">
                <Play className="h-3 w-3 fill-white" /> Product Video
              </span>
            </div>
          ) : (
            <div
              className="relative aspect-[3/4] flex-1 overflow-hidden rounded-lg bg-mythria-sand cursor-zoom-in"
              onMouseEnter={() => setZoomed(true)}
              onMouseLeave={() => setZoomed(false)}
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                setZoomPos({
                  x: ((e.clientX - rect.left) / rect.width) * 100,
                  y: ((e.clientY - rect.top) / rect.height) * 100,
                });
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activeMedia?.url}
                alt={product.name}
                style={
                  zoomed
                    ? { transformOrigin: `${zoomPos.x}% ${zoomPos.y}%`, transform: "scale(1.65)" }
                    : undefined
                }
                className="h-full w-full object-cover transition-transform duration-200"
              />
              <span className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-white/85 px-3 py-1 text-[11px] font-medium text-mythria-obsidian backdrop-blur">
                <ZoomIn className="h-3.5 w-3.5" /> Hover to Zoom
              </span>
            </div>
          )}
        </div>

        {/* Right: Product Info & Actions */}
        <div className="lg:col-span-5 space-y-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-mythria-gold">
              {product.brand} · {product.category.name}
            </p>
            <h1 className="mt-1.5 font-editorial text-3xl font-medium text-mythria-obsidian sm:text-4xl">
              {product.name}
            </h1>
            {product.shortDescription && (
              <p className="mt-2 text-sm text-mythria-muted">{product.shortDescription}</p>
            )}

            <div className="mt-3 flex items-center gap-3">
              <span className="inline-flex items-center gap-1 rounded bg-mythria-obsidian px-2 py-0.5 text-xs font-semibold text-white">
                {ratingSummary.average} <Star className="h-3 w-3 fill-mythria-gold-light text-mythria-gold-light" />
              </span>
              <span className="text-xs text-mythria-muted">
                {ratingSummary.count} Verified Review{ratingSummary.count === 1 ? "" : "s"}
              </span>
            </div>
          </div>

          {/* Pricing */}
          <div className="border-y border-mythria-stone py-4">
            <div className="flex items-baseline gap-3">
              <span className="text-2xl font-bold text-mythria-obsidian">
                {formatINR(sellingPrice)}
              </span>
              {discountPct > 0 && (
                <>
                  <span className="text-base text-mythria-muted line-through">
                    MRP {formatINR(product.originalPricePaise)}
                  </span>
                  <span className="rounded bg-mythria-terracotta/10 px-2 py-0.5 text-xs font-bold text-mythria-terracotta">
                    {discountPct}% OFF
                  </span>
                </>
              )}
            </div>
            <p className="mt-1 text-[11px] text-mythria-muted">
              Inclusive of all applicable taxes · Official invoice provided
            </p>
          </div>

          {/* Colour Selection (Within Product + Separate Colour Editions) */}
          {(colors.length > 0 || siblingColors.length > 0) && (
            <div className="space-y-3">
              {colors.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-mythria-charcoal">
                    Colour: <span className="text-mythria-obsidian">{selectedColor}</span>
                  </p>
                  <div className="flex flex-wrap gap-2.5">
                    {colors.map(([name, hex]) => (
                      <button
                        key={name}
                        type="button"
                        onClick={() => handleColorSwitch(name)}
                        className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition ${
                          selectedColor === name
                            ? "border-mythria-obsidian bg-white font-semibold shadow-sm"
                            : "border-mythria-stone bg-white/60"
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-mythria-stone"
                          style={{ backgroundColor: hex }}
                        />
                        {name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {siblingColors.length > 0 && (
                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-mythria-muted">
                    Also Available in Other Colours
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {siblingColors.map((sib) => (
                      <Link
                        key={sib.id}
                        href={`/product/${sib.slug}`}
                        className="group flex items-center gap-2 rounded-lg border border-mythria-stone bg-white/80 px-2.5 py-1.5 text-xs transition hover:border-mythria-obsidian hover:bg-white"
                      >
                        {sib.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={sib.imageUrl}
                            alt={sib.name}
                            className="h-7 w-5 rounded-sm object-cover border border-mythria-stone"
                          />
                        ) : (
                          <span
                            className="h-3.5 w-3.5 rounded-full border border-mythria-stone"
                            style={{ backgroundColor: sib.colorHex }}
                          />
                        )}
                        <span className="font-medium text-mythria-obsidian group-hover:text-mythria-gold">
                          {sib.colorName}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Size Selection + Size Guide */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-mythria-charcoal">
                Select Size
              </p>
              <button
                type="button"
                onClick={() => setSizeGuideOpen(true)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-mythria-gold hover:underline"
              >
                <Ruler className="h-3.5 w-3.5" /> Size Guide
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {variantsForColor.map((v) => {
                const avail = Math.max(0, v.stock - v.reservedStock);
                return (
                  <button
                    key={v.id}
                    type="button"
                    disabled={avail <= 0}
                    onClick={() => setSelectedSize(v.size)}
                    className={`min-w-[52px] rounded border px-3.5 py-2 text-xs font-semibold transition ${
                      selectedSize === v.size
                        ? "border-mythria-obsidian bg-mythria-obsidian text-white"
                        : avail <= 0
                        ? "border-mythria-stone/50 bg-mythria-sand/50 text-mythria-muted line-through cursor-not-allowed"
                        : "border-mythria-stone bg-white text-mythria-obsidian hover:border-mythria-obsidian"
                    }`}
                  >
                    {v.size}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs">
              {availableStock > 5 ? (
                <span className="text-mythria-sage font-medium">In Stock · Ready to Ship ({activeVariant?.sku})</span>
              ) : availableStock > 0 ? (
                <span className="text-mythria-terracotta font-semibold">
                  Hurry! Only {availableStock} left in {selectedSize}
                </span>
              ) : (
                <span className="text-mythria-terracotta font-semibold">Currently Out of Stock</span>
              )}
            </p>
          </div>

          {/* Quantity + Add to Bag / Buy Now */}
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex items-center rounded border border-mythria-stone bg-white">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="px-3 py-2.5 text-sm font-semibold"
                >
                  −
                </button>
                <span className="px-3 text-sm font-semibold">{qty}</span>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(Math.max(1, availableStock), q + 1))}
                  className="px-3 py-2.5 text-sm font-semibold"
                >
                  +
                </button>
              </div>

              <button
                type="button"
                disabled={availableStock <= 0}
                onClick={handleAddToBag}
                className="flex flex-1 items-center justify-center gap-2 rounded bg-mythria-obsidian py-3 text-xs font-semibold uppercase tracking-[0.18em] text-white transition hover:bg-mythria-charcoal disabled:opacity-40"
              >
                <ShoppingBag className="h-4 w-4" /> Add to Bag
              </button>

              <button
                type="button"
                onClick={() => toggleWishlist(product.id)}
                className="rounded border border-mythria-stone bg-white p-3 hover:bg-mythria-sand"
                aria-label="Save to Wishlist"
              >
                <Heart
                  className={`h-5 w-5 ${
                    isWishlisted ? "fill-mythria-terracotta text-mythria-terracotta" : ""
                  }`}
                />
              </button>
            </div>

            <button
              type="button"
              disabled={availableStock <= 0}
              onClick={handleBuyNow}
              className="w-full rounded border border-mythria-obsidian bg-mythria-gold py-3 text-xs font-semibold uppercase tracking-[0.18em] text-white transition hover:bg-mythria-gold-light disabled:opacity-40"
            >
              Buy Now · Express Checkout
            </button>
          </div>

          {/* PIN Code Delivery Estimator */}
          <div className="rounded-md border border-mythria-stone bg-white p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-mythria-obsidian">
              <MapPin className="h-4 w-4 text-mythria-gold" />
              Check Delivery Date
            </div>
            <form onSubmit={handleCheckPincode} className="flex gap-2">
              <input
                type="text"
                maxLength={6}
                value={pincode}
                onChange={(e) => setPincode(e.target.value.replace(/\D/g, ""))}
                placeholder="Enter 6-digit PIN code (e.g. 600001)"
                className="flex-1 rounded border border-mythria-stone px-3 py-2 text-xs focus:border-mythria-gold focus:outline-none"
              />
              <button
                type="submit"
                className="rounded border border-mythria-obsidian px-4 py-2 text-xs font-semibold uppercase tracking-wider hover:bg-mythria-obsidian hover:text-white"
              >
                Check
              </button>
            </form>
            {pincodeError && <p className="text-xs text-mythria-terracotta">{pincodeError}</p>}
            {deliveryInfo && (
              <div className="space-y-1 text-xs text-mythria-charcoal bg-mythria-ivory p-2.5 rounded">
                <p className="flex items-center gap-1.5 font-semibold text-mythria-sage">
                  <Truck className="h-4 w-4" /> Estimated delivery by{" "}
                  {deliveryInfo.estimatedDeliveryDate}
                </p>
                <p className="text-[11px] text-mythria-muted">
                  Zone: {deliveryInfo.cityHint} · Courier: {deliveryInfo.courierName} ·{" "}
                  {deliveryInfo.codAvailable ? "COD Available" : "Prepaid Only"}
                </p>
              </div>
            )}
          </div>

          {/* Description & Specifications */}
          <div className="space-y-4 border-t border-mythria-stone pt-5">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-mythria-obsidian">
                Product Details
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-mythria-charcoal">
                {product.description}
              </p>
            </div>

            {Object.keys(product.specifications).length > 0 && (
              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-mythria-obsidian">
                  Specifications
                </h3>
                <dl className="grid grid-cols-1 gap-2 rounded border border-mythria-stone bg-white p-3.5 text-xs sm:grid-cols-2">
                  {Object.entries(product.specifications).map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-mythria-muted">{k}</dt>
                      <dd className="font-medium text-mythria-obsidian">{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}

            <div className="flex items-center gap-2 text-xs text-mythria-muted">
              <ShieldCheck className="h-4 w-4 text-mythria-gold" />
              100% Original MYTHRIA Quality · 14-Day Easy Exchange
            </div>
          </div>
        </div>
      </div>

      {/* Reviews Section */}
      <section className="mt-16 border-t border-mythria-stone pt-12">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-4">
            <h2 className="font-editorial text-3xl font-medium">Customer Reviews</h2>
            <p className="text-sm text-mythria-muted">
              Rated {ratingSummary.average}/5 across {reviews.length} review(s).
            </p>
            <form
              onSubmit={handleReviewSubmit}
              className="space-y-3 rounded-md border border-mythria-stone bg-white p-5"
            >
              <h3 className="text-xs font-bold uppercase tracking-wider">Write a Review</h3>
              <div className="flex gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setReviewRating(star)}
                    className="p-0.5"
                  >
                    <Star
                      className={`h-5 w-5 ${
                        star <= reviewRating
                          ? "fill-mythria-gold text-mythria-gold"
                          : "text-mythria-stone"
                      }`}
                    />
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
                placeholder="Headline (optional)"
                className="w-full rounded border border-mythria-stone px-3 py-2 text-xs"
              />
              <textarea
                required
                rows={3}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share how the fit, fabric, and finish felt..."
                className="w-full rounded border border-mythria-stone px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="rounded bg-mythria-obsidian px-5 py-2.5 text-xs font-semibold uppercase tracking-widest text-white"
              >
                Submit Review
              </button>
              {reviewMsg && <p className="text-xs text-mythria-sage">{reviewMsg}</p>}
            </form>
          </div>

          <div className="lg:col-span-7 space-y-4">
            {reviews.map((r) => (
              <div key={r.id} className="rounded-md border border-mythria-stone bg-white p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold">{r.user.name || "MYTHRIA Client"}</span>
                    {r.isVerifiedPurchase && (
                      <span className="inline-flex items-center gap-1 rounded bg-mythria-sage/10 px-2 py-0.5 text-[10px] font-semibold text-mythria-sage">
                        <Check className="h-3 w-3" /> Verified Buyer
                      </span>
                    )}
                  </div>
                  <div className="flex">
                    {[...Array(r.rating)].map((_, i) => (
                      <Star key={i} className="h-3.5 w-3.5 fill-mythria-gold text-mythria-gold" />
                    ))}
                  </div>
                </div>
                {r.title && <p className="mt-2 text-sm font-semibold">{r.title}</p>}
                <p className="mt-1 text-xs leading-relaxed text-mythria-charcoal">{r.comment}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Related Products */}
      {related.length > 0 && (
        <section className="mt-16 border-t border-mythria-stone pt-12">
          <h2 className="mb-6 font-editorial text-3xl font-medium">You May Also Like</h2>
          <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
            {related.map((p) => (
              <ProductCard key={p.cardKey || p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* Size Guide Modal */}
      {sizeGuideOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/50" onClick={() => setSizeGuideOpen(false)} />
          <div className="relative z-10 w-full max-w-lg rounded-lg bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-mythria-stone pb-3">
              <h3 className="font-editorial text-2xl font-medium">MYTHRIA Size Guide (Inches)</h3>
              <button type="button" onClick={() => setSizeGuideOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-mythria-stone bg-mythria-sand/60">
                    <th className="p-2.5">Size</th>
                    <th className="p-2.5">Chest / Bust</th>
                    <th className="p-2.5">Waist</th>
                    <th className="p-2.5">Hip</th>
                    <th className="p-2.5">Shoulder</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-mythria-stone/50">
                  <tr><td className="p-2.5 font-semibold">XS</td><td className="p-2.5">34–35&quot;</td><td className="p-2.5">27–28&quot;</td><td className="p-2.5">36–37&quot;</td><td className="p-2.5">14.5&quot;</td></tr>
                  <tr><td className="p-2.5 font-semibold">S</td><td className="p-2.5">36–37&quot;</td><td className="p-2.5">29–30&quot;</td><td className="p-2.5">38–39&quot;</td><td className="p-2.5">15.5&quot;</td></tr>
                  <tr><td className="p-2.5 font-semibold">M</td><td className="p-2.5">38–39&quot;</td><td className="p-2.5">31–32&quot;</td><td className="p-2.5">40–41&quot;</td><td className="p-2.5">16.5&quot;</td></tr>
                  <tr><td className="p-2.5 font-semibold">L</td><td className="p-2.5">40–41&quot;</td><td className="p-2.5">33–34&quot;</td><td className="p-2.5">42–43&quot;</td><td className="p-2.5">17.5&quot;</td></tr>
                  <tr><td className="p-2.5 font-semibold">XL</td><td className="p-2.5">42–44&quot;</td><td className="p-2.5">35–37&quot;</td><td className="p-2.5">44–46&quot;</td><td className="p-2.5">18.5&quot;</td></tr>
                  <tr><td className="p-2.5 font-semibold">XXL</td><td className="p-2.5">45–47&quot;</td><td className="p-2.5">38–40&quot;</td><td className="p-2.5">47–49&quot;</td><td className="p-2.5">19.5&quot;</td></tr>
                  <tr><td className="p-2.5 font-semibold">3XL</td><td className="p-2.5">48–50&quot;</td><td className="p-2.5">41–43&quot;</td><td className="p-2.5">50–52&quot;</td><td className="p-2.5">20.5&quot;</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
