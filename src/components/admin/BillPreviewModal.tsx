"use client";

import React, { useState } from "react";
import { Download, FileText, FlaskConical, PackageCheck, Printer, Truck, X } from "lucide-react";
import { formatINR } from "@/lib/currency";

export interface BillOrderData {
  id: string;
  orderNumber: string;
  customerName: string;
  guestPhone: string | null;
  guestEmail: string | null;
  storeCity?: string | null;
  orderChannel?: string;
  shippingAddress: {
    isWalkIn?: boolean;
    fullName?: string;
    phone?: string;
    line1: string;
    line2?: string;
    city: string;
    state: string;
    pincode: string;
  };
  billingAddress?: {
    isWalkIn?: boolean;
    fullName?: string;
    phone?: string;
    line1: string;
    line2?: string;
    city: string;
    state: string;
    pincode: string;
  };
  subtotalPaise: number;
  discountPaise: number;
  couponCode?: string | null;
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
  notes?: string | null;
  createdAt: string;
  items: Array<{
    id: string;
    productName: string;
    sku: string;
    size: string;
    colorName: string;
    quantity: number;
    unitSellingPaise: number;
    gstRate: number;
    gstPaise: number;
    lineTotalPaise: number;
    product?: { hsnCode?: string | null } | null;
  }>;
}

export interface BillSellerInfo {
  storeName: string;
  logoUrl?: string | null;
  sellerGstin: string;
  sellerAddress: string;
  supportPhone?: string;
  supportEmail?: string;
  gstEnabled?: boolean;
}

interface BillPreviewModalProps {
  order: BillOrderData;
  seller: BillSellerInfo;
  initialTab?: "invoice" | "shipping";
  onClose: () => void;
  onOrderUpdated?: (updated: BillOrderData) => void;
}

export function BillPreviewModal({
  order,
  seller,
  initialTab = "invoice",
  onClose,
  onOrderUpdated,
}: BillPreviewModalProps) {
  const [tab, setTab] = useState<"invoice" | "shipping">(initialTab);
  const [courierInput, setCourierInput] = useState(order.courierName || "");
  const [awbInput, setAwbInput] = useState(order.trackingNumber || "");
  const [shippingBusy, setShippingBusy] = useState(false);
  const [shipMsg, setShipMsg] = useState<string | null>(null);

  const invNumber = `INV-${order.orderNumber}`;
  const billAddr = order.billingAddress || order.shippingAddress;
  const shipAddr = order.shippingAddress;
  const isWalkInOrder =
    order.orderChannel === "WALK_IN" ||
    Boolean(shipAddr.isWalkIn) ||
    Boolean(billAddr.isWalkIn) ||
    (Boolean(order.storeCity) &&
      (!shipAddr.line1 || shipAddr.line1.startsWith("In-Store Counter")));
  const isCodUnpaid = order.paymentMethod === "COD" && order.paymentStatus !== "PAID";
  const showGst = order.gstTotalPaise > 0 || Boolean(seller.gstEnabled);

  const handleDispatch = async (useShiprocket: boolean) => {
    setShippingBusy(true);
    setShipMsg(null);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderStatus: "SHIPPED",
          courierName: useShiprocket ? undefined : courierInput || undefined,
          trackingNumber: useShiprocket ? undefined : awbInput || undefined,
          dispatchWithShiprocket: useShiprocket,
        }),
      });
      const data = await res.json();
      if (res.ok && data.order) {
        setCourierInput(data.order.courierName || "");
        setAwbInput(data.order.trackingNumber || "");
        setShipMsg(
          `Shipment linked to ${invNumber} (${data.order.courierName || "Courier"} · ${
            data.order.trackingNumber || "Dispatched"
          }).`
        );
        onOrderUpdated?.(data.order);
      } else {
        setShipMsg(data.error || "Could not update shipment.");
      }
    } finally {
      setShippingBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="no-print fixed inset-0 bg-black/55" onClick={onClose} />
      <div className="relative z-10 max-h-[94vh] w-full max-w-4xl overflow-y-auto rounded-xl bg-white shadow-2xl">
        {/* Top Action Bar (hidden during print) */}
        <div className="no-print sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-mythria-stone bg-mythria-ivory px-6 py-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab("invoice")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                tab === "invoice"
                  ? "bg-mythria-obsidian text-white"
                  : "border border-mythria-stone bg-white text-mythria-obsidian"
              }`}
            >
              <FileText className="h-3.5 w-3.5" /> {showGst ? "GST Tax Invoice" : "Retail Invoice"}
            </button>
            <button
              type="button"
              onClick={() => setTab("shipping")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                tab === "shipping"
                  ? "bg-mythria-obsidian text-white"
                  : "border border-mythria-stone bg-white text-mythria-obsidian"
              }`}
            >
              <Truck className="h-3.5 w-3.5" /> Shipping Label &amp; Packing Slip
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <a
              href={`/api/admin/orders/${order.id}/bill?doc=${tab}&format=pdf`}
              className="inline-flex items-center gap-1.5 rounded border border-mythria-stone bg-white px-3 py-1.5 font-semibold hover:bg-mythria-sand"
            >
              <Download className="h-3.5 w-3.5 text-mythria-gold" />
              {tab === "invoice" ? "Invoice PDF" : "Shipping PDF"}
            </a>
            <a
              href={`/api/admin/orders/${order.id}/bill?doc=combined&format=pdf`}
              className="inline-flex items-center gap-1.5 rounded border border-mythria-obsidian bg-white px-3 py-1.5 font-semibold hover:bg-mythria-sand"
            >
              <Download className="h-3.5 w-3.5 text-mythria-sage" />
              Full Pack PDF (Bill + Label)
            </a>
            <button
              type="button"
              onClick={() => {
                const w = window.open("", "_blank", "width=760,height=720");
                if (!w) return;
                const origin = window.location.origin;
                const absLogo = seller.logoUrl
                  ? seller.logoUrl.startsWith("http") || seller.logoUrl.startsWith("data:")
                    ? seller.logoUrl
                    : `${origin}${seller.logoUrl.startsWith("/") ? "" : "/"}${seller.logoUrl}`
                  : null;
                const logoMarkup = absLogo
                  ? `<img src="${absLogo}" alt="${seller.storeName}" style="height:36px;max-width:140px;object-fit:contain;margin-bottom:8px;display:block;" />`
                  : `<div style="display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;background:#141413;color:#faf8f5;border:1.5px solid #b8863b;font-weight:bold;font-size:16px;margin-bottom:8px;">${(seller.storeName[0] || "M").toUpperCase()}</div>`;
                w.document.write(`
                  <!doctype html>
                  <html>
                    <head><title>MYTHRIA Print Test Sheet</title>
                    <style>body{font-family:Georgia,serif;padding:28px;color:#141413}.box{border:2px dashed #b45309;padding:24px;max-width:640px;margin:0 auto}.badge{display:inline-block;background:#fef3c7;color:#92400e;font-family:sans-serif;font-size:11px;font-weight:bold;padding:4px 10px;letter-spacing:1.5px;margin-bottom:12px}table{width:100%;border-collapse:collapse;font-family:sans-serif;font-size:12px;margin-top:16px}th,td{border:1px solid #d6d3d1;padding:8px;text-align:left}</style></head>
                    <body>
                      <div class="box">
                        ${logoMarkup}
                        <div class="badge">TEST PRINT · PRINTER ALIGNMENT CHECK</div>
                        <h2 style="margin:0 0 6px;">${seller.storeName} — ${tab === "invoice" ? "Invoice" : "Shipping Label"} Printer Test</h2>
                        <p style="font-family:sans-serif;font-size:12px;color:#57534e;">Sample Reference: ${invNumber} · Date: ${new Date().toLocaleDateString("en-IN")}</p>
                        <table>
                          <tr><th>Check Item</th><th>Status</th></tr>
                          <tr><td>Paper Margin &amp; Dashed Border Visibility</td><td>Verify all 4 dashed edges are visible</td></tr>
                          <tr><td>Sample Item Line</td><td>Sample Handloom Kurta (SKU-TEST-M) · Qty 1 · ₹1,999.00</td></tr>
                          <tr><td>Print Clarity</td><td>Confirm text and alignment before printing live bills</td></tr>
                        </table>
                      </div>
                      <script>window.onload=function(){window.print();}</script>
                    </body>
                  </html>
                `);
                w.document.close();
              }}
              className="inline-flex items-center gap-1.5 rounded border border-amber-300 bg-amber-50 px-3 py-1.5 font-semibold text-amber-900 hover:bg-amber-100"
            >
              <FlaskConical className="h-3.5 w-3.5" /> Test Print
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded bg-mythria-obsidian px-3.5 py-1.5 font-semibold text-white hover:bg-mythria-charcoal"
            >
              <Printer className="h-3.5 w-3.5" /> Print
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 hover:bg-mythria-sand"
              aria-label="Close bill preview"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Ship with This Bill Control Bar (hidden on print) */}
        <div className="no-print border-b border-mythria-stone bg-mythria-sand/40 px-6 py-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PackageCheck className="h-4 w-4 text-mythria-gold" />
              <span className="font-semibold text-mythria-obsidian">
                Ship with Bill ({invNumber}):
              </span>
              <span className="rounded bg-white px-2 py-0.5 text-[11px] font-bold">
                {order.orderStatus.replace(/_/g, " ")}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                placeholder="Courier (e.g. BlueDart)"
                value={courierInput}
                onChange={(e) => setCourierInput(e.target.value)}
                className="w-36 rounded border border-mythria-stone bg-white px-2.5 py-1"
              />
              <input
                placeholder="AWB / Tracking #"
                value={awbInput}
                onChange={(e) => setAwbInput(e.target.value)}
                className="w-40 rounded border border-mythria-stone bg-white px-2.5 py-1"
              />
              <button
                type="button"
                disabled={shippingBusy}
                onClick={() => handleDispatch(false)}
                className="rounded border border-mythria-obsidian bg-white px-3 py-1 font-semibold hover:bg-mythria-obsidian hover:text-white disabled:opacity-50"
              >
                Save &amp; Ship
              </button>
              <button
                type="button"
                disabled={shippingBusy}
                onClick={() => handleDispatch(true)}
                className="inline-flex items-center gap-1 rounded bg-mythria-gold px-3 py-1 font-semibold text-white hover:bg-mythria-gold-light disabled:opacity-50"
              >
                <Truck className="h-3.5 w-3.5" /> Shiprocket Dispatch
              </button>
            </div>
          </div>
          {shipMsg && (
            <p className="mt-2 font-semibold text-mythria-sage">{shipMsg}</p>
          )}
        </div>

        {/* Printable Document Content */}
        <div className="p-8 text-xs text-mythria-obsidian">
          {tab === "invoice" ? (
            <div className="space-y-6">
              {/* Invoice Header */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-mythria-stone pb-6">
                <div className="flex items-start gap-3.5">
                  {seller.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={seller.logoUrl}
                      alt={seller.storeName}
                      className="h-12 max-w-[140px] object-contain"
                    />
                  ) : (
                    <div
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded border-2 border-mythria-gold bg-mythria-obsidian font-editorial text-xl font-bold text-mythria-ivory"
                      title="Brand Logo Slot (upload finalized logo in Team & Settings)"
                    >
                      {(seller.storeName[0] || "M").toUpperCase()}
                    </div>
                  )}
                  <div>
                    <h2 className="font-editorial text-3xl font-semibold tracking-[0.22em]">
                      {seller.storeName}
                    </h2>
                    <p className="mt-1 max-w-sm text-mythria-muted">{seller.sellerAddress}</p>
                    {showGst && seller.sellerGstin && (
                      <p className="mt-1 font-semibold">GSTIN: {seller.sellerGstin}</p>
                    )}
                    {seller.supportPhone && (
                      <p className="text-mythria-muted">Phone: {seller.supportPhone}</p>
                    )}
                  </div>
                </div>

                <div className="text-right space-y-0.5">
                  <p className="text-base font-bold uppercase tracking-[0.16em]">
                    {showGst ? "TAX INVOICE" : "RETAIL INVOICE"}
                  </p>
                  <p className="font-mono font-bold">Invoice #: {invNumber}</p>
                  <p>Order #: {order.orderNumber}</p>
                  <p>Date: {new Date(order.createdAt).toLocaleString("en-IN")}</p>
                  <p>
                    Payment:{" "}
                    <span className="font-semibold">
                      {order.paymentMethod} ({order.paymentStatus})
                    </span>
                  </p>
                  {(order.courierName || order.trackingNumber) && (
                    <p className="font-semibold text-mythria-sage">
                      Shipped: {order.courierName || "Courier"} · AWB: {order.trackingNumber || "N/A"}
                    </p>
                  )}
                </div>
              </div>

              {/* Billing & Shipping Party */}
              <div className="grid gap-6 sm:grid-cols-2">
                <div className="rounded border border-mythria-stone/70 bg-mythria-ivory/60 p-4 space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-mythria-muted">
                    Billed To
                  </p>
                  <p className="font-bold text-sm">{billAddr.fullName || order.customerName}</p>
                  {isWalkInOrder ? (
                    <>
                      <p className="text-mythria-muted">
                        In-Store Walk-In Counter ({order.storeCity || billAddr.city})
                      </p>
                      {(billAddr.phone || order.guestPhone) && (
                        <p>Phone: {billAddr.phone || order.guestPhone}</p>
                      )}
                      {order.guestEmail && <p>Email: {order.guestEmail}</p>}
                    </>
                  ) : (
                    <>
                      {billAddr.line1 && (
                        <p>
                          {billAddr.line1}
                          {billAddr.line2 ? `, ${billAddr.line2}` : ""}
                        </p>
                      )}
                      <p>
                        {billAddr.city}, {billAddr.state}
                        {billAddr.pincode ? ` - ${billAddr.pincode}` : ""}
                      </p>
                      {(billAddr.phone || order.guestPhone) && (
                        <p>Phone: {billAddr.phone || order.guestPhone}</p>
                      )}
                      {order.guestEmail && <p>Email: {order.guestEmail}</p>}
                    </>
                  )}
                </div>

                <div className="rounded border border-mythria-stone/70 bg-mythria-ivory/60 p-4 space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-mythria-muted">
                    {isWalkInOrder ? "Fulfillment Mode" : "Shipped To"}
                  </p>
                  {isWalkInOrder ? (
                    <>
                      <p className="font-bold text-sm">In-Store Pickup / Walk-In Sale</p>
                      <p className="text-mythria-muted">
                        Store Branch: {order.storeCity || shipAddr.city}
                      </p>
                      <p className="text-mythria-muted">Handed over at counter</p>
                    </>
                  ) : (
                    <>
                      <p className="font-bold text-sm">{shipAddr.fullName || order.customerName}</p>
                      {shipAddr.line1 && (
                        <p>
                          {shipAddr.line1}
                          {shipAddr.line2 ? `, ${shipAddr.line2}` : ""}
                        </p>
                      )}
                      <p>
                        {shipAddr.city}, {shipAddr.state}
                        {shipAddr.pincode ? ` - ${shipAddr.pincode}` : ""}
                      </p>
                      {(shipAddr.phone || order.guestPhone) && (
                        <p>Phone: {shipAddr.phone || order.guestPhone}</p>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Itemized Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-y border-mythria-obsidian bg-mythria-sand/60">
                      <th className="p-2.5">Item &amp; Variant</th>
                      <th className="p-2.5">SKU</th>
                      {showGst && <th className="p-2.5">HSN</th>}
                      <th className="p-2.5 text-center">Qty</th>
                      <th className="p-2.5 text-right">Rate</th>
                      {showGst && <th className="p-2.5 text-right">GST %</th>}
                      {showGst && <th className="p-2.5 text-right">GST Amt</th>}
                      <th className="p-2.5 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-mythria-stone/60">
                    {order.items.map((item) => (
                      <tr key={item.id}>
                        <td className="p-2.5">
                          <p className="font-semibold">{item.productName}</p>
                          <p className="text-[11px] text-mythria-muted">
                            Size: {item.size} · Colour: {item.colorName}
                          </p>
                        </td>
                        <td className="p-2.5 font-mono text-[11px]">{item.sku}</td>
                        {showGst && (
                          <td className="p-2.5 font-mono text-[11px]">
                            {item.product?.hsnCode || "6205"}
                          </td>
                        )}
                        <td className="p-2.5 text-center font-semibold">{item.quantity}</td>
                        <td className="p-2.5 text-right">{formatINR(item.unitSellingPaise)}</td>
                        {showGst && <td className="p-2.5 text-right">{item.gstRate}%</td>}
                        {showGst && <td className="p-2.5 text-right">{formatINR(item.gstPaise)}</td>}
                        <td className="p-2.5 text-right font-bold">
                          {formatINR(item.lineTotalPaise)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Tax & Totals */}
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div className="max-w-sm space-y-1 text-[11px] text-mythria-muted">
                  {order.notes && (
                    <p>
                      <span className="font-semibold text-mythria-obsidian">Bill Notes:</span>{" "}
                      {order.notes}
                    </p>
                  )}
                  <p>
                    {showGst
                      ? "Tax Note: Prices are GST-inclusive as per Indian apparel GST slabs. This invoice is computer-generated and valid without signature."
                      : "This retail invoice is computer-generated and valid without signature."}
                  </p>
                </div>

                <div className="w-full max-w-xs space-y-1.5 rounded border border-mythria-stone p-4">
                  <div className="flex justify-between">
                    <span>{showGst ? "Subtotal (Tax-Inclusive):" : "Items Subtotal:"}</span>
                    <span>{formatINR(order.subtotalPaise)}</span>
                  </div>
                  {order.discountPaise > 0 && (
                    <div className="flex justify-between text-mythria-sage">
                      <span>Discount {order.couponCode ? `(${order.couponCode})` : ""}:</span>
                      <span>-{formatINR(order.discountPaise)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>Shipping:</span>
                    <span>{formatINR(order.shippingPaise)}</span>
                  </div>
                  {showGst && order.gstTotalPaise > 0 && (
                    order.cgstPaise > 0 ? (
                      <>
                        <div className="flex justify-between text-mythria-muted">
                          <span>Included CGST:</span>
                          <span>{formatINR(order.cgstPaise)}</span>
                        </div>
                        <div className="flex justify-between text-mythria-muted">
                          <span>Included SGST:</span>
                          <span>{formatINR(order.sgstPaise)}</span>
                        </div>
                      </>
                    ) : (
                      <div className="flex justify-between text-mythria-muted">
                        <span>Included IGST:</span>
                        <span>{formatINR(order.igstPaise)}</span>
                      </div>
                    )
                  )}
                  <div className="flex justify-between border-t border-mythria-obsidian pt-2 text-base font-bold">
                    <span>Grand Total:</span>
                    <span>{formatINR(order.totalPaise)}</span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Shipping Label & Packing Slip View */
            <div className="mx-auto max-w-2xl rounded-lg border-2 border-mythria-obsidian p-6 space-y-5">
              <div className="flex items-start justify-between border-b-2 border-mythria-obsidian pb-4">
                <div className="flex items-center gap-3">
                  {seller.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={seller.logoUrl}
                      alt={seller.storeName}
                      className="h-10 max-w-[120px] object-contain"
                    />
                  ) : (
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded border-2 border-mythria-gold bg-mythria-obsidian font-editorial text-lg font-bold text-mythria-ivory"
                      title="Brand Logo Slot (upload finalized logo in Team & Settings)"
                    >
                      {(seller.storeName[0] || "M").toUpperCase()}
                    </div>
                  )}
                  <div>
                    <p className="font-editorial text-3xl font-semibold tracking-[0.2em]">
                      {seller.storeName}
                    </p>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-mythria-gold">
                      SHIPPING DISPATCH LABEL &amp; PACKING BILL
                    </p>
                  </div>
                </div>
                <div className="text-right font-mono">
                  <p className="text-sm font-bold">{invNumber}</p>
                  <p className="text-[11px]">Order: {order.orderNumber}</p>
                  <p className="text-[11px]">
                    {new Date(order.createdAt).toLocaleDateString("en-IN")}
                  </p>
                </div>
              </div>

              {/* Payment Collection Strip */}
              <div
                className={`rounded border p-3 text-center text-sm font-bold uppercase tracking-wider ${
                  isCodUnpaid
                    ? "border-mythria-terracotta bg-mythria-terracotta/10 text-mythria-terracotta"
                    : "border-mythria-sage bg-mythria-sage/10 text-mythria-sage"
                }`}
              >
                {isCodUnpaid
                  ? `CASH ON DELIVERY — COLLECT ${formatINR(order.totalPaise)}`
                  : `PREPAID (${order.paymentMethod}) — DO NOT COLLECT CASH`}
              </div>

              {/* Courier / AWB Box */}
              <div className="grid grid-cols-2 gap-3 rounded border border-mythria-stone bg-mythria-ivory p-3">
                <div>
                  <p className="text-[10px] font-bold uppercase text-mythria-muted">Courier Partner</p>
                  <p className="text-sm font-bold">
                    {order.courierName || "Assign Courier / Shiprocket"}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase text-mythria-muted">
                    Tracking / AWB Number
                  </p>
                  <p className="font-mono text-sm font-bold">
                    {order.trackingNumber || "PENDING DISPATCH"}
                  </p>
                </div>
              </div>

              {/* Deliver To vs Return To */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded border-2 border-mythria-obsidian p-4 space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-mythria-muted">
                    DELIVER TO (CONSIGNEE)
                  </p>
                  <p className="text-base font-bold">{shipAddr.fullName || order.customerName}</p>
                  {isWalkInOrder ? (
                    <p className="text-sm text-mythria-muted">
                      In-Store Counter Pickup ({order.storeCity || shipAddr.city})
                    </p>
                  ) : (
                    <>
                      {shipAddr.line1 && (
                        <p className="text-sm">
                          {shipAddr.line1}
                          {shipAddr.line2 ? `, ${shipAddr.line2}` : ""}
                        </p>
                      )}
                      <p className="text-sm font-semibold">
                        {shipAddr.city}, {shipAddr.state}
                        {shipAddr.pincode ? ` — PIN: ${shipAddr.pincode}` : ""}
                      </p>
                    </>
                  )}
                  <p className="pt-1 font-bold">
                    Mobile: {shipAddr.phone || order.guestPhone || "N/A"}
                  </p>
                </div>

                <div className="rounded border border-mythria-stone p-4 space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-mythria-muted">
                    RETURN / SHIP FROM
                  </p>
                  <p className="font-bold">{seller.storeName}</p>
                  <p>{seller.sellerAddress}</p>
                  {showGst && seller.sellerGstin && (
                    <p className="font-semibold">GSTIN: {seller.sellerGstin}</p>
                  )}
                  {seller.supportPhone && <p>Desk: {seller.supportPhone}</p>}
                </div>
              </div>

              {/* Packing Checklist */}
              <div>
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wider">
                  Items Inside Parcel (Invoice Ref: {invNumber})
                </p>
                <table className="w-full border border-mythria-stone text-left">
                  <thead>
                    <tr className="border-b border-mythria-stone bg-mythria-sand/60">
                      <th className="p-2">SKU</th>
                      <th className="p-2">Item &amp; Variant</th>
                      <th className="p-2 text-center">Qty</th>
                      <th className="p-2 text-right">Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-mythria-stone/50">
                    {order.items.map((it) => (
                      <tr key={it.id}>
                        <td className="p-2 font-mono text-[11px]">{it.sku}</td>
                        <td className="p-2 font-medium">
                          {it.productName} ({it.size}, {it.colorName})
                        </td>
                        <td className="p-2 text-center font-bold">{it.quantity}</td>
                        <td className="p-2 text-right font-semibold">
                          {formatINR(it.lineTotalPaise)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="mt-2 flex justify-between text-xs font-bold">
                  <span>
                    Total Qty: {order.items.reduce((s, i) => s + i.quantity, 0)} unit(s)
                  </span>
                  <span>Invoice Total: {formatINR(order.totalPaise)}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
