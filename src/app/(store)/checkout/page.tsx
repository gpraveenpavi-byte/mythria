"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Script from "next/script";
import { CheckCircle2, CreditCard, Lock, ShieldCheck, Truck } from "lucide-react";
import { useStore } from "@/components/providers/StoreProvider";
import { formatINR } from "@/lib/currency";

const INDIAN_STATES = [
  "Andhra Pradesh",
  "Assam",
  "Bihar",
  "Chandigarh",
  "Chhattisgarh",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu and Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Tamil Nadu",
  "Telangana",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
];

interface SavedAddress {
  id: string;
  label: string;
  fullName: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  pincode: string;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

export default function CheckoutPage() {
  const router = useRouter();
  const { user, cart, refreshCart, applyCoupon, setIsAuthOpen } = useStore();

  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [idempotencyKey] = useState(() =>
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `idk_${Date.now()}_${Math.random().toString(36).slice(2)}`
  );

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [line1, setLine1] = useState("");
  const [line2, setLine2] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("Tamil Nadu");
  const [pincode, setPincode] = useState("");

  const [billingSame, setBillingSame] = useState(true);
  const [billingLine1, setBillingLine1] = useState("");
  const [billingCity, setBillingCity] = useState("");
  const [billingState, setBillingState] = useState("Tamil Nadu");
  const [billingPincode, setBillingPincode] = useState("");

  const [paymentMethod, setPaymentMethod] = useState<"RAZORPAY" | "COD">("RAZORPAY");
  const [couponInput, setCouponInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [simPaymentOrder, setSimPaymentOrder] = useState<{
    orderNumber: string;
    razorpayOrderId: string;
    totalPaise: number;
  } | null>(null);

  useEffect(() => {
    if (user) {
      if (user.name && !fullName) setFullName(user.name);
      if (user.phone && !phone) setPhone(user.phone);
      if (user.email && !email) setEmail(user.email);
      fetch("/api/addresses")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.addresses?.length > 0) {
            setSavedAddresses(d.addresses);
            const first = d.addresses[0];
            setFullName(first.fullName);
            setPhone(first.phone);
            setLine1(first.line1);
            setLine2(first.line2 || "");
            setCity(first.city);
            setState(first.state);
            setPincode(first.pincode);
          }
        })
        .catch(() => null);
    }
  }, [user, fullName, phone, email]);

  // Recalculate shipping & GST breakdown when state or payment method changes
  useEffect(() => {
    refreshCart(state, paymentMethod);
  }, [state, paymentMethod, refreshCart]);

  useEffect(() => {
    if (cart.codEnabled === false && paymentMethod === "COD") {
      setPaymentMethod("RAZORPAY");
    }
  }, [cart.codEnabled, paymentMethod]);

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    await applyCoupon(couponInput.trim() || null);
  };

  const verifyAndRedirect = async (payload: {
    orderNumber: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }) => {
    const res = await fetch("/api/checkout/verify-payment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Payment verification failed");
      setSubmitting(false);
      return;
    }
    await refreshCart();
    router.push(`/orders/${data.orderNumber}`);
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const shippingAddress = { fullName, phone, email, line1, line2, city, state, pincode };
      const res = await fetch("/api/checkout/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey,
          paymentMethod,
          couponCode: cart.appliedCouponCode,
          shippingAddress,
          billingSameAsShipping: billingSame,
          ...(billingSame
            ? {}
            : {
                billingAddress: {
                  fullName,
                  phone,
                  email,
                  line1: billingLine1,
                  city: billingCity,
                  state: billingState,
                  pincode: billingPincode,
                },
              }),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not place order");
        setSubmitting(false);
        return;
      }

      if (paymentMethod === "COD") {
        await refreshCart();
        router.push(`/orders/${data.orderNumber}`);
        return;
      }

      if (data.simulatedRazorpay || !window.Razorpay || !data.razorpayKeyId) {
        setSimPaymentOrder({
          orderNumber: data.orderNumber,
          razorpayOrderId: data.razorpayOrderId,
          totalPaise: data.totalPaise,
        });
        setSubmitting(false);
        return;
      }

      const rzp = new window.Razorpay({
        key: data.razorpayKeyId,
        amount: data.totalPaise,
        currency: "INR",
        name: "MYTHRIA",
        description: `Order ${data.orderNumber}`,
        order_id: data.razorpayOrderId,
        prefill: { name: fullName, email, contact: phone },
        theme: { color: "#141413" },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          await verifyAndRedirect({
            orderNumber: data.orderNumber,
            razorpayOrderId: response.razorpay_order_id,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature,
          });
        },
        modal: {
          ondismiss: () => setSubmitting(false),
        },
      });
      rzp.open();
    } catch {
      setErrorMsg("Checkout interrupted. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" />

      <div className="mb-8 flex flex-col justify-between gap-3 border-b border-mythria-stone pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-mythria-gold">
            SECURE CHECKOUT
          </p>
          <h1 className="font-editorial text-4xl font-medium">Complete Your Order</h1>
        </div>
        {!user && (
          <button
            type="button"
            onClick={() => setIsAuthOpen(true)}
            className="text-xs font-semibold text-mythria-terracotta underline"
          >
            Have a MYTHRIA account? Sign in for saved addresses →
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="mb-6 rounded border border-mythria-terracotta/40 bg-mythria-terracotta/10 p-4 text-xs font-medium text-mythria-terracotta">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handlePlaceOrder} className="grid gap-10 lg:grid-cols-12">
        {/* Left: Delivery, Billing & Payment */}
        <div className="lg:col-span-7 space-y-8">
          {savedAddresses.length > 0 && (
            <div className="rounded-md border border-mythria-stone bg-white p-5">
              <h2 className="mb-3 text-xs font-bold uppercase tracking-wider">Saved Addresses</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {savedAddresses.map((addr) => (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => {
                      setFullName(addr.fullName);
                      setPhone(addr.phone);
                      setLine1(addr.line1);
                      setLine2(addr.line2 || "");
                      setCity(addr.city);
                      setState(addr.state);
                      setPincode(addr.pincode);
                    }}
                    className="rounded border border-mythria-stone p-3 text-left text-xs hover:border-mythria-gold"
                  >
                    <p className="font-bold">{addr.label} · {addr.fullName}</p>
                    <p className="mt-0.5 text-mythria-muted">{addr.line1}, {addr.city} - {addr.pincode}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-md border border-mythria-stone bg-white p-6 space-y-4">
            <div className="flex items-center gap-2 border-b border-mythria-stone pb-3">
              <Truck className="h-4 w-4 text-mythria-gold" />
              <h2 className="font-editorial text-2xl font-medium">Delivery Address</h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">Full Name *</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded border border-mythria-stone px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Mobile Number *</label>
                <input
                  required
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full rounded border border-mythria-stone px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold">Email for Order & Invoice *</label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded border border-mythria-stone px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold">Address Line 1 *</label>
                <input
                  required
                  value={line1}
                  onChange={(e) => setLine1(e.target.value)}
                  placeholder="House / Flat / Street"
                  className="w-full rounded border border-mythria-stone px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold">Landmark / Area</label>
                <input
                  value={line2}
                  onChange={(e) => setLine2(e.target.value)}
                  className="w-full rounded border border-mythria-stone px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">City *</label>
                <input
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded border border-mythria-stone px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">State *</label>
                <select
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  className="w-full rounded border border-mythria-stone bg-white px-3 py-2 text-sm"
                >
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">PIN Code *</label>
                <input
                  required
                  maxLength={6}
                  pattern="[1-9][0-9]{5}"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/\D/g, ""))}
                  placeholder="600001"
                  className="w-full rounded border border-mythria-stone px-3 py-2 text-sm"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 pt-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={billingSame}
                onChange={(e) => setBillingSame(e.target.checked)}
                className="h-4 w-4 accent-mythria-obsidian"
              />
              Billing address is the same as delivery address
            </label>

            {!billingSame && (
              <div className="mt-3 grid gap-3 border-t border-mythria-stone pt-4 sm:grid-cols-2">
                <input
                  required
                  value={billingLine1}
                  onChange={(e) => setBillingLine1(e.target.value)}
                  placeholder="Billing Address Line 1"
                  className="sm:col-span-2 rounded border border-mythria-stone px-3 py-2 text-sm"
                />
                <input
                  required
                  value={billingCity}
                  onChange={(e) => setBillingCity(e.target.value)}
                  placeholder="Billing City"
                  className="rounded border border-mythria-stone px-3 py-2 text-sm"
                />
                <select
                  value={billingState}
                  onChange={(e) => setBillingState(e.target.value)}
                  className="rounded border border-mythria-stone bg-white px-3 py-2 text-sm"
                >
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <input
                  required
                  maxLength={6}
                  value={billingPincode}
                  onChange={(e) => setBillingPincode(e.target.value.replace(/\D/g, ""))}
                  placeholder="Billing PIN Code"
                  className="rounded border border-mythria-stone px-3 py-2 text-sm"
                />
              </div>
            )}
          </div>

          {/* Payment Method */}
          <div className="rounded-md border border-mythria-stone bg-white p-6 space-y-4">
            <div className="flex items-center gap-2 border-b border-mythria-stone pb-3">
              <CreditCard className="h-4 w-4 text-mythria-gold" />
              <h2 className="font-editorial text-2xl font-medium">Payment Method</h2>
            </div>

            <label
              className={`flex cursor-pointer items-start gap-3 rounded border p-4 ${
                paymentMethod === "RAZORPAY"
                  ? "border-mythria-obsidian bg-mythria-ivory"
                  : "border-mythria-stone"
              }`}
            >
              <input
                type="radio"
                name="paymentMethod"
                checked={paymentMethod === "RAZORPAY"}
                onChange={() => setPaymentMethod("RAZORPAY")}
                className="mt-1 accent-mythria-obsidian"
              />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold">UPI, Credit / Debit Cards, NetBanking (Razorpay)</p>
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                      (cart.baseShippingPaise ?? cart.shippingPaise) === 0
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-stone-100 text-stone-800"
                    }`}
                  >
                    {(cart.baseShippingPaise ?? cart.shippingPaise) === 0
                      ? "FREE SHIPPING"
                      : `${formatINR(cart.baseShippingPaise ?? cart.shippingPaise)} SHIPPING`}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-mythria-muted">
                  Instant verification · Google Pay, PhonePe, Paytm, Visa, Mastercard, RuPay
                </p>
              </div>
            </label>

            {cart.codEnabled !== false && (
              <label
                className={`flex cursor-pointer items-start gap-3 rounded border p-4 ${
                  paymentMethod === "COD"
                    ? "border-mythria-obsidian bg-mythria-ivory"
                    : "border-mythria-stone"
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === "COD"}
                  onChange={() => setPaymentMethod("COD")}
                  className="mt-1 accent-mythria-obsidian"
                />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold">Cash on Delivery (Pay via UPI or Cash at Doorstep)</p>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                        (cart.codShippingFeePaise ?? 0) > 0
                          ? "bg-amber-100 text-amber-900"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {(cart.codShippingFeePaise ?? 0) > 0
                        ? cart.codShippingEnabled && (cart.codExtraFeePaise ?? 0) > 0
                          ? `${formatINR(cart.codShippingFeePaise ?? 0)} (INCL. +${formatINR(cart.codExtraFeePaise ?? 0)} COD FEE)`
                          : `${formatINR(cart.codShippingFeePaise ?? 0)} SHIPPING`
                        : "FREE SHIPPING"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-mythria-muted">
                    Available across serviceable Indian PIN codes
                  </p>
                </div>
              </label>
            )}
          </div>
        </div>

        {/* Right: Order Summary + GST Breakdown */}
        <div className="lg:col-span-5">
          <div className="sticky top-24 rounded-md border border-mythria-stone bg-white p-6 space-y-5">
            <h2 className="font-editorial text-2xl font-medium">Order Summary</h2>

            <div className="max-h-64 space-y-3 overflow-y-auto pr-1">
              {cart.items.map((item) => (
                <div key={item.variantId} className="flex justify-between gap-3 text-xs">
                  <div>
                    <p className="font-semibold text-mythria-obsidian">
                      {item.productName} × {item.quantity}
                    </p>
                    <p className="text-mythria-muted">
                      {item.size} · {item.colorName}
                    </p>
                  </div>
                  <span className="font-semibold">{formatINR(item.lineTotalPaise)}</span>
                </div>
              ))}
            </div>

            <div className="flex gap-2 border-t border-mythria-stone pt-4">
              <input
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                placeholder="Coupon code"
                className="flex-1 rounded border border-mythria-stone px-3 py-2 text-xs uppercase"
              />
              <button
                type="button"
                onClick={handleApplyCoupon}
                className="rounded border border-mythria-obsidian px-4 py-2 text-xs font-semibold uppercase"
              >
                Apply
              </button>
            </div>
            {cart.couponMessage && (
              <p className={`text-xs ${cart.appliedCouponCode ? "text-mythria-sage" : "text-mythria-terracotta"}`}>
                {cart.couponMessage}
              </p>
            )}

            <div className="space-y-2 border-t border-mythria-stone pt-4 text-xs">
              <div className="flex justify-between">
                <span>Merchandise Subtotal</span>
                <span>{formatINR(cart.subtotalPaise)}</span>
              </div>
              {cart.couponDiscountPaise > 0 && (
                <div className="flex justify-between text-mythria-sage font-medium">
                  <span>Promo Discount ({cart.appliedCouponCode})</span>
                  <span>-{formatINR(cart.couponDiscountPaise)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Shipping</span>
                <span>{cart.shippingPaise === 0 ? "FREE" : formatINR(cart.shippingPaise)}</span>
              </div>
              {cart.gstTotalPaise > 0 && (
                cart.cgstPaise > 0 ? (
                  <div className="flex justify-between text-mythria-muted">
                    <span>Included GST (CGST + SGST)</span>
                    <span>
                      {formatINR(cart.cgstPaise)} + {formatINR(cart.sgstPaise)}
                    </span>
                  </div>
                ) : (
                  <div className="flex justify-between text-mythria-muted">
                    <span>Included IGST</span>
                    <span>{formatINR(cart.igstPaise)}</span>
                  </div>
                )
              )}
              <div className="flex justify-between border-t border-mythria-stone pt-3 text-base font-bold text-mythria-obsidian">
                <span>Total Payable</span>
                <span>{formatINR(cart.totalPaise)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || cart.items.length === 0}
              className="flex w-full items-center justify-center gap-2 rounded bg-mythria-obsidian py-3.5 text-xs font-semibold uppercase tracking-[0.18em] text-white hover:bg-mythria-charcoal disabled:opacity-40"
            >
              <Lock className="h-4 w-4" />
              {submitting
                ? "Securing Order..."
                : paymentMethod === "RAZORPAY"
                ? `Pay ${formatINR(cart.totalPaise)}`
                : `Confirm COD Order (${formatINR(cart.totalPaise)})`}
            </button>

            <p className="flex items-center justify-center gap-1.5 text-[11px] text-mythria-muted">
              <ShieldCheck className="h-4 w-4 text-mythria-gold" />
              256-bit Encrypted · Duplicate Order Protection Active
            </p>
          </div>
        </div>
      </form>

      {/* Development Razorpay Simulation Modal when keys aren't set yet */}
      {simPaymentOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/55" />
          <div className="relative z-10 w-full max-w-md rounded-lg bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-2 text-mythria-sage">
              <CheckCircle2 className="h-6 w-6" />
              <h3 className="font-editorial text-2xl font-medium text-mythria-obsidian">
                Razorpay Sandbox Preview
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-mythria-charcoal">
              Razorpay live/test keys are not configured in <code>.env</code> yet. Confirm below to
              simulate a verified Razorpay payment for order{" "}
              <strong>{simPaymentOrder.orderNumber}</strong> ({formatINR(simPaymentOrder.totalPaise)}).
            </p>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() =>
                  verifyAndRedirect({
                    orderNumber: simPaymentOrder.orderNumber,
                    razorpayOrderId: simPaymentOrder.razorpayOrderId,
                    razorpayPaymentId: `pay_sim_${Date.now()}`,
                    razorpaySignature: "SIMULATED_SIGNATURE",
                  })
                }
                className="flex-1 rounded bg-mythria-obsidian py-2.5 text-xs font-semibold uppercase tracking-wider text-white"
              >
                Simulate Payment Success
              </button>
              <button
                type="button"
                onClick={() => setSimPaymentOrder(null)}
                className="rounded border border-mythria-stone px-4 py-2.5 text-xs font-semibold"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
