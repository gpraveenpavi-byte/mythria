"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Boxes,
  CheckCircle2,
  Download,
  History,
  Layers,
  Minus,
  Plus,
  QrCode,
  RefreshCw,
  ScanBarcode,
  Search,
  ShoppingBag,
  Smartphone,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { formatINR } from "@/lib/currency";
import { BarcodeQrScannerModal, ScannedVariantMatch } from "@/components/admin/BarcodeQrScannerModal";
import { SkuLabelPrintModal, SkuTagVariant } from "@/components/admin/SkuLabelPrintModal";
import { StoreCitySelector, StoreLocationItem } from "@/components/admin/StoreCitySelector";

interface InventoryVariantRow {
  id: string;
  sku: string;
  size: string;
  colorName: string;
  colorHex: string;
  stock: number;
  reservedStock: number;
  availableStock: number;
  lowStockThreshold: number;
  stockState: "OUT" | "LOW" | "HEALTHY";
  unitPricePaise: number;
  isActive: boolean;
  updatedAt: string;
  product: {
    id: string;
    name: string;
    slug: string;
    skuPrefix: string;
    status: string;
    categoryId: string;
    categoryName: string;
    parentCategoryId: string | null;
    thumbnailUrl: string | null;
  };
}

interface MovementRow {
  id: string;
  type: string;
  channel: "ONLINE" | "OFFLINE" | "WAREHOUSE";
  storeCity?: string | null;
  quantityDelta: number;
  reservedDelta: number;
  stockBefore: number;
  stockAfter: number;
  reservedBefore: number;
  reservedAfter: number;
  unitPricePaise: number | null;
  reference: string | null;
  note: string | null;
  actorName: string | null;
  createdAt: string;
  variant: {
    id: string;
    sku: string;
    size: string;
    colorName: string;
    colorHex: string;
  };
  product: {
    id: string;
    name: string;
    slug: string;
  };
  order: {
    orderNumber: string;
    customerName: string;
  } | null;
}

interface InventorySummary {
  totalSkus: number;
  activeSkus: number;
  totalPhysicalUnits: number;
  totalReservedUnits: number;
  totalAvailableUnits: number;
  lowStockCount: number;
  outOfStockCount: number;
  stockRetailValuePaise: number;
  offlineUnitsSoldToday: number;
  offlineUnitsSold30d: number;
  onlineUnitsSold30d: number;
}

interface CategoryOption {
  id: string;
  name: string;
  parentId: string | null;
}

type ModalMode = "OFFLINE_SALE" | "RESTOCK" | "ADJUSTMENT" | "DAMAGE_LOSS";

interface DraftItem {
  variantId: string;
  sku: string;
  label: string;
  availableStock: number;
  physicalStock: number;
  quantity: number;
  targetStock: number;
}

const MOVEMENT_LABELS: Record<string, { label: string; tone: string }> = {
  OFFLINE_SALE: { label: "Offline Sale", tone: "bg-amber-50 text-amber-800 border-amber-200" },
  ONLINE_ORDER: { label: "Online Order", tone: "bg-blue-50 text-blue-800 border-blue-200" },
  ONLINE_RESERVE: { label: "Online Reserve", tone: "bg-indigo-50 text-indigo-800 border-indigo-200" },
  RESERVE_RELEASE: { label: "Reserve Released", tone: "bg-stone-100 text-stone-700 border-stone-200" },
  RESTOCK: { label: "Restock", tone: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  RETURN_RESTOCK: { label: "Return Restock", tone: "bg-teal-50 text-teal-800 border-teal-200" },
  ADJUSTMENT: { label: "Stock Count", tone: "bg-purple-50 text-purple-800 border-purple-200" },
  DAMAGE_LOSS: { label: "Damage / Loss", tone: "bg-red-50 text-red-800 border-red-200" },
};

const CHANNEL_BADGES: Record<string, string> = {
  OFFLINE: "bg-amber-100/80 text-amber-900",
  ONLINE: "bg-sky-100/80 text-sky-900",
  WAREHOUSE: "bg-stone-200/80 text-stone-800",
};

export default function AdminInventoryPage() {
  const [summary, setSummary] = useState<InventorySummary | null>(null);
  const [variants, setVariants] = useState<InventoryVariantRow[]>([]);
  const [movements, setMovements] = useState<MovementRow[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<"stock" | "ledger">("stock");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [modalScannerOpen, setModalScannerOpen] = useState(false);
  const [tagVariant, setTagVariant] = useState<SkuTagVariant | null>(null);
  const [stores, setStores] = useState<StoreLocationItem[]>([]);
  const [selectedStoreId, setSelectedStoreId] = useState("");
  const [q, setQ] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [stockStatus, setStockStatus] = useState<"all" | "attention" | "low" | "out" | "healthy">("all");
  const [channelFilter, setChannelFilter] = useState<"all" | "OFFLINE" | "ONLINE" | "WAREHOUSE">("all");

  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Stock action modal
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<ModalMode>("OFFLINE_SALE");
  const [skuSearchInput, setSkuSearchInput] = useState("");
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Threshold quick-edit modal
  const [thresholdTarget, setThresholdTarget] = useState<InventoryVariantRow | null>(null);
  const [thresholdValue, setThresholdValue] = useState<number>(5);

  // Bulk stock audit upload
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkFile, setBulkFile] = useState<File | null>(null);
  const [bulkReference, setBulkReference] = useState("Store Physical Audit");
  const [bulkUploading, setBulkUploading] = useState(false);

  const showToast = (kind: "ok" | "err", text: string) => {
    setToast({ kind, text });
    setTimeout(() => setToast(null), 5000);
  };

  const fetchInventory = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (categoryId) params.set("categoryId", categoryId);
      if (stockStatus !== "all") params.set("stockStatus", stockStatus);
      if (channelFilter !== "all") params.set("channel", channelFilter);

      const [res, storesRes] = await Promise.all([
        fetch(`/api/admin/inventory?${params.toString()}`),
        fetch("/api/admin/stores"),
      ]);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load inventory");
      setSummary(data.summary);
      setVariants(data.variants || []);
      setMovements(data.movements || []);
      setCategories(data.categories || []);
      if (storesRes.ok) {
        const sData = await storesRes.json();
        const storeList: StoreLocationItem[] = sData.stores || data.stores || [];
        setStores(storeList);
        if (storeList.length > 0) {
          setSelectedStoreId((prev) => prev || storeList[0].id);
        }
      }
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Could not load inventory");
    } finally {
      setLoading(false);
    }
  }, [q, categoryId, stockStatus, channelFilter]);

  useEffect(() => {
    const t = setTimeout(fetchInventory, 180);
    return () => clearTimeout(t);
  }, [fetchInventory]);

  // Fast SKU picker suggestions inside modal
  const pickerSuggestions = useMemo(() => {
    const term = skuSearchInput.trim().toLowerCase();
    const pool = variants.filter((v) => !draftItems.some((d) => d.variantId === v.id));
    if (!term) return pool.slice(0, 8);
    return pool
      .filter((v) =>
        `${v.sku} ${v.product.name} ${v.size} ${v.colorName}`.toLowerCase().includes(term)
      )
      .slice(0, 8);
  }, [skuSearchInput, variants, draftItems]);

  const openActionModal = (mode: ModalMode, prefill?: InventoryVariantRow) => {
    setModalMode(mode);
    setSkuSearchInput("");
    setReference(
      mode === "OFFLINE_SALE"
        ? `WALKIN-${new Date().toISOString().slice(0, 10)}`
        : mode === "RESTOCK"
        ? `PO-${new Date().toISOString().slice(0, 10)}`
        : ""
    );
    setNote("");
    if (prefill) {
      setDraftItems([
        {
          variantId: prefill.id,
          sku: prefill.sku,
          label: `${prefill.product.name} · ${prefill.colorName} / ${prefill.size}`,
          availableStock: prefill.availableStock,
          physicalStock: prefill.stock,
          quantity: 1,
          targetStock: prefill.stock,
        },
      ]);
    } else {
      setDraftItems([]);
    }
    setModalOpen(true);
  };

  const addVariantToDraft = (v: InventoryVariantRow) => {
    setDraftItems((prev) => {
      const existing = prev.find((d) => d.variantId === v.id);
      if (existing) {
        return prev.map((d) =>
          d.variantId === v.id ? { ...d, quantity: d.quantity + 1 } : d
        );
      }
      return [
        ...prev,
        {
          variantId: v.id,
          sku: v.sku,
          label: `${v.product.name} · ${v.colorName} / ${v.size}`,
          availableStock: v.availableStock,
          physicalStock: v.stock,
          quantity: 1,
          targetStock: v.stock,
        },
      ];
    });
    setSkuSearchInput("");
  };

  const addScannedToDraft = (v: ScannedVariantMatch) => {
    setDraftItems((prev) => {
      const existing = prev.find((d) => d.variantId === v.id);
      if (existing) {
        return prev.map((d) =>
          d.variantId === v.id ? { ...d, quantity: d.quantity + 1 } : d
        );
      }
      return [
        ...prev,
        {
          variantId: v.id,
          sku: v.sku,
          label: `${v.product.name} · ${v.colorName} / ${v.size}`,
          availableStock: v.availableStock,
          physicalStock: v.stock,
          quantity: 1,
          targetStock: v.stock,
        },
      ];
    });
    setModalScannerOpen(false);
  };

  const handleQuickOneUnitOfflineSale = async (v: InventoryVariantRow) => {
    if (v.availableStock <= 0) return;
    setBusyId(v.id);
    const activeStore = stores.find((s) => s.id === selectedStoreId);
    try {
      const res = await fetch("/api/admin/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "OFFLINE_SALE",
          channel: "OFFLINE",
          storeLocationId: activeStore?.id || undefined,
          storeCity: activeStore?.city || undefined,
          reference: `POS-QUICK-${new Date().toISOString().slice(0, 10)}`,
          note: `Quick 1-unit offline counter sale${activeStore ? ` (${activeStore.city})` : ""}`,
          items: [{ variantId: v.id, quantity: 1 }],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Deduction failed");
      showToast(
        "ok",
        `Deducted 1 unit of ${v.sku}${activeStore ? ` (${activeStore.city})` : ""} — synced with online stock.`
      );
      await fetchInventory();
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Could not record sale");
    } finally {
      setBusyId(null);
    }
  };

  const submitBatchAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (draftItems.length === 0) {
      showToast("err", "Please select or scan at least one SKU.");
      return;
    }
    setSubmitting(true);
    const activeStore = stores.find((s) => s.id === selectedStoreId);
    try {
      const payload = {
        type: modalMode,
        channel: modalMode === "OFFLINE_SALE" ? "OFFLINE" : "WAREHOUSE",
        storeLocationId: activeStore?.id || undefined,
        storeCity: activeStore?.city || undefined,
        reference: reference.trim() || undefined,
        note: note.trim() || undefined,
        items: draftItems.map((item) =>
          modalMode === "ADJUSTMENT"
            ? { variantId: item.variantId, targetStock: item.targetStock }
            : { variantId: item.variantId, quantity: item.quantity }
        ),
      };

      const res = await fetch("/api/admin/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Inventory update failed");

      setModalOpen(false);
      showToast("ok", `Recorded ${data.movementsCount || draftItems.length} stock ledger entry(s).`);
      await fetchInventory();
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Could not update stock");
    } finally {
      setSubmitting(false);
    }
  };

  const saveThreshold = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!thresholdTarget) return;
    try {
      const res = await fetch("/api/admin/inventory", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          variantId: thresholdTarget.id,
          lowStockThreshold: thresholdValue,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not update threshold");
      setThresholdTarget(null);
      showToast("ok", `Alert threshold updated for ${thresholdTarget.sku}.`);
      await fetchInventory();
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Update failed");
    }
  };

  const handleBulkUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkFile) {
      showToast("err", "Choose a .csv or .xlsx stock count sheet first.");
      return;
    }
    setBulkUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", bulkFile);
      fd.append("reference", bulkReference || "Bulk Stock Audit");
      const res = await fetch("/api/admin/inventory/bulk", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Bulk upload failed");
      setBulkOpen(false);
      setBulkFile(null);
      const errNote = data.errors?.length ? ` (${data.errors.length} row errors)` : "";
      showToast(
        "ok",
        `Stock audit applied: ${data.updatedCount} SKU(s) updated, ${data.unchangedCount} unchanged${errNote}.`
      );
      await fetchInventory();
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Bulk stock upload failed");
    } finally {
      setBulkUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-800">
            Omnichannel Stock Sync
          </p>
          <h1 className="font-serif text-2xl font-normal tracking-tight text-stone-900">
            Inventory &amp; Offline Stock Ledger
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-stone-500">
            <span>
              Unified stock across online orders, direct billing &amp; walk-in store sales.
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-700">
              <Smartphone className="h-3 w-3" /> Mobile API: <code className="font-mono">/api/admin/inventory</code>
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setScannerOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-800 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-amber-900"
          >
            <ScanBarcode className="h-4 w-4" />
            Scan QR / Barcode
          </button>
          <button
            onClick={() => openActionModal("OFFLINE_SALE")}
            className="inline-flex items-center gap-2 rounded-lg bg-stone-900 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-stone-800"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            Record Offline Sale
          </button>
          <button
            onClick={() => openActionModal("RESTOCK")}
            className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-3.5 py-2.5 text-xs font-semibold uppercase tracking-wider text-stone-800 hover:bg-stone-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Restock / Adjust
          </button>
          <a
            href="/api/admin/inventory/bulk?format=xlsx"
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
          >
            <Download className="h-3.5 w-3.5" />
            Audit Sheet
          </a>
          <button
            onClick={() => setBulkOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload Count
          </button>
        </div>
      </div>

      {toast && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
            toast.kind === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.kind === "ok" ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-700" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-red-700" />
            )}
            <span>{toast.text}</span>
          </div>
          <button onClick={() => setToast(null)} className="text-xs opacity-70 hover:opacity-100">
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-stone-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-stone-500">
            <span>Available to Sell</span>
            <Boxes className="h-4 w-4 text-stone-400" />
          </div>
          <p className="mt-2 font-serif text-2xl font-semibold text-stone-900">
            {summary ? summary.totalAvailableUnits.toLocaleString("en-IN") : "—"}
          </p>
          <p className="mt-1 text-[11px] text-stone-500">
            {summary
              ? `${summary.totalPhysicalUnits} physical · ${summary.totalReservedUnits} online reserved · ${summary.totalSkus} SKUs`
              : "Loading SKU counts..."}
          </p>
        </div>

        <button
          onClick={() => {
            setActiveTab("stock");
            setStockStatus(stockStatus === "low" ? "all" : "low");
          }}
          className={`rounded-xl border p-4 text-left transition ${
            stockStatus === "low"
              ? "border-amber-400 bg-amber-50/70"
              : "border-stone-200 bg-white hover:border-amber-300"
          }`}
        >
          <div className="flex items-center justify-between text-xs font-medium text-stone-500">
            <span>Low Stock Alerts</span>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 font-serif text-2xl font-semibold text-amber-700">
            {summary ? summary.lowStockCount : "—"}
          </p>
          <p className="mt-1 text-[11px] text-stone-500">
            Click to filter SKUs at or below threshold
          </p>
        </button>

        <button
          onClick={() => {
            setActiveTab("stock");
            setStockStatus(stockStatus === "out" ? "all" : "out");
          }}
          className={`rounded-xl border p-4 text-left transition ${
            stockStatus === "out"
              ? "border-red-400 bg-red-50/70"
              : "border-stone-200 bg-white hover:border-red-300"
          }`}
        >
          <div className="flex items-center justify-between text-xs font-medium text-stone-500">
            <span>Out of Stock SKUs</span>
            <Layers className="h-4 w-4 text-red-600" />
          </div>
          <p className="mt-2 font-serif text-2xl font-semibold text-red-700">
            {summary ? summary.outOfStockCount : "—"}
          </p>
          <p className="mt-1 text-[11px] text-stone-500">
            Blocked from online &amp; offline checkout
          </p>
        </button>

        <div className="rounded-xl border border-stone-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-stone-500">
            <span>Omnichannel Sales (30d)</span>
            <ShoppingBag className="h-4 w-4 text-stone-400" />
          </div>
          <p className="mt-2 font-serif text-2xl font-semibold text-stone-900">
            {summary
              ? `${summary.offlineUnitsSold30d} offline / ${summary.onlineUnitsSold30d} online`
              : "—"}
          </p>
          <p className="mt-1 text-[11px] text-stone-500">
            {summary
              ? `${summary.offlineUnitsSoldToday} offline today · Stock retail value ${formatINR(summary.stockRetailValuePaise)}`
              : "Calculating channel sales..."}
          </p>
        </div>
      </div>

      {/* Tabs & Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-stone-200 bg-white p-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab("stock")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold ${
              activeTab === "stock"
                ? "bg-stone-900 text-white"
                : "bg-stone-100 text-stone-600 hover:bg-stone-200"
            }`}
          >
            <Boxes className="h-3.5 w-3.5" />
            Live SKU Stock ({variants.length})
          </button>
          <button
            onClick={() => setActiveTab("ledger")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold ${
              activeTab === "ledger"
                ? "bg-stone-900 text-white"
                : "bg-stone-100 text-stone-600 hover:bg-stone-200"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Movement Ledger ({movements.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search SKU, product, size, color..."
              className="w-56 rounded-lg border border-stone-300 bg-white py-1.5 pl-8 pr-3 text-xs focus:border-stone-900 focus:outline-none"
            />
          </div>

          {activeTab === "stock" ? (
            <>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs focus:border-stone-900 focus:outline-none"
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              <select
                value={stockStatus}
                onChange={(e) =>
                  setStockStatus(
                    e.target.value as "all" | "attention" | "low" | "out" | "healthy"
                  )
                }
                className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs focus:border-stone-900 focus:outline-none"
              >
                <option value="all">All Stock Levels</option>
                <option value="attention">Needs Attention (Low + Out)</option>
                <option value="low">Low Stock Only</option>
                <option value="out">Out of Stock Only</option>
                <option value="healthy">Healthy Stock</option>
              </select>
            </>
          ) : (
            <select
              value={channelFilter}
              onChange={(e) =>
                setChannelFilter(
                  e.target.value as "all" | "OFFLINE" | "ONLINE" | "WAREHOUSE"
                )
              }
              className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs focus:border-stone-900 focus:outline-none"
            >
              <option value="all">All Channels</option>
              <option value="OFFLINE">Offline / Store Counter</option>
              <option value="ONLINE">Online Storefront</option>
              <option value="WAREHOUSE">Warehouse / Audits</option>
            </select>
          )}

          <button
            onClick={fetchInventory}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs text-stone-600 hover:bg-stone-50"
            title="Refresh"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Main Content Table */}
      {activeTab === "stock" ? (
        <div className="overflow-hidden rounded-xl border border-stone-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-200 bg-stone-50 text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                <tr>
                  <th className="px-4 py-3">Product &amp; SKU</th>
                  <th className="px-4 py-3">Variant</th>
                  <th className="px-4 py-3 text-right">Physical</th>
                  <th className="px-4 py-3 text-right">Reserved</th>
                  <th className="px-4 py-3 text-right">Available</th>
                  <th className="px-4 py-3 text-center">Alert At</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Quick Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {variants.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center text-stone-500">
                      {loading ? "Loading inventory..." : "No variants match the active filter."}
                    </td>
                  </tr>
                ) : (
                  variants.map((v) => (
                    <tr key={v.id} className="hover:bg-stone-50/70">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {v.product.thumbnailUrl ? (
                            <img
                              src={v.product.thumbnailUrl}
                              alt={v.product.name}
                              className="h-10 w-8 rounded object-cover border border-stone-200"
                            />
                          ) : (
                            <div className="flex h-10 w-8 items-center justify-center rounded border border-stone-200 bg-stone-100 text-[10px] text-stone-400">
                              SKU
                            </div>
                          )}
                          <div>
                            <p className="font-medium text-stone-900">{v.product.name}</p>
                            <p className="font-mono text-[11px] text-stone-500">
                              {v.sku} · {v.product.categoryName}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span
                            className="inline-block h-3 w-3 rounded-full border border-stone-300"
                            style={{ backgroundColor: v.colorHex }}
                          />
                          <span className="font-medium text-stone-800">{v.colorName}</span>
                          <span className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[11px] text-stone-700">
                            {v.size}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-stone-400">
                          {formatINR(v.unitPricePaise)}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-medium text-stone-900">
                        {v.stock}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-stone-500">
                        {v.reservedStock > 0 ? (
                          <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-indigo-700">
                            {v.reservedStock}
                          </span>
                        ) : (
                          "0"
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-sm font-semibold text-stone-900">
                        {v.availableStock}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button
                          onClick={() => {
                            setThresholdTarget(v);
                            setThresholdValue(v.lowStockThreshold);
                          }}
                          className="inline-flex items-center gap-1 rounded border border-stone-200 px-2 py-0.5 font-mono text-[11px] text-stone-600 hover:border-stone-400"
                          title="Edit low-stock alert threshold"
                        >
                          <SlidersHorizontal className="h-2.5 w-2.5" />
                          {v.lowStockThreshold}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        {v.stockState === "OUT" ? (
                          <span className="inline-flex rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                            Out of Stock
                          </span>
                        ) : v.stockState === "LOW" ? (
                          <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                            Low Stock
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                            In Stock
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            disabled={v.availableStock <= 0 || busyId === v.id}
                            onClick={() => handleQuickOneUnitOfflineSale(v)}
                            className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-40"
                            title="Deduct 1 unit for instant offline sale"
                          >
                            <Minus className="h-3 w-3" />
                            1 Offline
                          </button>
                          <button
                            onClick={() => openActionModal("RESTOCK", v)}
                            className="inline-flex items-center gap-1 rounded-md border border-stone-300 bg-white px-2 py-1 text-[11px] font-medium text-stone-800 hover:bg-stone-100"
                            title="Restock or adjust this SKU"
                          >
                            <Plus className="h-3 w-3" />
                            Stock
                          </button>
                          <button
                            onClick={() =>
                              setTagVariant({
                                sku: v.sku,
                                size: v.size,
                                colorName: v.colorName,
                                unitPricePaise: v.unitPricePaise,
                                productName: v.product.name,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-stone-300 bg-white px-2 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-100"
                            title="Print QR & Code-128 Barcode Tag"
                          >
                            <QrCode className="h-3 w-3" />
                            Tag
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-stone-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-200 bg-stone-50 text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Channel &amp; Event</th>
                  <th className="px-4 py-3">SKU &amp; Product</th>
                  <th className="px-4 py-3 text-right">Change</th>
                  <th className="px-4 py-3 text-right">Stock Flow</th>
                  <th className="px-4 py-3">Reference &amp; Actor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {movements.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-stone-500">
                      {loading
                        ? "Loading movement ledger..."
                        : "No inventory movements logged yet."}
                    </td>
                  </tr>
                ) : (
                  movements.map((m) => {
                    const meta = MOVEMENT_LABELS[m.type] || {
                      label: m.type,
                      tone: "bg-stone-100 text-stone-700 border-stone-200",
                    };
                    return (
                      <tr key={m.id} className="hover:bg-stone-50/70">
                        <td className="px-4 py-3 whitespace-nowrap text-[11px] text-stone-500">
                          {new Date(m.createdAt).toLocaleString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                                CHANNEL_BADGES[m.channel] || "bg-stone-100 text-stone-700"
                              }`}
                            >
                              {m.channel}
                            </span>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta.tone}`}
                            >
                              {meta.label}
                            </span>
                            {m.storeCity && (
                              <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-700">
                                {m.storeCity}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-stone-900">{m.product.name}</p>
                          <p className="font-mono text-[11px] text-stone-500">
                            {m.variant.sku} · {m.variant.colorName} / {m.variant.size}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold">
                          {m.quantityDelta !== 0 ? (
                            <span
                              className={`inline-flex items-center gap-0.5 ${
                                m.quantityDelta > 0 ? "text-emerald-700" : "text-amber-800"
                              }`}
                            >
                              {m.quantityDelta > 0 ? (
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              ) : (
                                <ArrowDownRight className="h-3.5 w-3.5" />
                              )}
                              {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                            </span>
                          ) : (
                            <span className="text-indigo-700">
                              Res {m.reservedDelta > 0 ? `+${m.reservedDelta}` : m.reservedDelta}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-[11px] text-stone-600">
                          {m.stockBefore} &rarr; <strong className="text-stone-900">{m.stockAfter}</strong>
                          {(m.reservedBefore > 0 || m.reservedAfter > 0) && (
                            <span className="block text-[10px] text-indigo-600">
                              Reserved: {m.reservedBefore}&rarr;{m.reservedAfter}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="space-y-0.5">
                            {m.order ? (
                              <Link
                                href={`/admin/orders?q=${encodeURIComponent(m.order.orderNumber)}`}
                                className="font-mono text-[11px] font-semibold text-stone-900 underline decoration-stone-300 hover:decoration-stone-900"
                              >
                                #{m.order.orderNumber}
                              </Link>
                            ) : m.reference ? (
                              <span className="font-mono text-[11px] font-medium text-stone-800">
                                {m.reference}
                              </span>
                            ) : null}
                            {m.note && (
                              <p className="text-[11px] text-stone-500 line-clamp-1">{m.note}</p>
                            )}
                            {m.actorName && (
                              <p className="text-[10px] text-stone-400">By {m.actorName}</p>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Stock Action Modal (Offline Sale / Restock / Adjustment / Damage) */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-200 pb-4">
              <div>
                <h2 className="font-serif text-xl text-stone-900">
                  {modalMode === "OFFLINE_SALE"
                    ? "Record Offline / Counter Sale"
                    : modalMode === "RESTOCK"
                    ? "Add Incoming Stock (Restock)"
                    : modalMode === "ADJUSTMENT"
                    ? "Physical Stock Count Reconciliation"
                    : "Record Damaged / Lost Stock"}
                </h2>
                <p className="mt-0.5 text-xs text-stone-500">
                  Updates live website &amp; mobile stock immediately and logs an audit entry.
                </p>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={submitBatchAction} className="mt-5 space-y-4">
              {/* Action Mode Selector */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(
                  [
                    { id: "OFFLINE_SALE", label: "Offline Sale" },
                    { id: "RESTOCK", label: "Restock (+)" },
                    { id: "ADJUSTMENT", label: "Exact Count" },
                    { id: "DAMAGE_LOSS", label: "Damage / Loss" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setModalMode(tab.id)}
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                      modalMode === tab.id
                        ? "border-stone-900 bg-stone-900 text-white"
                        : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Store City Selector */}
              <div className="rounded-xl border border-stone-200 bg-stone-50 p-3.5">
                <StoreCitySelector
                  stores={stores}
                  selectedStoreId={selectedStoreId}
                  onChangeStoreId={setSelectedStoreId}
                  onStoreAdded={(store) =>
                    setStores((prev) =>
                      prev.some((s) => s.id === store.id) ? prev : [...prev, store]
                    )
                  }
                  onStoreUpdated={(store) =>
                    setStores((prev) => prev.map((s) => (s.id === store.id ? store : s)))
                  }
                />
              </div>

              {/* SKU Search Picker + QR Scan Button */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold text-stone-700">
                    Scan QR / Add SKUs ({draftItems.length} selected)
                  </label>
                  <button
                    type="button"
                    onClick={() => setModalScannerOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-800 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-900"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    Scan QR / Barcode
                  </button>
                </div>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
                  <input
                    type="text"
                    value={skuSearchInput}
                    onChange={(e) => setSkuSearchInput(e.target.value)}
                    onKeyDown={async (e) => {
                      if (e.key === "Enter" && skuSearchInput.trim()) {
                        e.preventDefault();
                        const clean = skuSearchInput
                          .trim()
                          .replace(/^MYTHRIA:/i, "")
                          .toUpperCase();
                        const exact = variants.find((v) => v.sku.toUpperCase() === clean);
                        if (exact) {
                          addVariantToDraft(exact);
                        } else if (pickerSuggestions[0]) {
                          addVariantToDraft(pickerSuggestions[0]);
                        }
                      }
                    }}
                    placeholder="Type SKU, product name, or scan with barcode gun + press Enter..."
                    className="w-full rounded-lg border border-stone-300 py-2 pl-9 pr-3 text-sm focus:border-stone-900 focus:outline-none"
                  />
                </div>
                {pickerSuggestions.length > 0 && (
                  <div className="mt-1.5 max-h-40 overflow-y-auto rounded-lg border border-stone-200 bg-stone-50 divide-y divide-stone-200">
                    {pickerSuggestions.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => addVariantToDraft(s)}
                        className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-white"
                      >
                        <div>
                          <span className="font-semibold text-stone-900">{s.product.name}</span>
                          <span className="ml-2 font-mono text-stone-500">
                            {s.sku} ({s.colorName} / {s.size})
                          </span>
                        </div>
                        <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] text-stone-700 border border-stone-200">
                          Avail: {s.availableStock}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Selected SKUs */}
              {draftItems.length > 0 && (
                <div className="space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-3">
                  {draftItems.map((item) => (
                    <div
                      key={item.variantId}
                      className="flex flex-col gap-2 rounded-lg border border-stone-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="text-xs font-semibold text-stone-900">{item.label}</p>
                        <p className="font-mono text-[11px] text-stone-500">
                          {item.sku} · Physical: {item.physicalStock} · Available: {item.availableStock}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="text-[11px] font-medium text-stone-600">
                          {modalMode === "ADJUSTMENT" ? "Actual Count:" : "Qty:"}
                        </label>
                        <input
                          type="number"
                          min={modalMode === "ADJUSTMENT" ? 0 : 1}
                          max={modalMode === "OFFLINE_SALE" ? Math.max(1, item.availableStock) : 9999}
                          value={modalMode === "ADJUSTMENT" ? item.targetStock : item.quantity}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value) || 0);
                            setDraftItems((prev) =>
                              prev.map((d) =>
                                d.variantId === item.variantId
                                  ? modalMode === "ADJUSTMENT"
                                    ? { ...d, targetStock: val }
                                    : { ...d, quantity: Math.max(1, val) }
                                  : d
                              )
                            );
                          }}
                          className="w-20 rounded-md border border-stone-300 px-2 py-1 text-center font-mono text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDraftItems((prev) =>
                              prev.filter((d) => d.variantId !== item.variantId)
                            )
                          }
                          className="rounded p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-700">
                    Reference / Receipt / PO #
                  </label>
                  <input
                    type="text"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="e.g. Store Walk-in #14 or PO-2026-08"
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs focus:border-stone-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-700">
                    Note (Optional)
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="e.g. Exhibition booth, UPI cash sale"
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs focus:border-stone-900 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-stone-200 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-stone-300 px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || draftItems.length === 0}
                  className="rounded-lg bg-stone-900 px-5 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:bg-stone-800 disabled:opacity-50"
                >
                  {submitting ? "Updating Stock..." : "Confirm Stock Movement"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Low Stock Threshold Modal */}
      {thresholdTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={saveThreshold}
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <h3 className="font-serif text-lg text-stone-900">
              Low-Stock Alert Threshold
            </h3>
            <p className="text-xs text-stone-500">
              SKU <code className="font-mono font-semibold">{thresholdTarget.sku}</code> will show
              a Low Stock warning when available units drop at or below this count.
            </p>
            <input
              type="number"
              min={0}
              max={1000}
              value={thresholdValue}
              onChange={(e) => setThresholdValue(Math.max(0, Number(e.target.value) || 0))}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setThresholdTarget(null)}
                className="rounded-lg border border-stone-300 px-4 py-2 text-xs text-stone-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-stone-900 px-4 py-2 text-xs font-semibold text-white"
              >
                Save Threshold
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bulk Stock Audit Modal */}
      {bulkOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleBulkUpload}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg text-stone-900">Bulk Stock Audit Upload</h3>
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="rounded p-1 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-stone-500">
              Download the{" "}
              <a
                href="/api/admin/inventory/bulk?format=xlsx"
                className="font-medium text-stone-900 underline"
              >
                current stock sheet (.xlsx)
              </a>
              , update the <code className="font-mono">newStock</code> column after physical count,
              and upload it here. Every change is recorded in the Movement Ledger.
            </p>
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Audit Reference</label>
              <input
                type="text"
                value={bulkReference}
                onChange={(e) => setBulkReference(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs"
              />
            </div>
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={(e) => setBulkFile(e.target.files?.[0] || null)}
              className="w-full text-xs"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="rounded-lg border border-stone-300 px-4 py-2 text-xs text-stone-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={bulkUploading || !bulkFile}
                className="rounded-lg bg-stone-900 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                {bulkUploading ? "Applying Counts..." : "Apply Stock Audit"}
              </button>
            </div>
          </form>
        </div>
      )}

      <BarcodeQrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onStockUpdated={fetchInventory}
      />

      <BarcodeQrScannerModal
        open={modalScannerOpen}
        onClose={() => setModalScannerOpen(false)}
        title="Scan QR / Barcode to Add Item"
        mode="select"
        onSelectVariant={addScannedToDraft}
      />

      <SkuLabelPrintModal
        variant={tagVariant}
        onClose={() => setTagVariant(null)}
      />
    </div>
  );
}
