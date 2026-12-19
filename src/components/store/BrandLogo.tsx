import React from "react";
import { FESTIVAL_THEMES, FestivalThemeKey } from "@/lib/festivalThemes";

interface BrandLogoProps {
  storeName: string;
  logoUrl?: string | null;
  festivalKey?: FestivalThemeKey;
  festivalLogoUrl?: string | null;
  inverted?: boolean;
  className?: string;
}

function SeasonalAccentCrest({ festivalKey }: { festivalKey: FestivalThemeKey }) {
  const spec = FESTIVAL_THEMES[festivalKey];
  if (!spec || festivalKey === "NONE") return null;
  const accent = spec.accentStops[1];

  switch (spec.motif) {
    case "diya":
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" aria-hidden="true">
          <path
            d="M12 3.5 C13.8 6.8 13.8 9.2 12 11 C10.2 9.2 10.2 6.8 12 3.5 Z"
            fill={accent}
            opacity="0.9"
          />
          <path
            d="M4.5 13.5 Q12 16 19.5 13.5 C18.3 18 15.2 19.8 12 19.8 C8.8 19.8 5.7 18 4.5 13.5 Z"
            stroke={accent}
            strokeWidth="1.4"
          />
        </svg>
      );
    case "harvest":
    case "toran":
    case "floral":
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="2" fill={accent} />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((d) => (
            <ellipse
              key={d}
              cx="12"
              cy="6.3"
              rx="1.2"
              ry="3"
              stroke={accent}
              strokeWidth="1.15"
              transform={`rotate(${d} 12 12)`}
            />
          ))}
        </svg>
      );
    case "star":
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" aria-hidden="true">
          {[0, 60, 120].map((d) => (
            <g key={d} transform={`rotate(${d} 12 12)`}>
              <line x1="12" y1="3.5" x2="12" y2="20.5" stroke={accent} strokeWidth="1.3" />
              <circle cx="12" cy="5.5" r="0.9" fill={accent} />
            </g>
          ))}
        </svg>
      );
    case "rose":
    case "empower":
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" aria-hidden="true">
          <path
            d="M12 19.5 C12 19.5 5 14.8 5 9.5 C5 6.8 7 5.5 9.1 5.5 C10.6 5.5 11.6 6.5 12 7.5 C12.4 6.5 13.4 5.5 14.9 5.5 C17 5.5 19 6.8 19 9.5 C19 14.8 12 19.5 12 19.5 Z"
            stroke={accent}
            strokeWidth="1.4"
          />
        </svg>
      );
    case "tricolor":
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" aria-hidden="true">
          <line x1="4" y1="8" x2="20" y2="8" stroke="#D97706" strokeWidth="2" strokeLinecap="round" />
          <circle cx="12" cy="12" r="2.2" stroke="#1E3A8A" strokeWidth="1.3" />
          <line x1="4" y1="16" x2="20" y2="16" stroke="#15803D" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" aria-hidden="true">
          <path
            d="M12 4 L13.8 10.2 L20 12 L13.8 13.8 L12 20 L10.2 13.8 L4 12 L10.2 10.2 Z"
            stroke={accent}
            strokeWidth="1.3"
          />
        </svg>
      );
  }
}

/**
 * Renders the Mythria brand logo untouched in proportions & typography, optionally displaying
 * the admin-uploaded festival logo OR a crisp seasonal crest accent when a festival is active.
 */
export function BrandLogo({
  storeName,
  logoUrl,
  festivalKey = "NONE",
  festivalLogoUrl,
  inverted = false,
}: BrandLogoProps) {
  const isFestival = festivalKey !== "NONE";
  const resolvedUrl = isFestival && festivalLogoUrl ? festivalLogoUrl : logoUrl;

  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 sm:gap-2">
      {resolvedUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={resolvedUrl}
          alt={storeName}
          className={`h-7 sm:h-8 w-auto max-w-[140px] sm:max-w-[200px] object-contain ${
            inverted && !(isFestival && festivalLogoUrl) ? "brightness-0 invert" : ""
          }`}
        />
      ) : (
        <span
          className={`font-editorial text-xl font-semibold tracking-[0.14em] sm:text-2xl sm:tracking-[0.2em] ${
            inverted ? "text-mythria-ivory" : "text-mythria-obsidian"
          }`}
        >
          {storeName}
        </span>
      )}
      {isFestival && !(festivalLogoUrl && resolvedUrl === festivalLogoUrl) && (
        <SeasonalAccentCrest festivalKey={festivalKey} />
      )}
    </span>
  );
}
