"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  MessageCircle,
  Package,
  PackageCheck,
  Plus,
  Printer,
  QrCode,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { formatINR } from "@/lib/currency";
import { BarcodeQrScannerModal } from "@/components/admin/BarcodeQrScannerModal";
import {
  BillOrderData,
  BillPreviewModal,
  BillSellerInfo,
} from "@/components/admin/BillPreviewModal";

interface TimelineEvent {
  id: string;
  status: string;
  title: string;
  description: string | null;
  createdAt: string;
}

interface AdminOrderRow extends BillOrderData {
  orderChannel?: "ONLINE" | "WALK_IN" | "WHATSAPP_MANUAL";
  timelineEvents?: TimelineEvent[];
  returnRequests: Array<{ id: string; type: string; reason: string; status: string }>;
}

interface CatalogVariantOption {
  variantId: string;
  productId: string;
  productName: string;
  sku: string;
  size: string;
  colorName: string;
  stock: number;
  sellingPricePaise: number;
}

const STATUSES = [
  "PENDING",
  "CONFIRMED",
  "PROCESSING",
  "SHIPPED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
  "RETURN_REQUESTED",
  "RETURNED",
];

const PAYMENT_STATUSES = ["PENDING", "PAID", "FAILED", "REFUNDED"];

const STATUS_TABS: Array<{ key: string; label: string }> = [
  { key: "", label: "All Orders" },
  { key: "CONFIRMED", label: "To Pack" },
  { key: "PROCESSING", label: "Processing" },
  { key: "SHIPPED", label: "Shipped" },
  { key: "DELIVERED", label: "Delivered" },
  { key: "RETURN_REQUESTED", label: "Returns" },
  { key: "CANCELLED", label: "Cancelled" },
];

const STATUS_BADGE: Record<string, string> = {
  PENDING: "bg-stone-100 text-stone-700 border-stone-200",
  CONFIRMED: "bg-amber-50 text-amber-900 border-amber-200",
  PROCESSING: "bg-indigo-50 text-indigo-800 border-indigo-200",
  SHIPPED: "bg-sky-50 text-sky-800 border-sky-200",
  OUT_FOR_DELIVERY: "bg-cyan-50 text-cyan-800 border-cyan-200",
  DELIVERED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  CANCELLED: "bg-red-50 text-red-700 border-red-200",
  RETURN_REQUESTED: "bg-orange-50 text-orange-800 border-orange-200",
  RETURNED: "bg-rose-50 text-rose-800 border-rose-200",
};

const CHANNEL_BADGES: Record<string, { label: string; tone: string }> = {
  ONLINE: { label: "Online Store", tone: "bg-sky-50 text-sky-800 border-sky-200" },
  WALK_IN: { label: "Walk-In POS", tone: "bg-amber-50 text-amber-900 border-amber-200" },
  WHATSAPP_MANUAL: {
    label: "WhatsApp Dispatch",
    tone: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
};

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [channelFilter, setChannelFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState("PROCESSING");
  const [bulkBusy, setBulkBusy] = useState(false);

  const [selected, setSelected] = useState<AdminOrderRow | null>(null);
  const [billModal, setBillModal] = useState<{
    order: AdminOrderRow;
    tab: "invoice" | "shipping";
  } | null>(null);
  const [seller, setSeller] = useState<BillSellerInfo>({
    storeName: "MYTHRIA",
    logoUrl: null,
    sellerGstin: "33AABCM1234F1Z5",
    sellerAddress: "14 Cathedral Road, Gopalapuram, Chennai, Tamil Nadu 600086",
    supportPhone: "+91 98400 00000",
    supportEmail: "concierge@mythria.in",
  });

  // Manage Drawer State
  const [newStatus, setNewStatus] = useState("");
  const [newPaymentStatus, setNewPaymentStatus] = useState("");
  const [courier, setCourier] = useState("");
  const [awb, setAwb] = useState("");
  const [manageNote, setManageNote] = useState("");
  const [savingManage, setSavingManage] = useState(false);
  const [manageMsg, setManageMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [pageBanner, setPageBanner] = useState<string | null>(null);

  // WhatsApp / Manual Order Dispatch Modal State
  const [waOpen, setWaOpen] = useState(false);
  const [variants, setVariants] = useState<CatalogVariantOption[]>([]);
  const [waSkuQuery, setWaSkuQuery] = useState("");
  const [waScannerOpen, setWaScannerOpen] = useState(false);
  const [waItems, setWaItems] = useState<Array<CatalogVariantOption & { quantity: number }>>([]);
  const [waName, setWaName] = useState("");
  const [waPhone, setWaPhone] = useState("");
  const [waAddress, setWaAddress] = useState("");
  const [waCity, setWaCity] = useState("Chennai");
  const [waState, setWaState] = useState("Tamil Nadu");
  const [waPincode, setWaPincode] = useState("");
  const [waCourier, setWaCourier] = useState("");
  const [waAwb, setWaAwb] = useState("");
  const [waOrderStatus, setWaOrderStatus] = useState<"CONFIRMED" | "SHIPPED" | "DELIVERED">(
    "SHIPPED"
  );
  const [waPaymentMethod, setWaPaymentMethod] = useState<"UPI" | "COD" | "RAZORPAY" | "CASH">(
    "UPI"
  );
  const [waPaymentStatus, setWaPaymentStatus] = useState<"PAID" | "PENDING">("PAID");
  const [waDiscountRupees, setWaDiscountRupees] = useState("0");
  const [waShippingRupees, setWaShippingRupees] = useState("0");
  const [waNotes, setWaNotes] = useState("");
  const [waSaving, setWaSaving] = useState(false);
  const [waError, setWaError] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (statusFilter) params.set("status", statusFilter);
      if (channelFilter) params.set("channel", channelFilter);
      if (fromDate) params.set("from", fromDate);
      if (toDate) params.set("to", toDate);

      const [oRes, sRes, pRes] = await Promise.all([
        fetch(`/api/admin/orders?${params.toString()}`, { cache: "no-store" }),
        fetch("/api/admin/settings", { cache: "no-store" }),
        fetch("/api/admin/products", { cache: "no-store" }),
      ]);
      if (oRes.ok) {
        const data = await oRes.json();
        setOrders(data.orders || []);
      }
      if (sRes.ok) {
        const sd = await sRes.json();
        const st = sd.settings;
        if (st) {
          const theme = (st.themeConfig as Record<string, unknown>) || {};
          const gstEnabled = Boolean(theme.gstEnabled);
          setSeller({
            storeName: st.storeName || "MYTHRIA",
            logoUrl: st.logoUrl || null,
            sellerGstin: gstEnabled ? st.sellerGstin || "" : "",
            sellerAddress:
              st.sellerAddress || "14 Cathedral Road, Gopalapuram, Chennai, Tamil Nadu 600086",
            supportPhone: st.supportPhone || "+91 98400 00000",
            supportEmail: st.supportEmail || "concierge@mythria.in",
            gstEnabled,
          });
        }
      }
      if (pRes.ok) {
        const pd = await pRes.json();
        const flat: CatalogVariantOption[] = [];
        for (const p of pd.products || []) {
          for (const v of p.variants || []) {
            if (!v.isActive) continue;
            const avail = Math.max(0, v.stock - (v.reservedStock || 0));
            flat.push({
              variantId: v.id,
              productId: p.id,
              productName: p.name,
              sku: v.sku,
              size: v.size,
              colorName: v.colorName,
              stock: avail,
              sellingPricePaise: v.priceOverridePaise ?? p.sellingPricePaise,
            });
          }
        }
        setVariants(flat);
      }
    } finally {
      setLoading(false);
    }
  }, [q, statusFilter, channelFilter, fromDate, toDate]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const kpis = useMemo(() => {
    const toPack = orders.filter((o) => ["PENDING", "CONFIRMED", "PROCESSING"].includes(o.orderStatus)).length;
    const shipped = orders.filter((o) => ["SHIPPED", "OUT_FOR_DELIVERY"].includes(o.orderStatus)).length;
    const delivered = orders.filter((o) => o.orderStatus === "DELIVERED").length;
    const returns = orders.filter(
      (o) =>
        o.orderStatus === "RETURN_REQUESTED" ||
        o.returnRequests.some((r) => r.status === "REQUESTED")
    ).length;
    const totalValuePaise = orders
      .filter((o) => o.orderStatus !== "CANCELLED")
      .reduce((s, o) => s + o.totalPaise, 0);
    return {
      total: orders.length,
      toPack,
      shipped,
      delivered,
      returns,
      totalValuePaise,
    };
  }, [orders]);

  const openOrder = (o: AdminOrderRow) => {
    setSelected(o);
    setNewStatus(o.orderStatus);
    setNewPaymentStatus(o.paymentStatus);
    setCourier(o.courierName || "");
    setAwb(o.trackingNumber || "");
    setManageNote("");
    setManageMsg(null);
  };

  const handleUpdate = async (dispatchWithShiprocket = false, closeAfter = false) => {
    if (!selected) return;
    setSavingManage(true);
    setManageMsg(null);
    try {
      const res = await fetch(`/api/admin/orders/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderStatus: dispatchWithShiprocket ? "SHIPPED" : newStatus,
          paymentStatus: newPaymentStatus || undefined,
          courierName: courier || undefined,
          trackingNumber: awb || undefined,
          note: manageNote.trim() || undefined,
          dispatchWithShiprocket,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setManageMsg({ kind: "err", text: data.error || "Failed to save order updates." });
        return;
      }

      setSelected(data.order);
      setNewStatus(data.order.orderStatus);
      setNewPaymentStatus(data.order.paymentStatus);
      setCourier(data.order.courierName || "");
      setAwb(data.order.trackingNumber || "");
      setManageNote("");
      setManageMsg({
        kind: "ok",
        text: dispatchWithShiprocket
          ? "Dispatched via Shiprocket & saved tracking!"
          : "Order status & tracking saved successfully.",
      });
      await loadOrders();
      if (dispatchWithShiprocket && data.order) {
        setBillModal({ order: data.order, tab: "shipping" });
      } else if (closeAfter) {
        setPageBanner(`Updated ${data.order.orderNumber} to ${data.order.orderStatus.replace(/_/g, " ")}.`);
        setSelected(null);
      }
    } finally {
      setSavingManage(false);
    }
  };

  const handleBulkStatusApply = async () => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      await Promise.all(
        selectedIds.map((id) =>
          fetch(`/api/admin/orders/${id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ orderStatus: bulkStatus }),
          })
        )
      );
      setPageBanner(
        `Updated ${selectedIds.length} order(s) to ${bulkStatus.replace(/_/g, " ")}.`
      );
      setSelectedIds([]);
      await loadOrders();
    } finally {
      setBulkBusy(false);
    }
  };

  const handleExportCsv = () => {
    const header = [
      "Order Number",
      "Invoice Number",
      "Channel",
      "Date",
      "Customer",
      "Phone",
      "Payment Method",
      "Payment Status",
      "Order Status",
      "Shipping (Rs)",
      "Total (Rs)",
      "Courier",
      "Tracking AWB",
    ];
    const rows = orders.map((o) => [
      o.orderNumber,
      `INV-${o.orderNumber}`,
      o.orderChannel || (o.storeCity ? "WALK_IN" : "ONLINE"),
      new Date(o.createdAt).toLocaleDateString("en-IN"),
      `"${(o.customerName || "").replace(/"/g, '""')}"`,
      o.guestPhone || "",
      o.paymentMethod,
      o.paymentStatus,
      o.orderStatus,
      (o.shippingPaise / 100).toFixed(2),
      (o.totalPaise / 100).toFixed(2),
      o.courierName || "",
      o.trackingNumber || "",
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `mythria-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  const handleReturnDecision = async (
    returnRequestId: string,
    decision: "APPROVED" | "REJECTED" | "COMPLETED"
  ) => {
    if (!selected) return;
    setSavingManage(true);
    try {
      const res = await fetch(`/api/admin/orders/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ returnRequestId, returnDecision: decision }),
      });
      const data = await res.json();
      if (res.ok) {
        setSelected(data.order);
        setNewStatus(data.order.orderStatus);
        setManageMsg({ kind: "ok", text: `Return marked ${decision}.` });
        await loadOrders();
      }
    } finally {
      setSavingManage(false);
    }
  };

  const waMatchingVariants = useMemo(() => {
    const term = waSkuQuery.trim().toLowerCase();
    return variants
      .filter((v) => v.stock > 0)
      .filter(
        (v) =>
          !term ||
          v.productName.toLowerCase().includes(term) ||
          v.sku.toLowerCase().includes(term) ||
          v.colorName.toLowerCase().includes(term)
      )
      .slice(0, 6);
  }, [variants, waSkuQuery]);

  const addWaVariant = (v: CatalogVariantOption) => {
    setWaError(null);
    if (v.stock <= 0) {
      setWaError(`${v.sku} is currently out of stock.`);
      return;
    }
    setWaItems((prev) => {
      const idx = prev.findIndex((x) => x.variantId === v.variantId);
      if (idx >= 0) {
        const next = [...prev];
        if (next[idx].quantity < v.stock) {
          next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        }
        return next;
      }
      return [...prev, { ...v, quantity: 1 }];
    });
  };

  const waSubtotalPaise = waItems.reduce(
    (s, it) => s + it.sellingPricePaise * it.quantity,
    0
  );
  const waTotalPaise = Math.max(
    0,
    waSubtotalPaise -
      Math.round((Number(waDiscountRupees) || 0) * 100) +
      Math.round((Number(waShippingRupees) || 0) * 100)
  );

  const openWaModal = () => {
    setWaError(null);
    setWaItems([]);
    setWaSkuQuery("");
    setWaName("");
    setWaPhone("");
    setWaAddress("");
    setWaCity("Chennai");
    setWaState("Tamil Nadu");
    setWaPincode("");
    setWaCourier("");
    setWaAwb("");
    setWaOrderStatus("SHIPPED");
    setWaPaymentMethod("UPI");
    setWaPaymentStatus("PAID");
    setWaDiscountRupees("0");
    setWaShippingRupees("0");
    setWaNotes("");
    setWaOpen(true);
  };

  const handleCreateWaOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setWaError(null);
    if (waItems.length === 0) {
      setWaError("Scan or add at least one product SKU.");
      return;
    }
    if (waName.trim().length < 2) {
      setWaError("Enter customer name.");
      return;
    }

    setWaSaving(true);
    try {
      const res = await fetch("/api/admin/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          billChannel: "WHATSAPP_MANUAL",
          customerName: waName.trim(),
          phone: waPhone.trim(),
          addressLine1: waAddress.trim() || "WhatsApp Manual Order",
          city: waCity.trim() || "Chennai",
          state: waState.trim() || "Tamil Nadu",
          pincode: waPincode.trim(),
          items: waItems.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
          discountRupees: Number(waDiscountRupees) || 0,
          shippingRupees: Number(waShippingRupees) || 0,
          paymentMethod: waPaymentMethod,
          paymentStatus: waPaymentStatus,
          orderStatus: waOrderStatus,
          courierName: waCourier.trim() || undefined,
          trackingNumber: waAwb.trim() || undefined,
          dispatchWithShiprocket: false,
          notes:
            waNotes.trim() ||
            `WhatsApp Manual Dispatch${waCourier ? ` via ${waCourier}` : ""}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setWaError(data.error || "Could not create manual WhatsApp order.");
        return;
      }

      setWaOpen(false);
      setPageBanner(
        `WhatsApp Manual Order ${data.invoiceNumber} created & stock synced online!`
      );
      await loadOrders();
      if (data.order) {
        setBillModal({
          order: data.order,
          tab: waCourier || waAwb ? "shipping" : "invoice",
        });
      }
    } finally {
      setWaSaving(false);
    }
  };

  const toggleAllVisible = () => {
    if (selectedIds.length === orders.length && orders.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(orders.map((o) => o.id));
    }
  };

  return (
    <div className="min-w-0 max-w-full space-y-6">
      {/* Header */}
      <div className="no-print flex flex-wrap items-end justify-between gap-4 border-b border-mythria-stone pb-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-mythria-gold">
            FULFILLMENT &amp; LOGISTICS HUB
          </p>
          <h1 className="font-editorial text-4xl font-medium">Order Management</h1>
          <p className="mt-1 text-xs text-mythria-muted">
            Track online, walk-in counter &amp; WhatsApp orders, print executive PDFs/labels, update couriers, and process returns.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded border border-mythria-stone bg-white px-3.5 py-2 text-xs font-semibold hover:bg-mythria-sand"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-mythria-gold" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={openWaModal}
            className="inline-flex items-center gap-1.5 rounded bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <Plus className="h-3.5 w-3.5" />
            WhatsApp / Manual Dispatch
          </button>
          <Link
            href="/admin/billing"
            className="inline-flex items-center gap-1.5 rounded bg-mythria-obsidian px-4 py-2 text-xs font-semibold text-white hover:bg-mythria-charcoal"
          >
            <Receipt className="h-3.5 w-3.5 text-mythria-gold-light" />
            Offline Store POS
          </Link>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="no-print grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-lg border border-mythria-stone bg-white p-3.5">
          <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-mythria-muted">
            <Package className="h-3 w-3" /> Loaded Orders
          </p>
          <p className="mt-1 font-editorial text-3xl font-semibold">{kpis.total}</p>
        </div>
        <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-3.5">
          <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-800">
            <Clock className="h-3 w-3" /> To Pack / Confirm
          </p>
          <p className="mt-1 font-editorial text-3xl font-semibold text-amber-900">{kpis.toPack}</p>
        </div>
        <div className="rounded-lg border border-sky-200 bg-sky-50/40 p-3.5">
          <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-sky-800">
            <Truck className="h-3 w-3" /> In Transit
          </p>
          <p className="mt-1 font-editorial text-3xl font-semibold text-sky-900">{kpis.shipped}</p>
        </div>
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3.5">
          <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-800">
            <PackageCheck className="h-3 w-3" /> Delivered
          </p>
          <p className="mt-1 font-editorial text-3xl font-semibold text-emerald-900">{kpis.delivered}</p>
        </div>
        <div className="rounded-lg border border-orange-200 bg-orange-50/40 p-3.5">
          <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-orange-800">
            <RotateCcw className="h-3 w-3" /> Return Alerts
          </p>
          <p className="mt-1 font-editorial text-3xl font-semibold text-orange-900">{kpis.returns}</p>
        </div>
        <div className="rounded-lg border border-mythria-stone bg-mythria-obsidian p-3.5 text-mythria-ivory">
          <p className="text-[10px] font-bold uppercase tracking-wider text-mythria-gold-light">
            Filtered Value
          </p>
          <p className="mt-1 font-editorial text-2xl font-semibold">
            {formatINR(kpis.totalValuePaise)}
          </p>
        </div>
      </div>

      {pageBanner && (
        <div className="no-print flex items-center justify-between rounded-lg border border-mythria-sage/40 bg-mythria-sage/10 px-4 py-2.5 text-xs font-medium text-mythria-sage">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            {pageBanner}
          </span>
          <button type="button" onClick={() => setPageBanner(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Quick Status Tabs + Search Filters */}
      <div className="no-print space-y-3 rounded-xl border border-mythria-stone bg-white p-4 text-xs shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mythria-stone/60 pb-3">
          <div className="flex flex-wrap gap-1.5">
            {STATUS_TABS.map((t) => (
              <button
                key={t.key || "all"}
                type="button"
                onClick={() => setStatusFilter(t.key)}
                className={`rounded-full border px-3.5 py-1 font-semibold transition ${
                  statusFilter === t.key
                    ? "border-mythria-obsidian bg-mythria-obsidian text-white"
                    : "border-mythria-stone bg-mythria-ivory/70 text-mythria-charcoal hover:bg-mythria-sand"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={loadOrders}
            className="inline-flex items-center gap-1 rounded border border-mythria-stone px-2.5 py-1 font-semibold hover:bg-mythria-sand"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-mythria-muted" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search Order #, Customer Name, Email, or Mobile..."
              className="w-full rounded-lg border border-mythria-stone py-2 pl-9 pr-3"
            />
          </div>

          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value)}
            className="rounded-lg border border-mythria-stone bg-white px-3 py-2 font-medium"
          >
            <option value="">All Order Channels</option>
            <option value="ONLINE">Online Store Orders</option>
            <option value="WALK_IN">Walk-In Store POS</option>
            <option value="WHATSAPP_MANUAL">WhatsApp / Manual Dispatch</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-mythria-stone bg-white px-3 py-2"
          >
            <option value="">All Statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.replace(/_/g, " ")}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="rounded-lg border border-mythria-stone px-2.5 py-1.5"
          />
          <span className="text-mythria-muted">to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded-lg border border-mythria-stone px-2.5 py-1.5"
          />
          {(q || statusFilter || channelFilter || fromDate || toDate) && (
            <button
              type="button"
              onClick={() => {
                setQ("");
                setStatusFilter("");
                setChannelFilter("");
                setFromDate("");
                setToDate("");
              }}
              className="rounded-lg border border-mythria-stone px-3 py-2 font-semibold text-mythria-terracotta hover:bg-red-50"
            >
              Clear
            </button>
          )}
        </div>

        {/* Bulk Action Bar */}
        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-mythria-gold bg-amber-50/70 px-3.5 py-2">
            <span className="font-semibold text-mythria-obsidian">
              {selectedIds.length} order(s) selected
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={bulkStatus}
                onChange={(e) => setBulkStatus(e.target.value)}
                className="rounded border border-mythria-stone bg-white px-2.5 py-1 font-medium"
              >
                <option value="CONFIRMED">Mark Confirmed</option>
                <option value="PROCESSING">Mark Processing (Packing)</option>
                <option value="SHIPPED">Mark Shipped</option>
                <option value="DELIVERED">Mark Delivered</option>
              </select>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={handleBulkStatusApply}
                className="rounded bg-mythria-obsidian px-3 py-1 font-semibold text-white disabled:opacity-50"
              >
                {bulkBusy ? "Updating..." : "Apply Bulk Status"}
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="text-mythria-muted underline"
              >
                Unselect All
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Orders Table */}
      <div className="no-print w-full max-w-full overflow-x-auto rounded-xl border border-mythria-stone bg-white shadow-sm">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-mythria-stone bg-mythria-sand/60 text-mythria-muted">
              <th className="p-3 w-8">
                <input
                  type="checkbox"
                  checked={orders.length > 0 && selectedIds.length === orders.length}
                  onChange={toggleAllVisible}
                />
              </th>
              <th className="p-3">Order / Invoice</th>
              <th className="p-3">Channel</th>
              <th className="p-3">Customer</th>
              <th className="p-3">Items</th>
              <th className="p-3">Payment</th>
              <th className="p-3">Fulfillment &amp; Courier</th>
              <th className="p-3 text-right">Total &amp; Shipping</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-mythria-stone/50">
            {orders.length === 0 ? (
              <tr>
                <td colSpan={9} className="p-10 text-center text-mythria-muted">
                  {loading ? "Loading orders..." : "No orders found matching these filters."}
                </td>
              </tr>
            ) : (
              orders.map((o) => {
                const chKey = o.orderChannel || (o.storeCity ? "WALK_IN" : "ONLINE");
                const chMeta = CHANNEL_BADGES[chKey] || CHANNEL_BADGES.ONLINE;
                const totalUnits = o.items.reduce((s, i) => s + i.quantity, 0);
                const checked = selectedIds.includes(o.id);
                const statusBadge =
                  STATUS_BADGE[o.orderStatus] || "bg-mythria-sand text-mythria-obsidian border-mythria-stone";

                return (
                  <tr key={o.id} className="hover:bg-mythria-ivory/60">
                    <td className="p-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedIds((prev) =>
                            checked ? prev.filter((id) => id !== o.id) : [...prev, o.id]
                          )
                        }
                      />
                    </td>
                    <td className="p-3">
                      <button
                        type="button"
                        onClick={() => openOrder(o)}
                        className="font-mono font-bold text-mythria-obsidian hover:text-mythria-gold hover:underline text-left"
                      >
                        {o.orderNumber}
                      </button>
                      <p className="font-mono text-[10px] text-mythria-muted">
                        INV-{o.orderNumber} · {new Date(o.createdAt).toLocaleDateString("en-IN")}
                      </p>
                    </td>
                    <td className="p-3">
                      <span
                        className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold ${chMeta.tone}`}
                      >
                        {chMeta.label}
                        {o.storeCity ? ` · ${o.storeCity}` : ""}
                      </span>
                    </td>
                    <td className="p-3">
                      <p className="font-semibold text-mythria-obsidian">{o.customerName}</p>
                      <p className="text-[11px] text-mythria-muted">{o.guestPhone || "Walk-in"}</p>
                    </td>
                    <td className="p-3">
                      <p className="font-medium truncate max-w-[160px]">
                        {o.items[0]?.productName || "Item"}
                        {o.items.length > 1 ? ` +${o.items.length - 1}` : ""}
                      </p>
                      <p className="text-[10px] text-mythria-muted">{totalUnits} unit(s)</p>
                    </td>
                    <td className="p-3">
                      <p className="font-semibold">{o.paymentMethod}</p>
                      <span
                        className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          o.paymentStatus === "PAID"
                            ? "bg-emerald-100 text-emerald-800"
                            : o.paymentStatus === "FAILED"
                            ? "bg-red-100 text-red-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {o.paymentStatus}
                      </span>
                    </td>
                    <td className="p-3">
                      <span
                        className={`inline-block rounded border px-2 py-0.5 text-[10px] font-bold ${statusBadge}`}
                      >
                        {o.orderStatus.replace(/_/g, " ")}
                      </span>
                      {(o.courierName || o.trackingNumber) && (
                        <p className="mt-1 font-mono text-[10px] text-mythria-muted">
                          {o.courierName || "Courier"} · {o.trackingNumber || "AWB Pending"}
                        </p>
                      )}
                    </td>
                    <td className="p-3 text-right">
                      <p className="font-bold">{formatINR(o.totalPaise)}</p>
                      <p className="text-[10px] text-mythria-muted">
                        Ship: {o.shippingPaise === 0 ? "FREE" : formatINR(o.shippingPaise)}
                      </p>
                    </td>
                    <td className="p-3 text-right whitespace-nowrap space-x-1">
                      <a
                        href={`/api/admin/orders/${o.id}/bill?doc=combined&format=pdf`}
                        className="inline-flex items-center gap-1 rounded border border-mythria-stone px-2 py-1 text-[11px] font-semibold hover:bg-mythria-sand"
                        title="Download Full Pack PDF (Label + Invoice)"
                      >
                        <Download className="h-3 w-3 text-mythria-gold" /> PDF
                      </a>
                      <button
                        type="button"
                        onClick={() => setBillModal({ order: o, tab: "invoice" })}
                        className="inline-flex items-center gap-1 rounded border border-mythria-stone px-2 py-1 text-[11px] font-semibold hover:bg-mythria-sand"
                        title="Preview & Print Bill / Shipping Label"
                      >
                        <Printer className="h-3 w-3" /> Bill
                      </button>
                      <button
                        type="button"
                        onClick={() => openOrder(o)}
                        className="rounded bg-mythria-obsidian px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-mythria-charcoal"
                      >
                        Manage
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Order Detail / Manage Drawer */}
      {selected && (
        <div className="no-print fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-black/50" onClick={() => setSelected(null)} />
          <div className="relative z-10 h-full w-full max-w-xl overflow-y-auto bg-white p-6 shadow-2xl space-y-5 text-xs">
            <div className="flex items-start justify-between border-b border-mythria-stone pb-3">
              <div>
                <p className="font-mono text-[10px] font-semibold text-mythria-gold">
                  INV-{selected.orderNumber}
                </p>
                <h2 className="font-editorial text-3xl font-medium">{selected.orderNumber}</h2>
                <p className="text-mythria-muted">
                  {selected.customerName}
                  {selected.guestPhone ? ` · ${selected.guestPhone}` : ""}
                  {selected.guestEmail ? ` · ${selected.guestEmail}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded p-1 hover:bg-mythria-sand"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {manageMsg && (
              <div
                className={`rounded-lg border px-3.5 py-2.5 font-medium ${
                  manageMsg.kind === "ok"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border-red-200 bg-red-50 text-red-900"
                }`}
              >
                {manageMsg.text}
              </div>
            )}

            {/* Quick Progress Bar */}
            {!["CANCELLED", "RETURNED"].includes(selected.orderStatus) && (
              <div className="grid grid-cols-4 gap-1.5 rounded-lg bg-mythria-ivory p-3">
                {["CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED"].map((st) => {
                  const steps = ["CONFIRMED", "PROCESSING", "SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED"];
                  const curIdx = steps.indexOf(selected.orderStatus);
                  const stIdx = steps.indexOf(st);
                  const reached = curIdx >= stIdx && stIdx !== -1;
                  return (
                    <div key={st} className="space-y-1">
                      <div
                        className={`h-1.5 rounded-full ${
                          reached ? "bg-mythria-obsidian" : "bg-mythria-stone"
                        }`}
                      />
                      <p
                        className={`text-[10px] font-bold ${
                          reached ? "text-mythria-obsidian" : "text-mythria-muted"
                        }`}
                      >
                        {st}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Address / Channel Card */}
            <div className="rounded-lg border border-mythria-stone/70 bg-mythria-ivory/60 p-4 space-y-1">
              {selected.orderChannel === "WALK_IN" || selected.shippingAddress?.isWalkIn ? (
                <>
                  <p className="font-bold uppercase text-mythria-muted">Order Fulfillment</p>
                  <p className="font-semibold">
                    In-Store Walk-In Counter ({selected.storeCity || selected.shippingAddress.city})
                  </p>
                  <p className="text-mythria-muted">No delivery shipping address required.</p>
                </>
              ) : (
                <>
                  <p className="font-bold uppercase text-mythria-muted">Delivery Address</p>
                  <p className="font-semibold">{selected.shippingAddress.fullName || selected.customerName}</p>
                  <p>
                    {selected.shippingAddress.line1 ? `${selected.shippingAddress.line1}, ` : ""}
                    {selected.shippingAddress.line2 ? `${selected.shippingAddress.line2}, ` : ""}
                    {selected.shippingAddress.city}, {selected.shippingAddress.state}
                    {selected.shippingAddress.pincode ? ` - ${selected.shippingAddress.pincode}` : ""}
                  </p>
                </>
              )}
            </div>

            {/* Items & Totals Breakdown */}
            <div className="rounded-lg border border-mythria-stone/70 p-4 space-y-2.5">
              <p className="font-bold uppercase text-mythria-muted">Ordered Items</p>
              {selected.items.map((i) => (
                <div
                  key={i.id}
                  className="flex items-start justify-between border-b border-mythria-stone/50 pb-2"
                >
                  <div>
                    <p className="font-semibold">{i.productName}</p>
                    <p className="text-[11px] text-mythria-muted">
                      SKU: {i.sku} · Size {i.size} · {i.colorName} × {i.quantity}
                    </p>
                  </div>
                  <span className="font-bold">{formatINR(i.lineTotalPaise)}</span>
                </div>
              ))}
              <div className="space-y-1 pt-1 text-[11px]">
                <div className="flex justify-between">
                  <span>Items Subtotal</span>
                  <span>{formatINR(selected.subtotalPaise)}</span>
                </div>
                {selected.discountPaise > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount {selected.couponCode ? `(${selected.couponCode})` : ""}</span>
                    <span>-{formatINR(selected.discountPaise)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Shipping</span>
                  <span>{selected.shippingPaise === 0 ? "FREE" : formatINR(selected.shippingPaise)}</span>
                </div>
                {selected.gstTotalPaise > 0 && (
                  <div className="flex justify-between text-mythria-muted">
                    <span>Included GST</span>
                    <span>{formatINR(selected.gstTotalPaise)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-mythria-stone pt-1.5 text-sm font-bold">
                  <span>Grand Total</span>
                  <span>{formatINR(selected.totalPaise)}</span>
                </div>
              </div>
            </div>

            {/* Update Status & Tracking Controls */}
            <div className="space-y-3 rounded-lg border border-mythria-stone bg-mythria-ivory/40 p-4">
              <p className="font-bold uppercase text-mythria-obsidian">
                Update Order Status, Payment &amp; Courier
              </p>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[10px] font-semibold uppercase text-mythria-muted">
                    Order Status
                  </label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value)}
                    className="w-full rounded border border-mythria-stone bg-white px-2.5 py-2"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s.replace(/_/g, " ")}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-semibold uppercase text-mythria-muted">
                    Payment Status
                  </label>
                  <select
                    value={newPaymentStatus}
                    onChange={(e) => setNewPaymentStatus(e.target.value)}
                    className="w-full rounded border border-mythria-stone bg-white px-2.5 py-2"
                  >
                    {PAYMENT_STATUSES.map((ps) => (
                      <option key={ps} value={ps}>
                        {ps}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <input
                  placeholder="Courier Name (e.g. BlueDart, DTDC)"
                  value={courier}
                  onChange={(e) => setCourier(e.target.value)}
                  className="rounded border border-mythria-stone bg-white px-3 py-2"
                />
                <input
                  placeholder="Tracking / AWB Number"
                  value={awb}
                  onChange={(e) => setAwb(e.target.value)}
                  className="rounded border border-mythria-stone bg-white px-3 py-2 font-mono"
                />
              </div>

              <input
                placeholder="Internal or timeline note (optional)..."
                value={manageNote}
                onChange={(e) => setManageNote(e.target.value)}
                className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
              />

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={savingManage}
                  onClick={() => handleUpdate(false, false)}
                  className="rounded bg-mythria-obsidian py-2.5 font-semibold uppercase text-white hover:bg-mythria-charcoal disabled:opacity-50"
                >
                  {savingManage ? "Saving..." : "Save Changes"}
                </button>
                <button
                  type="button"
                  disabled={savingManage}
                  onClick={() => handleUpdate(false, true)}
                  className="rounded border border-mythria-obsidian bg-white py-2.5 font-semibold uppercase text-mythria-obsidian hover:bg-mythria-sand disabled:opacity-50"
                >
                  Save &amp; Close
                </button>
              </div>

              <button
                type="button"
                disabled={savingManage}
                onClick={() => handleUpdate(true, false)}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded bg-mythria-gold py-2.5 font-semibold uppercase text-white disabled:opacity-50"
              >
                <Truck className="h-3.5 w-3.5" /> Save &amp; Shiprocket Dispatch
              </button>

              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setBillModal({ order: selected, tab: "invoice" })}
                  className="inline-flex items-center justify-center gap-1 rounded border border-mythria-stone bg-white py-2 font-semibold hover:bg-mythria-sand"
                >
                  <Printer className="h-3.5 w-3.5" /> Preview Bill
                </button>
                <button
                  type="button"
                  onClick={() => setBillModal({ order: selected, tab: "shipping" })}
                  className="inline-flex items-center justify-center gap-1 rounded border border-mythria-stone bg-white py-2 font-semibold hover:bg-mythria-sand"
                >
                  <Truck className="h-3.5 w-3.5" /> Ship Label
                </button>
                <a
                  href={`/api/admin/orders/${selected.id}/bill?doc=combined&format=pdf`}
                  className="inline-flex items-center justify-center gap-1 rounded border border-mythria-obsidian bg-white py-2 font-semibold hover:bg-mythria-sand"
                >
                  <Download className="h-3.5 w-3.5 text-mythria-gold" /> Full PDF
                </a>
              </div>
            </div>

            {/* Return Requests */}
            {selected.returnRequests.length > 0 && (
              <div className="space-y-3 border-t border-mythria-stone pt-4">
                <p className="font-bold uppercase text-mythria-terracotta">Return / Cancel Requests</p>
                {selected.returnRequests.map((rr) => (
                  <div key={rr.id} className="rounded border border-mythria-stone p-3 space-y-2">
                    <p className="font-bold">
                      {rr.type} · {rr.status}
                    </p>
                    <p>{rr.reason}</p>
                    {rr.status === "REQUESTED" && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleReturnDecision(rr.id, "APPROVED")}
                          className="rounded bg-mythria-sage px-3 py-1 font-semibold text-white"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReturnDecision(rr.id, "REJECTED")}
                          className="rounded bg-mythria-terracotta px-3 py-1 font-semibold text-white"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                    {rr.status === "APPROVED" && (
                      <button
                        type="button"
                        onClick={() => handleReturnDecision(rr.id, "COMPLETED")}
                        className="rounded bg-mythria-obsidian px-3 py-1 font-semibold text-white"
                      >
                        Mark Completed &amp; Refunded
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Timeline Log */}
            {selected.timelineEvents && selected.timelineEvents.length > 0 && (
              <div className="space-y-2 border-t border-mythria-stone pt-4">
                <p className="font-bold uppercase text-mythria-muted">Activity Timeline</p>
                <div className="space-y-2 border-l-2 border-mythria-stone pl-3">
                  {selected.timelineEvents.map((ev) => (
                    <div key={ev.id}>
                      <p className="font-semibold">{ev.title}</p>
                      {ev.description && <p className="text-mythria-muted">{ev.description}</p>}
                      <p className="text-[10px] text-mythria-muted">
                        {new Date(ev.createdAt).toLocaleString("en-IN")}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* WhatsApp / Manual Order Dispatch Modal */}
      {waOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/55" onClick={() => setWaOpen(false)} />
          <form
            onSubmit={handleCreateWaOrder}
            className="relative z-10 max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-mythria-stone pb-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                  WhatsApp / Manual Dispatch
                </p>
                <h2 className="font-editorial text-2xl font-medium">
                  Log WhatsApp Order &amp; Update Stock
                </h2>
              </div>
              <button type="button" onClick={() => setWaOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>

            {waError && (
              <div className="rounded border border-red-200 bg-red-50 p-3 font-medium text-red-800">
                {waError}
              </div>
            )}

            <div className="rounded-xl border border-mythria-stone bg-mythria-ivory/50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold uppercase tracking-wider">1. Add Ordered SKUs</p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setWaScannerOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded bg-amber-800 px-3 py-1.5 font-semibold text-white hover:bg-amber-900"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    Scan QR / Barcode
                  </button>
                  <input
                    type="search"
                    value={waSkuQuery}
                    onChange={(e) => setWaSkuQuery(e.target.value)}
                    placeholder="Search SKU or product..."
                    className="w-56 rounded border border-mythria-stone bg-white px-3 py-1.5"
                  />
                </div>
              </div>

              <div className="grid gap-2 sm:grid-cols-3">
                {waMatchingVariants.map((v) => (
                  <button
                    key={v.variantId}
                    type="button"
                    onClick={() => addWaVariant(v)}
                    className="rounded border border-mythria-stone bg-white p-2 text-left hover:border-mythria-obsidian"
                  >
                    <p className="font-semibold line-clamp-1">{v.productName}</p>
                    <p className="font-mono text-[10px] text-mythria-muted">
                      {v.sku} · {v.size} · {v.colorName}
                    </p>
                    <div className="mt-1 flex justify-between text-[11px]">
                      <span className="font-bold">{formatINR(v.sellingPricePaise)}</span>
                      <span className="font-semibold text-mythria-sage">+ Add ({v.stock})</span>
                    </div>
                  </button>
                ))}
              </div>

              {waItems.length > 0 && (
                <div className="space-y-1.5 border-t border-mythria-stone pt-2">
                  {waItems.map((it) => (
                    <div
                      key={it.variantId}
                      className="flex items-center justify-between rounded border border-mythria-stone bg-white px-3 py-2"
                    >
                      <span>
                        <strong>{it.productName}</strong> ({it.size}, {it.colorName} · {it.sku})
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setWaItems((prev) =>
                              prev.map((x) =>
                                x.variantId === it.variantId && x.quantity > 1
                                  ? { ...x, quantity: x.quantity - 1 }
                                  : x
                              )
                            )
                          }
                          className="h-6 w-6 rounded border font-bold"
                        >
                          -
                        </button>
                        <span className="w-5 text-center font-bold">{it.quantity}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setWaItems((prev) =>
                              prev.map((x) =>
                                x.variantId === it.variantId && x.quantity < x.stock
                                  ? { ...x, quantity: x.quantity + 1 }
                                  : x
                              )
                            )
                          }
                          className="h-6 w-6 rounded border font-bold"
                        >
                          +
                        </button>
                        <span className="w-16 text-right font-bold">
                          {formatINR(it.sellingPricePaise * it.quantity)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setWaItems((prev) => prev.filter((x) => x.variantId !== it.variantId))
                          }
                          className="text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <input
                required
                placeholder="WhatsApp Customer Name *"
                value={waName}
                onChange={(e) => setWaName(e.target.value)}
                className="rounded border border-mythria-stone px-3 py-2"
              />
              <input
                placeholder="WhatsApp Mobile Number"
                value={waPhone}
                onChange={(e) => setWaPhone(e.target.value)}
                className="rounded border border-mythria-stone px-3 py-2"
              />
              <input
                placeholder="Delivery Address (Optional)"
                value={waAddress}
                onChange={(e) => setWaAddress(e.target.value)}
                className="sm:col-span-2 rounded border border-mythria-stone px-3 py-2"
              />
              <input
                placeholder="City"
                value={waCity}
                onChange={(e) => setWaCity(e.target.value)}
                className="rounded border border-mythria-stone px-3 py-2"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  placeholder="State"
                  value={waState}
                  onChange={(e) => setWaState(e.target.value)}
                  className="rounded border border-mythria-stone px-3 py-2"
                />
                <input
                  placeholder="PIN Code"
                  value={waPincode}
                  onChange={(e) => setWaPincode(e.target.value)}
                  className="rounded border border-mythria-stone px-3 py-2"
                />
              </div>
              <input
                placeholder="Manual Courier Partner (e.g. DTDC, BlueDart)"
                value={waCourier}
                onChange={(e) => setWaCourier(e.target.value)}
                className="rounded border border-mythria-stone px-3 py-2"
              />
              <input
                placeholder="Tracking / AWB Number"
                value={waAwb}
                onChange={(e) => setWaAwb(e.target.value)}
                className="rounded border border-mythria-stone px-3 py-2"
              />
              <select
                value={waOrderStatus}
                onChange={(e) =>
                  setWaOrderStatus(e.target.value as "CONFIRMED" | "SHIPPED" | "DELIVERED")
                }
                className="rounded border border-mythria-stone bg-white px-3 py-2"
              >
                <option value="CONFIRMED">Confirmed (To Pack)</option>
                <option value="SHIPPED">Shipped (Dispatched Manually)</option>
                <option value="DELIVERED">Delivered</option>
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={waPaymentMethod}
                  onChange={(e) =>
                    setWaPaymentMethod(e.target.value as "UPI" | "COD" | "RAZORPAY" | "CASH")
                  }
                  className="rounded border border-mythria-stone bg-white px-2.5 py-2"
                >
                  <option value="UPI">UPI</option>
                  <option value="RAZORPAY">Online Link</option>
                  <option value="COD">COD</option>
                  <option value="CASH">Cash</option>
                </select>
                <select
                  value={waPaymentStatus}
                  onChange={(e) => setWaPaymentStatus(e.target.value as "PAID" | "PENDING")}
                  className="rounded border border-mythria-stone bg-white px-2.5 py-2"
                >
                  <option value="PAID">PAID</option>
                  <option value="PENDING">PENDING</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={0}
                  placeholder="Discount (Rs)"
                  value={waDiscountRupees}
                  onChange={(e) => setWaDiscountRupees(e.target.value)}
                  className="rounded border border-mythria-stone px-3 py-2"
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Shipping (Rs)"
                  value={waShippingRupees}
                  onChange={(e) => setWaShippingRupees(e.target.value)}
                  className="rounded border border-mythria-stone px-3 py-2"
                />
              </div>
              <input
                placeholder="WhatsApp Reference / Note"
                value={waNotes}
                onChange={(e) => setWaNotes(e.target.value)}
                className="rounded border border-mythria-stone px-3 py-2"
              />
            </div>

            <div className="flex items-center justify-between border-t border-mythria-stone pt-3">
              <div className="text-sm font-bold">Order Total: {formatINR(waTotalPaise)}</div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setWaOpen(false)}
                  className="rounded border border-mythria-stone px-4 py-2 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={waSaving}
                  className="rounded bg-emerald-800 px-5 py-2 font-semibold uppercase tracking-wider text-white hover:bg-emerald-900 disabled:opacity-50"
                >
                  {waSaving ? "Dispatching & Syncing Stock..." : "Create WhatsApp Order & Sync Stock"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      <BarcodeQrScannerModal
        open={waScannerOpen}
        onClose={() => setWaScannerOpen(false)}
        title="Scan QR / Barcode for WhatsApp Order"
        mode="select"
        onSelectVariant={(v) => {
          addWaVariant({
            variantId: v.id,
            productId: v.product.id,
            productName: v.product.name,
            sku: v.sku,
            size: v.size,
            colorName: v.colorName,
            stock: v.availableStock,
            sellingPricePaise: v.unitPricePaise,
          });
          setWaScannerOpen(false);
        }}
      />

      {billModal && (
        <BillPreviewModal
          order={billModal.order}
          seller={seller}
          initialTab={billModal.tab}
          onClose={() => setBillModal(null)}
          onOrderUpdated={async (updated) => {
            setBillModal((prev) => (prev ? { ...prev, order: updated as AdminOrderRow } : null));
            await loadOrders();
          }}
        />
      )}
    </div>
  );
}
