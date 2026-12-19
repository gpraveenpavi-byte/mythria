"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Minus, Plus, ShoppingBag, Tag, Trash2, X } from "lucide-react";
import { useStore } from "@/components/providers/StoreProvider";
import { formatINR } from "@/lib/currency";

export function CartDrawer() {
  const { cart, isBagOpen, setIsBagOpen, updateCartQty, applyCoupon } = useStore();
  const [couponInput, setCouponInput] = useState("");
  const [applying, setApplying] = useState(false);

  if (!isBagOpen) return null;

  const threshold = cart.freeShippingThresholdPaise || 199900;
  const remainingForFree = Math.max(
    0,
    threshold - Math.max(0, cart.subtotalPaise - cart.couponDiscountPaise)
  );
  const progressPct = Math.min(
    100,
    Math.round(((cart.subtotalPaise - cart.couponDiscountPaise) / threshold) * 100)
  );
  const codAddon = cart.codShippingEnabled ? cart.codExtraFeePaise ?? 0 : 0;

  const handleCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponInput.trim()) return;
    setApplying(true);
    await applyCoupon(couponInput.trim());
    setApplying(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-black/45 backdrop-blur-[1px]" onClick={() => setIsBagOpen(false)} />
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col bg-mythria-ivory shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-mythria-stone px-6 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-mythria-obsidian" />
            <h2 className="font-editorial text-2xl font-medium">
              Shopping Bag ({cart.items.reduce((a, b) => a + b.quantity, 0)})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setIsBagOpen(false)}
            className="rounded-full p-1.5 hover:bg-mythria-sand"
            aria-label="Close Bag"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Shipping Notice Strip */}
        {cart.items.length > 0 && (
          <div className="border-b border-mythria-stone bg-mythria-sand/60 px-6 py-3">
            {cart.freeShippingEnabled ? (
              <>
                <p className="text-xs font-medium text-mythria-charcoal">
                  {remainingForFree === 0
                    ? "You have unlocked Free Standard Shipping!"
                    : `Add ${formatINR(remainingForFree)} more to unlock Free Standard Shipping`}
                </p>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-mythria-stone">
                  <div
                    className="h-full bg-mythria-gold transition-all duration-300"
                    style={{ width: `${Math.max(8, progressPct)}%` }}
                  />
                </div>
              </>
            ) : (
              <p className="text-xs font-medium text-mythria-charcoal">
                {cart.shippingPaise === 0
                  ? "Standard Delivery: FREE"
                  : `Standard Delivery Charge: ${formatINR(cart.shippingPaise)} across India`}
                {codAddon > 0 ? ` (+${formatINR(codAddon)} extra for COD)` : ""}
              </p>
            )}
          </div>
        )}

        {/* Line Items */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {cart.items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center py-16">
              <ShoppingBag className="h-12 w-12 text-mythria-muted/50 mb-3" />
              <p className="font-editorial text-2xl text-mythria-obsidian">Your bag is empty</p>
              <p className="mt-1 text-xs text-mythria-muted">
                Explore our latest clothes and festive collections.
              </p>
              <Link
                href="/shop"
                onClick={() => setIsBagOpen(false)}
                className="mt-6 rounded-md bg-mythria-obsidian px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-white"
              >
                Explore Collection
              </Link>
            </div>
          ) : (
            cart.items.map((item) => (
              <div
                key={item.variantId}
                className="flex gap-4 border-b border-mythria-stone/70 pb-4"
              >
                <Link
                  href={`/product/${item.slug}`}
                  onClick={() => setIsBagOpen(false)}
                  className="h-24 w-20 shrink-0 overflow-hidden rounded bg-mythria-sand"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.imageUrl || "/images/placeholders/prod-kurta-1.svg"}
                    alt={item.productName}
                    className="h-full w-full object-cover"
                  />
                </Link>

                <div className="flex flex-1 flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={`/product/${item.slug}`}
                        onClick={() => setIsBagOpen(false)}
                        className="text-sm font-medium text-mythria-obsidian hover:text-mythria-gold line-clamp-1"
                      >
                        {item.productName}
                      </Link>
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.variantId, 0)}
                        className="text-mythria-muted hover:text-mythria-terracotta"
                        aria-label="Remove item"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="mt-0.5 text-xs text-mythria-muted">
                      Size: {item.size} · {item.colorName}
                    </p>
                  </div>

                  <div className="mt-3 flex items-center justify-between">
                    <div className="flex items-center rounded border border-mythria-stone bg-white">
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.variantId, item.quantity - 1)}
                        className="px-2 py-1 text-mythria-charcoal hover:bg-mythria-sand"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="px-2.5 text-xs font-semibold">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.variantId, item.quantity + 1)}
                        disabled={item.quantity >= item.availableStock}
                        className="px-2 py-1 text-mythria-charcoal hover:bg-mythria-sand disabled:opacity-40"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>

                    <div className="text-right">
                      <p className="text-sm font-semibold text-mythria-obsidian">
                        {formatINR(item.lineTotalPaise)}
                      </p>
                      {item.unitOriginalPaise > item.unitSellingPaise && (
                        <p className="text-[11px] text-mythria-muted line-through">
                          {formatINR(item.unitOriginalPaise * item.quantity)}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer Summary + Coupon */}
        {cart.items.length > 0 && (
          <div className="border-t border-mythria-stone bg-white px-6 py-4 space-y-3">
            <form onSubmit={handleCoupon} className="flex gap-2">
              <div className="relative flex-1">
                <Tag className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-mythria-muted" />
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Promo code (e.g. MYTHRIA15)"
                  className="w-full rounded border border-mythria-stone py-2 pl-8 pr-3 text-xs uppercase focus:border-mythria-gold focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={applying}
                className="rounded border border-mythria-obsidian px-4 py-2 text-xs font-semibold uppercase tracking-wider hover:bg-mythria-obsidian hover:text-white transition"
              >
                {applying ? "..." : "Apply"}
              </button>
            </form>

            {cart.couponMessage && (
              <div className="flex items-center justify-between text-xs">
                <span className={cart.appliedCouponCode ? "text-mythria-sage font-medium" : "text-mythria-terracotta"}>
                  {cart.couponMessage}
                </span>
                {cart.appliedCouponCode && (
                  <button
                    type="button"
                    onClick={() => applyCoupon(null)}
                    className="text-[11px] underline text-mythria-muted"
                  >
                    Remove
                  </button>
                )}
              </div>
            )}

            <div className="space-y-1.5 text-xs text-mythria-charcoal pt-1">
              <div className="flex justify-between">
                <span>Bag Subtotal</span>
                <span>{formatINR(cart.subtotalPaise)}</span>
              </div>
              {cart.couponDiscountPaise > 0 && (
                <div className="flex justify-between text-mythria-sage font-medium">
                  <span>Coupon ({cart.appliedCouponCode})</span>
                  <span>-{formatINR(cart.couponDiscountPaise)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Shipping</span>
                <span className={cart.shippingPaise === 0 ? "font-semibold text-mythria-sage" : "font-medium"}>
                  {cart.shippingPaise === 0 ? "FREE" : formatINR(cart.shippingPaise)}
                </span>
              </div>
              <div className="flex justify-between border-t border-mythria-stone pt-2 text-sm font-bold text-mythria-obsidian">
                <span>Total (Incl. GST)</span>
                <span>{formatINR(cart.totalPaise)}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <Link
                href="/cart"
                onClick={() => setIsBagOpen(false)}
                className="rounded border border-mythria-obsidian py-3 text-center text-xs font-semibold uppercase tracking-[0.14em] text-mythria-obsidian hover:bg-mythria-sand"
              >
                View Bag
              </Link>
              <Link
                href="/checkout"
                onClick={() => setIsBagOpen(false)}
                className="rounded bg-mythria-obsidian py-3 text-center text-xs font-semibold uppercase tracking-[0.14em] text-white hover:bg-mythria-charcoal"
              >
                Checkout →
              </Link>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
