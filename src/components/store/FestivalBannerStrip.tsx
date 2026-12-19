import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  ActiveFestivalConfig,
  FESTIVAL_THEMES,
  FestivalThemeSpec,
} from "@/lib/festivalThemes";

/**
 * Fine-line luxury atelier SVG emblems (etching style, 1.25px strokes)
 * so every festival feels editorial rather than gaudy or clipart-like.
 */
function CoutureMotifEmblem({
  motif,
  accent,
}: {
  motif: FestivalThemeSpec["motif"];
  accent: string;
}) {
  switch (motif) {
    case "diya":
      return (
        <svg viewBox="0 0 36 36" className="h-7 w-7 shrink-0" fill="none" aria-hidden="true">
          <path
            d="M18 6 C20.5 10.5, 20.5 14, 18 16.5 C15.5 14, 15.5 10.5, 18 6 Z"
            stroke={accent}
            strokeWidth="1.25"
          />
          <path
            d="M7 19 Q18 22.5 29 19 C27.5 25.5 23 28 18 28 C13 28 8.5 25.5 7 19 Z"
            stroke={accent}
            strokeWidth="1.25"
          />
          <circle cx="18" cy="12" r="1" fill={accent} />
        </svg>
      );
    case "crescent":
      return (
        <svg viewBox="0 0 36 36" className="h-7 w-7 shrink-0" fill="none" aria-hidden="true">
          <path
            d="M21 8 A9.5 9.5 0 1 0 27.5 24 A7.5 7.5 0 1 1 21 8 Z"
            stroke={accent}
            strokeWidth="1.25"
          />
          <path
            d="M24 11 L24 17 M21 14 L27 14"
            stroke={accent}
            strokeWidth="1.1"
            strokeLinecap="round"
          />
        </svg>
      );
    case "star":
      return (
        <svg viewBox="0 0 36 36" className="h-7 w-7 shrink-0" fill="none" aria-hidden="true">
          {[0, 60, 120].map((deg) => (
            <g key={deg} transform={`rotate(${deg} 18 18)`}>
              <line x1="18" y1="6" x2="18" y2="30" stroke={accent} strokeWidth="1.1" />
              <path d="M15.5 9.5 L18 12 L20.5 9.5" stroke={accent} strokeWidth="1" />
              <path d="M15.5 26.5 L18 24 L20.5 26.5" stroke={accent} strokeWidth="1" />
            </g>
          ))}
        </svg>
      );
    case "floral":
    case "harvest":
    case "toran":
      return (
        <svg viewBox="0 0 36 36" className="h-7 w-7 shrink-0" fill="none" aria-hidden="true">
          <circle cx="18" cy="18" r="2.5" stroke={accent} strokeWidth="1.1" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <ellipse
              key={deg}
              cx="18"
              cy="10"
              rx="2"
              ry="4.8"
              stroke={accent}
              strokeWidth="1.05"
              transform={`rotate(${deg} 18 18)`}
            />
          ))}
        </svg>
      );
    case "rose":
    case "empower":
      return (
        <svg viewBox="0 0 36 36" className="h-7 w-7 shrink-0" fill="none" aria-hidden="true">
          <path
            d="M18 28 C18 28 8 21.5 8 14 C8 10 11 8 14 8 C16 8 17.5 9.5 18 11 C18.5 9.5 20 8 22 8 C25 8 28 10 28 14 C28 21.5 18 28 18 28 Z"
            stroke={accent}
            strokeWidth="1.2"
          />
          <circle cx="18" cy="16" r="1.2" fill={accent} />
        </svg>
      );
    case "tricolor":
      return (
        <svg viewBox="0 0 36 36" className="h-7 w-7 shrink-0" fill="none" aria-hidden="true">
          <circle cx="18" cy="18" r="9.5" stroke={accent} strokeWidth="1.15" />
          <circle cx="18" cy="18" r="2" stroke={accent} strokeWidth="1.1" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <line
              key={deg}
              x1="18"
              y1="10"
              x2="18"
              y2="16"
              stroke={accent}
              strokeWidth="0.9"
              transform={`rotate(${deg} 18 18)`}
            />
          ))}
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 36 36" className="h-7 w-7 shrink-0" fill="none" aria-hidden="true">
          <path
            d="M18 6 L20.5 15.5 L30 18 L20.5 20.5 L18 30 L15.5 20.5 L6 18 L15.5 15.5 Z"
            stroke={accent}
            strokeWidth="1.2"
          />
          <circle cx="18" cy="18" r="1.5" fill={accent} />
        </svg>
      );
  }
}

export function FestivalBannerStrip({ config }: { config: ActiveFestivalConfig }) {
  if (config.festivalKey === "NONE" || config.enabled === false) return null;
  const spec = FESTIVAL_THEMES[config.festivalKey];
  if (!spec) return null;

  const headline = config.customHeadline?.trim() || spec.defaultHeadline;
  const subtext = config.customSubtext?.trim() || spec.defaultSubtext;
  const ctaLabel = config.ctaLabel?.trim() || spec.defaultCtaLabel;
  const ctaHref = config.ctaHref?.trim() || spec.defaultCtaHref;
  const metallicAccent = config.customColors?.accent || spec.accentStops[1];
  const hasBannerMedia = Boolean(config.desktopBannerUrl || config.mobileBannerUrl);

  return (
    <div
      style={{
        backgroundColor: spec.ribbonBg,
        color: spec.ribbonText,
        borderColor: `${metallicAccent}44`,
      }}
      className="relative border-y"
    >
      {/* Whisper-thin hairline metallic shimmer (or subtle tricolour hairline for Independence Day) */}
      <div
        className="h-px w-full opacity-80"
        style={{
          background:
            config.festivalKey === "INDEPENDENCE_DAY"
              ? "linear-gradient(90deg, #C76818 0%, #FAF8F5 50%, #245B38 100%)"
              : `linear-gradient(90deg, transparent 0%, ${metallicAccent} 50%, transparent 100%)`,
        }}
      />

      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-3 sm:flex-row sm:px-6">
        <div className="flex items-center gap-3.5 text-center sm:text-left">
          <span className="hidden sm:inline-flex">
            <CoutureMotifEmblem motif={spec.motif} accent={metallicAccent} />
          </span>
          <div>
            <p
              className="text-[10px] font-bold uppercase tracking-[0.25em]"
              style={{ color: metallicAccent }}
            >
              {config.festivalKey === "VALENTINES_DAY"
                ? `${spec.shortTag} · COUPLE COLLECTION`
                : spec.shortTag}
            </p>
            <p className="font-editorial text-lg font-medium leading-tight">{headline}</p>
            {subtext && <p className="text-[11px] opacity-80">{subtext}</p>}
          </div>
        </div>

        <Link
          href={ctaHref}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] transition hover:bg-white/10"
          style={{ borderColor: `${metallicAccent}88`, color: spec.ribbonText }}
        >
          {ctaLabel}
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {hasBannerMedia && (
        <Link href={ctaHref} className="block border-t border-white/10">
          {config.desktopBannerUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={config.desktopBannerUrl}
              alt={headline}
              className={`w-full max-h-44 object-cover ${
                config.mobileBannerUrl ? "hidden sm:block" : "block"
              }`}
            />
          )}
          {config.mobileBannerUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={config.mobileBannerUrl}
              alt={headline}
              className="block w-full max-h-40 object-cover sm:hidden"
            />
          )}
        </Link>
      )}
    </div>
  );
}
