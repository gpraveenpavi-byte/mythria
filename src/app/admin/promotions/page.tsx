"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Copy,
  Edit,
  ExternalLink,
  Palette,
  Percent,
  Plus,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { formatINR } from "@/lib/currency";
import { validateMediaFileClient } from "@/lib/clientMediaValidation";
import { MEDIA_CRITERIA } from "@/lib/mediaCriteria";

const FESTIVALS = [
  { value: "YEAR_END", label: "Year End Sale" },
  { value: "PONGAL", label: "Pongal" },
  { value: "VALENTINES_DAY", label: "Valentine's Day" },
  { value: "WOMENS_DAY", label: "Women's Day" },
  { value: "TAMIL_NEW_YEAR", label: "Tamil New Year" },
  { value: "INDEPENDENCE_DAY", label: "Independence Day" },
  { value: "DIWALI", label: "Diwali" },
  { value: "CHRISTMAS", label: "Christmas" },
  { value: "NEW_YEAR", label: "New Year" },
  { value: "ANNIVERSARY", label: "Brand Anniversary" },
  { value: "CUSTOM", label: "Custom Offer" },
];

type ScopeMode = "STOREWIDE" | "CATEGORIES" | "PRODUCTS";
type CampaignStatusFilter = "ALL" | "LIVE" | "SCHEDULED" | "PAUSED" | "EXPIRED";

interface CouponSummary {
  id: string;
  code: string;
  title: string;
  description?: string | null;
  campaignId?: string | null;
  campaign?: { id: string; name: string; festivalType: string } | null;
  discountType: "PERCENTAGE" | "FLAT";
  discountValue: number;
  minOrderPaise: number;
  maxDiscountPaise?: number | null;
  usedCount: number;
  usageLimit: number | null;
  perUserLimit?: number;
  customerEligibility: "ALL" | "NEW_CUSTOMERS" | "REGISTERED_ONLY";
  applicableCategoryIds?: string[];
  applicableProductIds?: string[];
  startsAt: string;
  endsAt: string;
  isActive: boolean;
}

interface CampaignRow {
  id: string;
  name: string;
  slug: string;
  festivalType: string;
  description: string | null;
  badgeText: string | null;
  bannerImageDesktop: string | null;
  bannerImageMobile: string | null;
  discountType: "PERCENTAGE" | "FLAT";
  discountValue: number;
  couponCode: string | null;
  applicableCategoryIds: string[];
  applicableProductIds: string[];
  startsAt: string;
  endsAt: string;
  isActive: boolean;
  coupons?: CouponSummary[];
}

interface CategoryOption {
  id: string;
  name: string;
  slug: string;
}

interface ProductOption {
  id: string;
  name: string;
  skuPrefix: string;
  sellingPricePaise: number;
  categoryId: string;
}

function getCampaignLiveState(c: CampaignRow): Exclude<CampaignStatusFilter, "ALL"> {
  if (!c.isActive) return "PAUSED";
  const now = Date.now();
  const start = new Date(c.startsAt).getTime();
  const end = new Date(c.endsAt).getTime();
  if (now < start) return "SCHEDULED";
  if (now > end) return "EXPIRED";
  return "LIVE";
}

function addDaysIso(baseDate: string, days: number): string {
  const dt = new Date(baseDate || Date.now());
  dt.setDate(dt.getDate() + days);
  return dt.toISOString().slice(0, 10);
}

export default function AdminPromotionsPage() {
  const [campaigns, setCampaigns] = useState<CampaignRow[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [coupons, setCoupons] = useState<CouponSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<"campaigns" | "coupons">("campaigns");
  const [statusFilter, setStatusFilter] = useState<CampaignStatusFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [bannerMsg, setBannerMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Confirm delete state
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: "campaign" | "coupon";
    id: string;
    label: string;
  } | null>(null);

  // Campaign Modal state
  const today = new Date().toISOString().slice(0, 10);
  const twoWeeksLater = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

  const [campModalOpen, setCampModalOpen] = useState(false);
  const [editingCampId, setEditingCampId] = useState<string | null>(null);
  const [campSaving, setCampSaving] = useState(false);
  const [campBannerErr, setCampBannerErr] = useState<string | null>(null);
  const [campProdSearch, setCampProdSearch] = useState("");
  const [campScope, setCampScope] = useState<ScopeMode>("STOREWIDE");
  const [campForm, setCampForm] = useState({
    name: "",
    festivalType: "YEAR_END",
    description: "",
    badgeText: "FESTIVAL SPECIAL",
    bannerImageDesktop: "/images/placeholders/promo-festive.svg",
    bannerImageMobile: "/images/placeholders/promo-festive.svg",
    discountType: "PERCENTAGE" as "PERCENTAGE" | "FLAT",
    discountValue: "20",
    couponCode: "",
    minOrderRupees: "0",
    maxDiscountRupees: "",
    usageLimit: "",
    perUserLimit: "2",
    customerEligibility: "ALL" as "ALL" | "NEW_CUSTOMERS" | "REGISTERED_ONLY",
    applicableCategoryIds: [] as string[],
    applicableProductIds: [] as string[],
    startsAt: today,
    endsAt: twoWeeksLater,
    isActive: true,
  });

  // Coupon Modal state
  const [coupModalOpen, setCoupModalOpen] = useState(false);
  const [editingCouponId, setEditingCouponId] = useState<string | null>(null);
  const [coupSaving, setCoupSaving] = useState(false);
  const [coupProdSearch, setCoupProdSearch] = useState("");
  const [coupScope, setCoupScope] = useState<ScopeMode>("STOREWIDE");
  const [coupForm, setCoupForm] = useState({
    code: "",
    title: "",
    description: "",
    campaignId: "",
    discountType: "PERCENTAGE" as "PERCENTAGE" | "FLAT",
    discountValue: "15",
    minOrderRupees: "1499",
    maxDiscountRupees: "1500",
    usageLimit: "500",
    perUserLimit: "2",
    customerEligibility: "ALL" as "ALL" | "NEW_CUSTOMERS" | "REGISTERED_ONLY",
    applicableCategoryIds: [] as string[],
    applicableProductIds: [] as string[],
    startsAt: today,
    endsAt: twoWeeksLater,
    isActive: true,
  });

  const load = async () => {
    setLoading(true);
    try {
      const [cRes, pRes] = await Promise.all([
        fetch("/api/admin/campaigns", { cache: "no-store" }),
        fetch("/api/admin/coupons", { cache: "no-store" }),
      ]);
      if (cRes.ok) {
        const cData = await cRes.json();
        setCampaigns(cData.campaigns || []);
        setCategories(cData.categories || []);
        setProducts(cData.products || []);
      }
      if (pRes.ok) {
        setCoupons((await pRes.json()).coupons || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const notify = (kind: "ok" | "err", text: string) => {
    setBannerMsg({ kind, text });
    setTimeout(() => setBannerMsg(null), 5000);
  };

  const openNewCampaignModal = () => {
    setEditingCampId(null);
    setCampScope("STOREWIDE");
    setCampBannerErr(null);
    setCampProdSearch("");
    setCampForm({
      name: "",
      festivalType: "YEAR_END",
      description: "",
      badgeText: "FESTIVAL SPECIAL",
      bannerImageDesktop: "/images/placeholders/promo-festive.svg",
      bannerImageMobile: "/images/placeholders/promo-festive.svg",
      discountType: "PERCENTAGE",
      discountValue: "20",
      couponCode: "",
      minOrderRupees: "0",
      maxDiscountRupees: "",
      usageLimit: "",
      perUserLimit: "2",
      customerEligibility: "ALL",
      applicableCategoryIds: [],
      applicableProductIds: [],
      startsAt: today,
      endsAt: twoWeeksLater,
      isActive: true,
    });
    setCampModalOpen(true);
  };

  const openEditCampaignModal = (c: CampaignRow, duplicate = false) => {
    const linkedCoupon =
      c.coupons?.find((cp) => cp.code === c.couponCode) || c.coupons?.[0] || null;
    const scope: ScopeMode =
      c.applicableProductIds?.length > 0
        ? "PRODUCTS"
        : c.applicableCategoryIds?.length > 0
        ? "CATEGORIES"
        : "STOREWIDE";
    setEditingCampId(duplicate ? null : c.id);
    setCampScope(scope);
    setCampBannerErr(null);
    setCampProdSearch("");
    setCampForm({
      name: duplicate ? `${c.name} (Copy)` : c.name,
      festivalType: c.festivalType,
      description: c.description || "",
      badgeText: c.badgeText || "FESTIVAL SPECIAL",
      bannerImageDesktop: c.bannerImageDesktop || "/images/placeholders/promo-festive.svg",
      bannerImageMobile: c.bannerImageMobile || "/images/placeholders/promo-festive.svg",
      discountType: c.discountType || "PERCENTAGE",
      discountValue:
        c.discountType === "FLAT"
          ? String(Math.round((c.discountValue || 0) / 100))
          : String(c.discountValue || 0),
      couponCode: duplicate ? (c.couponCode ? `${c.couponCode}2` : "") : c.couponCode || "",
      minOrderRupees: linkedCoupon ? String(Math.round(linkedCoupon.minOrderPaise / 100)) : "0",
      maxDiscountRupees: linkedCoupon?.maxDiscountPaise
        ? String(Math.round(linkedCoupon.maxDiscountPaise / 100))
        : "",
      usageLimit: linkedCoupon?.usageLimit ? String(linkedCoupon.usageLimit) : "",
      perUserLimit: String(linkedCoupon?.perUserLimit || 2),
      customerEligibility: linkedCoupon?.customerEligibility || "ALL",
      applicableCategoryIds: c.applicableCategoryIds || [],
      applicableProductIds: c.applicableProductIds || [],
      startsAt: duplicate ? today : c.startsAt.slice(0, 10),
      endsAt: duplicate ? twoWeeksLater : c.endsAt.slice(0, 10),
      isActive: c.isActive,
    });
    setCampModalOpen(true);
  };

  const handleSaveCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setCampSaving(true);
    try {
      const catIds = campScope === "CATEGORIES" ? campForm.applicableCategoryIds : [];
      const prodIds = campScope === "PRODUCTS" ? campForm.applicableProductIds : [];

      const payload = {
        ...(editingCampId ? { id: editingCampId } : {}),
        name: campForm.name.trim(),
        festivalType: campForm.festivalType,
        description: campForm.description.trim(),
        badgeText: campForm.badgeText.trim(),
        bannerImageDesktop: campForm.bannerImageDesktop.trim(),
        bannerImageMobile: campForm.bannerImageMobile.trim(),
        discountType: campForm.discountType,
        discountValue: Number(campForm.discountValue) || 0,
        couponCode: campForm.couponCode.trim().toUpperCase(),
        minOrderRupees: Number(campForm.minOrderRupees || 0),
        maxDiscountRupees: campForm.maxDiscountRupees
          ? Number(campForm.maxDiscountRupees)
          : null,
        usageLimit: campForm.usageLimit ? Number(campForm.usageLimit) : null,
        perUserLimit: Math.max(1, Number(campForm.perUserLimit || 1)),
        customerEligibility: campForm.customerEligibility,
        applicableCategoryIds: catIds,
        applicableProductIds: prodIds,
        startsAt: campForm.startsAt,
        endsAt: campForm.endsAt,
        isActive: campForm.isActive,
      };

      const res = await fetch("/api/admin/campaigns", {
        method: editingCampId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        notify("err", data.error || "Could not save campaign.");
      } else {
        setCampModalOpen(false);
        notify(
          "ok",
          editingCampId
            ? `Updated campaign "${campForm.name}" — changes are live on /offers.`
            : `Created campaign "${campForm.name}" — live on /offers.`
        );
        await load();
      }
    } finally {
      setCampSaving(false);
    }
  };

  const openNewCouponModal = () => {
    setEditingCouponId(null);
    setCoupScope("STOREWIDE");
    setCoupProdSearch("");
    setCoupForm({
      code: "",
      title: "",
      description: "",
      campaignId: "",
      discountType: "PERCENTAGE",
      discountValue: "15",
      minOrderRupees: "1499",
      maxDiscountRupees: "1500",
      usageLimit: "500",
      perUserLimit: "2",
      customerEligibility: "ALL",
      applicableCategoryIds: [],
      applicableProductIds: [],
      startsAt: today,
      endsAt: twoWeeksLater,
      isActive: true,
    });
    setCoupModalOpen(true);
  };

  const openEditCouponModal = (cp: CouponSummary) => {
    const scope: ScopeMode =
      (cp.applicableProductIds?.length || 0) > 0
        ? "PRODUCTS"
        : (cp.applicableCategoryIds?.length || 0) > 0
        ? "CATEGORIES"
        : "STOREWIDE";
    setEditingCouponId(cp.id);
    setCoupScope(scope);
    setCoupProdSearch("");
    setCoupForm({
      code: cp.code,
      title: cp.title,
      description: cp.description || "",
      campaignId: cp.campaignId || "",
      discountType: cp.discountType,
      discountValue:
        cp.discountType === "FLAT"
          ? String(Math.round(cp.discountValue / 100))
          : String(cp.discountValue),
      minOrderRupees: String(Math.round(cp.minOrderPaise / 100)),
      maxDiscountRupees: cp.maxDiscountPaise ? String(Math.round(cp.maxDiscountPaise / 100)) : "",
      usageLimit: cp.usageLimit ? String(cp.usageLimit) : "",
      perUserLimit: String(cp.perUserLimit || 1),
      customerEligibility: cp.customerEligibility || "ALL",
      applicableCategoryIds: cp.applicableCategoryIds || [],
      applicableProductIds: cp.applicableProductIds || [],
      startsAt: cp.startsAt.slice(0, 10),
      endsAt: cp.endsAt.slice(0, 10),
      isActive: cp.isActive,
    });
    setCoupModalOpen(true);
  };

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCoupSaving(true);
    try {
      const payload = {
        ...(editingCouponId ? { id: editingCouponId } : {}),
        code: coupForm.code.trim().toUpperCase(),
        title: coupForm.title.trim(),
        description: coupForm.description.trim() || undefined,
        campaignId: coupForm.campaignId || null,
        discountType: coupForm.discountType,
        discountValue: Math.max(1, Math.round(Number(coupForm.discountValue) || 0)),
        isFlatInRupees: true,
        minOrderRupees: Number(coupForm.minOrderRupees || 0),
        maxDiscountRupees: coupForm.maxDiscountRupees ? Number(coupForm.maxDiscountRupees) : null,
        usageLimit: coupForm.usageLimit ? Number(coupForm.usageLimit) : null,
        perUserLimit: Math.max(1, Number(coupForm.perUserLimit || 1)),
        customerEligibility: coupForm.customerEligibility,
        applicableCategoryIds:
          coupScope === "CATEGORIES" ? coupForm.applicableCategoryIds : [],
        applicableProductIds:
          coupScope === "PRODUCTS" ? coupForm.applicableProductIds : [],
        startsAt: coupForm.startsAt,
        endsAt: coupForm.endsAt,
        isActive: coupForm.isActive,
      };

      const res = await fetch("/api/admin/coupons", {
        method: editingCouponId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        notify("err", data.error || "Could not save coupon.");
      } else {
        setCoupModalOpen(false);
        notify(
          "ok",
          editingCouponId
            ? `Updated coupon ${payload.code}.`
            : `Created coupon ${payload.code}.`
        );
        await load();
      }
    } finally {
      setCoupSaving(false);
    }
  };

  const handleUploadCampaignBanner = async (
    file: File,
    field: "bannerImageDesktop" | "bannerImageMobile"
  ) => {
    setCampBannerErr(null);
    const slot = field === "bannerImageDesktop" ? "banner-desktop" : "banner-mobile";
    const check = await validateMediaFileClient(file, slot);
    if (!check.valid) {
      setCampBannerErr(check.error);
      return;
    }
    const fd = new FormData();
    fd.append("file", file);
    fd.append("folder", "campaigns");
    fd.append("purpose", slot);
    const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
    const data = await res.json();
    if (res.ok && data.url) {
      setCampForm((prev) => ({ ...prev, [field]: data.url }));
    } else {
      setCampBannerErr(data.error || "Banner upload failed.");
    }
  };

  const executeConfirmDelete = async () => {
    if (!confirmDelete) return;
    const url =
      confirmDelete.kind === "campaign"
        ? `/api/admin/campaigns?id=${confirmDelete.id}`
        : `/api/admin/coupons?id=${confirmDelete.id}`;
    const res = await fetch(url, { method: "DELETE" });
    if (res.ok) {
      notify("ok", `Deleted "${confirmDelete.label}".`);
      setConfirmDelete(null);
      await load();
    } else {
      notify("err", "Could not delete item.");
    }
  };

  const stats = useMemo(() => {
    const live = campaigns.filter((c) => getCampaignLiveState(c) === "LIVE").length;
    const scheduled = campaigns.filter((c) => getCampaignLiveState(c) === "SCHEDULED").length;
    const paused = campaigns.filter((c) => getCampaignLiveState(c) === "PAUSED").length;
    const activeCoupons = coupons.filter((c) => c.isActive).length;
    const redemptions = coupons.reduce((s, c) => s + (c.usedCount || 0), 0);
    return { live, scheduled, paused, activeCoupons, redemptions };
  }, [campaigns, coupons]);

  const filteredCampaigns = useMemo(() => {
    return campaigns.filter((c) => {
      const state = getCampaignLiveState(c);
      if (statusFilter !== "ALL" && state !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${c.name} ${c.festivalType} ${c.couponCode || ""} ${c.badgeText || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [campaigns, statusFilter, searchQuery]);

  const filteredCoupons = useMemo(() => {
    if (!searchQuery.trim()) return coupons;
    const q = searchQuery.trim().toLowerCase();
    return coupons.filter((cp) =>
      `${cp.code} ${cp.title} ${cp.campaign?.name || ""}`.toLowerCase().includes(q)
    );
  }, [coupons, searchQuery]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-mythria-stone pb-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-mythria-gold">
            PROMOTIONS CONTROL STUDIO
          </p>
          <h1 className="font-editorial text-4xl font-medium">Offers, Campaigns &amp; Coupons</h1>
          <p className="mt-1 text-xs text-mythria-muted">
            Full control over festival discounts, eligible categories/products, promo banners, coupon limits, and active schedules.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/offers"
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded border border-mythria-stone bg-white px-3.5 py-2 text-xs font-semibold hover:bg-mythria-sand"
          >
            <ExternalLink className="h-3.5 w-3.5 text-mythria-gold" />
            View Live Offers Page
          </Link>
          <Link
            href="/admin/seasonal-theme"
            className="inline-flex items-center gap-1.5 rounded bg-mythria-obsidian px-4 py-2 text-xs font-semibold text-white hover:bg-mythria-charcoal"
          >
            <Palette className="h-3.5 w-3.5 text-mythria-gold-light" />
            Seasonal Theme Manager
          </Link>
        </div>
      </div>

      {/* KPI Summary Bar */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-lg border border-mythria-stone bg-white p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-mythria-muted">Live Campaigns</p>
          <p className="mt-1 font-editorial text-3xl font-semibold text-emerald-700">{stats.live}</p>
        </div>
        <div className="rounded-lg border border-mythria-stone bg-white p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-mythria-muted">Scheduled</p>
          <p className="mt-1 font-editorial text-3xl font-semibold text-amber-700">{stats.scheduled}</p>
        </div>
        <div className="rounded-lg border border-mythria-stone bg-white p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-mythria-muted">Paused</p>
          <p className="mt-1 font-editorial text-3xl font-semibold text-stone-600">{stats.paused}</p>
        </div>
        <div className="rounded-lg border border-mythria-stone bg-white p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-mythria-muted">Active Coupons</p>
          <p className="mt-1 font-editorial text-3xl font-semibold text-mythria-obsidian">{stats.activeCoupons}</p>
        </div>
        <div className="col-span-2 rounded-lg border border-mythria-stone bg-white p-4 sm:col-span-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-mythria-muted">Total Uses</p>
          <p className="mt-1 font-editorial text-3xl font-semibold text-mythria-gold">{stats.redemptions}</p>
        </div>
      </div>

      {bannerMsg && (
        <div
          className={`flex items-center justify-between rounded-lg border px-4 py-3 text-xs font-medium ${
            bannerMsg.kind === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          <span>{bannerMsg.text}</span>
          <button type="button" onClick={() => setBannerMsg(null)} className="opacity-70 hover:opacity-100">
            Dismiss
          </button>
        </div>
      )}

      {/* Primary Switcher & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-mythria-stone bg-white p-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("campaigns")}
            className={`inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold transition ${
              activeTab === "campaigns"
                ? "bg-mythria-obsidian text-white"
                : "bg-mythria-ivory text-mythria-charcoal hover:bg-mythria-sand"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" /> Festival &amp; Offer Campaigns ({campaigns.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("coupons")}
            className={`inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold transition ${
              activeTab === "coupons"
                ? "bg-mythria-obsidian text-white"
                : "bg-mythria-ivory text-mythria-charcoal hover:bg-mythria-sand"
            }`}
          >
            <Tag className="h-3.5 w-3.5" /> Coupon Codes &amp; Rules ({coupons.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-mythria-muted" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search offers or codes..."
              className="w-48 rounded border border-mythria-stone bg-mythria-ivory/60 py-1.5 pl-8 pr-3 text-xs sm:w-56"
            />
          </div>
          {activeTab === "campaigns" ? (
            <button
              type="button"
              onClick={openNewCampaignModal}
              className="inline-flex items-center gap-1.5 rounded bg-mythria-gold px-4 py-2 text-xs font-semibold text-white hover:bg-mythria-obsidian"
            >
              <Plus className="h-3.5 w-3.5" /> New Campaign Offer
            </button>
          ) : (
            <button
              type="button"
              onClick={openNewCouponModal}
              className="inline-flex items-center gap-1.5 rounded bg-mythria-gold px-4 py-2 text-xs font-semibold text-white hover:bg-mythria-obsidian"
            >
              <Plus className="h-3.5 w-3.5" /> New Coupon Code
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: CAMPAIGNS */}
      {activeTab === "campaigns" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {(
              [
                ["ALL", "All Campaigns"],
                ["LIVE", "Live Now"],
                ["SCHEDULED", "Scheduled"],
                ["PAUSED", "Paused"],
                ["EXPIRED", "Expired"],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setStatusFilter(k)}
                className={`rounded-full border px-3.5 py-1 font-semibold ${
                  statusFilter === k
                    ? "border-mythria-obsidian bg-mythria-obsidian text-white"
                    : "border-mythria-stone bg-white text-mythria-charcoal hover:bg-mythria-sand"
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="rounded-lg border border-mythria-stone bg-white p-10 text-center text-xs text-mythria-muted">
              Loading campaigns...
            </div>
          ) : filteredCampaigns.length === 0 ? (
            <div className="rounded-lg border border-dashed border-mythria-stone bg-white p-12 text-center space-y-3">
              <p className="font-editorial text-2xl">No Offer Campaigns Match This Filter</p>
              <p className="text-xs text-mythria-muted">
                Create a festival or clearance campaign to highlight discounts on the storefront and auto-generate promo codes.
              </p>
              <button
                type="button"
                onClick={openNewCampaignModal}
                className="inline-flex items-center gap-1.5 rounded bg-mythria-obsidian px-5 py-2.5 text-xs font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" /> Create Offer Campaign
              </button>
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {filteredCampaigns.map((c) => {
                const liveState = getCampaignLiveState(c);
                const discountTag =
                  c.discountValue > 0
                    ? c.discountType === "PERCENTAGE"
                      ? `${c.discountValue}% OFF`
                      : `${formatINR(c.discountValue)} OFF`
                    : "No Discount Set";
                const stateStyle =
                  liveState === "LIVE"
                    ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                    : liveState === "SCHEDULED"
                    ? "bg-amber-100 text-amber-800 border-amber-200"
                    : liveState === "EXPIRED"
                    ? "bg-stone-200 text-stone-700 border-stone-300"
                    : "bg-red-50 text-red-700 border-red-200";
                const scopeSummary =
                  c.applicableProductIds?.length > 0
                    ? `${c.applicableProductIds.length} Specific Product(s)`
                    : c.applicableCategoryIds?.length > 0
                    ? `${c.applicableCategoryIds.length} Selected Category(ies)`
                    : "Entire Store (All Products)";

                return (
                  <div
                    key={c.id}
                    className="flex flex-col justify-between rounded-xl border border-mythria-stone bg-white p-5 shadow-sm space-y-4 text-xs"
                  >
                    <div className="flex gap-4">
                      {c.bannerImageDesktop && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={c.bannerImageDesktop}
                          alt={c.name}
                          className="hidden h-20 w-28 shrink-0 rounded-lg border border-mythria-stone object-cover sm:block bg-mythria-sand"
                        />
                      )}
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${stateStyle}`}>
                            {liveState}
                          </span>
                          <span className="rounded bg-mythria-sand px-2 py-0.5 text-[10px] font-bold">
                            {c.festivalType.replace(/_/g, " ")}
                          </span>
                          <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                            {discountTag}
                          </span>
                          {c.couponCode && (
                            <span className="rounded border border-dashed border-mythria-gold px-2 py-0.5 font-mono text-[10px] font-bold text-mythria-gold">
                              CODE: {c.couponCode}
                            </span>
                          )}
                        </div>
                        <h3 className="font-editorial text-2xl font-medium leading-tight text-mythria-obsidian">
                          {c.name}
                        </h3>
                        {c.description && (
                          <p className="line-clamp-2 text-mythria-muted">{c.description}</p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-lg bg-mythria-ivory/80 p-3 text-[11px]">
                      <div>
                        <span className="block text-[10px] uppercase text-mythria-muted">Offer Dates</span>
                        <span className="font-semibold">
                          {new Date(c.startsAt).toLocaleDateString("en-IN")} –{" "}
                          {new Date(c.endsAt).toLocaleDateString("en-IN")}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase text-mythria-muted">Applies To</span>
                        <span className="font-semibold">{scopeSummary}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-mythria-stone/70 pt-3">
                      <Link
                        href={`/offers?campaign=${encodeURIComponent(c.slug)}`}
                        target="_blank"
                        className="inline-flex items-center gap-1 font-semibold text-amber-800 hover:underline"
                      >
                        Preview on Store <ExternalLink className="h-3 w-3" />
                      </Link>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditCampaignModal(c, false)}
                          className="inline-flex items-center gap-1 rounded border border-mythria-stone bg-white px-2.5 py-1.5 font-semibold hover:bg-mythria-sand"
                        >
                          <Edit className="h-3 w-3" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditCampaignModal(c, true)}
                          className="inline-flex items-center gap-1 rounded border border-mythria-stone bg-white px-2.5 py-1.5 font-semibold hover:bg-mythria-sand"
                          title="Duplicate this campaign"
                        >
                          <Copy className="h-3 w-3" /> Duplicate
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch("/api/admin/campaigns", {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ id: c.id, isActive: !c.isActive }),
                            });
                            load();
                          }}
                          className={`rounded px-3 py-1.5 font-semibold ${
                            c.isActive
                              ? "bg-mythria-sage text-white"
                              : "bg-mythria-sand text-mythria-charcoal"
                          }`}
                        >
                          {c.isActive ? "Active" : "Paused"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({ kind: "campaign", id: c.id, label: c.name })
                          }
                          className="rounded border border-red-200 p-1.5 text-mythria-terracotta hover:bg-red-50"
                          title="Delete campaign"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: COUPONS */}
      {activeTab === "coupons" && (
        <div className="overflow-x-auto rounded-xl border border-mythria-stone bg-white shadow-sm">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-mythria-stone bg-mythria-sand/60">
                <th className="p-3.5">Coupon Code &amp; Title</th>
                <th className="p-3.5">Discount</th>
                <th className="p-3.5">Min Order / Cap</th>
                <th className="p-3.5">Scope &amp; Eligibility</th>
                <th className="p-3.5">Validity</th>
                <th className="p-3.5">Usage</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-mythria-stone/50">
              {filteredCoupons.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center text-mythria-muted">
                    No coupon codes found. Click <strong>New Coupon Code</strong> to add one.
                  </td>
                </tr>
              ) : (
                filteredCoupons.map((cp) => {
                  const scopeText =
                    (cp.applicableProductIds?.length || 0) > 0
                      ? `${cp.applicableProductIds?.length} Product(s)`
                      : (cp.applicableCategoryIds?.length || 0) > 0
                      ? `${cp.applicableCategoryIds?.length} Category(ies)`
                      : "All Products";
                  return (
                    <tr key={cp.id} className="hover:bg-mythria-ivory/40">
                      <td className="p-3.5">
                        <span className="inline-block rounded border border-dashed border-mythria-gold bg-amber-50/70 px-2 py-0.5 font-mono font-bold text-mythria-obsidian">
                          {cp.code}
                        </span>
                        <p className="mt-1 font-medium text-mythria-charcoal">{cp.title}</p>
                        {cp.campaign && (
                          <p className="text-[10px] text-mythria-muted">
                            Linked: {cp.campaign.name}
                          </p>
                        )}
                      </td>
                      <td className="p-3.5 font-bold">
                        {cp.discountType === "PERCENTAGE"
                          ? `${cp.discountValue}% OFF`
                          : `${formatINR(cp.discountValue)} OFF`}
                      </td>
                      <td className="p-3.5">
                        <p>Min: {formatINR(cp.minOrderPaise)}</p>
                        <p className="text-[11px] text-mythria-muted">
                          Cap: {cp.maxDiscountPaise ? formatINR(cp.maxDiscountPaise) : "No Cap"}
                        </p>
                      </td>
                      <td className="p-3.5">
                        <p className="font-medium">{scopeText}</p>
                        <p className="text-[10px] text-mythria-muted">
                          {cp.customerEligibility === "NEW_CUSTOMERS"
                            ? "New Customers Only"
                            : cp.customerEligibility === "REGISTERED_ONLY"
                            ? "Signed-In Only"
                            : "All Customers"}{" "}
                          · {cp.perUserLimit || 1}/user
                        </p>
                      </td>
                      <td className="p-3.5 text-[11px]">
                        <p>{new Date(cp.startsAt).toLocaleDateString("en-IN")}</p>
                        <p className="text-mythria-muted">
                          to {new Date(cp.endsAt).toLocaleDateString("en-IN")}
                        </p>
                      </td>
                      <td className="p-3.5 font-semibold">
                        {cp.usedCount} / {cp.usageLimit ?? "∞"}
                      </td>
                      <td className="p-3.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch("/api/admin/coupons", {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ id: cp.id, isActive: !cp.isActive }),
                            });
                            load();
                          }}
                          className={`rounded px-2.5 py-1 text-[10px] font-bold ${
                            cp.isActive
                              ? "bg-mythria-sage text-white"
                              : "bg-mythria-sand text-mythria-charcoal"
                          }`}
                        >
                          {cp.isActive ? "ACTIVE" : "PAUSED"}
                        </button>
                      </td>
                      <td className="p-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditCouponModal(cp)}
                            className="inline-flex items-center gap-1 rounded border border-mythria-stone bg-white px-2.5 py-1 font-semibold hover:bg-mythria-sand"
                          >
                            <Edit className="h-3 w-3" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDelete({ kind: "coupon", id: cp.id, label: cp.code })
                            }
                            className="rounded border border-red-200 p-1 text-mythria-terracotta hover:bg-red-50"
                            title="Delete coupon"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* MODAL 1: FULL CAMPAIGN CONTROL EDITOR */}
      {campModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <form
            onSubmit={handleSaveCampaign}
            className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-5 text-xs"
          >
            <div className="flex items-center justify-between border-b border-mythria-stone pb-3">
              <div>
                <h2 className="font-editorial text-2xl font-medium">
                  {editingCampId ? "Edit Offer Campaign" : "Create Offer / Festival Campaign"}
                </h2>
                <p className="text-[11px] text-mythria-muted">
                  Configure offer details, eligible products/categories, linked coupon limits, banner media, and schedule dates.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCampModalOpen(false)}
                className="rounded p-1 hover:bg-mythria-sand"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Section 1: Identity & Status */}
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block font-semibold">Festival / Occasion *</label>
                <select
                  value={campForm.festivalType}
                  onChange={(e) => setCampForm({ ...campForm, festivalType: e.target.value })}
                  className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
                >
                  {FESTIVALS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block font-semibold">Campaign Title *</label>
                <input
                  required
                  placeholder="e.g. Pongal Mega Savings — Flat 20% Off"
                  value={campForm.name}
                  onChange={(e) => setCampForm({ ...campForm, name: e.target.value })}
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Badge Label</label>
                <input
                  placeholder="FESTIVAL SPECIAL"
                  value={campForm.badgeText}
                  onChange={(e) => setCampForm({ ...campForm, badgeText: e.target.value })}
                  className="w-full rounded border border-mythria-stone px-3 py-2 uppercase"
                />
              </div>
              <div className="sm:col-span-2 flex items-end pb-1">
                <label className="flex cursor-pointer items-center gap-2 rounded border border-mythria-stone bg-mythria-ivory px-3 py-2 font-semibold w-full">
                  <input
                    type="checkbox"
                    checked={campForm.isActive}
                    onChange={(e) => setCampForm({ ...campForm, isActive: e.target.checked })}
                  />
                  Campaign Active / Published on Storefront
                </label>
              </div>
              <div className="sm:col-span-3">
                <label className="mb-1 block font-semibold">Customer Description</label>
                <textarea
                  rows={2}
                  placeholder="Shown on the /offers banner card to explain the deal to customers..."
                  value={campForm.description}
                  onChange={(e) => setCampForm({ ...campForm, description: e.target.value })}
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>
            </div>

            {/* Section 2: Discount & Linked Promo Code Controls */}
            <div className="rounded-xl border border-mythria-stone bg-mythria-ivory/60 p-4 space-y-3">
              <p className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-mythria-obsidian">
                <Percent className="h-3.5 w-3.5 text-mythria-gold" /> Discount &amp; Promo Code Controls
              </p>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-semibold">Discount Type</label>
                  <select
                    value={campForm.discountType}
                    onChange={(e) =>
                      setCampForm({
                        ...campForm,
                        discountType: e.target.value as "PERCENTAGE" | "FLAT",
                      })
                    }
                    className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
                  >
                    <option value="PERCENTAGE">Percentage (%)</option>
                    <option value="FLAT">Flat Discount (₹)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold">
                    {campForm.discountType === "PERCENTAGE" ? "Discount % *" : "Flat Amount (₹) *"}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={campForm.discountType === "PERCENTAGE" ? 90 : 100000}
                    value={campForm.discountValue}
                    onChange={(e) => setCampForm({ ...campForm, discountValue: e.target.value })}
                    className="w-full rounded border border-mythria-stone bg-white px-3 py-2 font-semibold"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Promo Code (Optional)</label>
                  <input
                    placeholder="e.g. PONGAL20"
                    value={campForm.couponCode}
                    onChange={(e) =>
                      setCampForm({ ...campForm, couponCode: e.target.value.toUpperCase() })
                    }
                    className="w-full rounded border border-mythria-stone bg-white px-3 py-2 font-mono uppercase"
                  />
                </div>
              </div>

              {campForm.couponCode.trim() && (
                <div className="grid gap-3 border-t border-mythria-stone/70 pt-3 sm:grid-cols-5">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold">Min Order (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={campForm.minOrderRupees}
                      onChange={(e) => setCampForm({ ...campForm, minOrderRupees: e.target.value })}
                      className="w-full rounded border border-mythria-stone bg-white px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold">Max Discount (₹)</label>
                    <input
                      type="number"
                      min={0}
                      placeholder="No Cap"
                      value={campForm.maxDiscountRupees}
                      onChange={(e) =>
                        setCampForm({ ...campForm, maxDiscountRupees: e.target.value })
                      }
                      className="w-full rounded border border-mythria-stone bg-white px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold">Total Limit</label>
                    <input
                      type="number"
                      min={1}
                      placeholder="Unlimited"
                      value={campForm.usageLimit}
                      onChange={(e) => setCampForm({ ...campForm, usageLimit: e.target.value })}
                      className="w-full rounded border border-mythria-stone bg-white px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold">Uses / Customer</label>
                    <input
                      type="number"
                      min={1}
                      value={campForm.perUserLimit}
                      onChange={(e) => setCampForm({ ...campForm, perUserLimit: e.target.value })}
                      className="w-full rounded border border-mythria-stone bg-white px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold">Who Can Use</label>
                    <select
                      value={campForm.customerEligibility}
                      onChange={(e) =>
                        setCampForm({
                          ...campForm,
                          customerEligibility: e.target.value as
                            | "ALL"
                            | "NEW_CUSTOMERS"
                            | "REGISTERED_ONLY",
                        })
                      }
                      className="w-full rounded border border-mythria-stone bg-white px-2 py-1.5"
                    >
                      <option value="ALL">All Customers</option>
                      <option value="NEW_CUSTOMERS">New Customers</option>
                      <option value="REGISTERED_ONLY">Signed-In Users</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            {/* Section 3: Eligibility Scope */}
            <div className="rounded-xl border border-mythria-stone bg-mythria-ivory/60 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold uppercase tracking-wider text-mythria-obsidian">
                  Eligible Products Scope
                </p>
                <div className="flex gap-1.5">
                  {(
                    [
                      ["STOREWIDE", "Entire Store"],
                      ["CATEGORIES", "Selected Categories"],
                      ["PRODUCTS", "Specific Products"],
                    ] as const
                  ).map(([mode, lbl]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setCampScope(mode)}
                      className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${
                        campScope === mode
                          ? "border-mythria-obsidian bg-mythria-obsidian text-white"
                          : "border-mythria-stone bg-white hover:bg-mythria-sand"
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              {campScope === "STOREWIDE" && (
                <p className="rounded border border-mythria-stone/60 bg-white p-3 text-[11px] text-mythria-muted">
                  This offer applies to <strong>every published product</strong> across your store.
                </p>
              )}

              {campScope === "CATEGORIES" && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span>
                      Selected: <strong>{campForm.applicableCategoryIds.length}</strong> category(ies)
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setCampForm((prev) => ({
                            ...prev,
                            applicableCategoryIds: categories.map((c) => c.id),
                          }))
                        }
                        className="font-semibold text-mythria-gold hover:underline"
                      >
                        Select All
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setCampForm((prev) => ({ ...prev, applicableCategoryIds: [] }))
                        }
                        className="font-semibold text-mythria-muted hover:underline"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                  <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto rounded border border-mythria-stone/70 bg-white p-2.5">
                    {categories.map((cat) => {
                      const checked = campForm.applicableCategoryIds.includes(cat.id);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() =>
                            setCampForm((prev) => ({
                              ...prev,
                              applicableCategoryIds: checked
                                ? prev.applicableCategoryIds.filter((id) => id !== cat.id)
                                : [...prev.applicableCategoryIds, cat.id],
                            }))
                          }
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                            checked
                              ? "border-mythria-obsidian bg-mythria-obsidian text-white"
                              : "border-mythria-stone bg-mythria-ivory hover:bg-mythria-sand"
                          }`}
                        >
                          {checked ? "✓ " : ""}
                          {cat.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {campScope === "PRODUCTS" && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px]">
                      Selected: <strong>{campForm.applicableProductIds.length}</strong> product(s)
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="search"
                        value={campProdSearch}
                        onChange={(e) => setCampProdSearch(e.target.value)}
                        placeholder="Search product or SKU..."
                        className="w-48 rounded border border-mythria-stone bg-white px-2.5 py-1 text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setCampForm((prev) => ({ ...prev, applicableProductIds: [] }))
                        }
                        className="font-semibold text-mythria-muted hover:underline"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                  <div className="max-h-44 space-y-1 overflow-y-auto rounded border border-mythria-stone/70 bg-white p-2">
                    {products
                      .filter(
                        (p) =>
                          !campProdSearch.trim() ||
                          `${p.name} ${p.skuPrefix}`
                            .toLowerCase()
                            .includes(campProdSearch.trim().toLowerCase())
                      )
                      .map((p) => {
                        const checked = campForm.applicableProductIds.includes(p.id);
                        return (
                          <label
                            key={p.id}
                            className="flex cursor-pointer items-center justify-between rounded border border-mythria-stone/50 px-2.5 py-1.5 hover:bg-mythria-ivory"
                          >
                            <span className="flex items-center gap-2 truncate">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setCampForm((prev) => ({
                                    ...prev,
                                    applicableProductIds: checked
                                      ? prev.applicableProductIds.filter((id) => id !== p.id)
                                      : [...prev.applicableProductIds, p.id],
                                  }))
                                }
                              />
                              <span className="truncate font-medium">{p.name}</span>
                            </span>
                            <span className="ml-2 shrink-0 font-mono text-[10px] text-mythria-muted">
                              {p.skuPrefix} · {formatINR(p.sellingPricePaise)}
                            </span>
                          </label>
                        );
                      })}
                  </div>
                </div>
              )}
            </div>

            {/* Section 4: Banner Visuals */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="font-semibold">Desktop Banner Image</label>
                  <label className="inline-flex cursor-pointer items-center gap-1 font-semibold text-mythria-gold hover:underline">
                    <Upload className="h-3 w-3" /> Upload
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (f) handleUploadCampaignBanner(f, "bannerImageDesktop");
                      }}
                    />
                  </label>
                </div>
                <input
                  value={campForm.bannerImageDesktop}
                  onChange={(e) =>
                    setCampForm({ ...campForm, bannerImageDesktop: e.target.value })
                  }
                  className="w-full rounded border border-mythria-stone px-3 py-1.5"
                />
                <p className="mt-1 text-[10px] text-mythria-muted">
                  {MEDIA_CRITERIA["banner-desktop"].hint}
                </p>
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="font-semibold">Mobile Banner Image</label>
                  <label className="inline-flex cursor-pointer items-center gap-1 font-semibold text-mythria-gold hover:underline">
                    <Upload className="h-3 w-3" /> Upload
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (f) handleUploadCampaignBanner(f, "bannerImageMobile");
                      }}
                    />
                  </label>
                </div>
                <input
                  value={campForm.bannerImageMobile}
                  onChange={(e) =>
                    setCampForm({ ...campForm, bannerImageMobile: e.target.value })
                  }
                  className="w-full rounded border border-mythria-stone px-3 py-1.5"
                />
              </div>
              {campBannerErr && (
                <p className="sm:col-span-2 text-[11px] font-semibold text-mythria-terracotta">
                  {campBannerErr}
                </p>
              )}
            </div>

            {/* Section 5: Schedule Dates */}
            <div className="rounded-xl border border-mythria-stone bg-mythria-ivory/60 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 font-bold uppercase tracking-wider">
                  <Calendar className="h-3.5 w-3.5 text-mythria-gold" /> Schedule Validity
                </p>
                <div className="flex gap-1.5">
                  {[
                    ["7 Days", 7],
                    ["14 Days", 14],
                    ["30 Days", 30],
                  ].map(([lbl, days]) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() =>
                        setCampForm((prev) => ({
                          ...prev,
                          endsAt: addDaysIso(prev.startsAt || today, Number(days)),
                        }))
                      }
                      className="rounded border border-mythria-stone bg-white px-2.5 py-0.5 text-[10px] font-semibold hover:bg-mythria-sand"
                    >
                      +{lbl}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold">Start Date *</label>
                  <input
                    required
                    type="date"
                    value={campForm.startsAt}
                    onChange={(e) => setCampForm({ ...campForm, startsAt: e.target.value })}
                    className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">End Date *</label>
                  <input
                    required
                    type="date"
                    value={campForm.endsAt}
                    onChange={(e) => setCampForm({ ...campForm, endsAt: e.target.value })}
                    className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-mythria-stone pt-3">
              <button
                type="button"
                onClick={() => setCampModalOpen(false)}
                className="rounded border border-mythria-stone px-5 py-2.5 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={campSaving}
                className="rounded bg-mythria-obsidian px-6 py-2.5 font-semibold uppercase tracking-widest text-white disabled:opacity-50"
              >
                {campSaving
                  ? "Saving..."
                  : editingCampId
                  ? "Save Campaign Changes"
                  : "Publish Campaign"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 2: FULL COUPON CONTROL EDITOR */}
      {coupModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <form
            onSubmit={handleSaveCoupon}
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-mythria-stone pb-3">
              <div>
                <h2 className="font-editorial text-2xl font-medium">
                  {editingCouponId ? `Edit Coupon ${coupForm.code}` : "Create New Coupon Code"}
                </h2>
                <p className="text-[11px] text-mythria-muted">
                  Full control over discount amount, minimum cart value, max discount cap, per-customer limit &amp; eligible products.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCoupModalOpen(false)}
                className="rounded p-1 hover:bg-mythria-sand"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold">Coupon Code *</label>
                <input
                  required
                  placeholder="e.g. PONGAL20"
                  value={coupForm.code}
                  onChange={(e) => setCoupForm({ ...coupForm, code: e.target.value.toUpperCase() })}
                  className="w-full rounded border border-mythria-stone px-3 py-2 font-mono uppercase"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Offer Title *</label>
                <input
                  required
                  placeholder="e.g. 20% Off Pongal Special"
                  value={coupForm.title}
                  onChange={(e) => setCoupForm({ ...coupForm, title: e.target.value })}
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Link to Campaign (Optional)</label>
                <select
                  value={coupForm.campaignId}
                  onChange={(e) => setCoupForm({ ...coupForm, campaignId: e.target.value })}
                  className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
                >
                  <option value="">Standalone Coupon (No Campaign)</option>
                  {campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <label className="flex cursor-pointer items-center gap-2 rounded border border-mythria-stone bg-mythria-ivory px-3 py-2 font-semibold w-full">
                  <input
                    type="checkbox"
                    checked={coupForm.isActive}
                    onChange={(e) => setCoupForm({ ...coupForm, isActive: e.target.checked })}
                  />
                  Coupon Active
                </label>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block font-semibold">Discount Type</label>
                <select
                  value={coupForm.discountType}
                  onChange={(e) =>
                    setCoupForm({
                      ...coupForm,
                      discountType: e.target.value as "PERCENTAGE" | "FLAT",
                    })
                  }
                  className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
                >
                  <option value="PERCENTAGE">Percentage (%)</option>
                  <option value="FLAT">Flat Discount (₹)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">
                  {coupForm.discountType === "PERCENTAGE" ? "Discount % *" : "Flat ₹ Off *"}
                </label>
                <input
                  required
                  type="number"
                  min={1}
                  max={coupForm.discountType === "PERCENTAGE" ? 90 : 100000}
                  value={coupForm.discountValue}
                  onChange={(e) => setCoupForm({ ...coupForm, discountValue: e.target.value })}
                  className="w-full rounded border border-mythria-stone px-3 py-2 font-semibold"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Customer Eligibility</label>
                <select
                  value={coupForm.customerEligibility}
                  onChange={(e) =>
                    setCoupForm({
                      ...coupForm,
                      customerEligibility: e.target.value as
                        | "ALL"
                        | "NEW_CUSTOMERS"
                        | "REGISTERED_ONLY",
                    })
                  }
                  className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
                >
                  <option value="ALL">All Customers</option>
                  <option value="NEW_CUSTOMERS">New Customers Only</option>
                  <option value="REGISTERED_ONLY">Signed-In Customers Only</option>
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block font-semibold">Min Order (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={coupForm.minOrderRupees}
                  onChange={(e) => setCoupForm({ ...coupForm, minOrderRupees: e.target.value })}
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Max Discount Cap (₹)</label>
                <input
                  type="number"
                  min={0}
                  placeholder="No Cap"
                  value={coupForm.maxDiscountRupees}
                  onChange={(e) =>
                    setCoupForm({ ...coupForm, maxDiscountRupees: e.target.value })
                  }
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Total Usage Limit</label>
                <input
                  type="number"
                  min={1}
                  placeholder="Unlimited"
                  value={coupForm.usageLimit}
                  onChange={(e) => setCoupForm({ ...coupForm, usageLimit: e.target.value })}
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Uses Per Customer</label>
                <input
                  type="number"
                  min={1}
                  value={coupForm.perUserLimit}
                  onChange={(e) => setCoupForm({ ...coupForm, perUserLimit: e.target.value })}
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>
            </div>

            {/* Coupon Scope */}
            <div className="rounded-xl border border-mythria-stone bg-mythria-ivory/60 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold uppercase tracking-wider">Applicable Scope</p>
                <div className="flex gap-1.5">
                  {(
                    [
                      ["STOREWIDE", "All Products"],
                      ["CATEGORIES", "Selected Categories"],
                      ["PRODUCTS", "Specific Products"],
                    ] as const
                  ).map(([mode, lbl]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setCoupScope(mode)}
                      className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${
                        coupScope === mode
                          ? "border-mythria-obsidian bg-mythria-obsidian text-white"
                          : "border-mythria-stone bg-white"
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              {coupScope === "CATEGORIES" && (
                <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto rounded border border-mythria-stone/70 bg-white p-2">
                  {categories.map((cat) => {
                    const checked = coupForm.applicableCategoryIds.includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() =>
                          setCoupForm((prev) => ({
                            ...prev,
                            applicableCategoryIds: checked
                              ? prev.applicableCategoryIds.filter((id) => id !== cat.id)
                              : [...prev.applicableCategoryIds, cat.id],
                          }))
                        }
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                          checked
                            ? "border-mythria-obsidian bg-mythria-obsidian text-white"
                            : "border-mythria-stone bg-mythria-ivory"
                        }`}
                      >
                        {checked ? "✓ " : ""}
                        {cat.name}
                      </button>
                    );
                  })}
                </div>
              )}

              {coupScope === "PRODUCTS" && (
                <div className="space-y-1.5">
                  <input
                    type="search"
                    value={coupProdSearch}
                    onChange={(e) => setCoupProdSearch(e.target.value)}
                    placeholder="Filter products..."
                    className="w-full rounded border border-mythria-stone bg-white px-2.5 py-1.5 text-[11px]"
                  />
                  <div className="max-h-36 space-y-1 overflow-y-auto rounded border border-mythria-stone/70 bg-white p-2">
                    {products
                      .filter(
                        (p) =>
                          !coupProdSearch.trim() ||
                          `${p.name} ${p.skuPrefix}`
                            .toLowerCase()
                            .includes(coupProdSearch.trim().toLowerCase())
                      )
                      .map((p) => {
                        const checked = coupForm.applicableProductIds.includes(p.id);
                        return (
                          <label
                            key={p.id}
                            className="flex cursor-pointer items-center justify-between rounded border border-mythria-stone/50 px-2.5 py-1 hover:bg-mythria-ivory"
                          >
                            <span className="flex items-center gap-2 truncate">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setCoupForm((prev) => ({
                                    ...prev,
                                    applicableProductIds: checked
                                      ? prev.applicableProductIds.filter((id) => id !== p.id)
                                      : [...prev.applicableProductIds, p.id],
                                  }))
                                }
                              />
                              <span className="truncate font-medium">{p.name}</span>
                            </span>
                            <span className="ml-2 font-mono text-[10px] text-mythria-muted">
                              {p.skuPrefix}
                            </span>
                          </label>
                        );
                      })}
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-semibold">Valid From *</label>
                <input
                  required
                  type="date"
                  value={coupForm.startsAt}
                  onChange={(e) => setCoupForm({ ...coupForm, startsAt: e.target.value })}
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Valid Till *</label>
                <input
                  required
                  type="date"
                  value={coupForm.endsAt}
                  onChange={(e) => setCoupForm({ ...coupForm, endsAt: e.target.value })}
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-mythria-stone pt-3">
              <button
                type="button"
                onClick={() => setCoupModalOpen(false)}
                className="rounded border border-mythria-stone px-5 py-2.5 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={coupSaving}
                className="rounded bg-mythria-obsidian px-6 py-2.5 font-semibold uppercase tracking-widest text-white disabled:opacity-50"
              >
                {coupSaving
                  ? "Saving..."
                  : editingCouponId
                  ? "Save Coupon Changes"
                  : "Activate Coupon"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Delete Dialog */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-2xl space-y-4 text-xs">
            <h3 className="font-editorial text-2xl font-medium">Confirm Delete</h3>
            <p className="text-mythria-muted">
              Are you sure you want to permanently remove{" "}
              <strong className="text-mythria-obsidian">{confirmDelete.label}</strong>?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="rounded border border-mythria-stone px-4 py-2 font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeConfirmDelete}
                className="rounded bg-mythria-terracotta px-4 py-2 font-semibold text-white"
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
