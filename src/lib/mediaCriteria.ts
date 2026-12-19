export type MediaSlot =
  | "product-image"
  | "product-video"
  | "banner-desktop"
  | "banner-mobile"
  | "category-image"
  | "category-banner"
  | "branding-logo";

export interface MediaSlotCriteria {
  slot: MediaSlot;
  label: string;
  allowedKind: "image" | "video" | "both";
  maxImageMB: number;
  maxVideoMB: number;
  minWidth?: number;
  minHeight?: number;
  requireLandscape?: boolean;
  minDurationSec?: number;
  maxDurationSec?: number;
  hint: string;
}

export const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/svg+xml",
]);

export const ALLOWED_VIDEO_MIMES = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);

export const MEDIA_CRITERIA: Record<MediaSlot, MediaSlotCriteria> = {
  "product-image": {
    slot: "product-image",
    label: "Product Image",
    allowedKind: "image",
    maxImageMB: 10,
    maxVideoMB: 0,
    minWidth: 400,
    minHeight: 400,
    hint: "JPEG, PNG, WebP, AVIF, SVG · Max 10 MB · Min 400×400 px (recommended 900×1200 portrait)",
  },
  "product-video": {
    slot: "product-video",
    label: "Product Video",
    allowedKind: "video",
    maxImageMB: 0,
    maxVideoMB: 50,
    minWidth: 360,
    minHeight: 360,
    minDurationSec: 1,
    maxDurationSec: 60,
    hint: "MP4, WebM, MOV · Max 50 MB · Duration 1–60s · Min 360×360 px",
  },
  "banner-desktop": {
    slot: "banner-desktop",
    label: "Desktop Banner",
    allowedKind: "both",
    maxImageMB: 10,
    maxVideoMB: 50,
    minWidth: 800,
    minHeight: 300,
    requireLandscape: true,
    minDurationSec: 1,
    maxDurationSec: 60,
    hint: "Landscape required (width ≥ height, min 800×300 px; rec. 1920×800) · Images ≤10 MB or MP4/WebM/MOV ≤50 MB (≤60s)",
  },
  "banner-mobile": {
    slot: "banner-mobile",
    label: "Mobile Banner",
    allowedKind: "both",
    maxImageMB: 10,
    maxVideoMB: 50,
    minWidth: 480,
    minHeight: 480,
    minDurationSec: 1,
    maxDurationSec: 60,
    hint: "Min 480×480 px (rec. 900×1200) · Images ≤10 MB or MP4/WebM/MOV ≤50 MB (≤60s)",
  },
  "category-image": {
    slot: "category-image",
    label: "Category Image",
    allowedKind: "image",
    maxImageMB: 10,
    maxVideoMB: 0,
    minWidth: 300,
    minHeight: 300,
    hint: "JPEG, PNG, WebP, AVIF, SVG · Max 10 MB · Min 300×300 px",
  },
  "category-banner": {
    slot: "category-banner",
    label: "Category Banner",
    allowedKind: "image",
    maxImageMB: 10,
    maxVideoMB: 0,
    minWidth: 800,
    minHeight: 240,
    requireLandscape: true,
    hint: "Landscape image (width ≥ height, min 800×240 px) · Max 10 MB",
  },
  "branding-logo": {
    slot: "branding-logo",
    label: "Brand Logo",
    allowedKind: "image",
    maxImageMB: 2,
    maxVideoMB: 0,
    minWidth: 80,
    minHeight: 24,
    hint: "PNG, SVG, WebP, JPEG · Max 2 MB · Min 80×24 px",
  },
};

export function isVideoAsset(url?: string | null): boolean {
  if (!url) return false;
  const clean = url.split("?")[0].toLowerCase();
  return clean.endsWith(".mp4") || clean.endsWith(".webm") || clean.endsWith(".mov");
}

export function resolveMediaSlot(
  purpose?: string | null,
  folder?: string | null
): MediaSlot | null {
  if (purpose && purpose in MEDIA_CRITERIA) {
    return purpose as MediaSlot;
  }
  switch (folder) {
    case "products":
      return "product-image";
    case "product-videos":
      return "product-video";
    case "branding":
      return "branding-logo";
    default:
      return null;
  }
}

export function validateMediaDimensions(params: {
  slot: MediaSlot;
  kind: "image" | "video";
  width?: number | null;
  height?: number | null;
  durationSec?: number | null;
}): string | null {
  const c = MEDIA_CRITERIA[params.slot];
  if (!c) return null;

  if (c.allowedKind === "image" && params.kind === "video") {
    return `${c.label} requires an image (JPEG, PNG, WebP, AVIF, SVG). Video clips cannot be uploaded here.`;
  }
  if (c.allowedKind === "video" && params.kind === "image") {
    return `${c.label} requires a video file (MP4, WebM, MOV). Image files cannot be uploaded here.`;
  }

  const w = params.width ?? 0;
  const h = params.height ?? 0;

  if (w > 0 && h > 0) {
    if (c.minWidth && w < c.minWidth) {
      return `${c.label} resolution (${w}×${h} px) is too small. Minimum width is ${c.minWidth} px.`;
    }
    if (c.minHeight && h < c.minHeight) {
      return `${c.label} resolution (${w}×${h} px) is too small. Minimum height is ${c.minHeight} px.`;
    }
    if (c.requireLandscape && w < h) {
      return `${c.label} must be landscape orientation (width ≥ height). Uploaded file is ${w}×${h} px.`;
    }
  }

  if (params.kind === "video" && params.durationSec && params.durationSec > 0) {
    if (c.minDurationSec && params.durationSec < c.minDurationSec) {
      return `${c.label} is too short (${params.durationSec.toFixed(1)}s). Minimum duration is ${c.minDurationSec}s.`;
    }
    if (c.maxDurationSec && params.durationSec > c.maxDurationSec) {
      return `${c.label} is too long (${Math.round(params.durationSec)}s). Maximum duration is ${c.maxDurationSec}s.`;
    }
  }

  return null;
}
