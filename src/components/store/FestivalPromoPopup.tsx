"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Copy, Sparkles, X } from "lucide-react";
import {
  ActiveFestivalConfig,
  FESTIVAL_THEMES,
} from "@/lib/festivalThemes";

export function FestivalPromoPopup({ config }: { config: ActiveFestivalConfig }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const storageKey = `mythria_fest_popup_${config.festivalKey}_${config.popupCode || "promo"}`;

  useEffect(() => {
    if (config.festivalKey === "NONE" || !config.popupEnabled) return;
    try {
      if (sessionStorage.getItem(storageKey)) return;
      const timer = window.setTimeout(() => setOpen(true), 2400);
      return () => window.clearTimeout(timer);
    } catch {
      return;
    }
  }, [config.festivalKey, config.popupEnabled, storageKey]);

  if (!open || config.festivalKey === "NONE" || !config.popupEnabled) return null;
  const spec = FESTIVAL_THEMES[config.festivalKey];
  if (!spec) return null;

  const dismiss = () => {
    setOpen(false);
    try {
      sessionStorage.setItem(storageKey, "1");
    } catch {
      // ignore
    }
  };

  const headline = config.popupTitle?.trim() || spec.defaultHeadline;
  const ctaHref = config.ctaHref?.trim() || spec.defaultCtaHref;

  return (
    <div
      className="fixed bottom-5 left-5 z-40 w-80 max-w-[calc(100vw-2.5rem)] rounded-2xl border p-5 shadow-2xl transition-all"
      style={{
        backgroundColor: spec.ribbonBg,
        color: spec.ribbonText,
        borderColor: `${spec.accentStops[1]}80`,
      }}
    >
      <button
        type="button"
        onClick={dismiss}
        aria-label="Close festive invitation"
        className="absolute right-3 top-3 rounded-full p-1 opacity-70 hover:bg-white/10 hover:opacity-100"
      >
        <X className="h-4 w-4" />
      </button>

      <div className="space-y-3 pr-4">
        <p
          className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.22em]"
          style={{ color: spec.accentStops[1] }}
        >
          <Sparkles className="h-3.5 w-3.5" />
          {spec.shortTag}
        </p>
        <h3 className="font-editorial text-xl font-medium leading-snug">{headline}</h3>
        {config.popupCode?.trim() && (
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(config.popupCode!.trim());
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            }}
            className="flex w-full items-center justify-between rounded-lg border border-dashed px-3 py-2 font-mono text-xs font-bold tracking-wider hover:bg-white/10"
            style={{ borderColor: spec.accentStops[1] }}
          >
            <span>CODE: {config.popupCode.trim().toUpperCase()}</span>
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          </button>
        )}
        <Link
          href={ctaHref}
          onClick={dismiss}
          className="block w-full rounded-full py-2 text-center text-[11px] font-semibold uppercase tracking-[0.18em] transition hover:opacity-90"
          style={{
            backgroundColor: spec.accentStops[1],
            color: spec.ribbonBg,
          }}
        >
          {config.ctaLabel?.trim() || spec.defaultCtaLabel}
        </Link>
      </div>
    </div>
  );
}
