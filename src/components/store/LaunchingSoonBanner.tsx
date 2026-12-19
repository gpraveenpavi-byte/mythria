"use client";

import { useState, useEffect } from "react";
import { Sparkles, X } from "lucide-react";

const DISMISS_KEY = "mythria_launching_soon_dismissed";

export function LaunchingSoonBanner({ variant = "bar" }: { variant?: "bar" | "modal" }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (variant === "modal") {
        setVisible(true);
        return;
      }
      if (sessionStorage.getItem(DISMISS_KEY) !== "1") {
        setVisible(true);
      }
    } catch {
      setVisible(true);
    }
  }, [variant]);

  if (!visible) return null;

  const dismiss = () => {
    setVisible(false);
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore storage errors
    }
  };

  if (variant === "modal") {
    return (
      <div className="mb-4 flex items-start gap-3 rounded-xl border border-mythria-gold/40 bg-mythria-gold/10 p-3 text-left">
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-mythria-gold" />
        <div className="flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-mythria-obsidian">
            Launching Soon — Preview Mode
          </p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-mythria-charcoal">
            We are still building MYTHRIA and adding our final collection. Feel free to browse and preview — full online ordering launches soon!
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative border-b border-mythria-gold/30 bg-[#1B1813] px-3 py-2 text-center text-mythria-ivory">
      <div className="mx-auto flex max-w-7xl items-center justify-center gap-2 pr-7">
        <Sparkles className="h-3.5 w-3.5 shrink-0 text-mythria-gold-light" />
        <p className="text-[11px] font-medium tracking-[0.06em] sm:text-xs">
          <span className="font-semibold text-mythria-gold-light">Launching Soon:</span>{" "}
          We&apos;re still building our store &amp; adding our new collection. Thank you for visiting early!
        </p>
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss launching soon banner"
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-mythria-ivory/70 hover:bg-white/10 hover:text-white"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
