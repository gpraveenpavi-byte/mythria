"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileText,
  Package,
  Plus,
  Printer,
  QrCode,
  Receipt,
  ScanBarcode,
  Search,
  Store,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { formatINR } from "@/lib/currency";
import { BarcodeQrScannerModal } from "@/components/admin/BarcodeQrScannerModal";
import { StoreCitySelector, StoreLocationItem } from "@/components/admin/StoreCitySelector";
import {
  BillOrderData,
  BillPreviewModal,
  BillSellerInfo,
} from "@/components/admin/BillPreviewModal";

interface VariantOption {
  variantId: string;
  productId: string;
  productName: string;
  sku: string;
  size: string;
  colorName: string;
  stock: number;
  sellingPricePaise: number;
}

interface CatalogProduct {
  id: string;
  name: string;
  skuPrefix: string;
  sellingPricePaise: number;
  variants: Array<{
    id: string;
    sku: string;
    size: string;
    colorName: string;
    stock: number;
    reservedStock?: number;
    priceOverridePaise?: number | null;
    isActive: boolean;
  }>;
}

const INDIAN_STATES = [
  "Tamil Nadu",
  "Karnataka",
  "Kerala",
  "Maharashtra",
  "Delhi",
  "Telangana",
  "Andhra Pradesh",
  "Gujarat",
  "West Bengal",
  "Rajasthan",
  "Uttar Pradesh",
  "Punjab",
  "Haryana",
  "Madhya Pradesh",
  "Odisha",
  "Bihar",
  "Assam",
  "Goa",
];

export default function AdminBillingPage() {
  const [orders, setOrders] = useState<BillOrderData[]>([]);
  const [variants, setVariants] = useState<VariantOption[]>([]);
  const [seller, setSeller] = useState<BillSellerInfo>({
    storeName: "MYTHRIA",
    sellerGstin: "33AABCM1234F1Z5",
    sellerAddress: "14 Cathedral Road, Gopalapuram, Chennai, Tamil Nadu 600086",
    supportPhone: "+91 98400 00000",
    supportEmail: "concierge@mythria.in",
  });
  const [sellerState, setSellerState] = useState("Tamil Nadu");
  const [loading, setLoading] = useState(true);

  // Register & POS Tabs
  const [billingTab, setBillingTab] = useState<"pos" | "register">("pos");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [stores, setStores] = useState<StoreLocationItem[]>([]);
  const [selectedPosStoreId, setSelectedPosStoreId] = useState("");

  // Offline Store POS Counter State
  const [posItems, setPosItems] = useState<Array<VariantOption & { quantity: number }>>([]);
  const [posScanInput, setPosScanInput] = useState("");
  const [posScannerOpen, setPosScannerOpen] = useState(false);
  const [posCustomerName, setPosCustomerName] = useState("Walk-in Customer");
  const [posPhone, setPosPhone] = useState("");
  const [posDiscountRupees, setPosDiscountRupees] = useState("0");
  const [posPaymentMethod, setPosPaymentMethod] = useState<"UPI" | "CASH" | "CARD" | "RAZORPAY">("UPI");
  const [posNotes, setPosNotes] = useState("");
  const [posConfirmOpen, setPosConfirmOpen] = useState(false);
  const [posCreating, setPosCreating] = useState(false);
  const [posError, setPosError] = useState<string | null>(null);

  // Active Bill Preview Modal
  const [previewOrder, setPreviewOrder] = useState<{
    order: BillOrderData;
    tab: "invoice" | "shipping";
  } | null>(null);

  // Create Direct Bill Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [itemQuery, setItemQuery] = useState("");
  const [billItems, setBillItems] = useState<Array<VariantOption & { quantity: number }>>([]);
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [addressLine1, setAddressLine1] = useState("");
  const [city, setCity] = useState("Chennai");
  const [stateName, setStateName] = useState("Tamil Nadu");
  const [pincode, setPincode] = useState("600001");
  const [discountRupees, setDiscountRupees] = useState("0");
  const [shippingRupees, setShippingRupees] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState<"RAZORPAY" | "COD">("RAZORPAY");
  const [paymentStatus, setPaymentStatus] = useState<"PAID" | "PENDING">("PAID");
  const [orderStatus, setOrderStatus] = useState<"CONFIRMED" | "PROCESSING" | "SHIPPED" | "DELIVERED">("CONFIRMED");
  const [notes, setNotes] = useState("Direct Counter / WhatsApp Bill");
  const [dispatchWithShiprocket, setDispatchWithShiprocket] = useState(false);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [oRes, pRes, sRes, stRes] = await Promise.all([
        fetch(`/api/admin/orders?q=${encodeURIComponent(search.replace(/^INV-/i, ""))}&status=${encodeURIComponent(statusFilter)}`, {
          cache: "no-store",
        }),
        fetch("/api/admin/products", { cache: "no-store" }),
        fetch("/api/admin/settings", { cache: "no-store" }),
        fetch("/api/admin/stores", { cache: "no-store" }),
      ]);

      if (oRes.ok) {
        const od = await oRes.json();
        setOrders(od.orders || []);
      }

      if (stRes.ok) {
        const std = await stRes.json();
        const storeList: StoreLocationItem[] = std.stores || [];
        setStores(storeList);
        if (storeList.length > 0) {
          setSelectedPosStoreId((prev) => prev || storeList[0].id);
        }
      }

      if (pRes.ok) {
        const pd = await pRes.json();
        const flat: VariantOption[] = [];
        for (const p of (pd.products || []) as CatalogProduct[]) {
          for (const v of p.variants) {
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
            sellerAddress: st.sellerAddress || seller.sellerAddress,
            supportPhone: st.supportPhone || "+91 98400 00000",
            supportEmail: st.supportEmail || "concierge@mythria.in",
            gstEnabled,
          });
          if (st.sellerState) setSellerState(st.sellerState);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, seller.sellerAddress]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const matchingVariants = useMemo(() => {
    const q = itemQuery.trim().toLowerCase();
    return variants
      .filter((v) => v.stock > 0)
      .filter(
        (v) =>
          !q ||
          v.productName.toLowerCase().includes(q) ||
          v.sku.toLowerCase().includes(q) ||
          v.colorName.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [variants, itemQuery]);

  const addVariantToBill = (v: VariantOption) => {
    setBillItems((prev) => {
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

  const addVariantToPos = (v: VariantOption) => {
    setPosError(null);
    if (v.stock <= 0) {
      setPosError(`${v.productName} (${v.sku}) is out of stock.`);
      return;
    }
    setPosItems((prev) => {
      const idx = prev.findIndex((x) => x.variantId === v.variantId);
      if (idx >= 0) {
        const next = [...prev];
        if (next[idx].quantity >= v.stock) {
          setPosError(`Only ${v.stock} unit(s) available for ${v.sku}.`);
          return prev;
        }
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [...prev, { ...v, quantity: 1 }];
    });
  };

  const handlePosBarcodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = posScanInput.trim();
    if (!raw) return;
    setPosError(null);

    const cleaned = raw.replace(/^MYTHRIA:/i, "").toUpperCase();
    const localMatch = variants.find((v) => v.sku.toUpperCase() === cleaned);
    if (localMatch) {
      addVariantToPos(localMatch);
      setPosScanInput("");
      return;
    }

    try {
      const res = await fetch(`/api/admin/inventory/lookup?code=${encodeURIComponent(raw)}`);
      const data = await res.json();
      if (!res.ok || data.matchType === "NONE" || !data.variant) {
        setPosError(`No product found for code "${raw}".`);
        return;
      }
      const v = data.variant;
      addVariantToPos({
        variantId: v.id,
        productId: v.product.id,
        productName: v.product.name,
        sku: v.sku,
        size: v.size,
        colorName: v.colorName,
        stock: v.availableStock,
        sellingPricePaise: v.unitPricePaise,
      });
      setPosScanInput("");
    } catch {
      setPosError("Could not look up scanned code.");
    }
  };

  const posQuickMatches = useMemo(() => {
    const q = posScanInput.trim().toLowerCase();
    return variants
      .filter((v) => v.stock > 0)
      .filter(
        (v) =>
          !q ||
          v.sku.toLowerCase().includes(q) ||
          v.productName.toLowerCase().includes(q) ||
          v.colorName.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [variants, posScanInput]);

  const posSubtotalPaise = posItems.reduce(
    (s, it) => s + it.sellingPricePaise * it.quantity,
    0
  );
  const posDiscountPaise = Math.min(
    posSubtotalPaise,
    Math.max(0, Math.round((Number(posDiscountRupees) || 0) * 100))
  );
  const posGrandTotalPaise = Math.max(0, posSubtotalPaise - posDiscountPaise);

  const handlePosSubmitPrompt = (e: React.FormEvent) => {
    e.preventDefault();
    setPosError(null);
    if (posItems.length === 0) {
      setPosError("Scan or add at least one product SKU to bill.");
      return;
    }
    setPosConfirmOpen(true);
  };

  const handleConfirmPosBill = async () => {
    setPosError(null);
    if (posItems.length === 0) {
      setPosConfirmOpen(false);
      setPosError("Scan or add at least one product SKU to bill.");
      return;
    }
    const activeStore = stores.find((s) => s.id === selectedPosStoreId);
    setPosCreating(true);
    try {
      const res = await fetch("/api/admin/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          billChannel: "OFFLINE_POS",
          storeLocationId: activeStore?.id || undefined,
          storeCity: activeStore?.city || undefined,
          customerName: posCustomerName.trim() || "Walk-in Customer",
          phone: posPhone.trim(),
          items: posItems.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
          discountRupees: Number(posDiscountRupees) || 0,
          shippingRupees: 0,
          paymentMethod: posPaymentMethod,
          paymentStatus: "PAID",
          orderStatus: "DELIVERED",
          notes:
            posNotes.trim() ||
            `Offline Store POS (${activeStore?.city || "Counter"} - ${posPaymentMethod})`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPosError(data.error || "Could not complete offline store bill.");
        setPosConfirmOpen(false);
        return;
      }

      setPosConfirmOpen(false);
      setPosItems([]);
      setPosScanInput("");
      setPosCustomerName("Walk-in Customer");
      setPosPhone("");
      setPosDiscountRupees("0");
      setPosNotes("");
      setFeedback(
        `Offline Store Bill ${data.invoiceNumber} created (${activeStore?.city || "Store"}) — online & warehouse stock synced automatically.`
      );
      await loadAll();
      if (data.order) {
        setPreviewOrder({ order: data.order, tab: "invoice" });
      }
    } finally {
      setPosCreating(false);
    }
  };

  const filteredOrders = useMemo(() => {
    if (!cityFilter) return orders;
    return orders.filter(
      (o) =>
        (o.storeCity || "").toLowerCase() === cityFilter.toLowerCase() ||
        o.shippingAddress?.city?.toLowerCase() === cityFilter.toLowerCase()
    );
  }, [orders, cityFilter]);

  const subtotalPaise = billItems.reduce(
    (s, it) => s + it.sellingPricePaise * it.quantity,
    0
  );
  const discountPaise = Math.min(
    subtotalPaise,
    Math.max(0, Math.round((Number(discountRupees) || 0) * 100))
  );
  const shippingPaise = Math.max(0, Math.round((Number(shippingRupees) || 0) * 100));
  const grandTotalPaise = Math.max(0, subtotalPaise - discountPaise + shippingPaise);
  const isIntraState =
    sellerState.trim().toLowerCase() === stateName.trim().toLowerCase();

  const stats = useMemo(() => {
    const nonCancelled = orders.filter((o) => o.orderStatus !== "CANCELLED");
    const totalBilledPaise = nonCancelled.reduce((s, o) => s + o.totalPaise, 0);
    const paidCount = nonCancelled.filter((o) => o.paymentStatus === "PAID").length;
    const readyToShip = orders.filter(
      (o) => o.orderStatus === "CONFIRMED" || o.orderStatus === "PROCESSING"
    ).length;
    return {
      totalBills: orders.length,
      totalBilledPaise,
      paidCount,
      readyToShip,
    };
  }, [orders]);

  const openDirectBillModal = () => {
    setFormError(null);
    setBillItems([]);
    setCustomerName("");
    setPhone("");
    setEmail("");
    setAddressLine1("");
    setCity("Chennai");
    setStateName(sellerState);
    setPincode("600001");
    setDiscountRupees("0");
    setShippingRupees("0");
    setPaymentMethod("RAZORPAY");
    setPaymentStatus("PAID");
    setOrderStatus("CONFIRMED");
    setDispatchWithShiprocket(false);
    setNotes("Direct Counter / WhatsApp Bill");
    setCreateOpen(true);
  };

  const handleCreateDirectBill = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (billItems.length === 0) {
      setFormError("Please add at least one product SKU to the bill.");
      return;
    }

    setCreating(true);
    try {
      const res = await fetch("/api/admin/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          phone,
          email,
          addressLine1,
          city,
          state: stateName,
          pincode,
          items: billItems.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
          discountRupees: Number(discountRupees) || 0,
          shippingRupees: Number(shippingRupees) || 0,
          paymentMethod,
          paymentStatus,
          orderStatus,
          dispatchWithShiprocket,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Could not create bill.");
        return;
      }

      setCreateOpen(false);
      setFeedback(
        `Generated GST Bill ${data.invoiceNumber}${
          data.order?.trackingNumber
            ? ` and dispatched (${data.order.courierName} · AWB: ${data.order.trackingNumber})`
            : ""
        }.`
      );
      await loadAll();
      if (data.order) {
        setPreviewOrder({
          order: data.order,
          tab: dispatchWithShiprocket ? "shipping" : "invoice",
        });
      }
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="no-print flex flex-col justify-between gap-4 border-b border-mythria-stone pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-mythria-gold">
            GST INVOICING &amp; DISPATCH SLIPS
          </p>
          <h1 className="mt-1 font-editorial text-4xl font-medium">Billing &amp; Shipping Bills</h1>
          <p className="mt-1 text-xs text-mythria-muted">
            Create direct GST bills for walk-in/WhatsApp orders, print/download tax invoices, and attach shipping labels directly when dispatching.
          </p>
        </div>
        <button
          type="button"
          onClick={openDirectBillModal}
          className="inline-flex items-center gap-2 rounded bg-mythria-obsidian px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-mythria-charcoal"
        >
          <Plus className="h-4 w-4" /> Create Direct Bill
        </button>
      </div>

      {/* KPI Cards */}
      <div className="no-print grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-mythria-stone bg-white p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-mythria-muted">
            <span>Total Invoices</span>
            <Receipt className="h-4 w-4 text-mythria-gold" />
          </div>
          <p className="mt-1 font-editorial text-2xl font-medium">{stats.totalBills}</p>
        </div>
        <div className="rounded-lg border border-mythria-stone bg-white p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-mythria-muted">
            <span>Billed Value</span>
            <FileText className="h-4 w-4 text-mythria-gold" />
          </div>
          <p className="mt-1 font-editorial text-2xl font-medium">
            {formatINR(stats.totalBilledPaise)}
          </p>
        </div>
        <div className="rounded-lg border border-mythria-stone bg-white p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-mythria-muted">
            <span>Settled (Paid)</span>
            <CheckCircle2 className="h-4 w-4 text-mythria-sage" />
          </div>
          <p className="mt-1 font-editorial text-2xl font-medium">{stats.paidCount}</p>
        </div>
        <div className="rounded-lg border border-mythria-stone bg-white p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-mythria-muted">
            <span>Ready to Ship</span>
            <Truck className="h-4 w-4 text-mythria-gold" />
          </div>
          <p className="mt-1 font-editorial text-2xl font-medium">{stats.readyToShip}</p>
        </div>
      </div>

      {feedback && (
        <div className="no-print flex items-center justify-between rounded-lg border border-mythria-sage/40 bg-mythria-sage/10 px-4 py-3 text-xs font-medium text-mythria-sage">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Tab Switcher: Offline Store POS Counter vs Invoices Register */}
      <div className="no-print flex flex-wrap items-center gap-2 border-b border-mythria-stone pb-3">
        <button
          type="button"
          onClick={() => setBillingTab("pos")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
            billingTab === "pos"
              ? "bg-mythria-obsidian text-white"
              : "bg-white border border-mythria-stone text-mythria-muted hover:text-mythria-obsidian"
          }`}
        >
          <Store className="h-4 w-4" />
          Offline Store POS Counter (QR Scan)
        </button>
        <button
          type="button"
          onClick={() => setBillingTab("register")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
            billingTab === "register"
              ? "bg-mythria-obsidian text-white"
              : "bg-white border border-mythria-stone text-mythria-muted hover:text-mythria-obsidian"
          }`}
        >
          <Receipt className="h-4 w-4" />
          All Invoices &amp; Dispatch Bills ({filteredOrders.length})
        </button>
      </div>

      {billingTab === "pos" ? (
        <div className="no-print grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left 7: Store City, QR/Barcode Scanner & Bill Cart */}
          <div className="space-y-4 rounded-xl border border-mythria-stone bg-white p-5 lg:col-span-7">
            <StoreCitySelector
              stores={stores}
              selectedStoreId={selectedPosStoreId}
              onChangeStoreId={setSelectedPosStoreId}
              onStoreAdded={(store) =>
                setStores((prev) =>
                  prev.some((s) => s.id === store.id) ? prev : [...prev, store]
                )
              }
              onStoreUpdated={(store) =>
                setStores((prev) => prev.map((s) => (s.id === store.id ? store : s)))
              }
              label="Offline Store City / Branch"
            />

            <div className="border-t border-mythria-stone/70 pt-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-mythria-obsidian">
                  Scan QR / Barcode or Add SKU
                </p>
                <button
                  type="button"
                  onClick={() => setPosScannerOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-900"
                >
                  <QrCode className="h-4 w-4" />
                  Open Camera QR Scanner
                </button>
              </div>

              <form onSubmit={handlePosBarcodeSubmit} className="flex gap-2">
                <div className="relative flex-1">
                  <ScanBarcode className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mythria-muted" />
                  <input
                    type="text"
                    value={posScanInput}
                    onChange={(e) => setPosScanInput(e.target.value)}
                    placeholder="Scan garment barcode / QR with handheld gun or search SKU/product..."
                    className="w-full rounded-lg border border-mythria-stone py-2.5 pl-9 pr-3 text-xs focus:border-mythria-obsidian focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-lg bg-mythria-obsidian px-4 py-2 text-xs font-semibold text-white hover:bg-mythria-charcoal"
                >
                  Add SKU
                </button>
              </form>

              {posError && (
                <div className="rounded-lg border border-mythria-terracotta/40 bg-mythria-terracotta/10 px-3 py-2 text-xs font-medium text-mythria-terracotta">
                  {posError}
                </div>
              )}

              {/* Quick tap product grid */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {posQuickMatches.map((v) => (
                  <button
                    key={v.variantId}
                    type="button"
                    onClick={() => addVariantToPos(v)}
                    className="flex flex-col justify-between rounded-lg border border-mythria-stone bg-mythria-ivory/40 p-2.5 text-left hover:border-mythria-obsidian hover:bg-mythria-sand/40"
                  >
                    <div>
                      <p className="text-xs font-semibold line-clamp-1">{v.productName}</p>
                      <p className="font-mono text-[10px] text-mythria-muted">
                        {v.sku} · {v.size} · {v.colorName}
                      </p>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-xs">
                      <span className="font-bold">{formatINR(v.sellingPricePaise)}</span>
                      <span className="text-[10px] font-semibold text-mythria-sage">
                        + Add ({v.stock} left)
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Active POS Cart Items */}
            <div className="border-t border-mythria-stone/70 pt-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-mythria-obsidian">
                  Store Bill Items ({posItems.reduce((s, i) => s + i.quantity, 0)} units)
                </p>
                {posItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setPosItems([])}
                    className="text-[11px] font-medium text-mythria-terracotta hover:underline"
                  >
                    Clear Cart
                  </button>
                )}
              </div>

              {posItems.length === 0 ? (
                <div className="rounded-lg border border-dashed border-mythria-stone p-6 text-center text-xs text-mythria-muted">
                  Scan a garment QR/barcode or click a product above to start a store bill.
                </div>
              ) : (
                <div className="space-y-2">
                  {posItems.map((it) => (
                    <div
                      key={it.variantId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-mythria-stone bg-mythria-ivory/30 px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-mythria-obsidian">{it.productName}</p>
                        <p className="font-mono text-[11px] text-mythria-muted">
                          {it.sku} · {it.size} · {it.colorName} ({formatINR(it.sellingPricePaise)}/unit)
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            setPosItems((prev) =>
                              prev.map((x) =>
                                x.variantId === it.variantId && x.quantity > 1
                                  ? { ...x, quantity: x.quantity - 1 }
                                  : x
                              )
                            )
                          }
                          className="h-6 w-6 rounded border border-mythria-stone bg-white font-bold"
                        >
                          -
                        </button>
                        <span className="w-6 text-center font-mono font-bold">{it.quantity}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setPosItems((prev) =>
                              prev.map((x) =>
                                x.variantId === it.variantId && x.quantity < x.stock
                                  ? { ...x, quantity: x.quantity + 1 }
                                  : x
                              )
                            )
                          }
                          className="h-6 w-6 rounded border border-mythria-stone bg-white font-bold"
                        >
                          +
                        </button>
                        <span className="w-20 text-right font-bold">
                          {formatINR(it.sellingPricePaise * it.quantity)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setPosItems((prev) =>
                              prev.filter((x) => x.variantId !== it.variantId)
                            )
                          }
                          className="text-mythria-terracotta hover:opacity-75"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right 5: Walk-in Customer, Payment & Generate Receipt */}
          <form
            onSubmit={handlePosSubmitPrompt}
            className="space-y-4 rounded-xl border border-mythria-stone bg-white p-5 lg:col-span-5 h-fit"
          >
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-mythria-obsidian">
                Counter Checkout &amp; Receipt
              </p>
              <p className="mt-0.5 text-[11px] text-mythria-muted">
                Stock deducts live across your website immediately when bill is generated.
              </p>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold">Customer Name (Optional)</label>
                <input
                  value={posCustomerName}
                  onChange={(e) => setPosCustomerName(e.target.value)}
                  placeholder="Walk-in Customer"
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Customer Mobile (Optional for SMS/WhatsApp Bill)</label>
                <input
                  value={posPhone}
                  onChange={(e) => setPosPhone(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>

              <div>
                <label className="mb-1.5 block font-semibold">Payment Mode</label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(["UPI", "CASH", "CARD", "RAZORPAY"] as const).map((pm) => (
                    <button
                      key={pm}
                      type="button"
                      onClick={() => setPosPaymentMethod(pm)}
                      className={`rounded border py-2 text-[11px] font-bold ${
                        posPaymentMethod === pm
                          ? "border-mythria-obsidian bg-mythria-obsidian text-white"
                          : "border-mythria-stone bg-white text-mythria-muted hover:text-mythria-obsidian"
                      }`}
                    >
                      {pm}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold">Store Discount (Rs)</label>
                  <input
                    type="number"
                    min={0}
                    value={posDiscountRupees}
                    onChange={(e) => setPosDiscountRupees(e.target.value)}
                    className="w-full rounded border border-mythria-stone px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Bill Note (Optional)</label>
                  <input
                    value={posNotes}
                    onChange={(e) => setPosNotes(e.target.value)}
                    placeholder="Counter / Tailoring note"
                    className="w-full rounded border border-mythria-stone px-3 py-2"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2 rounded-lg border border-mythria-stone bg-mythria-ivory/60 p-4 text-xs">
              <div className="flex justify-between">
                <span className="text-mythria-muted">Subtotal</span>
                <span className="font-semibold">{formatINR(posSubtotalPaise)}</span>
              </div>
              {posDiscountPaise > 0 && (
                <div className="flex justify-between text-mythria-sage">
                  <span>Store Discount</span>
                  <span>-{formatINR(posDiscountPaise)}</span>
                </div>
              )}
              <div className="flex justify-between text-[11px] text-mythria-muted">
                <span>Tax Mode</span>
                <span>{seller.gstEnabled ? "GST Inclusive" : "Retail Invoice (Non-GST)"}</span>
              </div>
              <div className="flex justify-between border-t border-mythria-stone pt-2 text-base font-bold text-mythria-obsidian">
                <span>Total Payable</span>
                <span>{formatINR(posGrandTotalPaise)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={posCreating || posItems.length === 0}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-mythria-obsidian py-3 text-xs font-semibold uppercase tracking-widest text-white hover:bg-mythria-charcoal disabled:opacity-50"
            >
              <Printer className="h-4 w-4" />
              {posCreating ? "Creating Bill & Syncing Stock..." : "Complete Store Bill & Print"}
            </button>
          </form>
        </div>
      ) : (
        <>
          {/* Search & Status Filter */}
          <div className="no-print flex flex-wrap items-center gap-3 rounded-lg border border-mythria-stone bg-white p-4 text-xs">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-mythria-muted" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Invoice (INV-MYT...), Order #, Customer, or Phone..."
                className="w-full rounded border border-mythria-stone py-2 pl-9 pr-3"
              />
            </div>
            <select
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              className="rounded border border-mythria-stone bg-white px-3 py-2"
            >
              <option value="">All Store Cities</option>
              {Array.from(new Set(stores.map((s) => s.city))).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded border border-mythria-stone bg-white px-3 py-2"
            >
              <option value="">All Order / Bill Statuses</option>
              <option value="CONFIRMED">Confirmed (Ready to Pack)</option>
              <option value="PROCESSING">Processing</option>
              <option value="SHIPPED">Shipped</option>
              <option value="DELIVERED">Delivered</option>
              <option value="PENDING">Payment Pending</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>

          {/* Bills Table */}
          <div className="no-print overflow-x-auto rounded-lg border border-mythria-stone bg-white">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-mythria-stone bg-mythria-sand/60 text-mythria-muted">
                  <th className="p-3.5">Invoice / Order #</th>
                  <th className="p-3.5">Customer &amp; City</th>
                  <th className="p-3.5">GST Breakdown</th>
                  <th className="p-3.5">Amount &amp; Payment</th>
                  <th className="p-3.5">Fulfillment</th>
                  <th className="p-3.5 text-right">Bill &amp; Ship Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-mythria-stone/50">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-mythria-muted">
                      Loading bills &amp; invoices...
                    </td>
                  </tr>
                ) : filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-mythria-muted">
                      No bills match your search yet. Use <strong>Offline Store POS Counter</strong> or <strong>Create Direct Bill</strong>.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((o) => {
                    const invNo = `INV-${o.orderNumber}`;
                    return (
                      <tr key={o.id} className="hover:bg-mythria-ivory/60">
                        <td className="p-3.5">
                          <p className="font-mono font-bold text-mythria-obsidian">{invNo}</p>
                          <p className="text-[11px] text-mythria-muted">
                            Order: {o.orderNumber} · {new Date(o.createdAt).toLocaleDateString("en-IN")}
                          </p>
                        </td>
                        <td className="p-3.5">
                          <p className="font-semibold">{o.customerName}</p>
                          <p className="text-[11px] text-mythria-muted">
                            {o.guestPhone ? `${o.guestPhone} · ` : ""}
                            {o.storeCity ? `Store: ${o.storeCity}` : `${o.shippingAddress.city}, ${o.shippingAddress.state}`}
                          </p>
                        </td>
                        <td className="p-3.5 text-[11px]">
                          {o.gstTotalPaise === 0 ? (
                            <span className="rounded bg-mythria-ivory px-2 py-0.5 text-[10px] font-semibold text-mythria-muted">
                              Retail (Non-GST)
                            </span>
                          ) : o.cgstPaise > 0 ? (
                            <>
                              <p>CGST: {formatINR(o.cgstPaise)}</p>
                              <p>SGST: {formatINR(o.sgstPaise)}</p>
                            </>
                          ) : (
                            <p>IGST: {formatINR(o.igstPaise)}</p>
                          )}
                        </td>
                        <td className="p-3.5">
                          <p className="font-bold text-sm">{formatINR(o.totalPaise)}</p>
                          <span
                            className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              o.paymentStatus === "PAID"
                                ? "bg-mythria-sage/15 text-mythria-sage"
                                : "bg-mythria-gold/15 text-mythria-gold"
                            }`}
                          >
                            {o.paymentMethod} · {o.paymentStatus}
                          </span>
                        </td>
                        <td className="p-3.5">
                          <span className="inline-block rounded bg-mythria-sand px-2 py-0.5 text-[10px] font-bold">
                            {o.orderStatus.replace(/_/g, " ")}
                          </span>
                          {o.trackingNumber ? (
                            <p className="mt-1 font-mono text-[11px] text-mythria-sage font-semibold">
                              {o.courierName}: {o.trackingNumber}
                            </p>
                          ) : o.storeCity ? (
                            <p className="mt-1 text-[10px] text-amber-800 font-medium">
                              In-Store Counter ({o.storeCity})
                            </p>
                          ) : (
                            <p className="mt-1 text-[10px] text-mythria-muted">AWB pending dispatch</p>
                          )}
                        </td>
                        <td className="p-3.5 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewOrder({ order: o, tab: "invoice" })}
                            className="inline-flex items-center gap-1 rounded border border-mythria-obsidian bg-white px-2.5 py-1.5 font-semibold hover:bg-mythria-obsidian hover:text-white"
                          >
                            <Printer className="h-3.5 w-3.5" /> Tax Bill
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewOrder({ order: o, tab: "shipping" })}
                            className="inline-flex items-center gap-1 rounded bg-mythria-gold px-2.5 py-1.5 font-semibold text-white hover:bg-mythria-gold-light"
                          >
                            <Truck className="h-3.5 w-3.5" /> Ship Label
                          </button>
                          <a
                            href={`/api/admin/orders/${o.id}/bill?doc=combined&format=pdf`}
                            className="inline-flex items-center gap-1 rounded border border-mythria-stone bg-mythria-ivory px-2.5 py-1.5 font-semibold hover:bg-mythria-sand"
                            title="Download Combined Bill + Shipping Label PDF"
                          >
                            <Download className="h-3.5 w-3.5" /> PDF
                          </a>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Confirm Store Bill Modal */}
      {posConfirmOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/55" onClick={() => setPosConfirmOpen(false)} />
          <div className="relative z-10 w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-mythria-stone pb-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                  Confirm Walk-In Store Order
                </p>
                <h3 className="font-editorial text-2xl font-medium">Review &amp; Confirm Bill</h3>
              </div>
              <button
                type="button"
                onClick={() => setPosConfirmOpen(false)}
                className="rounded p-1 hover:bg-mythria-sand"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-lg border border-mythria-stone bg-mythria-ivory/60 p-3.5 space-y-1.5">
              <div className="flex justify-between">
                <span className="text-mythria-muted">Store Branch:</span>
                <span className="font-semibold">
                  {stores.find((s) => s.id === selectedPosStoreId)?.city || "Store"} —{" "}
                  {stores.find((s) => s.id === selectedPosStoreId)?.name || "Counter"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-mythria-muted">Customer:</span>
                <span className="font-semibold">
                  {posCustomerName.trim() || "Walk-in Customer"}
                  {posPhone.trim() ? ` (${posPhone.trim()})` : ""}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-mythria-muted">Payment Mode:</span>
                <span className="font-bold text-mythria-sage">{posPaymentMethod} · PAID</span>
              </div>
            </div>

            <div className="max-h-40 overflow-y-auto space-y-1.5 border-y border-mythria-stone/70 py-2.5">
              {posItems.map((it) => (
                <div key={it.variantId} className="flex justify-between gap-2">
                  <span>
                    {it.productName} ({it.size}, {it.colorName}) &times; {it.quantity}
                  </span>
                  <span className="font-semibold shrink-0">
                    {formatINR(it.sellingPricePaise * it.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between text-sm font-bold text-mythria-obsidian">
              <span>Total Payable</span>
              <span>{formatINR(posGrandTotalPaise)}</span>
            </div>

            <p className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
              Confirming will generate the invoice and immediately deduct{" "}
              <strong>{posItems.reduce((s, i) => s + i.quantity, 0)} unit(s)</strong> from live online &amp; store stock.
            </p>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPosConfirmOpen(false)}
                className="flex-1 rounded-lg border border-mythria-stone py-2.5 font-semibold text-mythria-obsidian hover:bg-mythria-sand/40"
              >
                Go Back &amp; Edit
              </button>
              <button
                type="button"
                disabled={posCreating}
                onClick={handleConfirmPosBill}
                className="flex-1 rounded-lg bg-mythria-obsidian py-2.5 font-semibold uppercase tracking-wider text-white hover:bg-mythria-charcoal disabled:opacity-50"
              >
                {posCreating ? "Confirming..." : "Confirm Order & Print"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Direct Bill Modal */}
      {createOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/55" onClick={() => setCreateOpen(false)} />
          <form
            onSubmit={handleCreateDirectBill}
            className="relative z-10 max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-xl bg-white p-6 shadow-2xl space-y-5 text-xs"
          >
            <div className="flex items-center justify-between border-b border-mythria-stone pb-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-mythria-gold">
                  DIRECT POS / WHATSAPP BILLING
                </p>
                <h2 className="font-editorial text-2xl font-medium">
                  Generate New GST Bill &amp; Shipping Slip
                </h2>
              </div>
              <button type="button" onClick={() => setCreateOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="rounded border border-mythria-terracotta/50 bg-mythria-terracotta/10 p-3 font-medium text-mythria-terracotta">
                {formError}
              </div>
            )}

            {/* Step 1: Select Products */}
            <div className="space-y-3 rounded-lg border border-mythria-stone bg-mythria-ivory/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold uppercase tracking-wider">1. Add Items to Bill</h3>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setScannerOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded bg-amber-800 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-900"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    Scan QR / Barcode
                  </button>
                  <input
                    type="search"
                    value={itemQuery}
                    onChange={(e) => setItemQuery(e.target.value)}
                    placeholder="Search product name or SKU..."
                    className="w-60 rounded border border-mythria-stone bg-white px-3 py-1.5"
                  />
                </div>
              </div>

              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {matchingVariants.map((v) => (
                  <button
                    key={v.variantId}
                    type="button"
                    onClick={() => addVariantToBill(v)}
                    className="flex flex-col justify-between rounded border border-mythria-stone bg-white p-2.5 text-left hover:border-mythria-obsidian hover:bg-mythria-sand/40"
                  >
                    <div>
                      <p className="font-semibold line-clamp-1">{v.productName}</p>
                      <p className="text-[10px] text-mythria-muted font-mono">
                        {v.sku} · {v.size} · {v.colorName}
                      </p>
                    </div>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="font-bold">{formatINR(v.sellingPricePaise)}</span>
                      <span className="text-[10px] font-semibold text-mythria-sage">
                        + Add ({v.stock} left)
                      </span>
                    </div>
                  </button>
                ))}
              </div>

              {billItems.length > 0 && (
                <div className="space-y-2 border-t border-mythria-stone pt-3">
                  <p className="font-semibold">Selected Bill Items:</p>
                  {billItems.map((it) => (
                    <div
                      key={it.variantId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded border border-mythria-stone bg-white px-3 py-2"
                    >
                      <div>
                        <span className="font-semibold">{it.productName}</span>
                        <span className="ml-2 text-mythria-muted">
                          ({it.size}, {it.colorName} · {it.sku})
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setBillItems((prev) =>
                                prev.map((x) =>
                                  x.variantId === it.variantId && x.quantity > 1
                                    ? { ...x, quantity: x.quantity - 1 }
                                    : x
                                )
                              )
                            }
                            className="h-6 w-6 rounded border border-mythria-stone font-bold"
                          >
                            -
                          </button>
                          <span className="w-7 text-center font-bold">{it.quantity}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setBillItems((prev) =>
                                prev.map((x) =>
                                  x.variantId === it.variantId && x.quantity < x.stock
                                    ? { ...x, quantity: x.quantity + 1 }
                                    : x
                                )
                              )
                            }
                            className="h-6 w-6 rounded border border-mythria-stone font-bold"
                          >
                            +
                          </button>
                        </div>
                        <span className="w-20 text-right font-bold">
                          {formatINR(it.sellingPricePaise * it.quantity)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setBillItems((prev) =>
                              prev.filter((x) => x.variantId !== it.variantId)
                            )
                          }
                          className="text-mythria-terracotta"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Step 2: Customer & Delivery Details */}
            <div className="grid gap-3 rounded-lg border border-mythria-stone bg-white p-4 sm:grid-cols-3">
              <div className="sm:col-span-3">
                <h3 className="font-bold uppercase tracking-wider">
                  2. Customer &amp; Shipping Address
                </h3>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Customer Name *</label>
                <input
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Mobile Number *</label>
                <input
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="9876543210"
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Email (Optional)</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="customer@example.com"
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block font-semibold">Street Address *</label>
                <input
                  required
                  value={addressLine1}
                  onChange={(e) => setAddressLine1(e.target.value)}
                  placeholder="Door No, Street, Landmark"
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">City *</label>
                <input
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">
                  State ({isIntraState ? "CGST + SGST" : "IGST"}) *
                </label>
                <select
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
                >
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">PIN Code *</label>
                <input
                  required
                  pattern="[1-9][0-9]{5}"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  placeholder="600001"
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Bill Notes / UPI Ref</label>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>
            </div>

            {/* Step 3: Pricing, Payment & Immediate Dispatch */}
            <div className="grid gap-4 rounded-lg border border-mythria-stone bg-white p-4 sm:grid-cols-2">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold">Discount (&#8377;)</label>
                  <input
                    type="number"
                    min="0"
                    value={discountRupees}
                    onChange={(e) => setDiscountRupees(e.target.value)}
                    className="w-full rounded border border-mythria-stone px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Shipping Charge (&#8377;)</label>
                  <input
                    type="number"
                    min="0"
                    value={shippingRupees}
                    onChange={(e) => setShippingRupees(e.target.value)}
                    className="w-full rounded border border-mythria-stone px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Payment Mode</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as "RAZORPAY" | "COD")}
                    className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
                  >
                    <option value="RAZORPAY">Online / UPI / Card</option>
                    <option value="COD">Cash / COD</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Payment Status</label>
                  <select
                    value={paymentStatus}
                    onChange={(e) => setPaymentStatus(e.target.value as "PAID" | "PENDING")}
                    className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
                  >
                    <option value="PAID">Paid</option>
                    <option value="PENDING">Pending (COD / Credit)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Initial Order Status</label>
                  <select
                    value={orderStatus}
                    onChange={(e) =>
                      setOrderStatus(
                        e.target.value as "CONFIRMED" | "PROCESSING" | "SHIPPED" | "DELIVERED"
                      )
                    }
                    className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
                  >
                    <option value="CONFIRMED">Confirmed (Ready to Pack)</option>
                    <option value="PROCESSING">Processing</option>
                    <option value="SHIPPED">Shipped</option>
                    <option value="DELIVERED">Delivered (In-Store Pickup)</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 pt-5 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={dispatchWithShiprocket}
                    onChange={(e) => setDispatchWithShiprocket(e.target.checked)}
                  />
                  Auto-Dispatch via Shiprocket
                </label>
              </div>

              {/* Live Bill Summary */}
              <div className="flex flex-col justify-between rounded border border-mythria-stone bg-mythria-ivory p-4">
                <div className="space-y-1.5">
                  <p className="font-bold uppercase tracking-wider text-mythria-gold">
                    {seller.gstEnabled
                      ? `Bill Summary (${isIntraState ? "CGST + SGST" : "IGST"} Included)`
                      : "Retail Bill Summary (Non-GST Mode)"}
                  </p>
                  <div className="flex justify-between">
                    <span>Items Subtotal:</span>
                    <span>{formatINR(subtotalPaise)}</span>
                  </div>
                  <div className="flex justify-between text-mythria-sage">
                    <span>Discount:</span>
                    <span>-{formatINR(discountPaise)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Shipping:</span>
                    <span>{formatINR(shippingPaise)}</span>
                  </div>
                  <div className="flex justify-between border-t border-mythria-obsidian pt-2 text-base font-bold">
                    <span>Grand Total:</span>
                    <span>{formatINR(grandTotalPaise)}</span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={creating}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded bg-mythria-obsidian py-3 font-semibold uppercase tracking-widest text-white hover:bg-mythria-charcoal disabled:opacity-60"
                >
                  <Package className="h-4 w-4" />
                  {creating
                    ? "Generating Bill..."
                    : dispatchWithShiprocket
                    ? "Generate Bill & Ship via Shiprocket"
                    : seller.gstEnabled
                    ? "Generate GST Bill Now"
                    : "Generate Retail Bill Now"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Printable Bill & Shipping Label Modal */}
      {previewOrder && (
        <BillPreviewModal
          order={previewOrder.order}
          seller={seller}
          initialTab={previewOrder.tab}
          onClose={() => setPreviewOrder(null)}
          onOrderUpdated={async (updated) => {
            setPreviewOrder((prev) => (prev ? { ...prev, order: updated } : null));
            await loadAll();
          }}
        />
      )}

      <BarcodeQrScannerModal
        open={posScannerOpen}
        onClose={() => setPosScannerOpen(false)}
        title="Scan Garment Tag into POS Bill"
        mode="select"
        onSelectVariant={(v) => {
          addVariantToPos({
            variantId: v.id,
            productId: v.product.id,
            productName: v.product.name,
            sku: v.sku,
            size: v.size,
            colorName: v.colorName,
            stock: v.availableStock,
            sellingPricePaise: v.unitPricePaise,
          });
          setPosScannerOpen(false);
        }}
      />

      <BarcodeQrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        title="Scan Garment Tag into Direct Bill"
        mode="select"
        onSelectVariant={(v) => {
          addVariantToBill({
            variantId: v.id,
            productId: v.product.id,
            productName: v.product.name,
            sku: v.sku,
            size: v.size,
            colorName: v.colorName,
            stock: v.availableStock,
            sellingPricePaise: v.unitPricePaise,
          });
          setScannerOpen(false);
        }}
      />
    </div>
  );
}
