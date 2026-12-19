import { AnalyticsPayload, AiExecutiveSummary } from "@/lib/analyticsService";
import { DecodedPdfImage, loadPdfLogoImage } from "@/lib/billPdf";
import { getExpenseCategoryMeta } from "@/lib/expenseCategories";

const PAGE_W = 595;
const MARGIN_L = 36;
const MARGIN_R = 559;
const CONTENT_W = MARGIN_R - MARGIN_L; // 523pt

const C_OBSIDIAN: [number, number, number] = [0.08, 0.08, 0.075];
const C_CHARCOAL: [number, number, number] = [0.22, 0.21, 0.19];
const C_MUTED: [number, number, number] = [0.45, 0.42, 0.39];
const C_GOLD: [number, number, number] = [0.72, 0.53, 0.23];
const C_IVORY: [number, number, number] = [0.98, 0.97, 0.95];
const C_SAND: [number, number, number] = [0.945, 0.925, 0.89];
const C_STONE: [number, number, number] = [0.87, 0.84, 0.79];
const C_SAGE: [number, number, number] = [0.16, 0.42, 0.28];
const C_SAGE_BG: [number, number, number] = [0.93, 0.97, 0.94];
const C_RED: [number, number, number] = [0.65, 0.22, 0.18];
const C_RED_BG: [number, number, number] = [0.99, 0.93, 0.92];
const C_WHITE: [number, number, number] = [1, 1, 1];

function formatInrAscii(paise: number): string {
  const neg = paise < 0;
  const rupees = Math.abs(Math.round(paise)) / 100;
  const formatted = rupees.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${neg ? "-" : ""}Rs. ${formatted}`;
}

function escapePdfText(input: string): string {
  return input
    .replace(/₹/g, "Rs. ")
    .replace(/[–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/·/g, "|")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function wrapText(text: string, maxChars = 88): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > maxChars) {
      if (cur) lines.push(cur);
      cur = w;
    } else {
      cur = (cur + " " + w).trim();
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

class PdfDocBuilder {
  private pages: string[] = [];
  private stream = "";
  public y = 800;

  private rgb(c: [number, number, number], fill: boolean): string {
    const op = fill ? "rg" : "RG";
    return `${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)} ${op}\n`;
  }

  public rect(
    x: number,
    yTop: number,
    w: number,
    h: number,
    opts?: { fill?: [number, number, number]; stroke?: [number, number, number]; lineWidth?: number }
  ) {
    const yBottom = yTop - h;
    if (opts?.fill && opts?.stroke) {
      this.stream += `q ${opts.lineWidth ?? 0.6} w ${this.rgb(opts.fill, true)}${this.rgb(
        opts.stroke,
        false
      )}${x.toFixed(2)} ${yBottom.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re B Q\n`;
    } else if (opts?.fill) {
      this.stream += `q ${this.rgb(opts.fill, true)}${x.toFixed(2)} ${yBottom.toFixed(2)} ${w.toFixed(
        2
      )} ${h.toFixed(2)} re f Q\n`;
    } else if (opts?.stroke) {
      this.stream += `q ${opts.lineWidth ?? 0.6} w ${this.rgb(opts.stroke, false)}${x.toFixed(
        2
      )} ${yBottom.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S Q\n`;
    }
  }

  public line(x1: number, y1: number, x2: number, y2: number, color = C_STONE, width = 0.6) {
    this.stream += `q ${width} w ${this.rgb(color, false)}${x1.toFixed(2)} ${y1.toFixed(
      2
    )} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S Q\n`;
  }

  public text(
    str: string,
    x: number,
    y: number,
    opts?: { bold?: boolean; size?: number; color?: [number, number, number]; align?: "left" | "right"; maxWidth?: number }
  ) {
    const size = opts?.size ?? 9;
    const font = opts?.bold ? "/F2" : "/F1";
    const color = opts?.color ?? C_OBSIDIAN;
    const clean = escapePdfText(str);

    let drawX = x;
    if (opts?.align === "right") {
      // Conservative average Helvetica width estimate for crisp column alignment
      const estW = clean.length * size * (opts?.bold ? 0.54 : 0.5);
      drawX = Math.max(MARGIN_L, x - estW);
    }
    this.stream += `q ${this.rgb(color, true)}BT ${font} ${size} Tf ${drawX.toFixed(2)} ${y.toFixed(
      2
    )} Td (${clean}) Tj ET Q\n`;
  }

  public drawImage(
    imgName: string,
    img: DecodedPdfImage,
    x: number,
    yTop: number,
    maxW: number,
    maxH: number
  ) {
    const aspect = img.width / img.height;
    let drawW = maxW;
    let drawH = drawW / aspect;
    if (drawH > maxH) {
      drawH = maxH;
      drawW = drawH * aspect;
    }
    const yBottom = yTop - drawH;
    this.stream += `q ${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${x.toFixed(
      2
    )} ${yBottom.toFixed(2)} cm /${imgName} Do Q\n`;
  }

  public ensureSpace(neededPt: number, onNewPageHeader?: () => void) {
    if (this.y - neededPt < 44) {
      this.newPage();
      onNewPageHeader?.();
    }
  }

  public newPage() {
    if (this.stream) this.pages.push(this.stream);
    this.stream = "";
    this.y = 804;
  }

  public finalize(logoImage: DecodedPdfImage | null, storeName: string): Buffer {
    if (this.stream) this.pages.push(this.stream);

    // Subtle footer page numbering on all pages
    const totalPages = this.pages.length;
    const stampedPages = this.pages.map((p, idx) => {
      const footer =
        `q ${C_STONE.map((n) => n.toFixed(3)).join(" ")} RG 0.5 w ${MARGIN_L} 34 m ${MARGIN_R} 34 l S Q\n` +
        `q ${C_MUTED.map((n) => n.toFixed(3)).join(" ")} rg BT /F1 7.5 Tf ${MARGIN_L} 22 Td (${escapePdfText(
          `${storeName} - Confidential Revenue & Tax Filing Statement`
        )}) Tj ET Q\n` +
        `q ${C_MUTED.map((n) => n.toFixed(3)).join(" ")} rg BT /F1 7.5 Tf ${MARGIN_R - 58} 22 Td (Page ${
          idx + 1
        } of ${totalPages}) Tj ET Q\n`;
      return p + footer;
    });

    const objects: string[] = [];
    const addObj = (body: string | Buffer) => {
      objects.push(typeof body === "string" ? body : "");
      return objects.length;
    };

    const rawBins = new Map<number, Buffer>();
    const addBinaryObj = (header: string, data: Buffer) => {
      const id = addObj("");
      rawBins.set(id, Buffer.concat([Buffer.from(header, "utf-8"), data, Buffer.from("\nendstream\n", "utf-8")]));
      return id;
    };

    const f1Id = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
    const f2Id = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");

    let im1Id: number | null = null;
    if (logoImage) {
      const header = `<< /Type /XObject /Subtype /Image /Width ${logoImage.width} /Height ${logoImage.height} /ColorSpace /${logoImage.colorSpace} /BitsPerComponent ${logoImage.bitsPerComponent} /Filter /${logoImage.filter} /Length ${logoImage.data.length} >>\nstream\n`;
      im1Id = addBinaryObj(header, logoImage.data);
    }

    const pagesPlaceholderId = addObj("");
    const pageIds: number[] = [];

    for (const content of stampedPages) {
      const contentLen = Buffer.byteLength(content, "utf-8");
      const contentId = addObj(`<< /Length ${contentLen} >>\nstream\n${content}endstream`);
      const xObjStr = im1Id ? ` /XObject << /Im1 ${im1Id} 0 R >>` : "";
      const pageId = addObj(
        `<< /Type /Page /Parent ${pagesPlaceholderId} 0 R /MediaBox [0 0 ${PAGE_W} 842] /Resources << /Font << /F1 ${f1Id} 0 R /F2 ${f2Id} 0 R >>${xObjStr} >> /Contents ${contentId} 0 R >>`
      );
      pageIds.push(pageId);
    }

    objects[pagesPlaceholderId - 1] = `<< /Type /Pages /Kids [${pageIds
      .map((id) => `${id} 0 R`)
      .join(" ")}] /Count ${pageIds.length} >>`;

    const catalogId = addObj(`<< /Type /Catalog /Pages ${pagesPlaceholderId} 0 R >>`);

    const chunks: Buffer[] = [Buffer.from("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n", "utf-8")];
    let byteOffset = chunks[0].length;
    const offsets: number[] = [0];

    for (let i = 0; i < objects.length; i++) {
      offsets.push(byteOffset);
      const id = i + 1;
      const bin = rawBins.get(id);
      const part = bin
        ? Buffer.concat([Buffer.from(`${id} 0 obj\n`, "utf-8"), bin, Buffer.from("endobj\n", "utf-8")])
        : Buffer.from(`${id} 0 obj\n${objects[i]}\nendobj\n`, "utf-8");
      chunks.push(part);
      byteOffset += part.length;
    }

    const xrefStart = byteOffset;
    let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i < offsets.length; i++) {
      xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
    }
    xref += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
    chunks.push(Buffer.from(xref, "utf-8"));

    return Buffer.concat(chunks);
  }
}

export async function buildOverviewPdfBuffer(
  data: AnalyticsPayload,
  summary: AiExecutiveSummary
): Promise<Buffer> {
  const doc = new PdfDocBuilder();
  const logoImage = await loadPdfLogoImage(data.seller.logoUrl);
  const storeName = data.seller.storeName || "MYTHRIA";
  const r = data.accounting.range;

  // Header Banner with Brand Logo & GSTIN
  doc.rect(MARGIN_L, 808, CONTENT_W, 74, { fill: C_OBSIDIAN });
  doc.rect(MARGIN_L, 734, CONTENT_W, 2.5, { fill: C_GOLD });

  if (logoImage) {
    doc.rect(MARGIN_L + 12, 796, 52, 50, { fill: C_WHITE });
    doc.drawImage("Im1", logoImage, MARGIN_L + 14, 794, 48, 46);
  } else {
    doc.rect(MARGIN_L + 14, 794, 40, 40, { fill: C_OBSIDIAN, stroke: C_GOLD, lineWidth: 1.2 });
    doc.text(storeName.slice(0, 1).toUpperCase(), MARGIN_L + 28, 768, {
      bold: true,
      size: 18,
      color: C_IVORY,
    });
  }

  const headerTextX = MARGIN_L + 74;
  doc.text(storeName.toUpperCase(), headerTextX, 788, {
    bold: true,
    size: 15,
    color: C_IVORY,
  });
  doc.text(
    "REVENUE RECONCILIATION & TAX FILING STATEMENT",
    headerTextX,
    773,
    { bold: true, size: 8.5, color: C_GOLD }
  );
  doc.text(
    data.seller.gstEnabled && data.seller.sellerGstin
      ? `GSTIN: ${data.seller.sellerGstin} | State: ${data.seller.sellerState}`
      : `Retail Account Statement (Non-GST) | State: ${data.seller.sellerState}`,
    headerTextX,
    759,
    { size: 8, color: C_STONE }
  );
  doc.text(
    `Period: ${data.range.label} (${data.range.from.slice(0, 10)} to ${data.range.to.slice(0, 10)})`,
    headerTextX,
    746,
    { size: 8, color: C_IVORY }
  );

  doc.y = 716;

  // Section 1: Revenue Reconciliation & Tax Summary (2-Column Executive Cards)
  doc.text("1. REVENUE RECONCILIATION & TAX FILING SUMMARY", MARGIN_L, doc.y, {
    bold: true,
    size: 10,
    color: C_OBSIDIAN,
  });
  doc.y -= 8;

  const colW = 254;
  const boxH = 132;
  const leftX = MARGIN_L;
  const rightX = MARGIN_L + colW + 15;

  // Left Card: Revenue Waterfall
  doc.rect(leftX, doc.y, colW, boxH, { fill: C_IVORY, stroke: C_STONE });
  doc.rect(leftX, doc.y, colW, 20, { fill: C_SAND });
  doc.text("REVENUE RECONCILIATION (GROSS -> NET)", leftX + 10, doc.y - 13, {
    bold: true,
    size: 7.5,
    color: C_CHARCOAL,
  });

  const recRows: Array<{ label: string; val: string; color?: [number, number, number]; bold?: boolean }> = [
    { label: `Gross Orders Placed (${r.orderCount})`, val: formatInrAscii(r.grossOrderValuePaise) },
    { label: `Less: Cancelled Orders (${r.cancelledCount})`, val: formatInrAscii(-r.cancelledPaise), color: C_RED },
    { label: `Less: Returned & Refunded (${r.returnedCount})`, val: formatInrAscii(-r.returnedPaise), color: C_RED },
    { label: `Less: Pending COD / Unpaid (${r.pendingCollectionCount})`, val: formatInrAscii(-r.pendingCollectionPaise), color: C_MUTED },
    { label: "NET REALIZED REVENUE", val: formatInrAscii(r.netRealizedRevenuePaise), color: C_SAGE, bold: true },
  ];

  let ry = doc.y - 34;
  for (const row of recRows) {
    if (row.bold) {
      doc.rect(leftX + 4, ry + 11, colW - 8, 22, { fill: C_SAGE_BG });
    }
    doc.text(row.label, leftX + 10, ry, { bold: row.bold, size: 8, color: row.color || C_CHARCOAL });
    doc.text(row.val, leftX + colW - 10, ry, {
      bold: true,
      size: 8.5,
      color: row.color || C_OBSIDIAN,
      align: "right",
    });
    ry -= row.bold ? 22 : 20;
  }

  // Right Card: GST & Tax Breakdown
  doc.rect(rightX, doc.y, colW, boxH, { fill: C_WHITE, stroke: C_STONE });
  doc.rect(rightX, doc.y, colW, 20, { fill: C_SAND });
  doc.text("TAX & GST COMPUTATION SUMMARY", rightX + 10, doc.y - 13, {
    bold: true,
    size: 7.5,
    color: C_CHARCOAL,
  });

  const taxRows: Array<{ label: string; val: string; bold?: boolean; color?: [number, number, number] }> = [
    { label: "Net Taxable Goods Value", val: formatInrAscii(r.taxableValuePaise) },
    { label: "CGST + SGST (Intra-State)", val: `${formatInrAscii(r.cgstPaise + r.sgstPaise)}` },
    { label: "IGST (Inter-State)", val: formatInrAscii(r.igstPaise) },
    { label: "Shipping Charges Collected", val: formatInrAscii(r.shippingCollectedPaise) },
    { label: "TOTAL OUTPUT GST PAYABLE", val: formatInrAscii(r.gstTotalPaise), bold: true, color: C_OBSIDIAN },
  ];

  let ty = doc.y - 34;
  for (const row of taxRows) {
    if (row.bold) {
      doc.rect(rightX + 4, ty + 11, colW - 8, 22, { fill: C_SAND });
    }
    doc.text(row.label, rightX + 10, ty, { bold: row.bold, size: 8, color: C_CHARCOAL });
    doc.text(row.val, rightX + colW - 10, ty, {
      bold: true,
      size: 8.5,
      color: row.color || C_OBSIDIAN,
      align: "right",
    });
    ty -= row.bold ? 22 : 20;
  }

  doc.y -= boxH + 14;

  // Additional Reconciliation Notes Strip
  doc.rect(MARGIN_L, doc.y, CONTENT_W, 26, { fill: C_RED_BG, stroke: C_STONE });
  doc.text(
    `Cancelled Prepaid Refundable/Refunded: ${formatInrAscii(r.cancelledPaidPaise)}  |  Expenses: ${formatInrAscii(
      data.expensesSummary.rangeExpensesPaise
    )}  |  Actual Net Profit: ${formatInrAscii(data.expensesSummary.actualNetProfitPaise)} (${data.expensesSummary.profitMarginPct}%)`,
    MARGIN_L + 10,
    doc.y - 16,
    { size: 7.5, color: C_CHARCOAL }
  );
  doc.y -= 40;

  // Section 2: Executive Notes
  doc.ensureSpace(70);
  doc.text("2. EXECUTIVE AUDIT SUMMARY", MARGIN_L, doc.y, { bold: true, size: 10 });
  doc.y -= 13;
  doc.text(summary.headline, MARGIN_L, doc.y, { bold: true, size: 8.5, color: C_CHARCOAL });
  doc.y -= 13;
  for (const line of wrapText(summary.overviewParagraph, 98)) {
    doc.ensureSpace(14);
    doc.text(line, MARGIN_L, doc.y, { size: 8, color: C_MUTED });
    doc.y -= 11;
  }
  doc.y -= 10;

  // Section 3: 12-Month Breakdown Table (Tax Filing Monthly Schedule)
  doc.ensureSpace(220);
  doc.text(`3. MONTHLY TAX & REVENUE SCHEDULE (${data.range.scheduleLabel})`, MARGIN_L, doc.y, {
    bold: true,
    size: 10,
  });
  doc.y -= 8;

  const mCols = [
    { label: "Month", x: MARGIN_L + 6, align: "left" as const },
    { label: "Orders", x: MARGIN_L + 95, align: "right" as const },
    { label: "Gross", x: MARGIN_L + 162, align: "right" as const },
    { label: "Cancelled", x: MARGIN_L + 232, align: "right" as const },
    { label: "Returned", x: MARGIN_L + 302, align: "right" as const },
    { label: "Taxable", x: MARGIN_L + 375, align: "right" as const },
    { label: "GST", x: MARGIN_L + 440, align: "right" as const },
    { label: "Net Realized", x: MARGIN_R - 6, align: "right" as const },
  ];

  const drawMonthlyHeader = () => {
    doc.rect(MARGIN_L, doc.y, CONTENT_W, 18, { fill: C_OBSIDIAN });
    for (const c of mCols) {
      doc.text(c.label, c.x, doc.y - 12, { bold: true, size: 7.2, color: C_IVORY, align: c.align });
    }
    doc.y -= 18;
  };
  drawMonthlyHeader();

  for (let idx = 0; idx < data.monthlySchedule.length; idx++) {
    const m = data.monthlySchedule[idx];
    doc.ensureSpace(18, drawMonthlyHeader);
    doc.rect(MARGIN_L, doc.y, CONTENT_W, 16, { fill: idx % 2 === 0 ? C_WHITE : C_IVORY, stroke: C_STONE, lineWidth: 0.3 });
    const rowY = doc.y - 11;
    doc.text(m.monthLabel, mCols[0].x, rowY, { bold: true, size: 7.2 });
    doc.text(String(m.orderCount), mCols[1].x, rowY, { size: 7.2, align: "right" });
    doc.text(formatInrAscii(m.grossOrderValuePaise), mCols[2].x, rowY, { size: 7, align: "right" });
    doc.text(formatInrAscii(m.cancelledPaise), mCols[3].x, rowY, { size: 7, color: m.cancelledPaise > 0 ? C_RED : C_MUTED, align: "right" });
    doc.text(formatInrAscii(m.returnedPaise), mCols[4].x, rowY, { size: 7, color: m.returnedPaise > 0 ? C_RED : C_MUTED, align: "right" });
    doc.text(formatInrAscii(m.taxableValuePaise), mCols[5].x, rowY, { size: 7, align: "right" });
    doc.text(formatInrAscii(m.gstTotalPaise), mCols[6].x, rowY, { size: 7, align: "right" });
    doc.text(formatInrAscii(m.netRealizedRevenuePaise), mCols[7].x, rowY, { bold: true, size: 7.2, color: C_SAGE, align: "right" });
    doc.y -= 16;
  }

  doc.y -= 16;

  // Section 4: Order & Credit Note Register (Top 60 rows for Statement PDF; full rows in Excel/CSV)
  doc.ensureSpace(60);
  doc.text(`4. TAX & SETTLEMENT REGISTER (${data.statementLedger.length} ORDERS IN PERIOD)`, MARGIN_L, doc.y, {
    bold: true,
    size: 10,
  });
  doc.y -= 8;

  const lCols = [
    { label: "Invoice / Date", x: MARGIN_L + 6, align: "left" as const },
    { label: "Customer & Status", x: MARGIN_L + 130, align: "left" as const },
    { label: "Gross", x: MARGIN_L + 305, align: "right" as const },
    { label: "Cancel/Ret", x: MARGIN_L + 380, align: "right" as const },
    { label: "GST", x: MARGIN_L + 445, align: "right" as const },
    { label: "Net Realized", x: MARGIN_R - 6, align: "right" as const },
  ];

  const drawLedgerHeader = () => {
    doc.rect(MARGIN_L, doc.y, CONTENT_W, 18, { fill: C_OBSIDIAN });
    for (const c of lCols) {
      doc.text(c.label, c.x, doc.y - 12, { bold: true, size: 7.2, color: C_IVORY, align: c.align });
    }
    doc.y -= 18;
  };
  drawLedgerHeader();

  const ledgerSlice = data.statementLedger.slice(0, 60);
  if (ledgerSlice.length === 0) {
    doc.rect(MARGIN_L, doc.y, CONTENT_W, 20, { fill: C_WHITE, stroke: C_STONE });
    doc.text("No orders recorded during this period.", MARGIN_L + 10, doc.y - 13, { size: 8, color: C_MUTED });
    doc.y -= 20;
  } else {
    for (let idx = 0; idx < ledgerSlice.length; idx++) {
      const row = ledgerSlice[idx];
      doc.ensureSpace(18, drawLedgerHeader);
      doc.rect(MARGIN_L, doc.y, CONTENT_W, 16, {
        fill: idx % 2 === 0 ? C_WHITE : C_IVORY,
        stroke: C_STONE,
        lineWidth: 0.3,
      });
      const ry2 = doc.y - 11;
      const ded = row.cancelledPaise + row.returnedPaise;
      doc.text(`${row.invoiceNumber} (${row.createdAt.slice(0, 10)})`, lCols[0].x, ry2, { size: 6.8 });
      doc.text(`${row.customerName.slice(0, 18)} | ${row.outcome}`, lCols[1].x, ry2, { size: 6.8, color: C_CHARCOAL });
      doc.text(formatInrAscii(row.grossPaise), lCols[2].x, ry2, { size: 6.8, align: "right" });
      doc.text(ded > 0 ? formatInrAscii(-ded) : "-", lCols[3].x, ry2, {
        size: 6.8,
        color: ded > 0 ? C_RED : C_MUTED,
        align: "right",
      });
      doc.text(formatInrAscii(row.gstTotalPaise), lCols[4].x, ry2, { size: 6.8, align: "right" });
      doc.text(formatInrAscii(row.netRealizedPaise), lCols[5].x, ry2, {
        bold: true,
        size: 7,
        color: row.netRealizedPaise > 0 ? C_SAGE : C_MUTED,
        align: "right",
      });
      doc.y -= 16;
    }
  }

  return doc.finalize(logoImage, storeName);
}

export interface ExpensePdfRow {
  id: string;
  title: string;
  category: string;
  amountPaise: number;
  gstPaidPaise: number;
  vendorName: string | null;
  invoiceNumber: string | null;
  paymentMethod: string;
  storeCity: string | null;
  expenseDate: Date | string;
}

export async function buildProfitAndLossPdfBuffer(
  data: AnalyticsPayload,
  expenses: ExpensePdfRow[]
): Promise<Buffer> {
  const doc = new PdfDocBuilder();
  const logoImage = await loadPdfLogoImage(data.seller.logoUrl);
  const storeName = data.seller.storeName || "MYTHRIA";
  const r = data.accounting.range;
  const exSum = data.expensesSummary;

  // Branded Header
  doc.rect(MARGIN_L, 808, CONTENT_W, 74, { fill: C_OBSIDIAN });
  doc.rect(MARGIN_L, 734, CONTENT_W, 2.5, { fill: C_GOLD });

  if (logoImage) {
    doc.rect(MARGIN_L + 12, 796, 52, 50, { fill: C_WHITE });
    doc.drawImage("Im1", logoImage, MARGIN_L + 14, 794, 48, 46);
  } else {
    doc.rect(MARGIN_L + 14, 794, 40, 40, { fill: C_OBSIDIAN, stroke: C_GOLD, lineWidth: 1.2 });
    doc.text(storeName.slice(0, 1).toUpperCase(), MARGIN_L + 28, 768, {
      bold: true,
      size: 18,
      color: C_IVORY,
    });
  }

  const headerTextX = MARGIN_L + 74;
  doc.text(storeName.toUpperCase(), headerTextX, 788, { bold: true, size: 15, color: C_IVORY });
  doc.text("EXPENSES, REVENUE & ACTUAL NET PROFIT STATEMENT", headerTextX, 773, {
    bold: true,
    size: 8.5,
    color: C_GOLD,
  });
  doc.text(
    `Period: ${data.range.label} (${data.range.from.slice(0, 10)} to ${data.range.to.slice(0, 10)})`,
    headerTextX,
    759,
    { size: 8, color: C_IVORY }
  );
  doc.text(
    data.seller.gstEnabled && data.seller.sellerGstin
      ? `GSTIN: ${data.seller.sellerGstin} | Input GST Credit (ITC): ${formatInrAscii(exSum.rangeGstInputPaise)}`
      : `State: ${data.seller.sellerState} | Generated: ${new Date().toISOString().slice(0, 10)}`,
    headerTextX,
    746,
    { size: 8, color: C_STONE }
  );

  doc.y = 716;

  // Section 1: Profit & Loss Reconciliation Box
  doc.text("1. PROFIT & LOSS COMPARISON (REVENUE VS EXPENSES VS ACTUAL PROFIT)", MARGIN_L, doc.y, {
    bold: true,
    size: 10,
  });
  doc.y -= 8;

  const colW = 254;
  const boxH = 128;
  const leftX = MARGIN_L;
  const rightX = MARGIN_L + colW + 15;

  doc.rect(leftX, doc.y, colW, boxH, { fill: C_IVORY, stroke: C_STONE });
  doc.rect(leftX, doc.y, colW, 20, { fill: C_SAND });
  doc.text("PROFIT & LOSS WATERFALL", leftX + 10, doc.y - 13, {
    bold: true,
    size: 7.5,
    color: C_CHARCOAL,
  });

  const isProfit = exSum.actualNetProfitPaise >= 0;
  const pnlRows: Array<{ label: string; val: string; color?: [number, number, number]; bold?: boolean }> = [
    { label: `Gross Orders Placed (${r.orderCount})`, val: formatInrAscii(r.grossOrderValuePaise) },
    { label: "Less: Cancelled & Returned", val: formatInrAscii(-(r.cancelledPaise + r.returnedPaise)), color: C_RED },
    { label: "Net Realized Revenue", val: formatInrAscii(r.netRealizedRevenuePaise), color: C_OBSIDIAN },
    { label: `Less: Total Expenses (${exSum.rangeExpenseCount})`, val: formatInrAscii(-exSum.rangeExpensesPaise), color: C_RED },
    {
      label: `ACTUAL NET PROFIT (${exSum.profitMarginPct}%)`,
      val: formatInrAscii(exSum.actualNetProfitPaise),
      color: isProfit ? C_SAGE : C_RED,
      bold: true,
    },
  ];

  let ry = doc.y - 34;
  for (const row of pnlRows) {
    if (row.bold) {
      doc.rect(leftX + 4, ry + 11, colW - 8, 22, { fill: isProfit ? C_SAGE_BG : C_RED_BG });
    }
    doc.text(row.label, leftX + 10, ry, { bold: row.bold, size: 7.8, color: row.color || C_CHARCOAL });
    doc.text(row.val, leftX + colW - 10, ry, {
      bold: true,
      size: 8.3,
      color: row.color || C_OBSIDIAN,
      align: "right",
    });
    ry -= row.bold ? 22 : 19;
  }

  // Right Box: Expenses by Top Categories
  doc.rect(rightX, doc.y, colW, boxH, { fill: C_WHITE, stroke: C_STONE });
  doc.rect(rightX, doc.y, colW, 20, { fill: C_SAND });
  doc.text("TOP EXPENSE CATEGORIES", rightX + 10, doc.y - 13, {
    bold: true,
    size: 7.5,
    color: C_CHARCOAL,
  });

  let cy = doc.y - 34;
  if (exSum.byCategory.length === 0) {
    doc.text("No expenses logged in this period.", rightX + 10, cy, { size: 8, color: C_MUTED });
  } else {
    for (const c of exSum.byCategory.slice(0, 5)) {
      const lbl = getExpenseCategoryMeta(c.category).label.slice(0, 26);
      doc.text(`${lbl} (${c.count})`, rightX + 10, cy, { size: 7.6, color: C_CHARCOAL });
      doc.text(formatInrAscii(c.amountPaise), rightX + colW - 10, cy, {
        bold: true,
        size: 8,
        color: C_OBSIDIAN,
        align: "right",
      });
      cy -= 19;
    }
  }

  doc.y -= boxH + 16;

  // Section 2: Month-by-Month Revenue vs Expenses vs Profit Comparison
  doc.ensureSpace(220);
  doc.text(`2. MONTHLY REVENUE VS EXPENSES VS PROFIT (${data.range.scheduleLabel})`, MARGIN_L, doc.y, {
    bold: true,
    size: 10,
  });
  doc.y -= 8;

  const pCols = [
    { label: "Month", x: MARGIN_L + 6, align: "left" as const },
    { label: "Gross Orders", x: MARGIN_L + 150, align: "right" as const },
    { label: "Cancel/Ret", x: MARGIN_L + 230, align: "right" as const },
    { label: "Net Revenue", x: MARGIN_L + 325, align: "right" as const },
    { label: "Expenses", x: MARGIN_L + 415, align: "right" as const },
    { label: "Net Profit", x: MARGIN_R - 6, align: "right" as const },
  ];

  const drawMonthlyPnlHeader = () => {
    doc.rect(MARGIN_L, doc.y, CONTENT_W, 18, { fill: C_OBSIDIAN });
    for (const col of pCols) {
      doc.text(col.label, col.x, doc.y - 12, { bold: true, size: 7.2, color: C_IVORY, align: col.align });
    }
    doc.y -= 18;
  };
  drawMonthlyPnlHeader();

  for (let idx = 0; idx < data.monthlySchedule.length; idx++) {
    const m = data.monthlySchedule[idx];
    doc.ensureSpace(18, drawMonthlyPnlHeader);
    doc.rect(MARGIN_L, doc.y, CONTENT_W, 16, {
      fill: idx % 2 === 0 ? C_WHITE : C_IVORY,
      stroke: C_STONE,
      lineWidth: 0.3,
    });
    const rowY = doc.y - 11;
    doc.text(m.monthLabel, pCols[0].x, rowY, { bold: true, size: 7.2 });
    doc.text(formatInrAscii(m.grossOrderValuePaise), pCols[1].x, rowY, { size: 7, align: "right" });
    doc.text(formatInrAscii(m.cancelledPaise + m.returnedPaise), pCols[2].x, rowY, {
      size: 7,
      color: m.cancelledPaise + m.returnedPaise > 0 ? C_RED : C_MUTED,
      align: "right",
    });
    doc.text(formatInrAscii(m.netRealizedRevenuePaise), pCols[3].x, rowY, { size: 7, align: "right" });
    doc.text(formatInrAscii(m.expensesPaise), pCols[4].x, rowY, {
      size: 7,
      color: m.expensesPaise > 0 ? C_RED : C_MUTED,
      align: "right",
    });
    doc.text(formatInrAscii(m.netProfitPaise), pCols[5].x, rowY, {
      bold: true,
      size: 7.2,
      color: m.netProfitPaise >= 0 ? C_SAGE : C_RED,
      align: "right",
    });
    doc.y -= 16;
  }

  doc.y -= 16;

  // Section 3: Itemized Expenses Table
  doc.ensureSpace(60);
  doc.text(`3. ITEMIZED EXPENSE LEDGER (${expenses.length} ENTRIES)`, MARGIN_L, doc.y, {
    bold: true,
    size: 10,
  });
  doc.y -= 8;

  const eCols = [
    { label: "Date / Category", x: MARGIN_L + 6, align: "left" as const },
    { label: "Title & Vendor", x: MARGIN_L + 150, align: "left" as const },
    { label: "Mode", x: MARGIN_L + 365, align: "left" as const },
    { label: "GST ITC", x: MARGIN_L + 440, align: "right" as const },
    { label: "Amount", x: MARGIN_R - 6, align: "right" as const },
  ];

  const drawExpHeader = () => {
    doc.rect(MARGIN_L, doc.y, CONTENT_W, 18, { fill: C_OBSIDIAN });
    for (const col of eCols) {
      doc.text(col.label, col.x, doc.y - 12, { bold: true, size: 7.2, color: C_IVORY, align: col.align });
    }
    doc.y -= 18;
  };
  drawExpHeader();

  if (expenses.length === 0) {
    doc.rect(MARGIN_L, doc.y, CONTENT_W, 20, { fill: C_WHITE, stroke: C_STONE });
    doc.text("No expenses recorded in this period.", MARGIN_L + 10, doc.y - 13, {
      size: 8,
      color: C_MUTED,
    });
    doc.y -= 20;
  } else {
    for (let idx = 0; idx < expenses.slice(0, 80).length; idx++) {
      const ex = expenses[idx];
      doc.ensureSpace(18, drawExpHeader);
      doc.rect(MARGIN_L, doc.y, CONTENT_W, 16, {
        fill: idx % 2 === 0 ? C_WHITE : C_IVORY,
        stroke: C_STONE,
        lineWidth: 0.3,
      });
      const ry2 = doc.y - 11;
      const dStr =
        typeof ex.expenseDate === "string"
          ? ex.expenseDate.slice(0, 10)
          : ex.expenseDate.toISOString().slice(0, 10);
      const catShort = getExpenseCategoryMeta(ex.category).label.slice(0, 18);
      doc.text(`${dStr} | ${catShort}`, eCols[0].x, ry2, { size: 6.8 });
      doc.text(`${ex.title.slice(0, 26)}${ex.vendorName ? ` (${ex.vendorName.slice(0, 12)})` : ""}`, eCols[1].x, ry2, {
        size: 6.8,
        color: C_CHARCOAL,
      });
      doc.text(ex.paymentMethod, eCols[2].x, ry2, { size: 6.8 });
      doc.text(formatInrAscii(ex.gstPaidPaise), eCols[3].x, ry2, { size: 6.8, align: "right" });
      doc.text(formatInrAscii(ex.amountPaise), eCols[4].x, ry2, {
        bold: true,
        size: 7,
        color: C_RED,
        align: "right",
      });
      doc.y -= 16;
    }
  }

  return doc.finalize(logoImage, storeName);
}
