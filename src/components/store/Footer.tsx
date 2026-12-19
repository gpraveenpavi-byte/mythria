import React from "react";
import Link from "next/link";
import { Download, Facebook, Instagram, MessageCircle, Smartphone, Youtube } from "lucide-react";
import { NavCategory } from "@/components/store/Header";
import { BrandLogo } from "@/components/store/BrandLogo";
import {
  FooterConfig,
  mergeFooterConfig,
  normalizeExternalUrl,
} from "@/lib/footerConfig";
import { FESTIVAL_THEMES, FestivalThemeKey } from "@/lib/festivalThemes";

interface FooterProps {
  categories: NavCategory[];
  storeName?: string;
  logoUrl?: string | null;
  festivalKey?: FestivalThemeKey;
  festivalLogoUrl?: string | null;
  supportEmail?: string;
  supportPhone?: string;
  footerConfig?: Partial<FooterConfig> | null;
}

export function Footer({
  categories,
  storeName = "MYTHRIA",
  logoUrl,
  festivalKey = "NONE",
  festivalLogoUrl,
  supportEmail = "concierge@mythria.in",
  supportPhone = "+91 98400 00000",
  footerConfig,
}: FooterProps) {
  const cfg = mergeFooterConfig(footerConfig);
  const festSpec = festivalKey !== "NONE" ? FESTIVAL_THEMES[festivalKey] : null;

  const socialItems = [
    {
      name: "Instagram",
      href: normalizeExternalUrl(cfg.socialLinks.instagramUrl),
      icon: Instagram,
    },
    {
      name: "Facebook",
      href: normalizeExternalUrl(cfg.socialLinks.facebookUrl),
      icon: Facebook,
    },
    {
      name: "YouTube",
      href: normalizeExternalUrl(cfg.socialLinks.youtubeUrl),
      icon: Youtube,
    },
    {
      name: "WhatsApp",
      href: normalizeExternalUrl(cfg.socialLinks.whatsappUrl),
      icon: MessageCircle,
    },
  ].filter((item): item is { name: string; href: string; icon: typeof Instagram } => Boolean(item.href));

  const androidDownloadHref = normalizeExternalUrl(cfg.androidAppUrl);

  return (
    <footer className="border-t border-mythria-stone bg-mythria-obsidian text-mythria-ivory">
      {festSpec && (
        <div
          className="h-0.5 w-full"
          style={{
            background:
              festivalKey === "INDEPENDENCE_DAY"
                ? "linear-gradient(90deg, #C76818 0%, #FAF8F5 50%, #245B38 100%)"
                : `linear-gradient(90deg, transparent 0%, ${festSpec.accentStops[1]} 50%, transparent 100%)`,
          }}
        />
      )}
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="space-y-4">
            <BrandLogo
              storeName={storeName}
              logoUrl={logoUrl}
              festivalKey={festivalKey}
              festivalLogoUrl={festivalLogoUrl}
              inverted
            />
            <p className="text-xs leading-relaxed text-mythria-stone/80">
              {cfg.brandBio}
            </p>
            {cfg.originLine && (
              <p className="text-[11px] uppercase tracking-[0.18em] text-mythria-gold-light">
                {cfg.originLine}
              </p>
            )}

            {/* Social Media Icons */}
            {socialItems.length > 0 && (
              <div className="pt-1 space-y-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-mythria-stone/70">
                  Follow Us
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {socialItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <a
                        key={item.name}
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Visit ${storeName} on ${item.name}`}
                        title={item.name}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/5 text-mythria-ivory transition hover:border-mythria-gold-light hover:bg-mythria-gold hover:text-white"
                      >
                        <Icon className="h-4 w-4" />
                      </a>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div>
            <h4 className="mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-mythria-gold-light">
              {cfg.col1Title}
            </h4>
            <ul className="space-y-2.5 text-sm text-mythria-stone/85">
              {cfg.newArrivalsLabel && (
                <li>
                  <Link href="/shop?sort=newest" className="hover:text-white">
                    {cfg.newArrivalsLabel}
                  </Link>
                </li>
              )}
              {categories.map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/shop?category=${encodeURIComponent(c.slug)}`}
                    className="hover:text-white"
                  >
                    {c.name}
                  </Link>
                </li>
              ))}
              {cfg.offersLabel && (
                <li>
                  <Link href="/shop?discount=10" className="hover:text-white">
                    {cfg.offersLabel}
                  </Link>
                </li>
              )}
            </ul>
          </div>

          <div>
            <h4 className="mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-mythria-gold-light">
              {cfg.col2Title}
            </h4>
            <ul className="space-y-2.5 text-sm text-mythria-stone/85">
              {cfg.conciergeLinks.map((lnk, idx) => (
                <li key={`${lnk.href}-${idx}`}>
                  <Link href={lnk.href} className="hover:text-white">
                    {lnk.label}
                  </Link>
                </li>
              ))}
              {!cfg.conciergeLinks.some((l) => l.href === "/feedback") && (
                <li>
                  <Link href="/feedback" className="hover:text-white">
                    Share Customer Feedback
                  </Link>
                </li>
              )}
            </ul>
          </div>

          <div className="space-y-3">
            <h4 className="mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-mythria-gold-light">
              {cfg.col3Title}
            </h4>
            <p className="text-sm text-mythria-stone/85">Email: {supportEmail}</p>
            <p className="text-sm text-mythria-stone/85">WhatsApp & Call: {supportPhone}</p>
            {cfg.supportHours && (
              <p className="text-xs text-mythria-stone/65">{cfg.supportHours}</p>
            )}

            {/* Android App Download Now Button */}
            {cfg.androidAppEnabled && androidDownloadHref && (
              <div className="pt-2">
                <a
                  href={androidDownloadHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group inline-flex w-full max-w-[235px] items-center justify-between gap-3 rounded-lg border border-mythria-gold-light/60 bg-white/10 px-3.5 py-2.5 text-left transition hover:border-mythria-gold-light hover:bg-mythria-gold"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-mythria-ivory text-mythria-obsidian">
                      <Smartphone className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-[10px] font-medium uppercase tracking-wider text-mythria-stone/90 group-hover:text-white">
                        {cfg.androidAppSubtext || "Android App · Google Play"}
                      </p>
                      <p className="text-xs font-bold uppercase tracking-wider text-white">
                        {cfg.androidAppLabel || "Download Now"}
                      </p>
                    </div>
                  </div>
                  <Download className="h-4 w-4 shrink-0 text-mythria-gold-light group-hover:text-white" />
                </a>
              </div>
            )}

            {cfg.trustBadges.length > 0 && (
              <div className="pt-2 flex flex-wrap gap-2 text-[11px] text-mythria-stone/75">
                {cfg.trustBadges.map((badge, idx) => (
                  <span key={idx} className="border border-mythria-stone/30 px-2 py-1">
                    {badge}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-6 text-xs text-mythria-stone/60 sm:flex-row">
          <p>{cfg.copyrightText}</p>
          <p>{cfg.bottomTagline}</p>
        </div>
      </div>
    </footer>
  );
}
