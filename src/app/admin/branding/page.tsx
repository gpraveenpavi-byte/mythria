"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CheckCircle2,
  Download,
  FlaskConical,
  Link2,
  Mail,
  Megaphone,
  MessageSquare,
  MessageSquareText,
  Search,
  Send,
  Smartphone,
  Sparkles,
  Tag,
  Upload,
  Users,
} from "lucide-react";
import { formatINR } from "@/lib/currency";

type ChannelId = "SMS" | "WHATSAPP" | "EMAIL" | "PUSH";
type SegmentId =
  | "ALL_CUSTOMERS"
  | "ABANDONED_CART"
  | "HIGH_VALUE_VIP"
  | "REPEAT_BUYERS"
  | "RECENT_30D_BUYERS"
  | "NEWSLETTER_ONLY"
  | "CUSTOM_LIST";

interface CouponOption {
  id: string;
  code: string;
  title: string;
  discountType: string;
  discountValue: number;
  endsAt: string;
}

interface BroadcastLog {
  id: string;
  title: string;
  channels: ChannelId[];
  segment: SegmentId;
  couponCode: string | null;
  targetCount: number;
  sentCount: number;
  failedCount: number;
  channelBreakdown: Record<string, { target: number; sent: number; failed: number; provider?: string }>;
  status: string;
  actorName: string | null;
  sentAt: string;
}

interface AudiencePreview {
  segment: SegmentId;
  uniqueContactCount: number;
  phoneCount: number;
  emailCount: number;
  pushDeviceCount: number;
}

interface ProviderStatus {
  sms: string;
  whatsapp: string;
  email: string;
  push: string;
}

interface SubscriberRow {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  city: string;
  source: string;
  isSubscribed: boolean;
  orderCount: number;
  totalSpentPaise: number;
  joinedAt: string;
}

interface ChartSlice {
  label: string;
  count: number;
  color: string;
}

interface BrandingAnalytics {
  kpis: {
    totalContacts: number;
    activeNewsletterCount: number;
    registeredCustomerCount: number;
    totalBroadcasts: number;
    totalDelivered: number;
    deliveryRatePct: number;
    repeatBuyers: number;
    abandonedCartUsers: number;
    pushDeviceCount: number;
  };
  performanceSeries: Array<{
    label: string;
    title: string;
    targeted: number;
    delivered: number;
  }>;
  segmentBreakdown: ChartSlice[];
  locationBreakdown: ChartSlice[];
}

function SvgDonutChart({ title, slices }: { title: string; slices: ChartSlice[] }) {
  const total = slices.reduce((s, x) => s + x.count, 0);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;

  let offsetAcc = 0;
  const arcs = slices.map((s) => {
    const pct = total > 0 ? s.count / total : 0;
    const len = pct * circumference;
    const arc = { ...s, pct: Math.round(pct * 100), len, offset: offsetAcc };
    offsetAcc += len;
    return arc;
  });

  return (
    <div className="space-y-4">
      <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-700">{title}</h4>
      {total === 0 ? (
        <p className="py-8 text-center text-xs text-stone-400">No audience data yet.</p>
      ) : (
        <div className="flex flex-col items-center gap-4 sm:flex-row">
          <div className="relative h-36 w-36 shrink-0">
            <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke="#f5f5f4"
                strokeWidth="24"
              />
              {arcs.map((a) => (
                <circle
                  key={a.label}
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke={a.color}
                  strokeWidth="24"
                  strokeDasharray={`${a.len} ${circumference - a.len}`}
                  strokeDashoffset={-a.offset}
                />
              ))}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-serif text-xl font-semibold text-stone-900">{total}</span>
              <span className="text-[10px] text-stone-500">Total</span>
            </div>
          </div>

          <div className="flex-1 space-y-1.5 text-xs w-full">
            {arcs.map((a) => (
              <div key={a.label} className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: a.color }}
                  />
                  <span className="truncate text-stone-700">{a.label}</span>
                </div>
                <span className="font-mono font-semibold text-stone-900">
                  {a.pct}% ({a.count})
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

const SEGMENTS: Array<{ id: SegmentId; label: string; hint: string }> = [
  { id: "ALL_CUSTOMERS", label: "All Customers & Subscribers", hint: "Full storefront + newsletter reach" },
  { id: "ABANDONED_CART", label: "Abandoned Cart Shoppers", hint: "High-intent users with items in bag" },
  { id: "HIGH_VALUE_VIP", label: "High-Value VIPs (Rs 5,000+)", hint: "Top lifetime spend patrons" },
  { id: "REPEAT_BUYERS", label: "Repeat Buyers (2+ Orders)", hint: "Loyal returning wardrobe shoppers" },
  { id: "RECENT_30D_BUYERS", label: "Recent 30-Day Buyers", hint: "Ideal for cross-sell & styling drops" },
  { id: "NEWSLETTER_ONLY", label: "Newsletter Subscribers", hint: "Email lookbook & offer list" },
  { id: "CUSTOM_LIST", label: "Custom VIP / Test Numbers & Emails", hint: "Paste comma or line-separated contacts" },
];

const PLAYBOOK_PRESETS = [
  {
    id: "festive",
    label: "Festive Offer Drop",
    title: "Festive Atelier Edit — Exclusive Savings",
    utm: "festive_drop_2026",
    ctaLabel: "Shop Festive Edit",
    ctaUrl: "/shop",
    sms: "MYTHRIA Festive Edit is LIVE! Enjoy exclusive savings on Chanderi & handloom silhouettes. Use code {{CODE}} at checkout: {{LINK}}",
    whatsapp: "✨ *The MYTHRIA Festive Edit is Live*\n\nDiscover handcrafted kurtas, breathable linen tailoring & festive drapes.\nUse code *{{CODE}}* at checkout for privileged savings.",
    emailSubject: "The Festive Atelier Edit — Early Access Inside",
    emailBody: "Crafted for celebration.\n\nOur seasonal handloom & contemporary silhouettes are now live with an exclusive privilege for our patrons. Apply your code at checkout before pieces sell out.",
    pushTitle: "Festive Edit is Live at MYTHRIA ✨",
    pushBody: "Explore new handloom arrivals & unlock festive savings with {{CODE}}.",
  },
  {
    id: "cart",
    label: "Cart Recovery Nudge",
    title: "Your Curated MYTHRIA Bag Awaits",
    utm: "cart_recovery",
    ctaLabel: "Complete Your Order",
    ctaUrl: "/cart",
    sms: "MYTHRIA: Your selected pieces are still in your bag, and stock is limited! Complete your order now with {{CODE}}: {{LINK}}",
    whatsapp: "Still thinking it over?\n\nYour handpicked MYTHRIA styles are waiting in your bag. Sizes are moving quickly — finish checkout with *{{CODE}}*.",
    emailSubject: "Your MYTHRIA selection is reserved in your bag",
    emailBody: "Your curated pieces are still waiting in your shopping bag. Because our atelier produces small seasonal batches, popular sizes sell out rapidly.\n\nReturn to your bag and check out seamlessly.",
    pushTitle: "Pieces in your bag are selling fast",
    pushBody: "Complete your MYTHRIA checkout before your size runs out.",
  },
  {
    id: "flash",
    label: "24-Hour Flash Sale",
    title: "24-Hour Archive Privilege",
    utm: "flash_24h",
    ctaLabel: "Claim Offer Now",
    ctaUrl: "/shop?sort=discount",
    sms: "24-HR FLASH ALERT at MYTHRIA! Unlock limited-time markdowns + extra off with {{CODE}}. Ends midnight: {{LINK}}",
    whatsapp: "⏳ *24 Hours Only — MYTHRIA Archive Privilege*\n\nEnjoy limited-time festive pricing across our signature edits. Apply *{{CODE}}* before midnight.",
    emailSubject: "24 Hours Only: Extra Savings on Signature Edits",
    emailBody: "For the next 24 hours, enjoy privileged pricing across select menswear, womenswear, and ethnic tailoring.\n\nTap below to shop the edit before midnight.",
    pushTitle: "24-Hr Flash Offer Starts Now ⚡",
    pushBody: "Extra savings on MYTHRIA best sellers till midnight. Code: {{CODE}}",
  },
  {
    id: "new_drop",
    label: "New Collection Drop",
    title: "Just Dropped: Contemporary Linen & Silk",
    utm: "new_arrivals_drop",
    ctaLabel: "Explore New Arrivals",
    ctaUrl: "/shop?sort=newest",
    sms: "NEW ATELIER DROP: Explore MYTHRIA's latest handwoven linens & tailored silhouettes. Shop first: {{LINK}}",
    whatsapp: "🌿 *Just Landed at MYTHRIA*\n\nFreshly tailored breathable linens and contemporary Indian silhouettes are now online. Be the first to wear the new collection.",
    emailSubject: "Just Dropped: The New Atelier Collection",
    emailBody: "Minimal silhouettes, natural fibers, and refined Indian craftsmanship.\n\nExplore our newest arrivals crafted in limited small batches.",
    pushTitle: "New Arrivals Just Landed 🌿",
    pushBody: "Tap to preview MYTHRIA's latest contemporary collection.",
  },
];

export default function AdminBrandingPage() {
  const [loading, setLoading] = useState(true);
  const [pageTab, setPageTab] = useState<"studio" | "reports" | "subscribers">("studio");
  const [providerStatus, setProviderStatus] = useState<ProviderStatus | null>(null);
  const [audiencePreview, setAudiencePreview] = useState<AudiencePreview | null>(null);
  const [coupons, setCoupons] = useState<CouponOption[]>([]);
  const [broadcasts, setBroadcasts] = useState<BroadcastLog[]>([]);
  const [subscribers, setSubscribers] = useState<SubscriberRow[]>([]);
  const [analytics, setAnalytics] = useState<BrandingAnalytics | null>(null);
  const [subSearch, setSubSearch] = useState("");
  const [subSourceFilter, setSubSourceFilter] = useState("ALL");
  const [selectedSubIds, setSelectedSubIds] = useState<string[]>([]);
  const [storeName, setStoreName] = useState("MYTHRIA");

  // Composer State
  const [title, setTitle] = useState("MYTHRIA Festive Offer — Early Access");
  const [channels, setChannels] = useState<ChannelId[]>(["WHATSAPP", "EMAIL", "PUSH"]);
  const [segment, setSegment] = useState<SegmentId>("ALL_CUSTOMERS");
  const [customList, setCustomList] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [creativeImageUrl, setCreativeImageUrl] = useState("/images/placeholders/hero-festive.svg");
  const [ctaLabel, setCtaLabel] = useState("Shop Collection");
  const [ctaUrl, setCtaUrl] = useState("/shop");
  const [utmCampaign, setUtmCampaign] = useState("mythria_offer_2026");

  const [smsText, setSmsText] = useState(
    "MYTHRIA Offer Live! Shop contemporary Indian tailoring & festive edits. Visit /shop"
  );
  const [dltTemplateId, setDltTemplateId] = useState("");
  const [whatsappTemplate, setWhatsappTemplate] = useState("");
  const [whatsappMessage, setWhatsappMessage] = useState(
    "✨ *MYTHRIA Exclusive Offer*\n\nDiscover handcrafted festive kurtas & contemporary silhouettes. Shop the edit online today."
  );
  const [emailSubject, setEmailSubject] = useState("Exclusive Offer Inside — MYTHRIA Atelier");
  const [emailBody, setEmailBody] = useState(
    "Crafted for modern Indian wardrobes.\n\nEnjoy our latest curated edit across menswear, womenswear, and accessories."
  );
  const [pushTitle, setPushTitle] = useState("MYTHRIA Exclusive Offer ✨");
  const [pushBody, setPushBody] = useState("New festive arrivals & offer code live inside the store.");

  const [previewTab, setPreviewTab] = useState<ChannelId>("PUSH");
  const [testPhone, setTestPhone] = useState("");
  const [testEmail, setTestEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const showToast = (kind: "ok" | "err", text: string) => {
    setToast({ kind, text });
    setTimeout(() => setToast(null), 5500);
  };

  const loadData = useCallback(async () => {
    try {
      const params = new URLSearchParams({ segment });
      if (segment === "CUSTOM_LIST" && customList.trim()) {
        params.set("customList", customList.trim());
      }
      const res = await fetch(`/api/admin/branding?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load branding hub");
      setProviderStatus(data.providerStatus);
      setAudiencePreview(data.audiencePreview);
      setCoupons(data.coupons || []);
      setBroadcasts(data.broadcasts || []);
      setSubscribers(data.subscribers || []);
      setAnalytics(data.analytics || null);
      if (data.brand?.storeName) setStoreName(data.brand.storeName);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Failed to load data");
    } finally {
      setLoading(false);
    }
  }, [segment, customList]);

  useEffect(() => {
    const t = setTimeout(loadData, 200);
    return () => clearTimeout(t);
  }, [loadData]);

  const toggleChannel = (ch: ChannelId) => {
    setChannels((prev) => {
      if (prev.includes(ch)) {
        return prev.length > 1 ? prev.filter((c) => c !== ch) : prev;
      }
      setPreviewTab(ch);
      return [...prev, ch];
    });
  };

  const applyPreset = (preset: (typeof PLAYBOOK_PRESETS)[number]) => {
    const codeText = couponCode || "MYTHRIA15";
    const fullLink = `https://mythria.in${preset.ctaUrl}`;
    setTitle(preset.title);
    setUtmCampaign(preset.utm);
    setCtaLabel(preset.ctaLabel);
    setCtaUrl(preset.ctaUrl);
    setSmsText(preset.sms.replaceAll("{{CODE}}", codeText).replaceAll("{{LINK}}", fullLink));
    setWhatsappMessage(preset.whatsapp.replaceAll("{{CODE}}", codeText));
    setEmailSubject(preset.emailSubject);
    setEmailBody(preset.emailBody);
    setPushTitle(preset.pushTitle);
    setPushBody(preset.pushBody.replaceAll("{{CODE}}", codeText));
    if (preset.id === "cart") setSegment("ABANDONED_CART");
    showToast("ok", `Loaded "${preset.label}" copy across all channels.`);
  };

  const handleCouponSelect = (code: string) => {
    setCouponCode(code);
    if (!code) return;
    if (!smsText.includes(code)) {
      setSmsText((prev) => `${prev.trim()} Use code ${code}`);
    }
    if (!whatsappMessage.includes(code)) {
      setWhatsappMessage((prev) => `${prev.trim()}\n\nPromo Code: *${code}*`);
    }
    if (!pushBody.includes(code)) {
      setPushBody((prev) => `${prev.trim()} Use ${code}`);
    }
  };

  const handleImageUpload = async (file?: File | null) => {
    if (!file) return;
    setUploadingImage(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("kind", "banner");
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      setCreativeImageUrl(data.url);
      showToast("ok", "Campaign creative uploaded.");
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Image upload failed");
    } finally {
      setUploadingImage(false);
    }
  };

  const sendCampaign = async (testMode: boolean) => {
    setSending(true);
    try {
      const res = await fetch("/api/admin/branding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          channels,
          segment,
          customList,
          couponCode: couponCode || undefined,
          smsText,
          dltTemplateId: dltTemplateId || undefined,
          whatsappTemplate: whatsappTemplate || undefined,
          whatsappMessage,
          emailSubject,
          emailBody,
          pushTitle,
          pushBody,
          creativeImageUrl: creativeImageUrl || undefined,
          ctaLabel,
          ctaUrl,
          utmCampaign: utmCampaign || undefined,
          testMode,
          testPhone: testPhone || undefined,
          testEmail: testEmail || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Campaign dispatch failed");

      if (testMode) {
        showToast("ok", "Test preview dispatched to your specified test recipient(s).");
      } else {
        showToast(
          "ok",
          `Campaign "${data.broadcast.title}" launched — ${data.broadcast.sentCount} deliveries across ${channels.join(", ")}.`
        );
        await loadData();
      }
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Could not send campaign");
    } finally {
      setSending(false);
    }
  };

  const filteredSubscribers = useMemo(() => {
    const term = subSearch.trim().toLowerCase();
    return subscribers.filter((s) => {
      if (subSourceFilter === "NEWSLETTER" && !s.source.includes("Newsletter")) return false;
      if (subSourceFilter === "CUSTOMER" && !s.source.includes("Customer")) return false;
      if (subSourceFilter === "REPEAT" && s.orderCount < 2) return false;
      if (term) {
        const hay = `${s.name} ${s.email || ""} ${s.phone || ""} ${s.city} ${s.source}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [subscribers, subSearch, subSourceFilter]);

  const useSubscribersInCampaign = (rows: SubscriberRow[]) => {
    const entries: string[] = [];
    for (const r of rows) {
      if (r.email) entries.push(r.email);
      if (r.phone) entries.push(r.phone);
    }
    if (entries.length === 0) {
      showToast("err", "Selected contacts do not have phone numbers or emails.");
      return;
    }
    setSegment("CUSTOM_LIST");
    setCustomList(Array.from(new Set(entries)).join("\n"));
    setPageTab("studio");
    showToast("ok", `Loaded ${rows.length} subscriber/customer contact(s) into Campaign Studio.`);
  };

  const exportSubscribersCsv = () => {
    const lines = ["Name,Email,Phone,City,Source,Orders,TotalSpentINR,JoinedAt"];
    for (const s of filteredSubscribers) {
      lines.push(
        [
          `"${(s.name || "").replace(/"/g, '""')}"`,
          `"${s.email || ""}"`,
          `"${s.phone || ""}"`,
          `"${s.city}"`,
          `"${s.source}"`,
          String(s.orderCount),
          String(Math.round(s.totalSpentPaise / 100)),
          s.joinedAt,
        ].join(",")
      );
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "mythria-subscribers-customers.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header & Provider Readiness */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-800">
            Omnichannel Growth Studio
          </p>
          <h1 className="font-serif text-2xl font-normal tracking-tight text-stone-900">
            Branding, Offers &amp; Broadcast Hub
          </h1>
          <p className="mt-1 text-xs text-stone-500">
            Launch coordinated Bulk SMS, WhatsApp, Email newsletters, and App/Web Push alerts from one campaign studio.
          </p>
        </div>

        {providerStatus && (
          <div className="flex flex-wrap items-center gap-2">
            {[
              { label: "SMS", state: providerStatus.sms, live: providerStatus.sms === "msg91" },
              { label: "WhatsApp", state: providerStatus.whatsapp, live: providerStatus.whatsapp === "meta_cloud" },
              { label: "Email", state: providerStatus.email, live: providerStatus.email === "resend" },
              { label: "App Push", state: providerStatus.push, live: providerStatus.push !== "console" },
            ].map((p) => (
              <span
                key={p.label}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                  p.live
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-stone-200 bg-white text-stone-600"
                }`}
                title="Configure provider keys in .env to switch from Sandbox Preview to Live Carrier"
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${p.live ? "bg-emerald-500" : "bg-amber-500"}`}
                />
                {p.label}: {p.state === "in_app_and_sandbox" ? "In-App Live + Sandbox" : p.state}
              </span>
            ))}
          </div>
        )}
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

      {/* Top Marketing Dashboard Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-stone-200 pb-3">
        <button
          type="button"
          onClick={() => setPageTab("studio")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
            pageTab === "studio"
              ? "bg-stone-900 text-white"
              : "bg-white border border-stone-200 text-stone-600 hover:bg-stone-50"
          }`}
        >
          <Megaphone className="h-3.5 w-3.5" />
          Campaign Studio
        </button>
        <button
          type="button"
          onClick={() => setPageTab("reports")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
            pageTab === "reports"
              ? "bg-stone-900 text-white"
              : "bg-white border border-stone-200 text-stone-600 hover:bg-stone-50"
          }`}
        >
          <BarChart3 className="h-3.5 w-3.5" />
          Reports &amp; Charts
        </button>
        <button
          type="button"
          onClick={() => setPageTab("subscribers")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
            pageTab === "subscribers"
              ? "bg-stone-900 text-white"
              : "bg-white border border-stone-200 text-stone-600 hover:bg-stone-50"
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          Subscribers &amp; Contacts ({subscribers.length})
        </button>
      </div>

      {pageTab === "reports" && analytics && (
        <div className="space-y-6">
          {/* Marketing KPI Strip */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-stone-200 bg-white p-5">
              <p className="text-xs font-medium text-stone-500">Total Reachable Contacts</p>
              <p className="mt-2 font-serif text-3xl font-semibold text-emerald-700">
                {analytics.kpis.totalContacts}
              </p>
              <p className="mt-1 text-[11px] text-stone-500">
                {analytics.kpis.activeNewsletterCount} newsletter · {analytics.kpis.registeredCustomerCount} customers
              </p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-white p-5">
              <p className="text-xs font-medium text-stone-500">Campaign Delivery Rate</p>
              <p className="mt-2 font-serif text-3xl font-semibold text-stone-900">
                {analytics.kpis.deliveryRatePct}%
              </p>
              <p className="mt-1 text-[11px] text-stone-500">
                {analytics.kpis.totalDelivered} messages delivered across {analytics.kpis.totalBroadcasts} blasts
              </p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-white p-5">
              <p className="text-xs font-medium text-stone-500">Repeat &amp; VIP Patrons</p>
              <p className="mt-2 font-serif text-3xl font-semibold text-stone-900">
                {analytics.kpis.repeatBuyers}
              </p>
              <p className="mt-1 text-[11px] text-stone-500">Customers with 2+ completed orders</p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-white p-5">
              <p className="text-xs font-medium text-stone-500">Abandoned Carts / App Push</p>
              <p className="mt-2 font-serif text-3xl font-semibold text-amber-700">
                {analytics.kpis.abandonedCartUsers} / {analytics.kpis.pushDeviceCount}
              </p>
              <p className="mt-1 text-[11px] text-stone-500">Carts ready to recover · Active push devices</p>
            </div>
          </div>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Campaign Performance Chart */}
            <div className="rounded-2xl border border-stone-200 bg-white p-6 lg:col-span-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-serif text-lg text-stone-900">Campaign Reach &amp; Deliveries</h3>
                  <p className="text-xs text-stone-500">Targeted vs. successfully delivered across recent blasts</p>
                </div>
              </div>

              {analytics.performanceSeries.length === 0 ? (
                <div className="py-12 text-center text-xs text-stone-400">
                  Launch a campaign in Campaign Studio to populate performance trend charts.
                </div>
              ) : (
                <div className="space-y-3">
                  {(() => {
                    const series = analytics.performanceSeries;
                    const maxVal = Math.max(
                      1,
                      ...series.map((s) => Math.max(s.targeted, s.delivered))
                    );
                    const w = 440;
                    const h = 180;
                    const pad = 28;
                    const stepX = series.length > 1 ? (w - pad * 2) / (series.length - 1) : 0;
                    const getPts = (vals: number[]) =>
                      vals
                        .map((val, idx) => {
                          const x = series.length === 1 ? w / 2 : pad + idx * stepX;
                          const y = h - pad - (val / maxVal) * (h - pad * 2);
                          return `${x},${y}`;
                        })
                        .join(" ");

                    return (
                      <div>
                        <svg viewBox={`0 0 ${w} ${h}`} className="w-full overflow-visible">
                          {[0.25, 0.5, 0.75, 1].map((frac) => {
                            const y = h - pad - frac * (h - pad * 2);
                            return (
                              <line
                                key={frac}
                                x1={pad}
                                y1={y}
                                x2={w - pad}
                                y2={y}
                                stroke="#e7e5e4"
                                strokeDasharray="3 3"
                              />
                            );
                          })}
                          {series.length > 1 && (
                            <>
                              <polyline
                                fill="none"
                                stroke="#2563eb"
                                strokeWidth="2.5"
                                points={getPts(series.map((s) => s.targeted))}
                              />
                              <polyline
                                fill="none"
                                stroke="#16a34a"
                                strokeWidth="2.5"
                                points={getPts(series.map((s) => s.delivered))}
                              />
                            </>
                          )}
                          {series.map((s, idx) => {
                            const x = series.length === 1 ? w / 2 : pad + idx * stepX;
                            const yt = h - pad - (s.targeted / maxVal) * (h - pad * 2);
                            const yd = h - pad - (s.delivered / maxVal) * (h - pad * 2);
                            return (
                              <g key={`${s.label}-${idx}`}>
                                <circle cx={x} cy={yt} r="4" fill="#2563eb" />
                                <circle cx={x} cy={yd} r="4" fill="#16a34a" />
                                <text
                                  x={x}
                                  y={h - 8}
                                  textAnchor="middle"
                                  fontSize="10"
                                  fill="#78716c"
                                >
                                  {s.label}
                                </text>
                              </g>
                            );
                          })}
                        </svg>
                        <div className="mt-2 flex items-center justify-center gap-6 text-xs text-stone-600">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-2.5 w-2.5 rounded-full bg-blue-600" /> Targeted
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-2.5 w-2.5 rounded-full bg-green-600" /> Delivered
                          </span>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>

            {/* Audience Breakdown Pie Charts */}
            <div className="rounded-2xl border border-stone-200 bg-white p-6 lg:col-span-6 space-y-6">
              <h3 className="font-serif text-lg text-stone-900">Audience Breakdown</h3>
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <SvgDonutChart title="Subscriber Segments" slices={analytics.segmentBreakdown} />
                <SvgDonutChart title="Customer Locations" slices={analytics.locationBreakdown} />
              </div>
            </div>
          </div>
        </div>
      )}

      {pageTab === "subscribers" && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-xl border border-stone-200 bg-white p-4 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                <input
                  type="search"
                  value={subSearch}
                  onChange={(e) => setSubSearch(e.target.value)}
                  placeholder="Search subscriber name, email, phone, city..."
                  className="w-64 rounded-lg border border-stone-300 py-1.5 pl-8 pr-3 text-xs"
                />
              </div>
              <select
                value={subSourceFilter}
                onChange={(e) => setSubSourceFilter(e.target.value)}
                className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
              >
                <option value="ALL">All Subscribers &amp; Customers</option>
                <option value="NEWSLETTER">Newsletter Subscribers</option>
                <option value="CUSTOMER">Registered Customers</option>
                <option value="REPEAT">Repeat Buyers (2+ Orders)</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedSubIds.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    useSubscribersInCampaign(
                      filteredSubscribers.filter((s) => selectedSubIds.includes(s.id))
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-900"
                >
                  <Send className="h-3.5 w-3.5" />
                  Launch Campaign for Selected ({selectedSubIds.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => useSubscribersInCampaign(filteredSubscribers)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-stone-800"
              >
                <Megaphone className="h-3.5 w-3.5" />
                Use Filtered ({filteredSubscribers.length}) in Campaign
              </button>
              <button
                type="button"
                onClick={exportSubscribersCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-stone-200 bg-stone-50 text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                  <tr>
                    <th className="p-3.5 w-10">
                      <input
                        type="checkbox"
                        checked={
                          filteredSubscribers.length > 0 &&
                          selectedSubIds.length === filteredSubscribers.length
                        }
                        onChange={(e) =>
                          setSelectedSubIds(
                            e.target.checked ? filteredSubscribers.map((s) => s.id) : []
                          )
                        }
                      />
                    </th>
                    <th className="p-3.5">Subscriber / Customer</th>
                    <th className="p-3.5">Email &amp; Phone</th>
                    <th className="p-3.5">City</th>
                    <th className="p-3.5">Source</th>
                    <th className="p-3.5 text-right">Orders &amp; Spend</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredSubscribers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-stone-500">
                        No subscribers or customers found for this filter.
                      </td>
                    </tr>
                  ) : (
                    filteredSubscribers.map((s) => (
                      <tr key={s.id} className="hover:bg-stone-50/70">
                        <td className="p-3.5">
                          <input
                            type="checkbox"
                            checked={selectedSubIds.includes(s.id)}
                            onChange={(e) =>
                              setSelectedSubIds((prev) =>
                                e.target.checked
                                  ? [...prev, s.id]
                                  : prev.filter((id) => id !== s.id)
                              )
                            }
                          />
                        </td>
                        <td className="p-3.5">
                          <p className="font-semibold text-stone-900">{s.name}</p>
                          <p className="text-[10px] text-stone-400">
                            Joined {new Date(s.joinedAt).toLocaleDateString("en-IN")}
                          </p>
                        </td>
                        <td className="p-3.5">
                          <p className="text-stone-800">{s.email || "—"}</p>
                          <p className="font-mono text-[11px] text-stone-500">{s.phone || "No phone"}</p>
                        </td>
                        <td className="p-3.5 text-stone-600">{s.city}</td>
                        <td className="p-3.5">
                          <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[10px] font-semibold text-stone-700">
                            {s.source}
                          </span>
                        </td>
                        <td className="p-3.5 text-right font-mono">
                          <span className="font-semibold text-stone-900">{s.orderCount} orders</span>
                          <span className="block text-[11px] text-stone-500">
                            {formatINR(s.totalSpentPaise)}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {pageTab === "studio" && (
        <>
          {/* One-Click Playbooks (D2C Fashion Templates) */}
          <div className="rounded-xl border border-stone-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-stone-800">
            <Sparkles className="h-4 w-4 text-amber-700" />
            D2C Brand Campaign Playbooks (Click to Pre-fill Copy):
          </div>
          <div className="flex flex-wrap gap-2">
            {PLAYBOOK_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p)}
                className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-medium text-stone-700 hover:border-stone-900 hover:bg-stone-100"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Studio: Left Composer + Right Live Mockup Preview */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-5 rounded-2xl border border-stone-200 bg-white p-6 xl:col-span-7">
          {/* Campaign Basics */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-stone-700">
                Campaign Name / Headline
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-stone-900 focus:outline-none"
                placeholder="e.g. Diwali Silk & Kurta Sale"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-stone-700">
                <Tag className="h-3.5 w-3.5 text-amber-700" />
                Attach Active Coupon (Optional)
              </label>
              <select
                value={couponCode}
                onChange={(e) => handleCouponSelect(e.target.value)}
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs focus:border-stone-900 focus:outline-none"
              >
                <option value="">No coupon code attached</option>
                {coupons.map((c) => (
                  <option key={c.id} value={c.code}>
                    {c.code} — {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-stone-700">
                <Link2 className="h-3.5 w-3.5 text-stone-500" />
                UTM Attribution Tag
              </label>
              <input
                type="text"
                value={utmCampaign}
                onChange={(e) => setUtmCampaign(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-xs focus:border-stone-900 focus:outline-none"
                placeholder="diwali_flash_2026"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700">
                Landing Page / Deep Link
              </label>
              <input
                type="text"
                value={ctaUrl}
                onChange={(e) => setCtaUrl(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs"
                placeholder="/shop"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700">
                Ad Creative / Banner Image
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={creativeImageUrl}
                  onChange={(e) => setCreativeImageUrl(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs"
                  placeholder="/images/..."
                />
                <label className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-100">
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingImage ? "..." : "Upload"}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleImageUpload(e.target.files?.[0])}
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Smart Audience Targeting */}
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-stone-800">
                <Users className="h-4 w-4 text-stone-600" />
                Target Customer Segment
              </div>
              {audiencePreview && (
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-stone-600">
                  <span className="rounded bg-white px-2 py-0.5 border border-stone-200">
                    {audiencePreview.uniqueContactCount} Contacts
                  </span>
                  <span className="rounded bg-white px-2 py-0.5 border border-stone-200">
                    {audiencePreview.phoneCount} Phones
                  </span>
                  <span className="rounded bg-white px-2 py-0.5 border border-stone-200">
                    {audiencePreview.emailCount} Emails
                  </span>
                  <span className="rounded bg-white px-2 py-0.5 border border-stone-200">
                    {audiencePreview.pushDeviceCount} App Devices
                  </span>
                </div>
              )}
            </div>

            <select
              value={segment}
              onChange={(e) => setSegment(e.target.value as SegmentId)}
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-900"
            >
              {SEGMENTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label} — {s.hint}
                </option>
              ))}
            </select>

            {segment === "CUSTOM_LIST" && (
              <textarea
                rows={3}
                value={customList}
                onChange={(e) => setCustomList(e.target.value)}
                placeholder="Paste mobile numbers (+919840000000) and/or emails (vip@example.com), separated by commas or new lines..."
                className="w-full rounded-lg border border-stone-300 bg-white p-2.5 text-xs"
              />
            )}
          </div>

          {/* Channel Toggles */}
          <div>
            <p className="mb-2 text-xs font-semibold text-stone-700">
              Select Broadcast Channels
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(
                [
                  { id: "SMS", label: "Bulk SMS", icon: MessageSquareText },
                  { id: "WHATSAPP", label: "Bulk WhatsApp", icon: MessageSquare },
                  { id: "EMAIL", label: "Bulk Email", icon: Mail },
                  { id: "PUSH", label: "App Push", icon: Bell },
                ] as const
              ).map((ch) => {
                const active = channels.includes(ch.id);
                const Icon = ch.icon;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => toggleChannel(ch.id)}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                      active
                        ? "border-stone-900 bg-stone-900 text-white"
                        : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {ch.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Channel Content Editors */}
          <div className="space-y-4">
            {channels.includes("SMS") && (
              <div className="rounded-xl border border-stone-200 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-stone-800">
                    Bulk SMS Copy (India DLT Ready)
                  </span>
                  <span className="font-mono text-[11px] text-stone-500">
                    {smsText.length} chars ({Math.max(1, Math.ceil(smsText.length / 160))} SMS part)
                  </span>
                </div>
                <textarea
                  rows={2}
                  value={smsText}
                  onChange={(e) => setSmsText(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 p-2.5 text-xs"
                />
                <input
                  type="text"
                  value={dltTemplateId}
                  onChange={(e) => setDltTemplateId(e.target.value)}
                  placeholder="Optional TRAI DLT Template ID (e.g. 1107169845123456789)"
                  className="w-full rounded-lg border border-stone-300 px-3 py-1.5 font-mono text-[11px]"
                />
              </div>
            )}

            {channels.includes("WHATSAPP") && (
              <div className="rounded-xl border border-stone-200 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-stone-800">
                    Bulk WhatsApp Promotional Message
                  </span>
                  <span className="text-[11px] text-stone-400">Supports *bold* &amp; emojis</span>
                </div>
                <textarea
                  rows={3}
                  value={whatsappMessage}
                  onChange={(e) => setWhatsappMessage(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 p-2.5 text-xs"
                />
                <input
                  type="text"
                  value={whatsappTemplate}
                  onChange={(e) => setWhatsappTemplate(e.target.value)}
                  placeholder="Optional Meta Approved Template Name (e.g. mythria_festive_offer)"
                  className="w-full rounded-lg border border-stone-300 px-3 py-1.5 font-mono text-[11px]"
                />
              </div>
            )}

            {channels.includes("EMAIL") && (
              <div className="rounded-xl border border-stone-200 p-4 space-y-2.5">
                <span className="block text-xs font-semibold text-stone-800">
                  Bulk Email Newsletter / Lookbook Mailer
                </span>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  placeholder="Email Subject Line"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs font-medium"
                />
                <textarea
                  rows={3}
                  value={emailBody}
                  onChange={(e) => setEmailBody(e.target.value)}
                  placeholder="Editorial message copy..."
                  className="w-full rounded-lg border border-stone-300 p-2.5 text-xs"
                />
              </div>
            )}

            {channels.includes("PUSH") && (
              <div className="rounded-xl border border-stone-200 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-stone-800">
                    App &amp; Web Push Notification
                  </span>
                  <span className="text-[11px] text-emerald-700 font-medium">
                    Also delivers to /api/notifications inbox
                  </span>
                </div>
                <input
                  type="text"
                  value={pushTitle}
                  onChange={(e) => setPushTitle(e.target.value)}
                  placeholder="Push Notification Title"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs font-medium"
                />
                <input
                  type="text"
                  value={pushBody}
                  onChange={(e) => setPushBody(e.target.value)}
                  placeholder="Short alert body (under 140 chars recommended)"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs"
                />
              </div>
            )}
          </div>

          {/* Test Send + Live Launch Footer */}
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-4 space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="flex items-center gap-1.5 text-xs font-medium text-stone-700 shrink-0">
                <FlaskConical className="h-3.5 w-3.5 text-stone-500" />
                Test First:
              </div>
              <input
                type="text"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
                placeholder="Test Phone (+91...)"
                className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="email"
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
                placeholder="Test Email"
                className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <button
                type="button"
                disabled={sending}
                onClick={() => sendCampaign(true)}
                className="shrink-0 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-100 disabled:opacity-50"
              >
                Send Test
              </button>
            </div>

            <div className="flex flex-col gap-2 border-t border-stone-200 pt-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11px] text-stone-500">
                Sending to{" "}
                <strong>{audiencePreview?.uniqueContactCount ?? 0}</strong> recipient(s) across{" "}
                <strong>{channels.join(" + ")}</strong>.
              </p>
              <button
                type="button"
                disabled={sending}
                onClick={() => sendCampaign(false)}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-stone-900 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-stone-800 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {sending ? "Dispatching..." : "Launch Broadcast"}
              </button>
            </div>
          </div>
        </div>

        {/* Right: Interactive Live Ad / Device Mockup Preview */}
        <div className="rounded-2xl border border-stone-200 bg-stone-950 p-6 text-stone-100 xl:col-span-5 flex flex-col">
          <div className="flex items-center justify-between border-b border-stone-800 pb-4">
            <div className="flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-amber-400" />
              <span className="text-xs font-semibold uppercase tracking-widest text-stone-300">
                Live Ad Preview
              </span>
            </div>
            <div className="flex gap-1">
              {(["PUSH", "WHATSAPP", "SMS", "EMAIL"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setPreviewTab(tab)}
                  className={`rounded-md px-2.5 py-1 text-[10px] font-semibold uppercase ${
                    previewTab === tab
                      ? "bg-amber-500 text-stone-950"
                      : "bg-stone-800 text-stone-400 hover:text-white"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <div className="my-auto py-6">
            {previewTab === "PUSH" && (
              <div className="mx-auto max-w-xs rounded-[28px] border-4 border-stone-800 bg-gradient-to-b from-stone-900 to-stone-950 p-4 shadow-2xl">
                <p className="text-center text-[10px] text-stone-500">Lock Screen · Now</p>
                <p className="mt-1 text-center font-serif text-3xl text-stone-100">13:10</p>
                <div className="mt-6 rounded-2xl bg-white/95 p-3.5 text-stone-900 shadow-lg">
                  <div className="flex items-center justify-between text-[10px] font-semibold text-stone-500">
                    <span className="tracking-widest uppercase text-amber-800">{storeName}</span>
                    <span>now</span>
                  </div>
                  <p className="mt-1 text-xs font-bold text-stone-900">{pushTitle || title}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-stone-600">{pushBody}</p>
                  {creativeImageUrl && (
                    <img
                      src={creativeImageUrl}
                      alt="Push creative"
                      className="mt-2 h-24 w-full rounded-lg object-cover border border-stone-200"
                    />
                  )}
                </div>
              </div>
            )}

            {previewTab === "WHATSAPP" && (
              <div className="mx-auto max-w-xs rounded-2xl bg-[#EAE6DF] p-3.5 text-stone-900 shadow-xl">
                <div className="mb-3 flex items-center gap-2 border-b border-stone-300/70 pb-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-stone-900 font-serif text-xs text-amber-300">
                    M
                  </div>
                  <div>
                    <p className="text-xs font-bold">{storeName} Official</p>
                    <p className="text-[10px] text-emerald-700">Verified Business Account</p>
                  </div>
                </div>
                <div className="rounded-xl bg-white p-2.5 shadow-sm">
                  {creativeImageUrl && (
                    <img
                      src={creativeImageUrl}
                      alt="WA creative"
                      className="mb-2 h-28 w-full rounded-lg object-cover"
                    />
                  )}
                  <p className="whitespace-pre-line text-xs leading-relaxed text-stone-800">
                    {whatsappMessage}
                  </p>
                  {couponCode && (
                    <div className="mt-2 rounded bg-amber-50 px-2 py-1 text-center font-mono text-[11px] font-bold text-amber-900 border border-amber-200">
                      CODE: {couponCode}
                    </div>
                  )}
                  <div className="mt-2 border-t border-stone-100 pt-2 text-center text-[11px] font-semibold text-sky-700">
                    ↗ {ctaLabel || "Shop Now"}
                  </div>
                </div>
              </div>
            )}

            {previewTab === "SMS" && (
              <div className="mx-auto max-w-xs rounded-2xl bg-stone-900 p-4 border border-stone-800">
                <p className="text-center text-[11px] font-mono text-stone-400">
                  Sender: AD-MYTHRA
                </p>
                <div className="mt-4 rounded-2xl rounded-bl-sm bg-stone-800 p-3.5 text-xs leading-relaxed text-stone-100">
                  {smsText}
                </div>
              </div>
            )}

            {previewTab === "EMAIL" && (
              <div className="mx-auto max-w-sm overflow-hidden rounded-xl bg-[#FAF8F5] text-stone-900 shadow-xl">
                <div className="border-b border-stone-200 bg-white px-4 py-2 text-[11px]">
                  <span className="text-stone-400">Subject: </span>
                  <strong className="text-stone-900">{emailSubject}</strong>
                </div>
                <div className="p-4">
                  <div className="border border-[#E5DDD0] bg-white">
                    <p className="py-2.5 text-center text-[10px] tracking-[0.3em] text-amber-700 border-b border-stone-100">
                      {storeName}
                    </p>
                    {creativeImageUrl && (
                      <img
                        src={creativeImageUrl}
                        alt="Email banner"
                        className="h-28 w-full object-cover"
                      />
                    )}
                    <div className="p-4 text-center">
                      <h4 className="font-serif text-base text-stone-900">{title}</h4>
                      <p className="mt-2 whitespace-pre-line text-[11px] leading-relaxed text-stone-600">
                        {emailBody}
                      </p>
                      {couponCode && (
                        <div className="mt-3 border border-dashed border-amber-700 bg-[#FAF8F5] py-1.5 font-mono text-xs font-bold">
                          {couponCode}
                        </div>
                      )}
                      <span className="mt-3 inline-block bg-stone-900 px-4 py-2 text-[10px] font-semibold uppercase tracking-widest text-white">
                        {ctaLabel || "Shop Collection"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <p className="text-center text-[11px] text-stone-400">
            UTM tracked link:{" "}
            <code className="font-mono text-stone-300">
              {ctaUrl || "/shop"}?utm_source={previewTab.toLowerCase()}&amp;utm_campaign=
              {utmCampaign || "offer"}
            </code>
          </p>
        </div>
      </div>

      {/* Broadcast History & Delivery Breakdown */}
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-amber-800" />
            <h2 className="font-serif text-lg text-stone-900">Campaign Dispatch Log</h2>
          </div>
          <span className="text-xs text-stone-500">
            {loading ? "Loading..." : `${broadcasts.length} recorded campaigns`}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-stone-200 bg-stone-50 text-[11px] font-semibold uppercase tracking-wider text-stone-500">
              <tr>
                <th className="px-4 py-3">Sent At</th>
                <th className="px-4 py-3">Campaign</th>
                <th className="px-4 py-3">Segment</th>
                <th className="px-4 py-3">Channels</th>
                <th className="px-4 py-3">Delivery Breakdown</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {broadcasts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-stone-500">
                    No promotional blasts sent yet. Launch your first offer campaign above.
                  </td>
                </tr>
              ) : (
                broadcasts.map((b) => (
                  <tr key={b.id} className="hover:bg-stone-50/70">
                    <td className="px-4 py-3 whitespace-nowrap text-[11px] text-stone-500">
                      {new Date(b.sentAt).toLocaleString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-stone-900">{b.title}</p>
                      <p className="text-[11px] text-stone-500">
                        {b.couponCode ? `Code: ${b.couponCode} · ` : ""}
                        By {b.actorName || "Admin"}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-stone-600">
                      {b.segment.replaceAll("_", " ")}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {b.channels.map((ch) => (
                          <span
                            key={ch}
                            className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold text-stone-700"
                          >
                            {ch}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[11px] text-stone-600">
                      <div className="flex flex-wrap gap-2">
                        {Object.entries(b.channelBreakdown || {}).map(([ch, stats]) => (
                          <span key={ch} className="rounded border border-stone-200 px-2 py-0.5">
                            {ch}: <strong>{stats.sent}</strong>/{stats.target}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          b.status === "SENT"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : b.status === "PARTIAL"
                            ? "bg-amber-50 text-amber-800 border border-amber-200"
                            : "bg-red-50 text-red-700 border border-red-200"
                        }`}
                      >
                        {b.status} ({b.sentCount})
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}
    </div>
  );
}
