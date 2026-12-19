"use client";

import {
  ALLOWED_IMAGE_MIMES,
  ALLOWED_VIDEO_MIMES,
  MEDIA_CRITERIA,
  MediaSlot,
  validateMediaDimensions,
} from "@/lib/mediaCriteria";

const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|avif|svg)$/i;
const VIDEO_EXT_REGEX = /\.(mp4|webm|mov)$/i;

function readImageDimensions(file: File): Promise<{ width: number; height: number } | null> {
  if (file.type === "image/svg+xml" || /\.svg$/i.test(file.name)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const dims = { width: img.naturalWidth, height: img.naturalHeight };
      URL.revokeObjectURL(url);
      resolve(dims);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read image dimensions. File may be damaged or unsupported."));
    };
    img.src = url;
  });
}

function readVideoMetadata(
  file: File
): Promise<{ width: number; height: number; durationSec: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const meta = {
        width: video.videoWidth,
        height: video.videoHeight,
        durationSec: Number.isFinite(video.duration) ? video.duration : 0,
      };
      URL.revokeObjectURL(url);
      resolve(meta);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read video metadata. Please upload a valid H.264 MP4, WebM, or MOV file."));
    };
    video.src = url;
  });
}

export async function validateMediaFileClient(
  file: File,
  slot: MediaSlot
): Promise<{ valid: true } | { valid: false; error: string }> {
  const criteria = MEDIA_CRITERIA[slot];
  if (file.size < 32) {
    return { valid: false, error: `"${file.name}" is empty or too small to be a valid media file.` };
  }

  const isImg = ALLOWED_IMAGE_MIMES.has(file.type) || IMAGE_EXT_REGEX.test(file.name);
  const isVid = ALLOWED_VIDEO_MIMES.has(file.type) || VIDEO_EXT_REGEX.test(file.name);

  if (criteria.allowedKind === "image" && !isImg) {
    return {
      valid: false,
      error: isVid
        ? `${criteria.label} only accepts images (${criteria.hint}). Upload videos using the Video Upload option.`
        : `Unsupported file "${file.name}". ${criteria.label} requires JPEG, PNG, WebP, AVIF, or SVG.`,
    };
  }

  if (criteria.allowedKind === "video" && !isVid) {
    return {
      valid: false,
      error: isImg
        ? `${criteria.label} only accepts videos (MP4, WebM, MOV). Upload photos using the Image Upload option.`
        : `Unsupported file "${file.name}". ${criteria.label} requires MP4, WebM, or MOV video.`,
    };
  }

  if (!isImg && !isVid) {
    return {
      valid: false,
      error: `Unsupported file "${file.name}". Allowed: JPEG, PNG, WebP, AVIF, SVG images or MP4, WebM, MOV videos.`,
    };
  }

  const kind: "image" | "video" = isVid ? "video" : "image";
  const maxMB = kind === "video" ? criteria.maxVideoMB : criteria.maxImageMB;
  const maxBytes = maxMB * 1024 * 1024;
  if (file.size > maxBytes) {
    const actualMB = (file.size / (1024 * 1024)).toFixed(1);
    return {
      valid: false,
      error: `"${file.name}" is ${actualMB} MB, exceeding the ${maxMB} MB limit for ${criteria.label}.`,
    };
  }

  try {
    if (kind === "image") {
      const dims = await readImageDimensions(file);
      if (dims) {
        const dimErr = validateMediaDimensions({
          slot,
          kind: "image",
          width: dims.width,
          height: dims.height,
        });
        if (dimErr) return { valid: false, error: dimErr };
      }
    } else {
      const meta = await readVideoMetadata(file);
      const dimErr = validateMediaDimensions({
        slot,
        kind: "video",
        width: meta.width,
        height: meta.height,
        durationSec: meta.durationSec,
      });
      if (dimErr) return { valid: false, error: dimErr };
    }
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : "Unable to validate media dimensions.",
    };
  }

  return { valid: true };
}
