import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { getServerEnv } from "@/lib/env";
import {
  ALLOWED_IMAGE_MIMES,
  ALLOWED_VIDEO_MIMES,
  MEDIA_CRITERIA,
  MediaSlot,
  resolveMediaSlot,
  validateMediaDimensions,
} from "@/lib/mediaCriteria";

const EXT_MAP: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/svg+xml": "svg",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
};

function detectMagicMime(buf: Buffer, fallbackMime: string): string | null {
  if (buf.byteLength < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "image/png";
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "image/jpeg";
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  // WebM: 1A 45 DF A3
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return "video/webm";
  }

  // ISO BMFF (MP4 / MOV / AVIF): ....ftyp<brand>
  if (buf.subarray(4, 8).toString("ascii") === "ftyp") {
    const brand = buf.subarray(8, 12).toString("ascii").toLowerCase();
    if (brand === "avif" || brand === "avis") return "image/avif";
    if (brand === "qt  ") return "video/quicktime";
    return "video/mp4";
  }

  // SVG XML text
  const headText = buf.subarray(0, Math.min(buf.byteLength, 512)).toString("utf8").trimStart();
  if (
    headText.startsWith("<svg") ||
    (headText.startsWith("<?xml") && headText.includes("<svg"))
  ) {
    return "image/svg+xml";
  }

  // Fallback only if browser supplied a known safe MIME and header was non-standard BMFF variant
  if (ALLOWED_IMAGE_MIMES.has(fallbackMime) || ALLOWED_VIDEO_MIMES.has(fallbackMime)) {
    return null;
  }
  return null;
}

function extractImageDimensions(
  buf: Buffer,
  mime: string
): { width: number; height: number } | null {
  try {
    if (mime === "image/png" && buf.byteLength >= 24) {
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    }

    if (mime === "image/jpeg") {
      let offset = 2;
      while (offset + 9 < buf.byteLength) {
        if (buf[offset] !== 0xff) {
          offset += 1;
          continue;
        }
        const marker = buf[offset + 1];
        // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
        const isSof =
          (marker >= 0xc0 && marker <= 0xc3) ||
          (marker >= 0xc5 && marker <= 0xc7) ||
          (marker >= 0xc9 && marker <= 0xcb) ||
          (marker >= 0xcd && marker <= 0xcf);
        if (isSof) {
          const height = buf.readUInt16BE(offset + 5);
          const width = buf.readUInt16BE(offset + 7);
          return { width, height };
        }
        if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
          offset += 2;
          continue;
        }
        const segLen = buf.readUInt16BE(offset + 2);
        if (segLen < 2) break;
        offset += 2 + segLen;
      }
    }

    if (mime === "image/webp" && buf.byteLength >= 30) {
      const chunk = buf.subarray(12, 16).toString("ascii");
      if (chunk === "VP8X") {
        const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
        const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
        return { width: w, height: h };
      }
      if (chunk === "VP8 ") {
        const w = buf.readUInt16LE(26) & 0x3fff;
        const h = buf.readUInt16LE(28) & 0x3fff;
        return { width: w, height: h };
      }
      if (chunk === "VP8L") {
        const b = buf.readUInt32LE(21);
        const w = (b & 0x3fff) + 1;
        const h = ((b >> 14) & 0x3fff) + 1;
        return { width: w, height: h };
      }
    }
  } catch {
    return null;
  }
  return null;
}

export async function uploadMediaBuffer(params: {
  buffer: Buffer;
  mimeType: string;
  folder?: string;
  purpose?: string | null;
}): Promise<{ url: string; provider: string; mediaType: "image" | "video" }> {
  if (params.buffer.byteLength < 32) {
    throw new Error("File is empty or damaged.");
  }

  const detectedMime = detectMagicMime(params.buffer, params.mimeType);
  if (!detectedMime) {
    throw new Error(
      "Invalid or unsupported file format. Upload valid JPEG, PNG, WebP, AVIF, SVG images or MP4, WebM, MOV videos."
    );
  }

  const isImage = ALLOWED_IMAGE_MIMES.has(detectedMime);
  const isVideo = ALLOWED_VIDEO_MIMES.has(detectedMime);
  const kind: "image" | "video" = isVideo ? "video" : "image";

  const slot: MediaSlot | null = resolveMediaSlot(params.purpose, params.folder);
  const criteria = slot ? MEDIA_CRITERIA[slot] : null;

  if (criteria) {
    if (criteria.allowedKind === "image" && isVideo) {
      throw new Error(
        `${criteria.label} requires an image (JPEG, PNG, WebP, AVIF, SVG). Video clips cannot be uploaded here.`
      );
    }
    if (criteria.allowedKind === "video" && isImage) {
      throw new Error(
        `${criteria.label} requires a video file (MP4, WebM, MOV). Image files cannot be uploaded here.`
      );
    }
  }

  const maxMB = criteria
    ? isVideo
      ? criteria.maxVideoMB
      : criteria.maxImageMB
    : isVideo
    ? 50
    : 10;

  const maxBytes = maxMB * 1024 * 1024;
  if (params.buffer.byteLength > maxBytes) {
    const actualMB = (params.buffer.byteLength / (1024 * 1024)).toFixed(1);
    throw new Error(
      `${criteria?.label || (isVideo ? "Video" : "Image")} is ${actualMB} MB, exceeding the maximum allowed size of ${maxMB} MB.`
    );
  }

  if (slot && isImage) {
    const dims = extractImageDimensions(params.buffer, detectedMime);
    if (dims) {
      const dimError = validateMediaDimensions({
        slot,
        kind: "image",
        width: dims.width,
        height: dims.height,
      });
      if (dimError) {
        throw new Error(dimError);
      }
    }
  }

  const env = getServerEnv();
  const folder = (params.folder || "mythria").replace(/[^a-zA-Z0-9/_-]/g, "");

  if (
    env.MEDIA_PROVIDER === "cloudinary" &&
    env.CLOUDINARY_CLOUD_NAME &&
    env.CLOUDINARY_API_KEY &&
    env.CLOUDINARY_API_SECRET
  ) {
    const timestamp = Math.floor(Date.now() / 1000);
    const signStr = `folder=${folder}&timestamp=${timestamp}${env.CLOUDINARY_API_SECRET}`;
    const signature = crypto.createHash("sha1").update(signStr).digest("hex");

    const form = new FormData();
    const blob = new Blob([new Uint8Array(params.buffer)], { type: detectedMime });
    form.append("file", blob);
    form.append("api_key", env.CLOUDINARY_API_KEY);
    form.append("timestamp", String(timestamp));
    form.append("folder", folder);
    form.append("signature", signature);

    const resourceType = isVideo ? "video" : "image";
    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/${resourceType}/upload`,
      { method: "POST", body: form }
    );
    if (!res.ok) {
      throw new Error(`Cloudinary upload failed (${res.status})`);
    }
    const data = (await res.json()) as { secure_url: string };
    return {
      url: data.secure_url,
      provider: "cloudinary",
      mediaType: kind,
    };
  }

  if (
    env.BLOB_READ_WRITE_TOKEN &&
    (env.MEDIA_PROVIDER === "vercel-blob" || env.MEDIA_PROVIDER === "local")
  ) {
    const ext = EXT_MAP[detectedMime] || (isVideo ? "mp4" : "png");
    const fileName = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
    const pathname = `${folder}/${fileName}`;
    const res = await fetch(
      `https://blob.vercel-storage.com/${encodeURI(pathname)}`,
      {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${env.BLOB_READ_WRITE_TOKEN}`,
          "x-api-version": "7",
          "x-content-type": detectedMime,
          "x-add-random-suffix": "1",
        },
        body: new Uint8Array(params.buffer),
      }
    );
    if (!res.ok) {
      throw new Error(`Vercel Blob upload failed (${res.status})`);
    }
    const data = (await res.json()) as { url: string };
    return {
      url: data.url,
      provider: "vercel-blob",
      mediaType: kind,
    };
  }

  // Local storage adapter (safe for local dev or persistent volume mounts)
  const ext = EXT_MAP[detectedMime] || (isVideo ? "mp4" : "png");
  const fileName = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
  const targetDir = path.join(process.cwd(), "public", "uploads", folder);
  await fs.mkdir(targetDir, { recursive: true });
  await fs.writeFile(path.join(targetDir, fileName), params.buffer);

  return {
    url: `/uploads/${folder}/${fileName}`,
    provider: "local",
    mediaType: kind,
  };
}
