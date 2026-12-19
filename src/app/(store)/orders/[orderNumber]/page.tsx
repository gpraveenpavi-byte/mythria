"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, Download, FileText, Printer, RotateCcw, Truck } from "lucide-react";
import { formatINR } from "@/lib/currency";

interface OrderDetail {
  id: string;
  orderNumber: string;
  customerName: string;
  guestEmail: string | null;
  guestPhone: string | null;
  shippingAddress: {
    fullName: string;
    phone: string;
    line1: string;
    line2?: string;
    city: string;
    state: string;
    pincode: string;
  };
  subtotalPaise: number;
  discountPaise: number;
  couponCode: string | null;
  shippingPaise: number;
  gstTotalPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
  paymentMethod: string;
  paymentStatus: string;
  orderStatus: string;
  courierName: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
  estimatedDeliveryAt: string | null;
  createdAt: string;
  items: Array<{
    id: string;
    productName: string;
    sku: string;
    size: string;
    colorName: string;
    imageUrl: string | null;
    quantity: number;
    unitSellingPaise: number;
    gstRate: number;
    gstPaise: number;
    lineTotalPaise: number;
  }>;
  timelineEvents: Array<{
    id: string;
    status: string;
    title: string;
    description: string | null;
    createdAt: string;
  }>;
  returnRequests: Array<{
    id: string;
    type: string;
    reason: string;
    status: string;
    createdAt: string;
  }>;
}

const PROGRESS_STEPS = ["CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED"];

export default function OrderTrackingPage() {
  const params = useParams<{ orderNumber: string }>();
  const orderNumber = params?.orderNumber;

  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [seller, setSeller] = useState<{
    storeName?: string;
    logoUrl?: string | null;
    sellerGstin?: string | null;
    sellerAddress?: string;
    gstEnabled?: boolean;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showInvoice, setShowInvoice] = useState(false);

  const [actionType, setActionType] = useState<"CANCEL" | "RETURN" | null>(null);
  const [reason, setReason] = useState("");
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const loadOrder = useCallback(async () => {
    if (!orderNumber) return;
    const res = await fetch(`/api/orders/${encodeURIComponent(orderNumber)}`, {
      cache: "no-store",
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Unable to load order.");
    } else {
      setOrder(data.order);
      setSeller(data.seller || null);
    }
  }, [orderNumber]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  const handleReturnOrCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionType || !order) return;
    const res = await fetch(`/api/orders/${order.orderNumber}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: actionType, reason }),
    });
    const data = await res.json();
    if (res.ok) {
      setActionType(null);
      setReason("");
      setActionFeedback("Request recorded successfully.");
      await loadOrder();
    } else {
      setActionFeedback(data.error || "Unable to submit request.");
    }
  };

  if (error) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <p className="font-editorial text-3xl">Order Access</p>
        <p className="mt-2 text-sm text-mythria-terracotta">{error}</p>
        <Link href="/account" className="mt-5 inline-block text-xs font-semibold underline">
          Go to My Account
        </Link>
      </div>
    );
  }

  if (!order) {
    return <div className="p-16 text-center text-sm">Loading shipment timeline...</div>;
  }

  const stepIndex = PROGRESS_STEPS.indexOf(
    order.orderStatus === "OUT_FOR_DELIVERY" ? "SHIPPED" : order.orderStatus
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      {/* Header */}
      <div className="no-print flex flex-col justify-between gap-4 border-b border-mythria-stone pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-mythria-gold">
            ORDER TRACKING
          </p>
          <h1 className="font-editorial text-4xl font-medium">Order {order.orderNumber}</h1>
          <p className="mt-1 text-xs text-mythria-muted">
            Placed on {new Date(order.createdAt).toLocaleString("en-IN")} · Payment:{" "}
            {order.paymentMethod} ({order.paymentStatus})
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => setShowInvoice((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded border border-mythria-obsidian bg-white px-4 py-2 text-xs font-semibold uppercase tracking-wider"
          >
            <FileText className="h-3.5 w-3.5" />
            {showInvoice
              ? order.gstTotalPaise > 0
                ? "Hide GST Invoice"
                : "Hide Invoice"
              : order.gstTotalPaise > 0
              ? "View GST Invoice"
              : "View Invoice"}
          </button>

          <a
            href={`/api/orders/${encodeURIComponent(order.orderNumber)}/bill`}
            className="inline-flex items-center gap-1.5 rounded bg-mythria-obsidian px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:bg-mythria-charcoal"
          >
            <Download className="h-3.5 w-3.5" /> Download Bill (PDF)
          </a>

          {["PENDING", "CONFIRMED", "PROCESSING"].includes(order.orderStatus) && (
            <button
              type="button"
              onClick={() => setActionType("CANCEL")}
              className="inline-flex items-center gap-1.5 rounded border border-mythria-terracotta px-4 py-2 text-xs font-semibold text-mythria-terracotta"
            >
              Cancel Order
            </button>
          )}

          {order.orderStatus === "DELIVERED" && (
            <button
              type="button"
              onClick={() => setActionType("RETURN")}
              className="inline-flex items-center gap-1.5 rounded border border-mythria-obsidian px-4 py-2 text-xs font-semibold"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Request Return / Exchange
            </button>
          )}
        </div>
      </div>

      {actionFeedback && (
        <div className="no-print rounded border border-mythria-sage/40 bg-mythria-sage/10 p-3 text-xs text-mythria-sage">
          {actionFeedback}
        </div>
      )}

      {/* Visual Progress Stepper */}
      {!showInvoice && (
        <>
          <div className="rounded-md border border-mythria-stone bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-mythria-stone pb-4">
              <div className="flex items-center gap-3">
                <Truck className="h-5 w-5 text-mythria-gold" />
                <div>
                  <p className="text-sm font-bold">
                    Status: {order.orderStatus.replace(/_/g, " ")}
                  </p>
                  {order.estimatedDeliveryAt && order.orderStatus !== "DELIVERED" && (
                    <p className="text-xs text-mythria-muted">
                      Estimated Delivery:{" "}
                      {new Date(order.estimatedDeliveryAt).toLocaleDateString("en-IN", {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                      })}
                    </p>
                  )}
                </div>
              </div>

              {order.trackingNumber && (
                <div className="text-right text-xs">
                  <p className="font-semibold">
                    Courier: {order.courierName} · AWB: {order.trackingNumber}
                  </p>
                  {order.trackingUrl && (
                    <a
                      href={order.trackingUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-mythria-gold underline"
                    >
                      Track on Courier Portal →
                    </a>
                  )}
                </div>
              )}
            </div>

            {order.orderStatus !== "CANCELLED" && (
              <div className="mt-6 grid grid-cols-4 gap-2">
                {PROGRESS_STEPS.map((st, idx) => {
                  const done = stepIndex >= idx;
                  return (
                    <div key={st} className="space-y-2">
                      <div
                        className={`h-1.5 rounded-full ${
                          done ? "bg-mythria-obsidian" : "bg-mythria-stone"
                        }`}
                      />
                      <p
                        className={`text-[10px] font-semibold uppercase tracking-wider ${
                          done ? "text-mythria-obsidian" : "text-mythria-muted"
                        }`}
                      >
                        {st}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Detailed Timeline */}
            <div className="mt-8 space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-mythria-muted">
                Shipment Timeline
              </h3>
              <div className="space-y-3 border-l-2 border-mythria-stone pl-4">
                {order.timelineEvents.map((ev) => (
                  <div key={ev.id} className="relative">
                    <CheckCircle2 className="absolute -left-[25px] top-0.5 h-4 w-4 bg-white text-mythria-gold" />
                    <p className="text-xs font-bold text-mythria-obsidian">{ev.title}</p>
                    {ev.description && (
                      <p className="text-xs text-mythria-muted">{ev.description}</p>
                    )}
                    <p className="text-[10px] text-mythria-muted">
                      {new Date(ev.createdAt).toLocaleString("en-IN")}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Items & Shipping Address */}
          <div className="grid gap-6 md:grid-cols-12">
            <div className="md:col-span-7 rounded-md border border-mythria-stone bg-white p-6 space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider">Items Ordered</h3>
              {order.items.map((item) => (
                <div key={item.id} className="flex items-center justify-between border-b border-mythria-stone/60 pb-3 text-xs">
                  <div className="flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.imageUrl || "/images/placeholders/prod-kurta-1.svg"}
                      alt={item.productName}
                      className="h-14 w-11 rounded object-cover"
                    />
                    <div>
                      <p className="font-semibold text-sm">{item.productName}</p>
                      <p className="text-mythria-muted">
                        Size: {item.size} · {item.colorName} · Qty: {item.quantity}
                      </p>
                    </div>
                  </div>
                  <span className="font-bold">{formatINR(item.lineTotalPaise)}</span>
                </div>
              ))}
            </div>

            <div className="md:col-span-5 rounded-md border border-mythria-stone bg-white p-6 space-y-4 text-xs">
              <h3 className="font-bold uppercase tracking-wider">Delivery & Payment</h3>
              <div>
                <p className="font-semibold">{order.shippingAddress.fullName}</p>
                <p className="text-mythria-charcoal">
                  {order.shippingAddress.line1}, {order.shippingAddress.city},{" "}
                  {order.shippingAddress.state} - {order.shippingAddress.pincode}
                </p>
                <p className="text-mythria-muted">Mobile: {order.shippingAddress.phone}</p>
              </div>
              <div className="space-y-1.5 border-t border-mythria-stone pt-3">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{formatINR(order.subtotalPaise)}</span>
                </div>
                {order.discountPaise > 0 && (
                  <div className="flex justify-between text-mythria-sage">
                    <span>Discount</span>
                    <span>-{formatINR(order.discountPaise)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Shipping</span>
                  <span>{order.shippingPaise === 0 ? "FREE" : formatINR(order.shippingPaise)}</span>
                </div>
                {order.gstTotalPaise > 0 && (
                  <div className="flex justify-between text-mythria-muted">
                    <span>Included GST</span>
                    <span>{formatINR(order.gstTotalPaise)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-mythria-stone pt-2 text-sm font-bold">
                  <span>Total Paid</span>
                  <span>{formatINR(order.totalPaise)}</span>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Printable Invoice */}
      {showInvoice && (() => {
        const showGst = order.gstTotalPaise > 0 || Boolean(seller?.gstEnabled);
        return (
        <div className="rounded-md border border-mythria-stone bg-white p-8 space-y-6">
          <div className="flex items-start justify-between border-b border-mythria-stone pb-6">
            <div className="flex items-start gap-3.5">
              {seller?.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={seller.logoUrl}
                  alt={seller?.storeName || "MYTHRIA"}
                  className="h-12 max-w-[140px] object-contain"
                />
              ) : (
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded border-2 border-mythria-gold bg-mythria-obsidian font-editorial text-xl font-bold text-mythria-ivory">
                  {((seller?.storeName || "MYTHRIA")[0] || "M").toUpperCase()}
                </div>
              )}
              <div>
                <h2 className="font-editorial text-3xl font-semibold tracking-[0.2em]">
                  {seller?.storeName || "MYTHRIA"}
                </h2>
                <p className="mt-1 text-xs text-mythria-muted">
                  {seller?.sellerAddress || "Chennai, Tamil Nadu"}
                </p>
                {showGst && seller?.sellerGstin && (
                  <p className="text-xs font-semibold">GSTIN: {seller.sellerGstin}</p>
                )}
              </div>
            </div>
            <div className="text-right">
              <p className="text-sm font-bold uppercase tracking-wider">
                {showGst ? "TAX INVOICE" : "RETAIL INVOICE"}
              </p>
              <p className="text-xs">Invoice #: INV-{order.orderNumber}</p>
              <p className="text-xs">Date: {new Date(order.createdAt).toLocaleDateString("en-IN")}</p>
              <div className="no-print mt-3 flex flex-wrap justify-end gap-2">
                <a
                  href={`/api/orders/${encodeURIComponent(order.orderNumber)}/bill`}
                  className="inline-flex items-center gap-1.5 rounded border border-mythria-obsidian bg-white px-3 py-1.5 text-xs font-semibold text-mythria-obsidian hover:bg-mythria-sand"
                >
                  <Download className="h-3.5 w-3.5" /> Download PDF
                </a>
                <button
                  type="button"
                  onClick={() => {
                    const w = window.open("", "_blank", "width=640,height=480");
                    if (!w) return;
                    const logoMarkup = seller?.logoUrl
                      ? `<img src="${seller.logoUrl}" alt="${seller.storeName || "MYTHRIA"}" style="height:32px;max-width:120px;object-fit:contain;margin-bottom:8px;display:block;" />`
                      : `<div style="display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;background:#141413;color:#faf8f5;border:1.5px solid #b8863b;font-weight:bold;margin-bottom:8px;">${((seller?.storeName || "M")[0] || "M").toUpperCase()}</div>`;
                    w.document.write(
                      `<html><body style="font-family:sans-serif;padding:24px;"><div style="border:2px dashed #b45309;padding:20px;">${logoMarkup}<h3>${seller?.storeName || "MYTHRIA"} Printer Test Check</h3><p>Order Reference: ${order.orderNumber}</p><p>Confirm margins &amp; text sharpness before printing full invoice.</p></div><script>window.onload=function(){window.print();}</script></body></html>`
                    );
                    w.document.close();
                  }}
                  className="inline-flex items-center gap-1 rounded border border-mythria-stone bg-white px-3 py-1.5 text-xs font-semibold text-mythria-obsidian hover:bg-mythria-sand"
                >
                  Test Print
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded bg-mythria-obsidian px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Printer className="h-3.5 w-3.5" /> Print
                </button>
              </div>
            </div>
          </div>

          <div className="text-xs">
            <p className="font-bold uppercase text-mythria-muted">Billed & Shipped To</p>
            <p className="mt-1 font-bold">{order.shippingAddress.fullName}</p>
            <p>
              {order.shippingAddress.line1}, {order.shippingAddress.city},{" "}
              {order.shippingAddress.state} - {order.shippingAddress.pincode}
            </p>
            <p>Phone: {order.shippingAddress.phone}</p>
          </div>

          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-y border-mythria-stone bg-mythria-sand/60">
                <th className="p-2.5">Description</th>
                <th className="p-2.5">SKU</th>
                <th className="p-2.5">Qty</th>
                {showGst && <th className="p-2.5">GST %</th>}
                {showGst && <th className="p-2.5 text-right">GST Amount</th>}
                <th className="p-2.5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-mythria-stone/50">
              {order.items.map((item) => (
                <tr key={item.id}>
                  <td className="p-2.5">
                    {item.productName} ({item.size}, {item.colorName})
                  </td>
                  <td className="p-2.5">{item.sku}</td>
                  <td className="p-2.5">{item.quantity}</td>
                  {showGst && <td className="p-2.5">{item.gstRate}%</td>}
                  {showGst && <td className="p-2.5 text-right">{formatINR(item.gstPaise)}</td>}
                  <td className="p-2.5 text-right font-semibold">
                    {formatINR(item.lineTotalPaise)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="ml-auto max-w-xs space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span>Discount:</span>
              <span>-{formatINR(order.discountPaise)}</span>
            </div>
            <div className="flex justify-between">
              <span>Shipping:</span>
              <span>{formatINR(order.shippingPaise)}</span>
            </div>
            {showGst && order.gstTotalPaise > 0 && (
              order.cgstPaise > 0 ? (
                <>
                  <div className="flex justify-between">
                    <span>CGST:</span>
                    <span>{formatINR(order.cgstPaise)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>SGST:</span>
                    <span>{formatINR(order.sgstPaise)}</span>
                  </div>
                </>
              ) : (
                <div className="flex justify-between">
                  <span>IGST:</span>
                  <span>{formatINR(order.igstPaise)}</span>
                </div>
              )
            )}
            <div className="flex justify-between border-t border-mythria-obsidian pt-2 text-sm font-bold">
              <span>Grand Total:</span>
              <span>{formatINR(order.totalPaise)}</span>
            </div>
          </div>
        </div>
        );
      })()}

      {/* Cancel / Return Modal */}
      {actionType && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/50" onClick={() => setActionType(null)} />
          <form
            onSubmit={handleReturnOrCancel}
            className="relative z-10 w-full max-w-md rounded-lg bg-white p-6 shadow-2xl space-y-4"
          >
            <h3 className="font-editorial text-2xl">
              {actionType === "CANCEL" ? "Cancel Order" : "Request Return / Exchange"}
            </h3>
            <textarea
              required
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Please tell us the reason..."
              className="w-full rounded border border-mythria-stone p-3 text-xs"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 rounded bg-mythria-obsidian py-2.5 text-xs font-semibold uppercase tracking-wider text-white"
              >
                Submit Request
              </button>
              <button
                type="button"
                onClick={() => setActionType(null)}
                className="rounded border border-mythria-stone px-4 py-2.5 text-xs"
              >
                Close
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
