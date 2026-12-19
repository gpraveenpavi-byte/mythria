export interface FooterLinkItem {
  label: string;
  href: string;
}

export interface FooterSocialLinks {
  instagramUrl: string;
  facebookUrl: string;
  youtubeUrl: string;
  whatsappUrl: string;
}

export interface FooterConfig {
  brandBio: string;
  originLine: string;
  col1Title: string;
  newArrivalsLabel: string;
  offersLabel: string;
  col2Title: string;
  conciergeLinks: FooterLinkItem[];
  col3Title: string;
  supportHours: string;
  trustBadges: string[];
  copyrightText: string;
  bottomTagline: string;
  socialLinks: FooterSocialLinks;
  androidAppEnabled: boolean;
  androidAppLabel: string;
  androidAppSubtext: string;
  androidAppUrl: string;
}

export const DEFAULT_SOCIAL_LINKS: FooterSocialLinks = {
  instagramUrl: "https://www.instagram.com/",
  facebookUrl: "https://www.facebook.com/",
  youtubeUrl: "https://www.youtube.com/",
  whatsappUrl: "https://wa.me/919840000000",
};

export const DEFAULT_FOOTER_CONFIG: FooterConfig = {
  brandBio:
    "Modern Indian clothing made with comfortable fabrics, clean fits, and everyday festive style for men and women.",
  originLine: "Made in India · Delivery Across India",
  col1Title: "Shop Categories",
  newArrivalsLabel: "New Arrivals",
  offersLabel: "Festival & Special Offers",
  col2Title: "Customer Help",
  conciergeLinks: [
    { label: "My Account & Saved Addresses", href: "/account" },
    { label: "Track Order & Bill", href: "/account?tab=orders" },
    { label: "Share Feedback & Reviews", href: "/feedback" },
    { label: "Shopping Bag", href: "/cart" },
    { label: "Admin Portal", href: "/admin" },
  ],
  col3Title: "Customer Support",
  supportHours: "Mon – Sat, 10:00 AM – 7:00 PM IST",
  trustBadges: ["UPI / Cards (Razorpay)", "Cash on Delivery", "Easy Returns"],
  copyrightText: `© ${new Date().getFullYear()} MYTHRIA Apparel Pvt. Ltd. All rights reserved.`,
  bottomTagline: "100% Original Quality · Safe Checkout · 14-Day Easy Exchange",
  socialLinks: DEFAULT_SOCIAL_LINKS,
  androidAppEnabled: true,
  androidAppLabel: "Download Now",
  androidAppSubtext: "Android App · Google Play",
  androidAppUrl: "https://play.google.com/store/apps",
};

/**
 * Sanitizes external redirect URLs so only http(s) or relative links render.
 */
export function normalizeExternalUrl(raw?: string | null): string | null {
  const trimmed = (raw || "").trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://") || trimmed.startsWith("/")) {
    return trimmed;
  }
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return null;
}

export function mergeFooterConfig(raw?: Partial<FooterConfig> | null): FooterConfig {
  if (!raw) return DEFAULT_FOOTER_CONFIG;
  return {
    ...DEFAULT_FOOTER_CONFIG,
    ...raw,
    conciergeLinks:
      Array.isArray(raw.conciergeLinks) && raw.conciergeLinks.length > 0
        ? raw.conciergeLinks
        : DEFAULT_FOOTER_CONFIG.conciergeLinks,
    trustBadges:
      Array.isArray(raw.trustBadges) && raw.trustBadges.length > 0
        ? raw.trustBadges
        : DEFAULT_FOOTER_CONFIG.trustBadges,
    socialLinks: {
      ...DEFAULT_SOCIAL_LINKS,
      ...(raw.socialLinks || {}),
    },
    androidAppEnabled:
      raw.androidAppEnabled === undefined
        ? DEFAULT_FOOTER_CONFIG.androidAppEnabled
        : Boolean(raw.androidAppEnabled),
  };
}
