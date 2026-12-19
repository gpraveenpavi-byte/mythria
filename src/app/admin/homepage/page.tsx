"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Edit, Palette, Plus, Sparkles, Trash2, Upload, X } from "lucide-react";
import { validateMediaFileClient } from "@/lib/clientMediaValidation";
import { MEDIA_CRITERIA } from "@/lib/mediaCriteria";
import { DEFAULT_FOOTER_CONFIG, FooterConfig, mergeFooterConfig } from "@/lib/footerConfig";
import {
  ActiveFestivalConfig,
  DEFAULT_FESTIVAL_CONFIG,
  FESTIVAL_THEME_LIST,
  FESTIVAL_THEMES,
  FestivalThemeKey,
  mergeFestivalConfig,
} from "@/lib/festivalThemes";
import {
  DEFAULT_THEME_COLORS,
  mergeThemeColors,
  THEME_PRESETS,
  ThemeColors,
} from "@/lib/themeConfig";

interface BannerRow {
  id: string;
  title: string;
  subtitle: string | null;
  promoText: string | null;
  ctaText: string | null;
  ctaLink: string | null;
  desktopImageUrl: string;
  mobileImageUrl: string | null;
  placement: string;
  startsAt: string | null;
  endsAt: string | null;
  isActive: boolean;
}

interface SectionRow {
  id: string;
  title: string;
  subtitle: string | null;
  type: string;
  sortOrder: number;
  isEnabled: boolean;
}

export default function AdminHomepagePage() {
  const [banners, setBanners] = useState<BannerRow[]>([]);
  const [sections, setSections] = useState<SectionRow[]>([]);
  const [editingSection, setEditingSection] = useState<SectionRow | null>(null);
  const [editingBanner, setEditingBanner] = useState<BannerRow | null>(null);
  const [bannerUploadError, setBannerUploadError] = useState<string | null>(null);
  const [editBannerUploadError, setEditBannerUploadError] = useState<string | null>(null);
  const [topBanner, setTopBanner] = useState({
    announcementEnabled: true,
    announcementText:
      "COMPLIMENTARY EXPRESS SHIPPING ABOVE ₹1,999 · USE CODE MYTHRIA15 FOR FESTIVE SAVINGS",
    announcementHighlightCode: "MYTHRIA15",
    announcementLink: "",
    announcementBgColor: "#141413",
    announcementTextColor: "#FAF8F5",
  });
  const [topBannerSaved, setTopBannerSaved] = useState<string | null>(null);
  const [movingBanner, setMovingBanner] = useState({
    marqueeEnabled: true,
    marqueeText:
      "SHOP MYTHRIA | NEW SEASON ARRIVALS | SHOP THE COLLECTION | HANDLOOM & PURE LINEN | SHOP NOW | CONTEMPORARY INDIAN CRAFT",
    marqueeLink: "/shop",
  });
  const [movingBannerSaved, setMovingBannerSaved] = useState<string | null>(null);
  const [footerForm, setFooterForm] = useState<FooterConfig>(DEFAULT_FOOTER_CONFIG);
  const [footerEmail, setFooterEmail] = useState("concierge@mythria.in");
  const [footerPhone, setFooterPhone] = useState("+91 98400 00000");
  const [trustBadgesInput, setTrustBadgesInput] = useState(
    DEFAULT_FOOTER_CONFIG.trustBadges.join(", ")
  );
  const [footerSaved, setFooterSaved] = useState<string | null>(null);
  const [themeColors, setThemeColors] = useState<ThemeColors>(DEFAULT_THEME_COLORS);
  const [colorsSaved, setColorsSaved] = useState<string | null>(null);
  const [festivalTheme, setFestivalTheme] = useState<ActiveFestivalConfig>(DEFAULT_FESTIVAL_CONFIG);
  const [festivalSaved, setFestivalSaved] = useState<string | null>(null);

  const [newBanner, setNewBanner] = useState({
    title: "",
    subtitle: "",
    promoText: "NEW EDIT",
    ctaText: "Explore Collection",
    ctaLink: "/shop",
    desktopImageUrl: "/images/placeholders/hero-1.svg",
    mobileImageUrl: "/images/placeholders/hero-mobile-1.svg",
    placement: "HERO",
  });

  const load = async () => {
    const [bRes, sRes, cfgRes] = await Promise.all([
      fetch("/api/admin/banners", { cache: "no-store" }),
      fetch("/api/admin/homepage-sections", { cache: "no-store" }),
      fetch("/api/admin/settings", { cache: "no-store" }),
    ]);
    if (bRes.ok) setBanners((await bRes.json()).banners || []);
    if (sRes.ok) setSections((await sRes.json()).sections || []);
    if (cfgRes.ok) {
      const cfg = (await cfgRes.json()).settings;
      const theme = (cfg?.themeConfig as Record<string, unknown>) || {};
      setTopBanner({
        announcementEnabled:
          theme.announcementEnabled === undefined ? true : Boolean(theme.announcementEnabled),
        announcementText:
          typeof theme.announcementText === "string" && theme.announcementText
            ? theme.announcementText
            : "COMPLIMENTARY EXPRESS SHIPPING ABOVE ₹1,999 · USE CODE MYTHRIA15 FOR FESTIVE SAVINGS",
        announcementHighlightCode:
          typeof theme.announcementHighlightCode === "string"
            ? theme.announcementHighlightCode
            : "MYTHRIA15",
        announcementLink:
          typeof theme.announcementLink === "string" ? theme.announcementLink : "",
        announcementBgColor:
          typeof theme.announcementBgColor === "string" ? theme.announcementBgColor : "#141413",
        announcementTextColor:
          typeof theme.announcementTextColor === "string"
            ? theme.announcementTextColor
            : "#FAF8F5",
      });
      setMovingBanner({
        marqueeEnabled:
          theme.marqueeEnabled === undefined ? true : Boolean(theme.marqueeEnabled),
        marqueeText:
          typeof theme.marqueeText === "string" && theme.marqueeText.trim()
            ? theme.marqueeText
            : "SHOP MYTHRIA | NEW SEASON ARRIVALS | SHOP THE COLLECTION | HANDLOOM & PURE LINEN | SHOP NOW | CONTEMPORARY INDIAN CRAFT",
        marqueeLink:
          typeof theme.marqueeLink === "string" && theme.marqueeLink.trim()
            ? theme.marqueeLink
            : "/shop",
      });

      const mergedFooter = mergeFooterConfig(
        (theme.footer as Partial<FooterConfig>) || null
      );
      setFooterForm(mergedFooter);
      setTrustBadgesInput(mergedFooter.trustBadges.join(", "));
      if (cfg?.supportEmail) setFooterEmail(cfg.supportEmail);
      if (cfg?.supportPhone) setFooterPhone(cfg.supportPhone);
      setThemeColors(mergeThemeColors((theme.colors as Partial<ThemeColors>) || null));
      setFestivalTheme(
        mergeFestivalConfig((theme.festivalTheme as Partial<ActiveFestivalConfig>) || null)
      );
    }
  };

  const handleSaveFestival = async (
    e?: React.FormEvent,
    overrideConfig?: ActiveFestivalConfig
  ) => {
    e?.preventDefault();
    setFestivalSaved(null);
    const payloadConfig = overrideConfig ?? festivalTheme;
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ festivalTheme: payloadConfig }),
    });
    if (res.ok) {
      setFestivalTheme(payloadConfig);
      const label = FESTIVAL_THEMES[payloadConfig.festivalKey]?.name || "Storefront";
      setFestivalSaved(
        payloadConfig.festivalKey === "NONE"
          ? "Festival mode turned OFF — standard everyday storefront restored."
          : `${label} UI design is now LIVE on the storefront!`
      );
      setTimeout(() => setFestivalSaved(null), 4000);
    } else {
      const err = await res.json().catch(() => ({}));
      alert(err.error || "Could not update festival UI theme.");
    }
  };

  const handleSaveColors = async (e: React.FormEvent) => {
    e.preventDefault();
    setColorsSaved(null);
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ themeColors }),
    });
    if (res.ok) {
      setColorsSaved("Website colors updated live across the storefront.");
      setTimeout(() => setColorsSaved(null), 3500);
    } else {
      const err = await res.json().catch(() => ({}));
      alert(err.error || "Could not save theme colors.");
    }
  };

  const handleSaveFooter = async (e: React.FormEvent) => {
    e.preventDefault();
    setFooterSaved(null);
    const trustBadges = trustBadgesInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        supportEmail: footerEmail,
        supportPhone: footerPhone,
        footerConfig: {
          ...footerForm,
          trustBadges: trustBadges.length > 0 ? trustBadges : DEFAULT_FOOTER_CONFIG.trustBadges,
        },
      }),
    });
    if (res.ok) {
      setFooterSaved("Footer details updated live on the storefront.");
      setTimeout(() => setFooterSaved(null), 3500);
    } else {
      const err = await res.json().catch(() => ({}));
      alert(err.error || "Could not update footer settings.");
    }
  };

  const handleSaveTopBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    setTopBannerSaved(null);
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(topBanner),
    });
    if (res.ok) {
      setTopBannerSaved("Top announcement banner updated live on the storefront.");
      setTimeout(() => setTopBannerSaved(null), 3500);
    } else {
      const err = await res.json().catch(() => ({}));
      alert(err.error || "Could not update top announcement banner.");
    }
  };

  const handleSaveMovingBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    setMovingBannerSaved(null);
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(movingBanner),
    });
    if (res.ok) {
      setMovingBannerSaved("Moving banner wording updated live on the homepage.");
      setTimeout(() => setMovingBannerSaved(null), 3500);
    } else {
      const err = await res.json().catch(() => ({}));
      alert(err.error || "Could not update moving banner.");
    }
  };

  useEffect(() => {
    load();
  }, []);

  const uploadBannerFile = async (
    file: File,
    purpose: "banner-desktop" | "banner-mobile",
    onDone: (url: string) => void,
    onError: (msg: string | null) => void
  ) => {
    onError(null);
    const check = await validateMediaFileClient(file, purpose);
    if (!check.valid) {
      onError(check.error);
      return;
    }
    const fd = new FormData();
    fd.append("file", file);
    fd.append("folder", "banners");
    fd.append("purpose", purpose);
    const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
    const data = await res.json();
    if (res.ok && data.url) {
      onDone(data.url);
    } else {
      onError(data.error || "Banner upload failed.");
    }
  };

  const handleCreateBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/banners", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newBanner),
    });
    if (res.ok) {
      setNewBanner({ ...newBanner, title: "", subtitle: "" });
      await load();
    }
  };

  const handleSaveBannerEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBanner) return;
    const res = await fetch("/api/admin/banners", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: editingBanner.id,
        title: editingBanner.title,
        subtitle: editingBanner.subtitle,
        promoText: editingBanner.promoText,
        ctaText: editingBanner.ctaText,
        ctaLink: editingBanner.ctaLink,
        desktopImageUrl: editingBanner.desktopImageUrl,
        mobileImageUrl: editingBanner.mobileImageUrl,
        placement: editingBanner.placement,
        startsAt: editingBanner.startsAt || null,
        endsAt: editingBanner.endsAt || null,
      }),
    });
    if (res.ok) {
      setEditingBanner(null);
      await load();
    }
  };

  const toggleBanner = async (b: BannerRow) => {
    await fetch("/api/admin/banners", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: b.id, isActive: !b.isActive }),
    });
    await load();
  };

  const deleteBanner = async (id: string) => {
    await fetch(`/api/admin/banners?id=${id}`, { method: "DELETE" });
    await load();
  };

  const moveSection = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sections.length) return;
    const copy = [...sections];
    const temp = copy[idx];
    copy[idx] = copy[target];
    copy[target] = temp;
    const reordered = copy.map((s, i) => ({ id: s.id, sortOrder: i + 1 }));
    await fetch("/api/admin/homepage-sections", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sections: reordered }),
    });
    await load();
  };

  const toggleSection = async (s: SectionRow) => {
    await fetch("/api/admin/homepage-sections", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: s.id, isEnabled: !s.isEnabled }),
    });
    await load();
  };

  const saveSectionText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSection) return;
    await fetch("/api/admin/homepage-sections", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: editingSection.id,
        title: editingSection.title,
        subtitle: editingSection.subtitle,
      }),
    });
    setEditingSection(null);
    await load();
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-mythria-stone pb-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-mythria-gold">
          VISUAL STOREFRONT BUILDER
        </p>
        <h1 className="font-editorial text-4xl font-medium">Banners & Homepage Contents</h1>
        <p className="mt-1 text-xs text-mythria-muted">
          Edit top announcement strip, homepage headings, section order, and photo/video banners anytime.
        </p>
      </div>

      {/* Top Announcement Banner (Site-Wide Strip) */}
      <form
        onSubmit={handleSaveTopBanner}
        className="rounded-lg border border-mythria-stone bg-white p-6 space-y-4 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-editorial text-2xl font-medium">
              Top Announcement Banner (Site-Wide Strip)
            </h2>
            <p className="text-mythria-muted">
              Appears at the very top of every storefront page above the navigation bar
            </p>
          </div>
          <label className="flex items-center gap-2 font-semibold">
            <input
              type="checkbox"
              checked={topBanner.announcementEnabled}
              onChange={(e) =>
                setTopBanner({ ...topBanner, announcementEnabled: e.target.checked })
              }
            />
            {topBanner.announcementEnabled ? "Visible on Storefront" : "Hidden"}
          </label>
        </div>

        {/* Live Preview */}
        {topBanner.announcementEnabled && (
          <div
            style={{
              backgroundColor: topBanner.announcementBgColor,
              color: topBanner.announcementTextColor,
            }}
            className="rounded px-4 py-2.5 text-center text-[11px] font-medium tracking-[0.18em]"
          >
            <span className="inline-flex items-center gap-2">
              <Sparkles className="h-3 w-3 text-mythria-gold-light shrink-0" />
              <span>{topBanner.announcementText}</span>
            </span>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-12">
          <div className="sm:col-span-6">
            <label className="mb-1 block font-semibold">Announcement Text *</label>
            <input
              required
              value={topBanner.announcementText}
              onChange={(e) =>
                setTopBanner({ ...topBanner, announcementText: e.target.value })
              }
              className="w-full rounded border border-mythria-stone px-3 py-2"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="mb-1 block font-semibold">Highlight Promo Code</label>
            <input
              placeholder="e.g. MYTHRIA15"
              value={topBanner.announcementHighlightCode}
              onChange={(e) =>
                setTopBanner({
                  ...topBanner,
                  announcementHighlightCode: e.target.value.toUpperCase(),
                })
              }
              className="w-full rounded border border-mythria-stone px-3 py-2"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="mb-1 block font-semibold">Click Link (Optional)</label>
            <input
              placeholder="e.g. /shop?discount=15"
              value={topBanner.announcementLink}
              onChange={(e) =>
                setTopBanner({ ...topBanner, announcementLink: e.target.value })
              }
              className="w-full rounded border border-mythria-stone px-3 py-2"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block font-semibold">Background</label>
            <input
              type="color"
              value={topBanner.announcementBgColor}
              onChange={(e) =>
                setTopBanner({ ...topBanner, announcementBgColor: e.target.value })
              }
              className="h-9 w-full rounded border border-mythria-stone"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block font-semibold">Text Color</label>
            <input
              type="color"
              value={topBanner.announcementTextColor}
              onChange={(e) =>
                setTopBanner({ ...topBanner, announcementTextColor: e.target.value })
              }
              className="h-9 w-full rounded border border-mythria-stone"
            />
          </div>
          <div className="sm:col-span-8 flex items-end justify-between gap-3">
            {topBannerSaved ? (
              <span className="font-semibold text-mythria-sage">{topBannerSaved}</span>
            ) : (
              <span />
            )}
            <button
              type="submit"
              className="rounded bg-mythria-obsidian px-6 py-2.5 font-semibold uppercase tracking-widest text-white"
            >
              Save Top Banner
            </button>
          </div>
        </div>
      </form>

      {/* Left-to-Right Moving SHOP Marquee Banner */}
      <form
        onSubmit={handleSaveMovingBanner}
        className="rounded-lg border border-mythria-stone bg-white p-6 space-y-4 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-editorial text-2xl font-medium">
              Moving Homepage Banner (Left-to-Right Marquee)
            </h2>
            <p className="text-mythria-muted">
              Controls the animated left-to-right scrolling ribbon under the Hero Banner. Separate phrases with <code className="font-mono">|</code> or <code className="font-mono">·</code>.
            </p>
          </div>
          <label className="flex items-center gap-2 font-semibold">
            <input
              type="checkbox"
              checked={movingBanner.marqueeEnabled}
              onChange={(e) =>
                setMovingBanner({ ...movingBanner, marqueeEnabled: e.target.checked })
              }
            />
            {movingBanner.marqueeEnabled ? "Visible on Homepage" : "Hidden"}
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-12">
          <div className="sm:col-span-8">
            <label className="mb-1 block font-semibold">Moving Banner Wording *</label>
            <input
              required
              value={movingBanner.marqueeText}
              onChange={(e) => setMovingBanner({ ...movingBanner, marqueeText: e.target.value })}
              placeholder="SHOP MYTHRIA | NEW SEASON ARRIVALS | SHOP NOW"
              className="w-full rounded border border-mythria-stone px-3 py-2"
            />
          </div>
          <div className="sm:col-span-4">
            <label className="mb-1 block font-semibold">Click Destination Link</label>
            <input
              value={movingBanner.marqueeLink}
              onChange={(e) => setMovingBanner({ ...movingBanner, marqueeLink: e.target.value })}
              placeholder="/shop"
              className="w-full rounded border border-mythria-stone px-3 py-2"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          {movingBannerSaved ? (
            <span className="font-semibold text-mythria-sage">{movingBannerSaved}</span>
          ) : (
            <span className="text-mythria-muted">
              Example: <code className="font-mono">SHOP NOW | FESTIVE LINEN | FREE EXPRESS DELIVERY</code>
            </span>
          )}
          <button
            type="submit"
            className="rounded bg-mythria-obsidian px-6 py-2.5 font-semibold uppercase tracking-widest text-white"
          >
            Save Moving Banner
          </button>
        </div>
      </form>

      {/* Festival Mode & Indian Festival UI Designs */}
      <form
        id="festival-ui"
        onSubmit={(e) => handleSaveFestival(e)}
        className="rounded-lg border-2 border-mythria-gold/50 bg-white p-6 space-y-5 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-mythria-stone pb-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-mythria-gold">
              SEASONAL CELEBRATION MODE
            </p>
            <h2 className="flex items-center gap-2 font-editorial text-2xl font-medium">
              <Sparkles className="h-5 w-5 text-mythria-gold" />
              Indian Festival UI Themes
            </h2>
            <p className="text-mythria-muted">
              Switch on an exclusive festive storefront design &amp; colour theme only during festivals. Turning it back to Standard restores your everyday design automatically.
            </p>
          </div>
          {festivalTheme.festivalKey !== "NONE" && (
            <button
              type="button"
              onClick={() => handleSaveFestival(undefined, DEFAULT_FESTIVAL_CONFIG)}
              className="rounded border border-mythria-terracotta px-3 py-1.5 font-semibold text-mythria-terracotta hover:bg-mythria-terracotta/10"
            >
              Turn Off Festival Mode
            </button>
          )}
          <Link
            href="/admin/seasonal-theme"
            className="rounded bg-mythria-obsidian px-3.5 py-1.5 font-semibold text-white hover:bg-mythria-charcoal"
          >
            Full Seasonal Theme Manager (Scheduling, Logo &amp; Banners) →
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block font-semibold">Select Active Indian Festival</label>
            <select
              value={festivalTheme.festivalKey}
              onChange={(e) => {
                const key = e.target.value as FestivalThemeKey;
                const spec = FESTIVAL_THEMES[key];
                setFestivalTheme({
                  ...festivalTheme,
                  festivalKey: key,
                  customHeadline: "",
                  customSubtext: "",
                  ctaLabel: "",
                  ctaHref: spec.defaultCtaHref,
                });
              }}
              className="w-full rounded border border-mythria-stone bg-white px-3 py-2.5 font-semibold"
            >
              {FESTIVAL_THEME_LIST.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2 flex flex-col justify-end pb-0.5">
            <label className="flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={festivalTheme.overrideColors}
                onChange={(e) =>
                  setFestivalTheme({ ...festivalTheme, overrideColors: e.target.checked })
                }
              />
              Apply this festival&apos;s festive colour palette across the website
            </label>
            <label className="flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={festivalTheme.interactiveEffects !== false}
                onChange={(e) =>
                  setFestivalTheme({ ...festivalTheme, interactiveEffects: e.target.checked })
                }
              />
              Enable interactive cursor &amp; ambient effects (Diwali crackers, Christmas snow, Holi colours, petals)
            </label>
          </div>
        </div>

        {festivalTheme.festivalKey !== "NONE" && (() => {
          const spec = FESTIVAL_THEMES[festivalTheme.festivalKey];
          return (
            <>
              {/* Live Preview of Selected Festival Banner & Palette */}
              <div className="overflow-hidden rounded-lg border border-mythria-stone">
                <div
                  className="h-px w-full opacity-75"
                  style={{
                    background: `linear-gradient(90deg, transparent 0%, ${spec.accentStops[1]} 50%, transparent 100%)`,
                  }}
                />
                <div
                  style={{ backgroundColor: spec.ribbonBg, color: spec.ribbonText }}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div>
                    <span
                      style={{ color: spec.accentStops[1] }}
                      className="text-[10px] font-semibold uppercase tracking-[0.24em]"
                    >
                      {spec.shortTag} PREVIEW
                    </span>
                    <p className="mt-1 font-editorial text-lg font-medium">
                      {festivalTheme.customHeadline?.trim() || spec.defaultHeadline}
                    </p>
                    <p className="text-[11px] opacity-75">
                      {festivalTheme.customSubtext?.trim() || spec.defaultSubtext}
                    </p>
                  </div>
                  <span
                    style={{
                      borderColor: `${spec.accentStops[1]}88`,
                      color: spec.ribbonText,
                    }}
                    className="rounded-full border px-3.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em]"
                  >
                    {festivalTheme.ctaLabel?.trim() || spec.defaultCtaLabel}
                  </span>
                </div>
                <div
                  style={{
                    backgroundColor: festivalTheme.overrideColors
                      ? spec.colors.background
                      : themeColors.background,
                    color: festivalTheme.overrideColors
                      ? spec.colors.foreground
                      : themeColors.foreground,
                  }}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-[11px]"
                >
                  <span>
                    Effect: <strong>{spec.effectName}</strong> ·{" "}
                    {festivalTheme.overrideColors
                      ? `${spec.name} Editorial Palette`
                      : "Your Custom Base Colors"}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {spec.accentStops.map((hex, i) => (
                      <span
                        key={i}
                        className="h-3.5 w-3.5 rounded-full border border-black/15"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold">
                    Custom Festival Headline (Optional override)
                  </label>
                  <input
                    value={festivalTheme.customHeadline || ""}
                    placeholder={spec.defaultHeadline}
                    onChange={(e) =>
                      setFestivalTheme({ ...festivalTheme, customHeadline: e.target.value })
                    }
                    className="w-full rounded border border-mythria-stone px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">
                    Custom Subtext (Optional override)
                  </label>
                  <input
                    value={festivalTheme.customSubtext || ""}
                    placeholder={spec.defaultSubtext}
                    onChange={(e) =>
                      setFestivalTheme({ ...festivalTheme, customSubtext: e.target.value })
                    }
                    className="w-full rounded border border-mythria-stone px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Button Label (Optional)</label>
                  <input
                    value={festivalTheme.ctaLabel || ""}
                    placeholder={spec.defaultCtaLabel}
                    onChange={(e) =>
                      setFestivalTheme({ ...festivalTheme, ctaLabel: e.target.value })
                    }
                    className="w-full rounded border border-mythria-stone px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Button Link</label>
                  <input
                    value={festivalTheme.ctaHref || ""}
                    placeholder={spec.defaultCtaHref}
                    onChange={(e) =>
                      setFestivalTheme({ ...festivalTheme, ctaHref: e.target.value })
                    }
                    className="w-full rounded border border-mythria-stone px-3 py-2"
                  />
                </div>
              </div>
            </>
          );
        })()}

        <div className="flex items-center justify-between pt-1">
          {festivalSaved ? (
            <span className="font-semibold text-mythria-sage">{festivalSaved}</span>
          ) : (
            <span className="text-[11px] text-mythria-muted">
              Active right now:{" "}
              <strong>{FESTIVAL_THEMES[festivalTheme.festivalKey]?.name}</strong>
            </span>
          )}
          <button
            type="submit"
            className="rounded bg-mythria-obsidian px-6 py-2.5 font-semibold uppercase tracking-widest text-white"
          >
            {festivalTheme.festivalKey === "NONE"
              ? "Apply Standard Design"
              : `Activate ${FESTIVAL_THEMES[festivalTheme.festivalKey]?.shortTag}`}
          </button>
        </div>
      </form>

      {/* Website Background, Foreground & Brand Colors */}
      <form
        onSubmit={handleSaveColors}
        className="rounded-lg border border-mythria-stone bg-white p-6 space-y-5 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-mythria-stone pb-3">
          <div>
            <h2 className="flex items-center gap-2 font-editorial text-2xl font-medium">
              <Palette className="h-5 w-5 text-mythria-gold" />
              Website Background, Foreground &amp; Brand Colors
            </h2>
            <p className="text-mythria-muted">
              Full control over the entire storefront&apos;s background, foreground text, surfaces, borders, buttons, and accent colors
            </p>
          </div>
          <button
            type="button"
            onClick={() => setThemeColors(DEFAULT_THEME_COLORS)}
            className="rounded border border-mythria-stone px-3 py-1.5 font-semibold hover:bg-mythria-sand"
          >
            Reset to MYTHRIA Default
          </button>
        </div>

        {/* Quick Presets */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-mythria-muted mr-1">Quick Presets:</span>
          {THEME_PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              onClick={() => setThemeColors(preset.colors)}
              className="inline-flex items-center gap-2 rounded-full border border-mythria-stone bg-mythria-ivory px-3 py-1 font-medium hover:border-mythria-obsidian"
            >
              <span
                className="h-3 w-3 rounded-full border border-black/20"
                style={{ backgroundColor: preset.colors.background }}
              />
              <span
                className="h-3 w-3 rounded-full border border-black/20"
                style={{ backgroundColor: preset.colors.foreground }}
              />
              <span>{preset.name}</span>
            </button>
          ))}
        </div>

        {/* Live Theme Preview Strip */}
        <div
          style={{
            backgroundColor: themeColors.background,
            color: themeColors.foreground,
            borderColor: themeColors.border,
          }}
          className="rounded-lg border p-5 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <p style={{ color: themeColors.accent }} className="text-[10px] font-bold uppercase tracking-[0.2em]">
              LIVE STOREFRONT PREVIEW
            </p>
            <p className="font-editorial text-2xl font-medium">MYTHRIA Contemporary Tailoring</p>
            <p style={{ color: themeColors.secondaryText }} className="text-xs">
              Secondary copy &amp;{" "}
              <span style={{ color: themeColors.mutedText }}>muted caption preview</span>
            </p>
          </div>
          <div
            style={{
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
            }}
            className="rounded border px-4 py-3 flex items-center gap-3"
          >
            <span style={{ color: themeColors.saleAccent }} className="font-bold">
              20% OFF
            </span>
            <span style={{ color: themeColors.successAccent }} className="font-semibold">
              In Stock
            </span>
            <span
              style={{
                backgroundColor: themeColors.foreground,
                color: themeColors.background,
              }}
              className="rounded px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider"
            >
              Shop Button
            </span>
          </div>
        </div>

        {/* Individual Color Controls */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {(
            [
              { key: "background", label: "Page Background" },
              { key: "foreground", label: "Foreground / Primary Ink" },
              { key: "surface", label: "Secondary Surface" },
              { key: "border", label: "Borders & Dividers" },
              { key: "secondaryText", label: "Secondary Text" },
              { key: "mutedText", label: "Muted Text" },
              { key: "accent", label: "Primary Accent" },
              { key: "accentLight", label: "Light Accent" },
              { key: "saleAccent", label: "Sale / Alert Accent" },
              { key: "successAccent", label: "Success / Stock Accent" },
            ] as Array<{ key: keyof ThemeColors; label: string }>
          ).map((field) => (
            <div key={field.key} className="space-y-1">
              <label className="block font-semibold">{field.label}</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={themeColors[field.key]}
                  onChange={(e) =>
                    setThemeColors({ ...themeColors, [field.key]: e.target.value })
                  }
                  className="h-9 w-11 shrink-0 rounded border border-mythria-stone cursor-pointer"
                />
                <input
                  type="text"
                  value={themeColors[field.key]}
                  onChange={(e) =>
                    setThemeColors({ ...themeColors, [field.key]: e.target.value })
                  }
                  className="w-full rounded border border-mythria-stone px-2.5 py-1.5 font-mono text-[11px]"
                />
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between pt-1">
          {colorsSaved ? (
            <span className="font-semibold text-mythria-sage">{colorsSaved}</span>
          ) : (
            <span />
          )}
          <button
            type="submit"
            className="rounded bg-mythria-obsidian px-6 py-2.5 font-semibold uppercase tracking-widest text-white"
          >
            Save Website Colors
          </button>
        </div>
      </form>

      {/* Homepage Section Ordering & Text Editing */}
      <div className="rounded-lg border border-mythria-stone bg-white p-6 space-y-4">
        <h2 className="font-editorial text-2xl font-medium">Homepage Section Content & Order</h2>
        <div className="divide-y divide-mythria-stone/60">
          {sections.map((s, idx) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
              <div>
                <p className="font-bold text-sm">{s.title}</p>
                <p className="text-mythria-muted">{s.type} · {s.subtitle}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingSection(s)}
                  className="rounded border border-mythria-stone px-2.5 py-1.5 font-semibold hover:bg-mythria-sand"
                >
                  <Edit className="h-3.5 w-3.5 inline mr-1" /> Edit Text
                </button>
                <label className="flex items-center gap-1.5 font-semibold px-2">
                  <input
                    type="checkbox"
                    checked={s.isEnabled}
                    onChange={() => toggleSection(s)}
                  />
                  {s.isEnabled ? "Visible" : "Hidden"}
                </label>
                <button
                  type="button"
                  onClick={() => moveSection(idx, -1)}
                  className="rounded border border-mythria-stone p-1.5 hover:bg-mythria-sand"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => moveSection(idx, 1)}
                  className="rounded border border-mythria-stone p-1.5 hover:bg-mythria-sand"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Banners Manager */}
      <div className="grid gap-8 lg:grid-cols-12">
        <form
          onSubmit={handleCreateBanner}
          className="lg:col-span-5 rounded-lg border border-mythria-stone bg-white p-6 space-y-3 text-xs h-fit"
        >
          <h2 className="flex items-center gap-1.5 font-bold uppercase tracking-wider">
            <Plus className="h-4 w-4" /> Add Promotional Banner
          </h2>
          <input
            required
            placeholder="Banner Headline"
            value={newBanner.title}
            onChange={(e) => setNewBanner({ ...newBanner, title: e.target.value })}
            className="w-full rounded border border-mythria-stone px-3 py-2"
          />
          <input
            placeholder="Subtitle"
            value={newBanner.subtitle}
            onChange={(e) => setNewBanner({ ...newBanner, subtitle: e.target.value })}
            className="w-full rounded border border-mythria-stone px-3 py-2"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              placeholder="Promo Badge (e.g. NEW EDIT)"
              value={newBanner.promoText}
              onChange={(e) => setNewBanner({ ...newBanner, promoText: e.target.value })}
              className="rounded border border-mythria-stone px-3 py-2"
            />
            <input
              placeholder="Button Label"
              value={newBanner.ctaText}
              onChange={(e) => setNewBanner({ ...newBanner, ctaText: e.target.value })}
              className="rounded border border-mythria-stone px-3 py-2"
            />
          </div>
          <select
            value={newBanner.placement}
            onChange={(e) => setNewBanner({ ...newBanner, placement: e.target.value })}
            className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
          >
            <option value="HERO">Hero Carousel</option>
            <option value="FESTIVAL">Festival Banner</option>
            <option value="PROMO_MID">Mid-Page Promo</option>
          </select>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="font-semibold">Desktop Banner (Image or MP4/WebM Video)</span>
              <label className="cursor-pointer font-semibold text-mythria-gold hover:underline">
                <Upload className="h-3 w-3 inline mr-1" /> Upload Photo / Video
                <input
                  type="file"
                  accept="image/*,video/mp4,video/webm,video/quicktime"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) {
                      uploadBannerFile(
                        f,
                        "banner-desktop",
                        (url) => setNewBanner({ ...newBanner, desktopImageUrl: url }),
                        setBannerUploadError
                      );
                    }
                  }}
                />
              </label>
            </div>
            <input
              required
              placeholder="Desktop Image or Video URL (.mp4 / .webm / .jpg)"
              value={newBanner.desktopImageUrl}
              onChange={(e) => setNewBanner({ ...newBanner, desktopImageUrl: e.target.value })}
              className="w-full rounded border border-mythria-stone px-3 py-2"
            />
            <p className="mt-1 text-[10px] text-mythria-muted">
              {MEDIA_CRITERIA["banner-desktop"].hint}
            </p>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="font-semibold">Mobile Banner (Image or MP4/WebM Video)</span>
              <label className="cursor-pointer font-semibold text-mythria-gold hover:underline">
                <Upload className="h-3 w-3 inline mr-1" /> Upload Photo / Video
                <input
                  type="file"
                  accept="image/*,video/mp4,video/webm,video/quicktime"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) {
                      uploadBannerFile(
                        f,
                        "banner-mobile",
                        (url) => setNewBanner({ ...newBanner, mobileImageUrl: url }),
                        setBannerUploadError
                      );
                    }
                  }}
                />
              </label>
            </div>
            <input
              placeholder="Mobile Image or Video URL"
              value={newBanner.mobileImageUrl}
              onChange={(e) => setNewBanner({ ...newBanner, mobileImageUrl: e.target.value })}
              className="w-full rounded border border-mythria-stone px-3 py-2"
            />
            <p className="mt-1 text-[10px] text-mythria-muted">
              {MEDIA_CRITERIA["banner-mobile"].hint}
            </p>
          </div>

          {bannerUploadError && (
            <div className="flex items-start justify-between gap-2 rounded border border-mythria-terracotta/50 bg-mythria-terracotta/10 p-2.5 text-[11px] font-medium text-mythria-terracotta">
              <span>{bannerUploadError}</span>
              <button type="button" onClick={() => setBannerUploadError(null)}>
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <input
            placeholder="Target Link (e.g. /shop?category=women)"
            value={newBanner.ctaLink}
            onChange={(e) => setNewBanner({ ...newBanner, ctaLink: e.target.value })}
            className="w-full rounded border border-mythria-stone px-3 py-2"
          />
          <button
            type="submit"
            className="w-full rounded bg-mythria-obsidian py-2.5 font-semibold uppercase tracking-widest text-white"
          >
            Publish Banner
          </button>
        </form>

        <div className="lg:col-span-7 space-y-4">
          {banners.map((b) => {
            const isVideo = /\.(mp4|webm|mov)(\?|$)/i.test(b.desktopImageUrl);
            return (
            <div
              key={b.id}
              className="flex flex-col gap-4 rounded-lg border border-mythria-stone bg-white p-4 sm:flex-row sm:items-center"
            >
              {isVideo ? (
                <video
                  src={b.desktopImageUrl}
                  muted
                  loop
                  autoPlay
                  playsInline
                  className="h-24 w-40 rounded object-cover bg-black"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={b.desktopImageUrl}
                  alt={b.title}
                  className="h-24 w-40 rounded object-cover"
                />
              )}
              <div className="flex-1 text-xs space-y-1">
                <div className="flex items-center gap-1.5">
                  <span className="rounded bg-mythria-sand px-2 py-0.5 text-[10px] font-bold">
                    {b.placement}
                  </span>
                  {isVideo && (
                    <span className="rounded bg-mythria-obsidian px-2 py-0.5 text-[10px] font-bold text-mythria-gold-light">
                      VIDEO CLIP
                    </span>
                  )}
                </div>
                <p className="font-bold text-sm">{b.title}</p>
                <p className="text-mythria-muted">{b.ctaLink}</p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setEditBannerUploadError(null);
                    setEditingBanner(b);
                  }}
                  className="rounded border border-mythria-stone p-1.5 hover:bg-mythria-sand"
                  title="Edit Banner"
                >
                  <Edit className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => toggleBanner(b)}
                  className={`rounded px-3 py-1.5 font-semibold ${
                    b.isActive ? "bg-mythria-sage text-white" : "bg-mythria-sand text-mythria-muted"
                  }`}
                >
                  {b.isActive ? "Active" : "Disabled"}
                </button>
                <button
                  type="button"
                  onClick={() => deleteBanner(b.id)}
                  className="text-mythria-terracotta p-1.5"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
            );
          })}
        </div>
      </div>

      {/* Storefront Footer Editor */}
      <form
        onSubmit={handleSaveFooter}
        className="rounded-lg border border-mythria-stone bg-white p-6 space-y-5 text-xs"
      >
        <div className="border-b border-mythria-stone pb-3">
          <h2 className="font-editorial text-2xl font-medium">
            Storefront Footer Content &amp; Support Details
          </h2>
          <p className="text-mythria-muted">
            Edit every text block, column heading, concierge link, support contact, trust badge, and copyright notice in the footer.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block font-semibold">Brand Bio Paragraph</label>
            <textarea
              rows={2}
              value={footerForm.brandBio}
              onChange={(e) => setFooterForm({ ...footerForm, brandBio: e.target.value })}
              className="w-full rounded border border-mythria-stone px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold">Brand Origin Highlight Line</label>
            <input
              value={footerForm.originLine}
              onChange={(e) => setFooterForm({ ...footerForm, originLine: e.target.value })}
              className="w-full rounded border border-mythria-stone px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold">Column 1 Heading (&quot;Shop Categories&quot;)</label>
            <input
              value={footerForm.col1Title}
              onChange={(e) => setFooterForm({ ...footerForm, col1Title: e.target.value })}
              className="w-full rounded border border-mythria-stone px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold">New Arrivals Link Label</label>
            <input
              value={footerForm.newArrivalsLabel}
              onChange={(e) =>
                setFooterForm({ ...footerForm, newArrivalsLabel: e.target.value })
              }
              className="w-full rounded border border-mythria-stone px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold">Offers Link Label</label>
            <input
              value={footerForm.offersLabel}
              onChange={(e) => setFooterForm({ ...footerForm, offersLabel: e.target.value })}
              className="w-full rounded border border-mythria-stone px-3 py-2"
            />
          </div>
        </div>

        {/* Column 2 Concierge Links */}
        <div className="space-y-3 border-t border-mythria-stone pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <label className="font-semibold">Column 2 Heading:</label>
              <input
                value={footerForm.col2Title}
                onChange={(e) => setFooterForm({ ...footerForm, col2Title: e.target.value })}
                className="rounded border border-mythria-stone px-2.5 py-1.5 font-semibold"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                setFooterForm({
                  ...footerForm,
                  conciergeLinks: [
                    ...footerForm.conciergeLinks,
                    { label: "New Link", href: "/shop" },
                  ],
                })
              }
              className="rounded border border-mythria-obsidian px-3 py-1 font-semibold"
            >
              + Add Footer Link
            </button>
          </div>
          {footerForm.conciergeLinks.map((lnk, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2">
              <input
                placeholder="Link Label"
                value={lnk.label}
                onChange={(e) => {
                  const next = [...footerForm.conciergeLinks];
                  next[idx] = { ...next[idx], label: e.target.value };
                  setFooterForm({ ...footerForm, conciergeLinks: next });
                }}
                className="col-span-5 rounded border border-mythria-stone px-3 py-1.5"
              />
              <input
                placeholder="Link URL (e.g. /account)"
                value={lnk.href}
                onChange={(e) => {
                  const next = [...footerForm.conciergeLinks];
                  next[idx] = { ...next[idx], href: e.target.value };
                  setFooterForm({ ...footerForm, conciergeLinks: next });
                }}
                className="col-span-6 rounded border border-mythria-stone px-3 py-1.5"
              />
              <button
                type="button"
                onClick={() =>
                  setFooterForm({
                    ...footerForm,
                    conciergeLinks: footerForm.conciergeLinks.filter((_, i) => i !== idx),
                  })
                }
                className="col-span-1 text-mythria-terracotta flex items-center justify-center"
                title="Remove Link"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>

        {/* Column 3 Support & Bottom Strip */}
        <div className="grid gap-4 border-t border-mythria-stone pt-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block font-semibold">Column 3 Heading (&quot;Customer Support&quot;)</label>
            <input
              value={footerForm.col3Title}
              onChange={(e) => setFooterForm({ ...footerForm, col3Title: e.target.value })}
              className="w-full rounded border border-mythria-stone px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold">Support Hours</label>
            <input
              value={footerForm.supportHours}
              onChange={(e) => setFooterForm({ ...footerForm, supportHours: e.target.value })}
              className="w-full rounded border border-mythria-stone px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold">Support Email</label>
            <input
              type="email"
              value={footerEmail}
              onChange={(e) => setFooterEmail(e.target.value)}
              className="w-full rounded border border-mythria-stone px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold">WhatsApp &amp; Call Number</label>
            <input
              value={footerPhone}
              onChange={(e) => setFooterPhone(e.target.value)}
              className="w-full rounded border border-mythria-stone px-3 py-2"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block font-semibold">
              Trust &amp; Payment Badges (comma-separated)
            </label>
            <input
              value={trustBadgesInput}
              onChange={(e) => setTrustBadgesInput(e.target.value)}
              className="w-full rounded border border-mythria-stone px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold">Copyright Text (Bottom Left)</label>
            <input
              value={footerForm.copyrightText}
              onChange={(e) =>
                setFooterForm({ ...footerForm, copyrightText: e.target.value })
              }
              className="w-full rounded border border-mythria-stone px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold">Bottom Right Tagline</label>
            <input
              value={footerForm.bottomTagline}
              onChange={(e) =>
                setFooterForm({ ...footerForm, bottomTagline: e.target.value })
              }
              className="w-full rounded border border-mythria-stone px-3 py-2"
            />
          </div>

          {/* Social Media Redirect URLs */}
          <div className="sm:col-span-2 rounded-lg border border-mythria-stone/80 bg-mythria-ivory/60 p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-mythria-obsidian">
              Social Media Connections (Clickable Icon Redirects)
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold">Instagram Profile URL</label>
                <input
                  value={footerForm.socialLinks.instagramUrl}
                  onChange={(e) =>
                    setFooterForm({
                      ...footerForm,
                      socialLinks: { ...footerForm.socialLinks, instagramUrl: e.target.value },
                    })
                  }
                  placeholder="https://www.instagram.com/yourhandle"
                  className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Facebook Page URL</label>
                <input
                  value={footerForm.socialLinks.facebookUrl}
                  onChange={(e) =>
                    setFooterForm({
                      ...footerForm,
                      socialLinks: { ...footerForm.socialLinks, facebookUrl: e.target.value },
                    })
                  }
                  placeholder="https://www.facebook.com/yourpage"
                  className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">YouTube Channel URL</label>
                <input
                  value={footerForm.socialLinks.youtubeUrl}
                  onChange={(e) =>
                    setFooterForm({
                      ...footerForm,
                      socialLinks: { ...footerForm.socialLinks, youtubeUrl: e.target.value },
                    })
                  }
                  placeholder="https://www.youtube.com/@yourchannel"
                  className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">WhatsApp Direct Link</label>
                <input
                  value={footerForm.socialLinks.whatsappUrl}
                  onChange={(e) =>
                    setFooterForm({
                      ...footerForm,
                      socialLinks: { ...footerForm.socialLinks, whatsappUrl: e.target.value },
                    })
                  }
                  placeholder="https://wa.me/919840000000"
                  className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
                />
              </div>
            </div>
          </div>

          {/* Android App Download Button */}
          <div className="sm:col-span-2 rounded-lg border border-mythria-gold/50 bg-amber-50/40 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-mythria-obsidian">
                Android App Download Button (&quot;Download Now&quot;)
              </h3>
              <label className="flex items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  checked={footerForm.androidAppEnabled}
                  onChange={(e) =>
                    setFooterForm({ ...footerForm, androidAppEnabled: e.target.checked })
                  }
                />
                {footerForm.androidAppEnabled ? "Shown in Footer" : "Hidden"}
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block font-semibold">Button Title</label>
                <input
                  value={footerForm.androidAppLabel}
                  onChange={(e) =>
                    setFooterForm({ ...footerForm, androidAppLabel: e.target.value })
                  }
                  placeholder="Download Now"
                  className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Small Subtext</label>
                <input
                  value={footerForm.androidAppSubtext}
                  onChange={(e) =>
                    setFooterForm({ ...footerForm, androidAppSubtext: e.target.value })
                  }
                  placeholder="Android App · Google Play"
                  className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Play Store / APK Redirect URL *</label>
                <input
                  value={footerForm.androidAppUrl}
                  onChange={(e) =>
                    setFooterForm({ ...footerForm, androidAppUrl: e.target.value })
                  }
                  placeholder="https://play.google.com/store/apps/details?id=..."
                  className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          {footerSaved ? (
            <span className="font-semibold text-mythria-sage">{footerSaved}</span>
          ) : (
            <span />
          )}
          <button
            type="submit"
            className="rounded bg-mythria-obsidian px-6 py-2.5 font-semibold uppercase tracking-widest text-white"
          >
            Save Footer Content
          </button>
        </div>
      </form>

      {/* Edit Section Text Modal */}
      {editingSection && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/50" onClick={() => setEditingSection(null)} />
          <form
            onSubmit={saveSectionText}
            className="relative z-10 w-full max-w-md rounded-lg bg-white p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-mythria-stone pb-3">
              <h3 className="font-editorial text-2xl">Edit Section Content</h3>
              <button type="button" onClick={() => setEditingSection(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div>
              <label className="mb-1 block font-semibold">Section Heading</label>
              <input
                required
                value={editingSection.title}
                onChange={(e) =>
                  setEditingSection({ ...editingSection, title: e.target.value })
                }
                className="w-full rounded border border-mythria-stone px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Subtitle / Description</label>
              <textarea
                rows={3}
                value={editingSection.subtitle || ""}
                onChange={(e) =>
                  setEditingSection({ ...editingSection, subtitle: e.target.value })
                }
                className="w-full rounded border border-mythria-stone px-3 py-2"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded bg-mythria-obsidian py-2.5 font-semibold uppercase tracking-widest text-white"
            >
              Save Section Content
            </button>
          </form>
        </div>
      )}

      {/* Edit Banner Modal */}
      {editingBanner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/50" onClick={() => setEditingBanner(null)} />
          <form
            onSubmit={handleSaveBannerEdit}
            className="relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg bg-white p-6 shadow-2xl space-y-3 text-xs"
          >
            <div className="flex items-center justify-between border-b border-mythria-stone pb-3">
              <h3 className="font-editorial text-2xl">Edit Banner</h3>
              <button type="button" onClick={() => setEditingBanner(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <input
              required
              placeholder="Headline"
              value={editingBanner.title}
              onChange={(e) => setEditingBanner({ ...editingBanner, title: e.target.value })}
              className="w-full rounded border border-mythria-stone px-3 py-2"
            />
            <input
              placeholder="Subtitle"
              value={editingBanner.subtitle || ""}
              onChange={(e) => setEditingBanner({ ...editingBanner, subtitle: e.target.value })}
              className="w-full rounded border border-mythria-stone px-3 py-2"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="Promo Badge"
                value={editingBanner.promoText || ""}
                onChange={(e) => setEditingBanner({ ...editingBanner, promoText: e.target.value })}
                className="rounded border border-mythria-stone px-3 py-2"
              />
              <input
                placeholder="Button Label"
                value={editingBanner.ctaText || ""}
                onChange={(e) => setEditingBanner({ ...editingBanner, ctaText: e.target.value })}
                className="rounded border border-mythria-stone px-3 py-2"
              />
            </div>
            <input
              placeholder="Target Link"
              value={editingBanner.ctaLink || ""}
              onChange={(e) => setEditingBanner({ ...editingBanner, ctaLink: e.target.value })}
              className="w-full rounded border border-mythria-stone px-3 py-2"
            />
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="font-semibold">Desktop Banner (Image or Video)</span>
                <label className="cursor-pointer font-semibold text-mythria-gold hover:underline">
                  <Upload className="h-3 w-3 inline mr-1" /> Upload Photo / Video
                  <input
                    type="file"
                    accept="image/*,video/mp4,video/webm,video/quicktime"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) {
                        uploadBannerFile(
                          f,
                          "banner-desktop",
                          (url) =>
                            setEditingBanner({ ...editingBanner, desktopImageUrl: url }),
                          setEditBannerUploadError
                        );
                      }
                    }}
                  />
                </label>
              </div>
              <input
                required
                value={editingBanner.desktopImageUrl}
                onChange={(e) =>
                  setEditingBanner({ ...editingBanner, desktopImageUrl: e.target.value })
                }
                className="w-full rounded border border-mythria-stone px-3 py-2"
              />
              <p className="mt-1 text-[10px] text-mythria-muted">
                {MEDIA_CRITERIA["banner-desktop"].hint}
              </p>
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="font-semibold">Mobile Banner (Image or Video)</span>
                <label className="cursor-pointer font-semibold text-mythria-gold hover:underline">
                  <Upload className="h-3 w-3 inline mr-1" /> Upload Photo / Video
                  <input
                    type="file"
                    accept="image/*,video/mp4,video/webm,video/quicktime"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) {
                        uploadBannerFile(
                          f,
                          "banner-mobile",
                          (url) =>
                            setEditingBanner({ ...editingBanner, mobileImageUrl: url }),
                          setEditBannerUploadError
                        );
                      }
                    }}
                  />
                </label>
              </div>
              <input
                value={editingBanner.mobileImageUrl || ""}
                onChange={(e) =>
                  setEditingBanner({ ...editingBanner, mobileImageUrl: e.target.value })
                }
                className="w-full rounded border border-mythria-stone px-3 py-2"
              />
              <p className="mt-1 text-[10px] text-mythria-muted">
                {MEDIA_CRITERIA["banner-mobile"].hint}
              </p>
            </div>
            {editBannerUploadError && (
              <div className="flex items-start justify-between gap-2 rounded border border-mythria-terracotta/50 bg-mythria-terracotta/10 p-2.5 text-[11px] font-medium text-mythria-terracotta">
                <span>{editBannerUploadError}</span>
                <button type="button" onClick={() => setEditBannerUploadError(null)}>
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            <button
              type="submit"
              className="w-full rounded bg-mythria-obsidian py-2.5 font-semibold uppercase tracking-widest text-white"
            >
              Update Banner
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
