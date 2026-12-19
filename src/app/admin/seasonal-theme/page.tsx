"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  CheckCircle2,
  Eye,
  Palette,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import {
  ActiveFestivalConfig,
  DEFAULT_FESTIVAL_CONFIG,
  FESTIVAL_THEMES,
  FESTIVAL_THEME_LIST,
  FestivalThemeKey,
  ScheduledFestivalTheme,
  doDateRangesOverlap,
  mergeFestivalConfig,
  resolveEffectiveFestivalTheme,
} from "@/lib/festivalThemes";
import { BrandLogo } from "@/components/store/BrandLogo";
import { FestivalBannerStrip } from "@/components/store/FestivalBannerStrip";
import { FestivalInteractiveCanvas } from "@/components/store/FestivalInteractiveCanvas";
import { validateMediaFileClient } from "@/lib/clientMediaValidation";
import { MEDIA_CRITERIA } from "@/lib/mediaCriteria";

export default function AdminSeasonalThemePage() {
  const [storeName, setStoreName] = useState("MYTHRIA");
  const [baseLogoUrl, setBaseLogoUrl] = useState<string | null>(null);
  const [config, setConfig] = useState<ActiveFestivalConfig>(DEFAULT_FESTIVAL_CONFIG);
  const [scheduledThemes, setScheduledThemes] = useState<ScheduledFestivalTheme[]>([]);
  const [liveResolved, setLiveResolved] = useState<ActiveFestivalConfig>(DEFAULT_FESTIVAL_CONFIG);

  const [previewOpen, setPreviewOpen] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const load = async () => {
    const res = await fetch("/api/admin/settings", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    const st = data.settings;
    if (!st) return;
    setStoreName(st.storeName || "MYTHRIA");
    setBaseLogoUrl(st.logoUrl || null);
    const theme = (st.themeConfig as Record<string, unknown>) || {};
    const merged = mergeFestivalConfig((theme.festivalTheme as Partial<ActiveFestivalConfig>) || null);
    setConfig(merged);
    setScheduledThemes(
      Array.isArray(theme.scheduledThemes) ? (theme.scheduledThemes as ScheduledFestivalTheme[]) : []
    );
    setLiveResolved(resolveEffectiveFestivalTheme(theme));
  };

  useEffect(() => {
    load();
  }, []);

  const flash = (kind: "ok" | "err", text: string) => {
    setNotice({ kind, text });
    setTimeout(() => setNotice(null), 5000);
  };

  const handleSaveTheme = async (override?: ActiveFestivalConfig) => {
    const payload = override ?? config;
    if (payload.startsAt && payload.endsAt && payload.startsAt > payload.endsAt) {
      flash("err", "End date cannot be earlier than start date.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          festivalTheme: payload,
          scheduledThemes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        flash("err", data.error || "Could not save theme settings.");
        return;
      }
      if (override) setConfig(override);
      flash(
        "ok",
        payload.festivalKey === "NONE" || payload.enabled === false
          ? "Restored standard MYTHRIA theme."
          : `Saved ${FESTIVAL_THEMES[payload.festivalKey]?.name} theme settings.`
      );
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleScheduleCampaign = async () => {
    if (config.festivalKey === "NONE") {
      flash("err", "Choose a festival theme (other than Standard) before scheduling.");
      return;
    }
    if (!config.startsAt || !config.endsAt) {
      flash("err", "Select both Start Date and End Date to schedule a future theme.");
      return;
    }
    if (config.startsAt > config.endsAt) {
      flash("err", "End date cannot be earlier than start date.");
      return;
    }

    const conflict = scheduledThemes
      .filter((s) => s.enabled)
      .find((s) => doDateRangesOverlap(s.startsAt, s.endsAt, config.startsAt, config.endsAt));
    if (conflict) {
      flash(
        "err",
        `Dates overlap with existing scheduled theme "${FESTIVAL_THEMES[conflict.festivalKey]?.name}" (${conflict.startsAt} to ${conflict.endsAt}). Only one global festival theme may run at a time.`
      );
      return;
    }

    const nextEntry: ScheduledFestivalTheme = {
      id: `sched_${Date.now()}`,
      festivalKey: config.festivalKey,
      name: FESTIVAL_THEMES[config.festivalKey]?.name,
      startsAt: config.startsAt,
      endsAt: config.endsAt,
      enabled: true,
      config: { ...config, enabled: true },
    };
    const nextQueue = [...scheduledThemes, nextEntry].sort((a, b) =>
      a.startsAt.localeCompare(b.startsAt)
    );

    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scheduledThemes: nextQueue }),
      });
      const data = await res.json();
      if (!res.ok) {
        flash("err", data.error || "Could not schedule theme.");
      } else {
        setScheduledThemes(nextQueue);
        flash(
          "ok",
          `Scheduled ${FESTIVAL_THEMES[config.festivalKey]?.name} for ${config.startsAt} → ${config.endsAt}. It will activate & expire automatically.`
        );
        await load();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveQueue = async (nextQueue: ScheduledFestivalTheme[]) => {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scheduledThemes: nextQueue }),
      });
      const data = await res.json();
      if (!res.ok) {
        flash("err", data.error || "Could not update schedule queue.");
      } else {
        setScheduledThemes(nextQueue);
        await load();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleUploadAsset = async (
    file: File,
    field: "festivalLogoUrl" | "desktopBannerUrl" | "mobileBannerUrl",
    slot: "branding-logo" | "banner-desktop" | "banner-mobile"
  ) => {
    setUploadErr(null);
    const check = await validateMediaFileClient(file, slot);
    if (!check.valid) {
      setUploadErr(check.error);
      return;
    }
    const fd = new FormData();
    fd.append("file", file);
    fd.append("folder", "festival-themes");
    fd.append("purpose", slot);
    const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
    const data = await res.json();
    if (res.ok && data.url) {
      setConfig((prev) => ({ ...prev, [field]: data.url }));
    } else {
      setUploadErr(data.error || "Asset upload failed.");
    }
  };

  const spec = FESTIVAL_THEMES[config.festivalKey] || FESTIVAL_THEMES.NONE;
  const previewBg =
    config.festivalKey !== "NONE" && config.overrideColors
      ? config.customColors?.background || spec.colors.background
      : "#FAF8F5";
  const previewFg =
    config.festivalKey !== "NONE" && config.overrideColors
      ? config.customColors?.foreground || spec.colors.foreground
      : "#141413";
  const previewAccent =
    config.festivalKey !== "NONE" && config.overrideColors
      ? config.customColors?.accent || spec.colors.accent
      : "#B8863B";

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-mythria-stone pb-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-mythria-gold">
            STOREFRONT TRANSFORMATION ENGINE
          </p>
          <h1 className="font-editorial text-4xl font-medium">Seasonal Theme Manager</h1>
          <p className="mt-1 text-xs text-mythria-muted">
            Transform Mythria&apos;s colours, brand logo accent, banners, and desktop cursor animations for Indian &amp; international festivals without code changes or deployments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="rounded-full border border-mythria-stone bg-white px-3.5 py-1.5 text-xs">
            Live Now:{" "}
            <strong className="text-mythria-obsidian">
              {liveResolved.festivalKey === "NONE"
                ? "Standard MYTHRIA Default"
                : FESTIVAL_THEMES[liveResolved.festivalKey]?.name}
            </strong>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSaveTheme({ ...DEFAULT_FESTIVAL_CONFIG, enabled: false })}
            className="inline-flex items-center gap-1.5 rounded border border-mythria-terracotta bg-white px-3.5 py-2 text-xs font-semibold text-mythria-terracotta hover:bg-red-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restore Default Theme
          </button>
          <Link
            href="/"
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded bg-mythria-obsidian px-4 py-2 text-xs font-semibold text-white hover:bg-mythria-charcoal"
          >
            <Eye className="h-3.5 w-3.5 text-mythria-gold-light" />
            View Live Storefront
          </Link>
        </div>
      </div>

      {notice && (
        <div
          className={`flex items-center justify-between rounded-lg border px-4 py-3 text-xs font-medium ${
            notice.kind === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            {notice.text}
          </span>
          <button type="button" onClick={() => setNotice(null)} className="opacity-70">
            Dismiss
          </button>
        </div>
      )}

      {/* Main Editor + Live Interactive Preview */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Controls (7 cols) */}
        <div className="lg:col-span-7 space-y-5 rounded-xl border border-mythria-stone bg-white p-6 text-xs shadow-sm">
          {/* 1. Festival Picker & Master Toggle */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold">Select Festival Theme</label>
              <select
                value={config.festivalKey}
                onChange={(e) => {
                  const key = e.target.value as FestivalThemeKey;
                  const nextSpec = FESTIVAL_THEMES[key];
                  setConfig({
                    ...config,
                    festivalKey: key,
                    enabled: key !== "NONE",
                    customColors: null,
                    customHeadline: "",
                    customSubtext: "",
                    ctaLabel: "",
                    ctaHref: nextSpec.defaultCtaHref,
                  });
                }}
                className="w-full rounded-lg border border-mythria-stone bg-white px-3 py-2.5 font-semibold"
              >
                {FESTIVAL_THEME_LIST.map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end">
              <label className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg border border-mythria-stone bg-mythria-ivory px-3.5 py-2.5 font-semibold">
                <input
                  type="checkbox"
                  checked={config.festivalKey !== "NONE" && config.enabled !== false}
                  disabled={config.festivalKey === "NONE"}
                  onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
                />
                Enable Selected Festival Theme
              </label>
            </div>
          </div>

          {config.festivalKey !== "NONE" && (
            <>
              {/* 2. Effects & Visual Controls */}
              <div className="rounded-xl border border-mythria-stone bg-mythria-ivory/60 p-4 space-y-2.5">
                <p className="font-bold uppercase tracking-wider text-mythria-obsidian">
                  Effects, Palette &amp; Accessibility Toggles
                </p>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <label className="flex cursor-pointer items-center gap-2 rounded border border-mythria-stone bg-white px-3 py-2 font-medium">
                    <input
                      type="checkbox"
                      checked={config.overrideColors}
                      onChange={(e) => setConfig({ ...config, overrideColors: e.target.checked })}
                    />
                    Apply Festival Colour Palette
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 rounded border border-mythria-stone bg-white px-3 py-2 font-medium">
                    <input
                      type="checkbox"
                      checked={config.ambientEffects !== false}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          ambientEffects: e.target.checked,
                          interactiveEffects: e.target.checked || config.cursorEffects !== false,
                        })
                      }
                    />
                    Ambient Particles (Snow, Sparks, Hearts)
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 rounded border border-mythria-stone bg-white px-3 py-2 font-medium">
                    <input
                      type="checkbox"
                      checked={config.cursorEffects !== false}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          cursorEffects: e.target.checked,
                          interactiveEffects: config.ambientEffects !== false || e.target.checked,
                        })
                      }
                    />
                    Desktop Cursor Trail Effects
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 rounded border border-mythria-stone bg-white px-3 py-2 font-medium">
                    <input
                      type="checkbox"
                      checked={Boolean(config.popupEnabled)}
                      onChange={(e) => setConfig({ ...config, popupEnabled: e.target.checked })}
                    />
                    Show Festive Offer Popup Card
                  </label>
                </div>

                {/* Custom Palette Swatches */}
                {config.overrideColors && (
                  <div className="border-t border-mythria-stone/60 pt-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="flex items-center gap-1.5 font-semibold">
                        <Palette className="h-3.5 w-3.5 text-mythria-gold" />
                        Customize Festival Palette
                      </span>
                      <button
                        type="button"
                        onClick={() => setConfig({ ...config, customColors: null })}
                        className="text-[11px] font-semibold text-mythria-gold hover:underline"
                      >
                        Reset to {spec.shortTag} Preset
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      {(
                        [
                          ["background", "Background", spec.colors.background],
                          ["foreground", "Primary Text", spec.colors.foreground],
                          ["surface", "Card Surface", spec.colors.surface],
                          ["accent", "Brand Accent", spec.colors.accent],
                        ] as const
                      ).map(([k, lbl, fallback]) => (
                        <label
                          key={k}
                          className="flex items-center justify-between rounded border border-mythria-stone bg-white px-2.5 py-1.5"
                        >
                          <span className="text-[11px] font-medium">{lbl}</span>
                          <input
                            type="color"
                            value={(config.customColors?.[k] as string) || fallback}
                            onChange={(e) =>
                              setConfig({
                                ...config,
                                customColors: {
                                  ...(config.customColors || {}),
                                  [k]: e.target.value,
                                },
                              })
                            }
                            className="h-6 w-8 cursor-pointer border-0 bg-transparent p-0"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* 3. Festival Logo & Banners */}
              <div className="rounded-xl border border-mythria-stone bg-mythria-ivory/60 p-4 space-y-3">
                <p className="font-bold uppercase tracking-wider text-mythria-obsidian">
                  Seasonal Logo &amp; Promotional Banners (Optional)
                </p>

                {uploadErr && (
                  <p className="rounded border border-red-200 bg-red-50 px-3 py-1.5 text-[11px] font-semibold text-red-700">
                    {uploadErr}
                  </p>
                )}

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="font-semibold">Festival Logo</label>
                      <label className="inline-flex cursor-pointer items-center gap-1 font-semibold text-mythria-gold hover:underline">
                        <Upload className="h-3 w-3" /> Upload
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = "";
                            if (f) handleUploadAsset(f, "festivalLogoUrl", "branding-logo");
                          }}
                        />
                      </label>
                    </div>
                    <input
                      placeholder="Empty = original + accent crest"
                      value={config.festivalLogoUrl || ""}
                      onChange={(e) =>
                        setConfig({ ...config, festivalLogoUrl: e.target.value || null })
                      }
                      className="w-full rounded border border-mythria-stone bg-white px-2.5 py-1.5"
                    />
                    <p className="mt-1 text-[10px] text-mythria-muted">
                      {MEDIA_CRITERIA["branding-logo"].hint}
                    </p>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="font-semibold">Desktop Promo Banner</label>
                      <label className="inline-flex cursor-pointer items-center gap-1 font-semibold text-mythria-gold hover:underline">
                        <Upload className="h-3 w-3" /> Upload
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = "";
                            if (f) handleUploadAsset(f, "desktopBannerUrl", "banner-desktop");
                          }}
                        />
                      </label>
                    </div>
                    <input
                      placeholder="https://... or /uploads/..."
                      value={config.desktopBannerUrl || ""}
                      onChange={(e) =>
                        setConfig({ ...config, desktopBannerUrl: e.target.value || null })
                      }
                      className="w-full rounded border border-mythria-stone bg-white px-2.5 py-1.5"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="font-semibold">Mobile Promo Banner</label>
                      <label className="inline-flex cursor-pointer items-center gap-1 font-semibold text-mythria-gold hover:underline">
                        <Upload className="h-3 w-3" /> Upload
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = "";
                            if (f) handleUploadAsset(f, "mobileBannerUrl", "banner-mobile");
                          }}
                        />
                      </label>
                    </div>
                    <input
                      placeholder="https://... or /uploads/..."
                      value={config.mobileBannerUrl || ""}
                      onChange={(e) =>
                        setConfig({ ...config, mobileBannerUrl: e.target.value || null })
                      }
                      className="w-full rounded border border-mythria-stone bg-white px-2.5 py-1.5"
                    />
                  </div>
                </div>

                {/* Copy Overrides */}
                <div className="grid gap-3 pt-1 sm:grid-cols-2">
                  <input
                    placeholder={`Headline (${spec.defaultHeadline})`}
                    value={config.customHeadline || ""}
                    onChange={(e) => setConfig({ ...config, customHeadline: e.target.value })}
                    className="rounded border border-mythria-stone bg-white px-3 py-2"
                  />
                  <input
                    placeholder={`Subtext (${spec.defaultSubtext})`}
                    value={config.customSubtext || ""}
                    onChange={(e) => setConfig({ ...config, customSubtext: e.target.value })}
                    className="rounded border border-mythria-stone bg-white px-3 py-2"
                  />
                  <input
                    placeholder={`CTA Label (${spec.defaultCtaLabel})`}
                    value={config.ctaLabel || ""}
                    onChange={(e) => setConfig({ ...config, ctaLabel: e.target.value })}
                    className="rounded border border-mythria-stone bg-white px-3 py-2"
                  />
                  <input
                    placeholder={`CTA Link (${spec.defaultCtaHref})`}
                    value={config.ctaHref || ""}
                    onChange={(e) => setConfig({ ...config, ctaHref: e.target.value })}
                    className="rounded border border-mythria-stone bg-white px-3 py-2"
                  />
                </div>

                {config.popupEnabled && (
                  <div className="grid gap-3 border-t border-mythria-stone/60 pt-3 sm:grid-cols-2">
                    <input
                      placeholder="Popup Headline (e.g. Celebrate Diwali with 15% Off)"
                      value={config.popupTitle || ""}
                      onChange={(e) => setConfig({ ...config, popupTitle: e.target.value })}
                      className="rounded border border-mythria-stone bg-white px-3 py-2"
                    />
                    <input
                      placeholder="Popup Promo Code (e.g. DIWALI15)"
                      value={config.popupCode || ""}
                      onChange={(e) =>
                        setConfig({ ...config, popupCode: e.target.value.toUpperCase() })
                      }
                      className="rounded border border-mythria-stone bg-white px-3 py-2 font-mono uppercase"
                    />
                  </div>
                )}
              </div>

              {/* 4. Campaign Date Scheduling */}
              <div className="rounded-xl border border-mythria-stone bg-mythria-ivory/60 p-4 space-y-2.5">
                <p className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-mythria-obsidian">
                  <Calendar className="h-3.5 w-3.5 text-mythria-gold" />
                  Schedule Dates (Auto-Activate &amp; Auto-Restore Default Theme)
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-semibold">Start Date (Optional)</label>
                    <input
                      type="date"
                      value={config.startsAt || ""}
                      onChange={(e) => setConfig({ ...config, startsAt: e.target.value || null })}
                      className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">End Date (Optional)</label>
                    <input
                      type="date"
                      value={config.endsAt || ""}
                      onChange={(e) => setConfig({ ...config, endsAt: e.target.value || null })}
                      className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-mythria-muted">
                  Leave dates empty to apply immediately until turned off, OR set dates and click{" "}
                  <strong>Schedule Future Campaign</strong> to queue automatic transitions.
                </p>
              </div>
            </>
          )}

          {/* Save / Activate / Schedule Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-mythria-stone pt-4">
            {config.festivalKey !== "NONE" && (
              <button
                type="button"
                disabled={saving}
                onClick={handleScheduleCampaign}
                className="inline-flex items-center gap-1.5 rounded border border-mythria-obsidian bg-white px-4 py-2.5 font-semibold hover:bg-mythria-sand disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Schedule Future Campaign
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSaveTheme()}
              className="inline-flex items-center gap-1.5 rounded bg-mythria-obsidian px-6 py-2.5 font-semibold uppercase tracking-widest text-white hover:bg-mythria-charcoal disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5 text-mythria-gold-light" />
              {config.festivalKey === "NONE"
                ? "Apply Standard Theme"
                : config.enabled === false
                ? "Save (Paused)"
                : `Activate ${spec.shortTag}`}
            </button>
          </div>
        </div>

        {/* Right Live Interactive Preview Sandbox (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-xl border border-mythria-stone bg-white p-4 shadow-sm space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-mythria-stone pb-2.5">
              <div>
                <p className="font-bold uppercase tracking-wider text-mythria-obsidian">
                  Live Interactive Storefront Preview
                </p>
                <p className="text-[11px] text-mythria-muted">
                  Move cursor inside the box below to preview desktop particle &amp; palette transform before publishing.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen((v) => !v)}
                className="rounded border border-mythria-stone px-2.5 py-1 text-[11px] font-semibold"
              >
                {previewOpen ? "Hide Preview" : "Show Preview"}
              </button>
            </div>

            {previewOpen && (
              <div
                className="relative overflow-hidden rounded-xl border border-mythria-stone transition-colors"
                style={{ backgroundColor: previewBg, color: previewFg, minHeight: 360 }}
              >
                {/* Simulated Store Header */}
                <div className="flex items-center justify-between border-b border-black/10 px-4 py-3">
                  <BrandLogo
                    storeName={storeName}
                    logoUrl={baseLogoUrl}
                    festivalKey={config.festivalKey}
                    festivalLogoUrl={config.festivalLogoUrl}
                  />
                  <div className="flex gap-3 text-[10px] font-semibold uppercase tracking-wider opacity-75">
                    <span>Men</span>
                    <span>Women</span>
                    <span style={{ color: previewAccent }}>Offers</span>
                  </div>
                </div>

                {/* Festival Strip & Banner */}
                <FestivalBannerStrip config={{ ...config, enabled: config.festivalKey !== "NONE" }} />

                {/* Simulated Hero + Product Sample */}
                <div className="p-5 space-y-4">
                  <div
                    className="rounded-lg border p-4"
                    style={{
                      backgroundColor: config.overrideColors ? spec.colors.surface : "#F1ECE4",
                      borderColor: config.overrideColors ? spec.colors.border : "#E5DDD0",
                    }}
                  >
                    <p
                      className="text-[10px] font-bold uppercase tracking-[0.2em]"
                      style={{ color: previewAccent }}
                    >
                      {config.festivalKey === "NONE" ? "MYTHRIA COLLECTION" : spec.shortTag}
                    </p>
                    <p className="mt-1 font-editorial text-2xl font-medium">
                      {config.customHeadline?.trim() ||
                        spec.defaultHeadline ||
                        "Modern Indian Clothing for Every Occasion"}
                    </p>
                    <button
                      type="button"
                      className="mt-3 rounded-full px-4 py-1.5 text-[10px] font-semibold uppercase tracking-widest text-white"
                      style={{ backgroundColor: previewFg }}
                    >
                      {config.ctaLabel?.trim() || spec.defaultCtaLabel || "Shop Collection"}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    {["Kaveri Linen Kurta Shirt", "Chanderi Festive Tunic"].map((title, idx) => (
                      <div
                        key={title}
                        className="rounded-lg border bg-white/80 p-2.5 text-mythria-obsidian"
                        style={{
                          borderColor: config.overrideColors ? spec.colors.border : "#E5DDD0",
                        }}
                      >
                        <div className="h-20 rounded bg-stone-200/70 flex items-center justify-center text-[10px] text-stone-500">
                          Product Photo Preserved
                        </div>
                        <p className="mt-2 truncate font-semibold text-[11px]">{title}</p>
                        <p className="font-bold text-[11px]" style={{ color: previewAccent }}>
                          {idx === 0 ? "₹2,499" : "₹3,299"}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Live Contained Interactive Canvas */}
                <FestivalInteractiveCanvas
                  festivalKey={config.festivalKey}
                  enabled={config.festivalKey !== "NONE"}
                  ambientEnabled={config.ambientEffects !== false}
                  cursorEnabled={config.cursorEffects !== false}
                  contained
                />
              </div>
            )}
          </div>

          {/* Scheduled Queue */}
          <div className="rounded-xl border border-mythria-stone bg-white p-5 shadow-sm space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-mythria-stone pb-2.5">
              <h2 className="font-editorial text-xl font-medium">Scheduled Festival Queue</h2>
              <span className="text-[11px] text-mythria-muted">
                {scheduledThemes.length} scheduled
              </span>
            </div>

            {scheduledThemes.length === 0 ? (
              <p className="rounded border border-dashed border-mythria-stone bg-mythria-ivory/50 p-4 text-center text-mythria-muted">
                No upcoming scheduled festival themes. Pick a festival, set Start &amp; End Dates, and click <strong>Schedule Future Campaign</strong>.
              </p>
            ) : (
              <div className="space-y-2.5">
                {scheduledThemes.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-mythria-stone bg-mythria-ivory/60 p-3"
                  >
                    <div>
                      <p className="font-bold text-mythria-obsidian">
                        {FESTIVAL_THEMES[item.festivalKey]?.name || item.festivalKey}
                      </p>
                      <p className="text-[11px] text-mythria-muted">
                        {item.startsAt} → {item.endsAt}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfig({ ...item.config, startsAt: item.startsAt, endsAt: item.endsAt })}
                        className="rounded border border-mythria-stone bg-white px-2.5 py-1 font-semibold hover:bg-mythria-sand"
                      >
                        Load
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = scheduledThemes.map((s) =>
                            s.id === item.id ? { ...s, enabled: !s.enabled } : s
                          );
                          handleSaveQueue(next);
                        }}
                        className={`rounded px-2.5 py-1 font-semibold ${
                          item.enabled ? "bg-mythria-sage text-white" : "bg-mythria-sand"
                        }`}
                      >
                        {item.enabled ? "Active" : "Paused"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleSaveQueue(scheduledThemes.filter((s) => s.id !== item.id))
                        }
                        className="rounded p-1 text-mythria-terracotta hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
