"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Minus, Plus, ShoppingBag, Tag, Trash2 } from "lucide-react";
import { useStore } from "@/components/providers/StoreProvider";
import { formatINR } from "@/lib/currency";

export default function CartPage() {
  const { cart, updateCartQty, applyCoupon } = useStore();
  const [couponInput, setCouponInput] = useState("");
  const [applying, setApplying] = useState(false);

  const handleCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponInput.trim()) return;
    setApplying(true);
    await applyCoupon(couponInput.trim());
    setApplying(false);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="font-editorial text-4xl font-medium">Shopping Bag</h1>
      <p className="mt-1 text-xs text-mythria-muted">
        {cart.items.reduce((a, b) => a + b.quantity, 0)} item(s) ready for checkout
      </p>

      {cart.items.length === 0 ? (
        <div className="mt-8 rounded-lg border border-mythria-stone bg-white p-14 text-center">
          <ShoppingBag className="mx-auto h-12 w-12 text-mythria-muted/50" />
          <h2 className="mt-4 font-editorial text-2xl">Your MYTHRIA bag is empty</h2>
          <Link
            href="/shop"
            className="mt-6 inline-block rounded bg-mythria-obsidian px-8 py-3 text-xs font-semibold uppercase tracking-widest text-white"
          >
            Continue Shopping
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-4">
            {cart.items.map((item) => (
              <div
                key={item.variantId}
                className="flex gap-5 rounded-md border border-mythria-stone bg-white p-4"
              >
                <Link
                  href={`/product/${item.slug}`}
                  className="h-32 w-24 shrink-0 overflow-hidden rounded bg-mythria-sand"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.imageUrl || "/images/placeholders/prod-kurta-1.svg"}
                    alt={item.productName}
                    className="h-full w-full object-cover"
                  />
                </Link>
                <div className="flex flex-1 flex-col justify-between">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <Link
                        href={`/product/${item.slug}`}
                        className="text-base font-medium hover:text-mythria-gold"
                      >
                        {item.productName}
                      </Link>
                      <p className="mt-1 text-xs text-mythria-muted">
                        Size: {item.size} · Colour: {item.colorName} · SKU: {item.sku}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.variantId, 0)}
                      className="text-mythria-muted hover:text-mythria-terracotta"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between pt-3">
                    <div className="flex items-center rounded border border-mythria-stone">
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.variantId, item.quantity - 1)}
                        className="px-3 py-1.5 hover:bg-mythria-sand"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="px-3 text-xs font-semibold">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.variantId, item.quantity + 1)}
                        disabled={item.quantity >= item.availableStock}
                        className="px-3 py-1.5 hover:bg-mythria-sand disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="text-right">
                      <p className="text-base font-bold">{formatINR(item.lineTotalPaise)}</p>
                      {item.unitOriginalPaise > item.unitSellingPaise && (
                        <p className="text-xs text-mythria-muted line-through">
                          {formatINR(item.unitOriginalPaise * item.quantity)}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-4">
            <div className="rounded-md border border-mythria-stone bg-white p-6 space-y-5">
              <h2 className="font-editorial text-2xl font-medium">Order Summary</h2>

              <form onSubmit={handleCoupon} className="flex gap-2">
                <div className="relative flex-1">
                  <Tag className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-mythria-muted" />
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Coupon code (MYTHRIA15)"
                    className="w-full rounded border border-mythria-stone py-2 pl-8 pr-3 text-xs uppercase"
                  />
                </div>
                <button
                  type="submit"
                  disabled={applying}
                  className="rounded border border-mythria-obsidian px-4 py-2 text-xs font-semibold uppercase tracking-wider"
                >
                  Apply
                </button>
              </form>
              {cart.couponMessage && (
                <p className={`text-xs ${cart.appliedCouponCode ? "text-mythria-sage" : "text-mythria-terracotta"}`}>
                  {cart.couponMessage}
                </p>
              )}

              <div className="space-y-2.5 border-t border-mythria-stone pt-4 text-xs">
                <div className="flex justify-between">
                  <span>Bag MRP Total</span>
                  <span>{formatINR(cart.originalSubtotalPaise)}</span>
                </div>
                {cart.productSavingsPaise > 0 && (
                  <div className="flex justify-between text-mythria-sage">
                    <span>Product Discount</span>
                    <span>-{formatINR(cart.productSavingsPaise)}</span>
                  </div>
                )}
                {cart.couponDiscountPaise > 0 && (
                  <div className="flex justify-between text-mythria-sage font-semibold">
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
                {cart.codShippingEnabled && (cart.codExtraFeePaise ?? 0) > 0 && (
                  <p className="text-[11px] text-mythria-muted">
                    Extra +{formatINR(cart.codExtraFeePaise ?? 0)} applies if paying by Cash on Delivery.
                  </p>
                )}
                <div className="flex justify-between text-mythria-muted">
                  <span>Included GST</span>
                  <span>{formatINR(cart.gstTotalPaise)}</span>
                </div>
                <div className="flex justify-between border-t border-mythria-stone pt-3 text-base font-bold text-mythria-obsidian">
                  <span>Payable Total</span>
                  <span>{formatINR(cart.totalPaise)}</span>
                </div>
              </div>

              <Link
                href="/checkout"
                className="block w-full rounded bg-mythria-obsidian py-3.5 text-center text-xs font-semibold uppercase tracking-[0.18em] text-white hover:bg-mythria-charcoal"
              >
                Proceed to Checkout →
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
