import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

export interface BillPdfAddress {
  isWalkIn?: boolean;
  fullName?: string;
  phone?: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
}

export interface BillPdfItem {
  productName: string;
  sku: string;
  hsnCode?: string | null;
  size: string;
  colorName: string;
  quantity: number;
  unitSellingPaise: number;
  gstRate: number;
  gstPaise: number;
  lineTotalPaise: number;
}

export interface BillPdfOrder {
  orderNumber: string;
  orderChannel?: string | null;
  storeCity?: string | null;
  customerName: string;
  guestPhone?: string | null;
  guestEmail?: string | null;
  shippingAddress: BillPdfAddress;
  billingAddress?: BillPdfAddress | null;
  subtotalPaise: number;
  discountPaise: number;
  couponCode?: string | null;
  shippingPaise: number;
  gstTotalPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
  paymentMethod: string;
  paymentStatus: string;
  orderStatus: string;
  courierName?: string | null;
  trackingNumber?: string | null;
  notes?: string | null;
  createdAt: Date | string;
  items: BillPdfItem[];
}

export interface BillPdfSeller {
  storeName: string;
  logoUrl?: string | null;
  sellerGstin: string;
  sellerAddress: string;
  supportPhone?: string;
  supportEmail?: string;
  gstEnabled?: boolean;
}

export type BillDocMode = "invoice" | "shipping" | "combined";

export interface DecodedPdfImage {
  width: number;
  height: number;
  colorSpace: "DeviceRGB" | "DeviceGray" | "DeviceCMYK";
  bitsPerComponent: number;
  filter: "DCTDecode" | "FlateDecode";
  data: Buffer;
}

// ============================================================================
// IMAGE DECODERS (PNG & JPEG -> PDF XObject)
// ============================================================================

function parseJpegInfo(buf: Buffer): DecodedPdfImage | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 4 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buf[offset + 1];
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    const segLen = buf.readUInt16BE(offset + 2);
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof && offset + 9 < buf.length) {
      const precision = buf[offset + 4];
      const height = buf.readUInt16BE(offset + 5);
      const width = buf.readUInt16BE(offset + 7);
      const components = buf[offset + 9];
      if (!width || !height) return null;
      return {
        width,
        height,
        colorSpace: components === 1 ? "DeviceGray" : components === 4 ? "DeviceCMYK" : "DeviceRGB",
        bitsPerComponent: precision || 8,
        filter: "DCTDecode",
        data: buf,
      };
    }
    offset += 2 + Math.max(2, segLen);
  }
  return null;
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function parsePngToPdfImage(buf: Buffer): DecodedPdfImage | null {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length < 33 || !buf.subarray(0, 8).equals(sig)) return null;

  let pos = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 2;
  let interlace = 0;
  let palette: Buffer | null = null;
  const idatChunks: Buffer[] = [];

  while (pos + 12 <= buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.subarray(pos + 4, pos + 8).toString("ascii");
    const dataStart = pos + 8;
    const dataEnd = dataStart + len;
    if (dataEnd + 4 > buf.length) break;
    const chunk = buf.subarray(dataStart, dataEnd);

    if (type === "IHDR" && chunk.length >= 13) {
      width = chunk.readUInt32BE(0);
      height = chunk.readUInt32BE(4);
      bitDepth = chunk[8];
      colorType = chunk[9];
      interlace = chunk[12];
    } else if (type === "PLTE") {
      palette = chunk;
    } else if (type === "IDAT") {
      idatChunks.push(chunk);
    } else if (type === "IEND") {
      break;
    }
    pos = dataEnd + 4;
  }

  if (!width || !height || bitDepth !== 8 || interlace !== 0 || idatChunks.length === 0) {
    return null;
  }

  const channels =
    colorType === 0 ? 1 : colorType === 2 ? 3 : colorType === 3 ? 1 : colorType === 4 ? 2 : colorType === 6 ? 4 : 0;
  if (channels === 0) return null;

  try {
    const raw = zlib.inflateSync(Buffer.concat(idatChunks));
    const stride = width * channels;
    const prevRow = Buffer.alloc(stride);
    const currRow = Buffer.alloc(stride);
    const rgbOut = Buffer.alloc(width * height * 3);

    for (let y = 0; y < height; y++) {
      const rowOffset = y * (stride + 1);
      if (rowOffset + stride + 1 > raw.length) return null;
      const filterType = raw[rowOffset];

      for (let i = 0; i < stride; i++) {
        const x = raw[rowOffset + 1 + i];
        const a = i >= channels ? currRow[i - channels] : 0;
        const b = prevRow[i];
        const c = i >= channels ? prevRow[i - channels] : 0;
        let recon = x;
        if (filterType === 1) recon = (x + a) & 0xff;
        else if (filterType === 2) recon = (x + b) & 0xff;
        else if (filterType === 3) recon = (x + ((a + b) >> 1)) & 0xff;
        else if (filterType === 4) recon = (x + paethPredictor(a, b, c)) & 0xff;
        currRow[i] = recon;
      }

      for (let x = 0; x < width; x++) {
        const outIdx = (y * width + x) * 3;
        const inIdx = x * channels;
        let r = 255;
        let g = 255;
        let bl = 255;
        if (colorType === 0) {
          r = g = bl = currRow[inIdx];
        } else if (colorType === 2) {
          r = currRow[inIdx];
          g = currRow[inIdx + 1];
          bl = currRow[inIdx + 2];
        } else if (colorType === 3 && palette) {
          const pIdx = currRow[inIdx] * 3;
          r = palette[pIdx] ?? 255;
          g = palette[pIdx + 1] ?? 255;
          bl = palette[pIdx + 2] ?? 255;
        } else if (colorType === 4) {
          const gray = currRow[inIdx];
          const alpha = currRow[inIdx + 1] / 255;
          r = g = bl = Math.round(gray * alpha + 255 * (1 - alpha));
        } else if (colorType === 6) {
          const alpha = currRow[inIdx + 3] / 255;
          r = Math.round(currRow[inIdx] * alpha + 255 * (1 - alpha));
          g = Math.round(currRow[inIdx + 1] * alpha + 255 * (1 - alpha));
          bl = Math.round(currRow[inIdx + 2] * alpha + 255 * (1 - alpha));
        }
        rgbOut[outIdx] = r;
        rgbOut[outIdx + 1] = g;
        rgbOut[outIdx + 2] = bl;
      }
      currRow.copy(prevRow);
    }

    return {
      width,
      height,
      colorSpace: "DeviceRGB",
      bitsPerComponent: 8,
      filter: "FlateDecode",
      data: zlib.deflateSync(rgbOut),
    };
  } catch {
    return null;
  }
}

export async function loadPdfLogoImage(logoUrl?: string | null): Promise<DecodedPdfImage | null> {
  if (!logoUrl || !logoUrl.trim()) return null;
  const trimmed = logoUrl.trim();
  let buf: Buffer | null = null;

  try {
    if (trimmed.startsWith("data:image/")) {
      const b64Idx = trimmed.indexOf(";base64,");
      if (b64Idx > -1) {
        buf = Buffer.from(trimmed.slice(b64Idx + 8), "base64");
      }
    } else if (trimmed.startsWith("/")) {
      const publicDir = path.resolve(process.cwd(), "public");
      const targetPath = path.resolve(publicDir, trimmed.replace(/^\/+/, ""));
      if (targetPath.startsWith(publicDir + path.sep) && fs.existsSync(targetPath)) {
        buf = fs.readFileSync(targetPath);
      }
    } else if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
      const res = await fetch(trimmed, { signal: AbortSignal.timeout(3000) });
      if (res.ok) {
        buf = Buffer.from(await res.arrayBuffer());
      }
    }
  } catch {
    return null;
  }

  if (!buf) return null;
  return parsePngToPdfImage(buf) || parseJpegInfo(buf);
}

// ============================================================================
// PDF DRAWING & TYPOGRAPHY PRIMITIVES (A4: 595 x 842 pt)
// ============================================================================

const PAGE_W = 595;
const MARGIN_L = 40;
const MARGIN_R = 555;
const CONTENT_W = MARGIN_R - MARGIN_L; // 515pt

const C_OBSIDIAN: [number, number, number] = [0.08, 0.08, 0.075];
const C_CHARCOAL: [number, number, number] = [0.22, 0.21, 0.19];
const C_MUTED: [number, number, number] = [0.45, 0.42, 0.39];
const C_GOLD: [number, number, number] = [0.72, 0.53, 0.23];
const C_IVORY: [number, number, number] = [0.98, 0.97, 0.95];
const C_SAND: [number, number, number] = [0.945, 0.925, 0.89];
const C_STONE: [number, number, number] = [0.87, 0.84, 0.79];
const C_SAGE: [number, number, number] = [0.22, 0.42, 0.3];
const C_SAGE_BG: [number, number, number] = [0.93, 0.97, 0.94];
const C_RED: [number, number, number] = [0.65, 0.22, 0.18];
const C_RED_BG: [number, number, number] = [0.99, 0.93, 0.92];
const C_WHITE: [number, number, number] = [1, 1, 1];

function sanitizeAscii(input: string): string {
  return input
    .replace(/₹/g, "Rs. ")
    .replace(/[–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/·/g, "|")
    .replace(/[^\x20-\x7E]/g, " ");
}

function escapePdfText(input: string): string {
  return sanitizeAscii(input)
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function estimateTextWidth(text: string, fontSize: number, bold = false): number {
  const s = sanitizeAscii(text);
  let width = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if ("ilI.,:;!'| ".includes(ch)) width += 0.28;
    else if ("tfjr()[]".includes(ch)) width += 0.34;
    else if ("MW@#%".includes(ch)) width += 0.82;
    else if (ch >= "A" && ch <= "Z") width += 0.66;
    else width += 0.54;
  }
  return width * fontSize * (bold ? 1.05 : 1.0);
}

function wrapByWidth(text: string, maxWidthPt: number, fontSize: number, bold = false): string[] {
  const clean = sanitizeAscii(text).trim();
  if (!clean) return [];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let curr = "";
  for (const w of words) {
    const candidate = curr ? `${curr} ${w}` : w;
    if (estimateTextWidth(candidate, fontSize, bold) > maxWidthPt && curr) {
      lines.push(curr);
      curr = w;
    } else {
      curr = candidate;
    }
  }
  if (curr) lines.push(curr);
  return lines;
}

function formatRs(paise: number): string {
  const rupees = Math.round(paise) / 100;
  return `Rs. ${rupees.toLocaleString("en-IN", {
    minimumFractionDigits: rupees % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

class PdfPageBuilder {
  pages: string[] = [];
  private ops = "";

  newPage() {
    if (this.ops) this.pages.push(this.ops);
    this.ops = "";
    // Subtle outer luxury margin frame
    this.rectStroke(24, 24, PAGE_W - 48, 842 - 48, C_STONE, 0.7);
  }

  finish(): string[] {
    if (this.ops) this.pages.push(this.ops);
    return this.pages;
  }

  rectFill(x: number, y: number, w: number, h: number, rgb: [number, number, number]) {
    this.ops += `q ${rgb[0]} ${rgb[1]} ${rgb[2]} rg ${x} ${y} ${w} ${h} re f Q\n`;
  }

  rectBox(
    x: number,
    y: number,
    w: number,
    h: number,
    fillRgb: [number, number, number],
    strokeRgb: [number, number, number],
    lineW = 0.75
  ) {
    this.ops += `q ${fillRgb[0]} ${fillRgb[1]} ${fillRgb[2]} rg ${strokeRgb[0]} ${strokeRgb[1]} ${strokeRgb[2]} RG ${lineW} w ${x} ${y} ${w} ${h} re B Q\n`;
  }

  rectStroke(x: number, y: number, w: number, h: number, strokeRgb: [number, number, number], lineW = 0.8) {
    this.ops += `q ${strokeRgb[0]} ${strokeRgb[1]} ${strokeRgb[2]} RG ${lineW} w ${x} ${y} ${w} ${h} re S Q\n`;
  }

  hline(x1: number, x2: number, y: number, rgb: [number, number, number] = C_STONE, lineW = 0.75) {
    this.ops += `q ${rgb[0]} ${rgb[1]} ${rgb[2]} RG ${lineW} w ${x1} ${y} m ${x2} ${y} l S Q\n`;
  }

  drawText(
    text: string,
    x: number,
    y: number,
    opts?: {
      size?: number;
      bold?: boolean;
      color?: [number, number, number];
      align?: "left" | "right" | "center";
    }
  ) {
    const clean = sanitizeAscii(text);
    if (!clean) return;
    const size = opts?.size ?? 9.5;
    const bold = Boolean(opts?.bold);
    const color = opts?.color ?? C_OBSIDIAN;
    const font = bold ? "/F2" : "/F1";

    let drawX = x;
    if (opts?.align === "right") {
      drawX = x - estimateTextWidth(clean, size, bold);
    } else if (opts?.align === "center") {
      drawX = x - estimateTextWidth(clean, size, bold) / 2;
    }

    this.ops += `q ${color[0]} ${color[1]} ${color[2]} rg BT ${font} ${size} Tf ${drawX.toFixed(
      2
    )} ${y.toFixed(2)} Td (${escapePdfText(clean)}) Tj ET Q\n`;
  }

  drawBrandLogoOrCrest(
    x: number,
    yTop: number,
    storeName: string,
    logoImg: DecodedPdfImage | null
  ): { endX: number; boxHeight: number } {
    if (logoImg) {
      const maxW = 84;
      const maxH = 34;
      const scale = Math.min(maxW / logoImg.width, maxH / logoImg.height);
      const drawW = Math.max(20, Math.round(logoImg.width * scale * 100) / 100);
      const drawH = Math.max(16, Math.round(logoImg.height * scale * 100) / 100);
      const imgY = yTop - drawH;
      this.ops += `q ${drawW} 0 0 ${drawH} ${x} ${imgY} cm /Im1 Do Q\n`;
      return { endX: x + drawW + 12, boxHeight: Math.max(34, drawH) };
    }
    const size = 34;
    const boxY = yTop - size;
    this.rectBox(x, boxY, size, size, C_OBSIDIAN, C_GOLD, 1.2);
    const initial = (storeName.trim()[0] || "M").toUpperCase();
    this.drawText(initial, x + size / 2, boxY + 11.5, {
      size: 16,
      bold: true,
      color: C_IVORY,
      align: "center",
    });
    return { endX: x + size + 12, boxHeight: size };
  }

  drawFooterBar(seller: BillPdfSeller, note: string, pageLabel: string) {
    this.hline(MARGIN_L, MARGIN_R, 58, C_STONE, 0.7);
    this.drawText(note, MARGIN_L, 45, { size: 7.8, color: C_MUTED });
    this.drawText(
      `${seller.storeName} | ${seller.supportEmail || "concierge@mythria.in"} | ${pageLabel}`,
      MARGIN_R,
      45,
      { size: 7.8, color: C_MUTED, align: "right" }
    );
  }
}

// ============================================================================
// PAGE RENDERERS: SHIPPING LABEL & TAX/RETAIL INVOICE
// ============================================================================

function renderShippingLabelPage(
  pb: PdfPageBuilder,
  order: BillPdfOrder,
  seller: BillPdfSeller,
  logoImg: DecodedPdfImage | null,
  isCombined: boolean
) {
  pb.newPage();
  const invNo = `INV-${order.orderNumber}`;
  const isCodCollect = order.paymentMethod === "COD" && order.paymentStatus !== "PAID";
  const showGst = order.gstTotalPaise > 0 || Boolean(seller.gstEnabled);

  // Header
  let yTop = 798;
  const logoSlot = pb.drawBrandLogoOrCrest(MARGIN_L, yTop, seller.storeName, logoImg);
  pb.drawText(seller.storeName.toUpperCase(), logoSlot.endX, yTop - 13, {
    size: 15,
    bold: true,
    color: C_OBSIDIAN,
  });
  pb.drawText("DISPATCH LABEL & PACKING SLIP", logoSlot.endX, yTop - 27, {
    size: 8.5,
    bold: true,
    color: C_GOLD,
  });

  // Right Document Meta Box
  pb.rectBox(MARGIN_R - 178, yTop - 38, 178, 38, C_IVORY, C_OBSIDIAN, 0.9);
  pb.drawText(`INVOICE: ${invNo}`, MARGIN_R - 10, yTop - 14, {
    size: 9,
    bold: true,
    align: "right",
  });
  pb.drawText(`Order: ${order.orderNumber}`, MARGIN_R - 10, yTop - 25, {
    size: 8.2,
    color: C_CHARCOAL,
    align: "right",
  });
  pb.drawText(`Date: ${new Date(order.createdAt).toLocaleDateString("en-IN")}`, MARGIN_R - 10, yTop - 34, {
    size: 7.8,
    color: C_MUTED,
    align: "right",
  });

  yTop -= 48;
  pb.hline(MARGIN_L, MARGIN_R, yTop, C_GOLD, 1.4);
  yTop -= 12;

  // Payment Strip Banner
  const stripH = 26;
  pb.rectBox(
    MARGIN_L,
    yTop - stripH,
    CONTENT_W,
    stripH,
    isCodCollect ? C_RED_BG : C_SAGE_BG,
    isCodCollect ? C_RED : C_SAGE,
    1.1
  );
  pb.drawText(
    isCodCollect
      ? `CASH ON DELIVERY - COLLECT ${formatRs(order.totalPaise)} AT DOORSTEP`
      : `PREPAID ORDER (${order.paymentMethod}) - DO NOT COLLECT CASH`,
    MARGIN_L + CONTENT_W / 2,
    yTop - 17,
    {
      size: 10,
      bold: true,
      color: isCodCollect ? C_RED : C_SAGE,
      align: "center",
    }
  );
  yTop -= stripH + 12;

  // Courier / AWB Box
  const awbH = 38;
  pb.rectBox(MARGIN_L, yTop - awbH, CONTENT_W, awbH, C_SAND, C_STONE, 0.8);
  pb.drawText("COURIER PARTNER", MARGIN_L + 12, yTop - 13, {
    size: 7.5,
    bold: true,
    color: C_MUTED,
  });
  pb.drawText(order.courierName || "Manual / Pending Courier", MARGIN_L + 12, yTop - 28, {
    size: 10.5,
    bold: true,
    color: C_OBSIDIAN,
  });
  pb.drawText("TRACKING / AWB NUMBER", MARGIN_L + 270, yTop - 13, {
    size: 7.5,
    bold: true,
    color: C_MUTED,
  });
  pb.drawText(order.trackingNumber || "PENDING DISPATCH", MARGIN_L + 270, yTop - 28, {
    size: 10.5,
    bold: true,
    color: C_OBSIDIAN,
  });
  yTop -= awbH + 12;

  // Two-column Address Cards (Deliver To vs Ship From)
  const ship = order.shippingAddress;
  const deliverAddrLines = wrapByWidth(
    `${ship.line1}${ship.line2 ? `, ${ship.line2}` : ""}, ${ship.city}, ${ship.state}`,
    245,
    9
  );
  const sellerAddrLines = wrapByWidth(seller.sellerAddress, 215, 8.5);
  const cardH = Math.max(96, 54 + Math.max(deliverAddrLines.length, sellerAddrLines.length) * 13);

  const leftW = 280;
  const rightW = CONTENT_W - leftW - 12;
  pb.rectBox(MARGIN_L, yTop - cardH, leftW, cardH, C_WHITE, C_OBSIDIAN, 1.2);
  pb.drawText("DELIVER TO (CONSIGNEE)", MARGIN_L + 12, yTop - 14, {
    size: 7.8,
    bold: true,
    color: C_GOLD,
  });
  pb.drawText(ship.fullName || order.customerName, MARGIN_L + 12, yTop - 29, {
    size: 11,
    bold: true,
  });
  let dy = yTop - 44;
  for (const ln of deliverAddrLines) {
    pb.drawText(ln, MARGIN_L + 12, dy, { size: 9, color: C_CHARCOAL });
    dy -= 12.5;
  }
  pb.drawText(`PIN: ${ship.pincode || "-"}`, MARGIN_L + 12, dy - 2, {
    size: 10,
    bold: true,
    color: C_OBSIDIAN,
  });
  pb.drawText(`Phone: ${ship.phone || order.guestPhone || "N/A"}`, MARGIN_L + 115, dy - 2, {
    size: 9,
    bold: true,
    color: C_CHARCOAL,
  });

  const rightX = MARGIN_L + leftW + 12;
  pb.rectBox(rightX, yTop - cardH, rightW, cardH, C_IVORY, C_STONE, 0.8);
  pb.drawText("RETURN / SHIP FROM", rightX + 12, yTop - 14, {
    size: 7.8,
    bold: true,
    color: C_MUTED,
  });
  pb.drawText(seller.storeName, rightX + 12, yTop - 29, { size: 10, bold: true });
  let sy = yTop - 43;
  for (const ln of sellerAddrLines) {
    pb.drawText(ln, rightX + 12, sy, { size: 8.5, color: C_CHARCOAL });
    sy -= 12;
  }
  if (showGst && seller.sellerGstin) {
    pb.drawText(`GSTIN: ${seller.sellerGstin}`, rightX + 12, sy - 2, {
      size: 8.2,
      bold: true,
    });
    sy -= 12;
  }
  if (seller.supportPhone) {
    pb.drawText(`Desk: ${seller.supportPhone}`, rightX + 12, sy - 2, {
      size: 8.2,
      color: C_MUTED,
    });
  }

  yTop -= cardH + 16;

  // Packing Checklist Table
  pb.drawText("PARCEL PACKING CHECKLIST", MARGIN_L, yTop, {
    size: 9.5,
    bold: true,
    color: C_OBSIDIAN,
  });
  yTop -= 8;

  const thH = 22;
  pb.rectBox(MARGIN_L, yTop - thH, CONTENT_W, thH, C_SAND, C_OBSIDIAN, 0.8);
  pb.drawText("#", MARGIN_L + 8, yTop - 14.5, { size: 8, bold: true });
  pb.drawText("SKU", MARGIN_L + 30, yTop - 14.5, { size: 8, bold: true });
  pb.drawText("ITEM & VARIANT", MARGIN_L + 135, yTop - 14.5, { size: 8, bold: true });
  pb.drawText("QTY", MARGIN_R - 95, yTop - 14.5, { size: 8, bold: true, align: "center" });
  pb.drawText("VALUE", MARGIN_R - 10, yTop - 14.5, { size: 8, bold: true, align: "right" });
  yTop -= thH;

  for (let i = 0; i < order.items.length; i++) {
    const it = order.items[i];
    const rowH = 24;
    if (yTop - rowH < 120) {
      pb.drawFooterBar(
        seller,
        isCombined ? "Continued on next page" : "Dispatch Label",
        "Shipping Label"
      );
      pb.newPage();
      yTop = 790;
    }
    pb.drawText(String(i + 1), MARGIN_L + 8, yTop - 15, { size: 8.5, color: C_MUTED });
    pb.drawText(it.sku.slice(0, 18), MARGIN_L + 30, yTop - 15, { size: 8.2, bold: true });
    const desc = `${it.productName} (${it.size}, ${it.colorName})`;
    pb.drawText(desc.length > 44 ? desc.slice(0, 41) + "..." : desc, MARGIN_L + 135, yTop - 15, {
      size: 8.5,
    });
    pb.drawText(String(it.quantity), MARGIN_R - 95, yTop - 15, {
      size: 8.8,
      bold: true,
      align: "center",
    });
    pb.drawText(formatRs(it.lineTotalPaise), MARGIN_R - 10, yTop - 15, {
      size: 8.8,
      bold: true,
      align: "right",
    });
    yTop -= rowH;
    pb.hline(MARGIN_L, MARGIN_R, yTop, C_STONE, 0.5);
  }

  yTop -= 10;
  const totalQty = order.items.reduce((s, it) => s + it.quantity, 0);
  pb.rectBox(MARGIN_L, yTop - 28, CONTENT_W, 28, C_OBSIDIAN, C_OBSIDIAN, 0.8);
  pb.drawText(`TOTAL UNITS IN PARCEL: ${totalQty}`, MARGIN_L + 12, yTop - 17.5, {
    size: 9.2,
    bold: true,
    color: C_IVORY,
  });
  pb.drawText(`INVOICE VALUE: ${formatRs(order.totalPaise)}`, MARGIN_R - 12, yTop - 17.5, {
    size: 9.5,
    bold: true,
    color: C_GOLD,
    align: "right",
  });

  pb.drawFooterBar(
    seller,
    isCombined
      ? "Attach Page 2 (Customer Invoice) inside parcel or in outer invoice pouch."
      : "MYTHRIA Logistics & Dispatch Verification.",
    isCombined ? "Page 1 of 2 - Shipping Label" : "Shipping Label"
  );
}

function renderInvoicePages(
  pb: PdfPageBuilder,
  order: BillPdfOrder,
  seller: BillPdfSeller,
  logoImg: DecodedPdfImage | null,
  isCombined: boolean
) {
  pb.newPage();
  const invNo = `INV-${order.orderNumber}`;
  const billAddr = order.billingAddress || order.shippingAddress;
  const shipAddr = order.shippingAddress;
  const isWalkIn =
    order.orderChannel === "WALK_IN" ||
    Boolean(shipAddr.isWalkIn) ||
    Boolean(billAddr.isWalkIn) ||
    (Boolean(order.storeCity) &&
      (!shipAddr.line1 || shipAddr.line1.startsWith("In-Store Counter")));
  const showGst = order.gstTotalPaise > 0 || Boolean(seller.gstEnabled);

  let yTop = 798;
  const logoSlot = pb.drawBrandLogoOrCrest(MARGIN_L, yTop, seller.storeName, logoImg);
  pb.drawText(seller.storeName.toUpperCase(), logoSlot.endX, yTop - 12, {
    size: 16,
    bold: true,
    color: C_OBSIDIAN,
  });
  const sellerLines = wrapByWidth(seller.sellerAddress, 225, 8.2);
  let infoY = yTop - 25;
  for (const ln of sellerLines) {
    pb.drawText(ln, logoSlot.endX, infoY, { size: 8.2, color: C_MUTED });
    infoY -= 11;
  }
  if (showGst && seller.sellerGstin) {
    pb.drawText(`GSTIN: ${seller.sellerGstin}`, logoSlot.endX, infoY, {
      size: 8.5,
      bold: true,
      color: C_CHARCOAL,
    });
    infoY -= 11;
  }
  pb.drawText(
    `${seller.supportEmail || "concierge@mythria.in"}${seller.supportPhone ? ` | ${seller.supportPhone}` : ""}`,
    logoSlot.endX,
    infoY,
    { size: 8, color: C_MUTED }
  );

  // Right: Invoice Title & Metadata Card
  pb.rectBox(MARGIN_R - 196, yTop - 62, 196, 62, C_IVORY, C_STONE, 0.9);
  pb.rectFill(MARGIN_R - 196, yTop - 20, 196, 20, C_OBSIDIAN);
  pb.drawText(showGst ? "TAX INVOICE (GST)" : "RETAIL INVOICE", MARGIN_R - 98, yTop - 13.5, {
    size: 9.5,
    bold: true,
    color: C_IVORY,
    align: "center",
  });
  pb.drawText(`Invoice #: ${invNo}`, MARGIN_R - 186, yTop - 33, { size: 8.4, bold: true });
  pb.drawText(`Order #: ${order.orderNumber}`, MARGIN_R - 186, yTop - 44, {
    size: 8,
    color: C_CHARCOAL,
  });
  pb.drawText(
    `Date: ${new Date(order.createdAt).toLocaleDateString("en-IN")} | ${order.paymentMethod} (${order.paymentStatus})`,
    MARGIN_R - 186,
    yTop - 55,
    { size: 7.7, color: C_MUTED }
  );

  yTop = Math.min(infoY - 12, yTop - 72);
  pb.hline(MARGIN_L, MARGIN_R, yTop, C_GOLD, 1.4);
  yTop -= 14;

  // Two-column Party Boxes
  const halfW = (CONTENT_W - 12) / 2;
  const billPhone = billAddr.phone || order.guestPhone;
  const shipPhone = shipAddr.phone || order.guestPhone;

  const billTextLines = isWalkIn
    ? [`In-Store Counter Walk-In (${order.storeCity || billAddr.city})`]
    : wrapByWidth(
        `${billAddr.line1 ? `${billAddr.line1}${billAddr.line2 ? `, ${billAddr.line2}` : ""}, ` : ""}${billAddr.city}, ${billAddr.state}${billAddr.pincode ? ` - ${billAddr.pincode}` : ""}`,
        halfW - 24,
        8.5
      );
  const shipTextLines = isWalkIn
    ? [`Handed over at store counter`, `Branch: ${order.storeCity || shipAddr.city}`]
    : wrapByWidth(
        `${shipAddr.line1 ? `${shipAddr.line1}${shipAddr.line2 ? `, ${shipAddr.line2}` : ""}, ` : ""}${shipAddr.city}, ${shipAddr.state}${shipAddr.pincode ? ` - ${shipAddr.pincode}` : ""}`,
        halfW - 24,
        8.5
      );

  const partyH = Math.max(70, 44 + Math.max(billTextLines.length, shipTextLines.length) * 11.5);

  pb.rectBox(MARGIN_L, yTop - partyH, halfW, partyH, C_IVORY, C_STONE, 0.8);
  pb.drawText("BILLED TO", MARGIN_L + 12, yTop - 13, { size: 7.5, bold: true, color: C_GOLD });
  pb.drawText(billAddr.fullName || order.customerName, MARGIN_L + 12, yTop - 26, {
    size: 9.8,
    bold: true,
  });
  let by = yTop - 38;
  for (const ln of billTextLines) {
    pb.drawText(ln, MARGIN_L + 12, by, { size: 8.5, color: C_CHARCOAL });
    by -= 11.5;
  }
  if (billPhone) {
    pb.drawText(`Phone: ${billPhone}`, MARGIN_L + 12, yTop - partyH + 9, {
      size: 8.2,
      color: C_MUTED,
    });
  }

  const rightCardX = MARGIN_L + halfW + 12;
  pb.rectBox(rightCardX, yTop - partyH, halfW, partyH, C_IVORY, C_STONE, 0.8);
  pb.drawText(isWalkIn ? "FULFILLMENT DETAILS" : "SHIPPED TO", rightCardX + 12, yTop - 13, {
    size: 7.5,
    bold: true,
    color: C_GOLD,
  });
  pb.drawText(
    isWalkIn ? "In-Store Walk-In Purchase" : shipAddr.fullName || order.customerName,
    rightCardX + 12,
    yTop - 26,
    { size: 9.8, bold: true }
  );
  let shy = yTop - 38;
  for (const ln of shipTextLines) {
    pb.drawText(ln, rightCardX + 12, shy, { size: 8.5, color: C_CHARCOAL });
    shy -= 11.5;
  }
  if (!isWalkIn && shipPhone) {
    pb.drawText(`Phone: ${shipPhone}`, rightCardX + 12, yTop - partyH + 9, {
      size: 8.2,
      color: C_MUTED,
    });
  }

  yTop -= partyH + 16;

  // Itemized Table Header
  const drawTableHeader = (topY: number) => {
    const h = 23;
    pb.rectBox(MARGIN_L, topY - h, CONTENT_W, h, C_SAND, C_OBSIDIAN, 0.9);
    pb.drawText("#", MARGIN_L + 8, topY - 15, { size: 7.8, bold: true });
    pb.drawText("ITEM & VARIANT", MARGIN_L + 26, topY - 15, { size: 7.8, bold: true });
    pb.drawText("SKU", MARGIN_L + (showGst ? 215 : 250), topY - 15, { size: 7.8, bold: true });
    if (showGst) {
      pb.drawText("HSN", MARGIN_L + 295, topY - 15, { size: 7.8, bold: true });
    }
    pb.drawText("QTY", MARGIN_R - (showGst ? 142 : 138), topY - 15, {
      size: 7.8,
      bold: true,
      align: "center",
    });
    pb.drawText("RATE", MARGIN_R - (showGst ? 78 : 72), topY - 15, {
      size: 7.8,
      bold: true,
      align: "right",
    });
    if (showGst) {
      pb.drawText("GST", MARGIN_R - 42, topY - 15, { size: 7.8, bold: true, align: "right" });
    }
    pb.drawText("TOTAL", MARGIN_R - 8, topY - 15, { size: 7.8, bold: true, align: "right" });
    return topY - h;
  };

  yTop = drawTableHeader(yTop);

  for (let i = 0; i < order.items.length; i++) {
    const it = order.items[i];
    const rowH = 29;
    if (yTop - rowH < 175) {
      pb.drawFooterBar(seller, "Continued on next page...", invNo);
      pb.newPage();
      yTop = drawTableHeader(790);
    }

    if (i % 2 === 1) {
      pb.rectFill(MARGIN_L, yTop - rowH, CONTENT_W, rowH, [0.99, 0.985, 0.975]);
    }

    pb.drawText(String(i + 1), MARGIN_L + 8, yTop - 13, { size: 8.5, color: C_MUTED });
    const pName = it.productName.length > 34 ? it.productName.slice(0, 31) + "..." : it.productName;
    pb.drawText(pName, MARGIN_L + 26, yTop - 12.5, { size: 8.7, bold: true });
    pb.drawText(`Size: ${it.size} | ${it.colorName}`, MARGIN_L + 26, yTop - 23, {
      size: 7.5,
      color: C_MUTED,
    });

    pb.drawText(it.sku.slice(0, 14), MARGIN_L + (showGst ? 215 : 250), yTop - 15, {
      size: 7.8,
      color: C_CHARCOAL,
    });
    if (showGst) {
      pb.drawText(it.hsnCode || "6205", MARGIN_L + 295, yTop - 15, {
        size: 7.8,
        color: C_MUTED,
      });
    }
    pb.drawText(String(it.quantity), MARGIN_R - (showGst ? 142 : 138), yTop - 15, {
      size: 8.7,
      bold: true,
      align: "center",
    });
    pb.drawText(formatRs(it.unitSellingPaise), MARGIN_R - (showGst ? 78 : 72), yTop - 15, {
      size: 8.5,
      align: "right",
    });
    if (showGst) {
      pb.drawText(`${it.gstRate}%`, MARGIN_R - 42, yTop - 15, {
        size: 8,
        color: C_MUTED,
        align: "right",
      });
    }
    pb.drawText(formatRs(it.lineTotalPaise), MARGIN_R - 8, yTop - 15, {
      size: 8.8,
      bold: true,
      align: "right",
    });

    yTop -= rowH;
    pb.hline(MARGIN_L, MARGIN_R, yTop, C_STONE, 0.5);
  }

  yTop -= 18;
  if (yTop < 175) {
    pb.drawFooterBar(seller, "Summary on next page...", invNo);
    pb.newPage();
    yTop = 780;
  }

  // Bottom Split: Notes/Declaration Left + Framed Totals Card Right
  const sumW = 228;
  const sumX = MARGIN_R - sumW;
  const rows: Array<{ label: string; value: string; accent?: [number, number, number] }> = [
    {
      label: showGst ? "Subtotal (Tax-Inclusive)" : "Items Subtotal",
      value: formatRs(order.subtotalPaise),
    },
  ];
  if (order.discountPaise > 0) {
    rows.push({
      label: `Discount ${order.couponCode ? `(${order.couponCode})` : ""}`,
      value: `-${formatRs(order.discountPaise)}`,
      accent: C_SAGE,
    });
  }
  rows.push({
    label: "Shipping Charges",
    value: order.shippingPaise === 0 ? "FREE (Rs. 0)" : formatRs(order.shippingPaise),
  });
  if (showGst && order.gstTotalPaise > 0) {
    if (order.cgstPaise > 0) {
      rows.push({ label: "Included CGST", value: formatRs(order.cgstPaise), accent: C_MUTED });
      rows.push({ label: "Included SGST", value: formatRs(order.sgstPaise), accent: C_MUTED });
    } else {
      rows.push({ label: "Included IGST", value: formatRs(order.igstPaise), accent: C_MUTED });
    }
  }

  const sumBodyH = rows.length * 17 + 12;
  const totalBarH = 26;
  pb.rectBox(sumX, yTop - sumBodyH - totalBarH, sumW, sumBodyH + totalBarH, C_IVORY, C_STONE, 0.9);

  let ry = yTop - 16;
  for (const r of rows) {
    pb.drawText(r.label, sumX + 12, ry, { size: 8.5, color: r.accent ?? C_CHARCOAL });
    pb.drawText(r.value, MARGIN_R - 12, ry, {
      size: 8.8,
      bold: true,
      color: r.accent ?? C_OBSIDIAN,
      align: "right",
    });
    ry -= 17;
  }

  const grandY = yTop - sumBodyH - totalBarH;
  pb.rectFill(sumX, grandY, sumW, totalBarH, C_OBSIDIAN);
  pb.drawText("GRAND TOTAL", sumX + 12, grandY + 9, {
    size: 9.5,
    bold: true,
    color: C_IVORY,
  });
  pb.drawText(formatRs(order.totalPaise), MARGIN_R - 12, grandY + 8.5, {
    size: 11,
    bold: true,
    color: C_GOLD,
    align: "right",
  });

  // Left side notes & declaration
  const leftNoteW = sumX - MARGIN_L - 18;
  pb.rectBox(
    MARGIN_L,
    grandY,
    leftNoteW,
    sumBodyH + totalBarH,
    C_WHITE,
    C_STONE,
    0.75
  );
  let ny = yTop - 16;
  pb.drawText("TERMS & DECLARATION", MARGIN_L + 12, ny, {
    size: 7.8,
    bold: true,
    color: C_GOLD,
  });
  ny -= 13;
  const decl = showGst
    ? "Prices shown are GST-inclusive as per applicable Indian apparel GST slabs. Certified true and valid without physical signature."
    : "This is a computer-generated retail bill of supply and is valid without a physical signature.";
  for (const ln of wrapByWidth(decl, leftNoteW - 24, 8)) {
    pb.drawText(ln, MARGIN_L + 12, ny, { size: 8, color: C_CHARCOAL });
    ny -= 11;
  }
  if (order.notes) {
    ny -= 4;
    pb.drawText("ORDER NOTE:", MARGIN_L + 12, ny, { size: 7.5, bold: true, color: C_MUTED });
    ny -= 11;
    for (const ln of wrapByWidth(order.notes, leftNoteW - 24, 8)) {
      pb.drawText(ln, MARGIN_L + 12, ny, { size: 8, color: C_OBSIDIAN });
      ny -= 11;
    }
  }

  pb.drawFooterBar(
    seller,
    "14-Day Easy Exchange | Thank you for choosing " + seller.storeName,
    isCombined ? "Page 2 of 2 - Invoice" : `Invoice ${invNo}`
  );
}

function assemblePdfBinary(pages: string[], logoImg: DecodedPdfImage | null): Buffer {
  const objects: Buffer[] = [];
  const addObjBuffer = (buf: Buffer) => {
    objects.push(buf);
    return objects.length;
  };
  const addObjStr = (s: string) => addObjBuffer(Buffer.from(s, "latin1"));

  const f1Id = addObjStr("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const f2Id = addObjStr("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");

  let im1Id: number | null = null;
  if (logoImg) {
    const header = Buffer.from(
      `<< /Type /XObject /Subtype /Image /Width ${logoImg.width} /Height ${logoImg.height} /ColorSpace /${logoImg.colorSpace} /BitsPerComponent ${logoImg.bitsPerComponent} /Filter /${logoImg.filter} /Length ${logoImg.data.length} >>\nstream\n`,
      "latin1"
    );
    const footer = Buffer.from("\nendstream", "latin1");
    im1Id = addObjBuffer(Buffer.concat([header, logoImg.data, footer]));
  }

  const pagesPlaceholderId = addObjStr("");
  const pageIds: number[] = [];
  const xObjectRes = im1Id ? ` /XObject << /Im1 ${im1Id} 0 R >>` : "";

  for (const content of pages) {
    const contentBuf = Buffer.from(content, "latin1");
    const contentId = addObjBuffer(
      Buffer.concat([
        Buffer.from(`<< /Length ${contentBuf.length} >>\nstream\n`, "latin1"),
        contentBuf,
        Buffer.from("endstream", "latin1"),
      ])
    );
    const pageId = addObjStr(
      `<< /Type /Page /Parent ${pagesPlaceholderId} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${f1Id} 0 R /F2 ${f2Id} 0 R >>${xObjectRes} >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  objects[pagesPlaceholderId - 1] = Buffer.from(
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`,
    "latin1"
  );

  const catalogId = addObjStr(`<< /Type /Catalog /Pages ${pagesPlaceholderId} 0 R >>`);

  const chunks: Buffer[] = [Buffer.from("%PDF-1.4\n", "latin1")];
  let byteOffset = chunks[0].length;
  const offsets: number[] = [0];

  for (let i = 0; i < objects.length; i++) {
    offsets.push(byteOffset);
    const prefix = Buffer.from(`${i + 1} 0 obj\n`, "latin1");
    const suffix = Buffer.from("\nendobj\n", "latin1");
    chunks.push(prefix, objects[i], suffix);
    byteOffset += prefix.length + objects[i].length + suffix.length;
  }

  const xrefPos = byteOffset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  chunks.push(Buffer.from(xref, "latin1"));

  return Buffer.concat(chunks);
}

function renderDocumentPages(
  order: BillPdfOrder,
  seller: BillPdfSeller,
  mode: BillDocMode,
  logoImg: DecodedPdfImage | null
): string[] {
  const pb = new PdfPageBuilder();
  if (mode === "shipping") {
    renderShippingLabelPage(pb, order, seller, logoImg, false);
  } else if (mode === "invoice") {
    renderInvoicePages(pb, order, seller, logoImg, false);
  } else {
    renderShippingLabelPage(pb, order, seller, logoImg, true);
    renderInvoicePages(pb, order, seller, logoImg, true);
  }
  return pb.finish();
}

export function buildBillPdfBuffer(
  order: BillPdfOrder,
  seller: BillPdfSeller,
  mode: BillDocMode = "combined"
): Buffer {
  return assemblePdfBinary(renderDocumentPages(order, seller, mode, null), null);
}

export async function buildBillPdfBufferAsync(
  order: BillPdfOrder,
  seller: BillPdfSeller,
  mode: BillDocMode = "combined"
): Promise<Buffer> {
  const logoImg = await loadPdfLogoImage(seller.logoUrl);
  return assemblePdfBinary(renderDocumentPages(order, seller, mode, logoImg), logoImg);
}
