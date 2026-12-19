"use client";

import React, { useEffect, useRef, useState } from "react";
import { Download, FlaskConical, Printer, QrCode, X } from "lucide-react";
import QRCode from "qrcode";
import JsBarcode from "jsbarcode";
import { formatINR } from "@/lib/currency";

export interface SkuTagVariant {
  sku: string;
  size: string;
  colorName: string;
  unitPricePaise: number;
  productName: string;
}

export function SkuLabelPrintModal({
  variant,
  variants,
  onClose,
}: {
  variant?: SkuTagVariant | null;
  variants?: SkuTagVariant[] | null;
  onClose: () => void;
}) {
  const variantList = variants && variants.length > 0 ? variants : variant ? [variant] : [];
  const [selectedIdx, setSelectedIdx] = useState(0);
  const activeVariant = variantList[selectedIdx] || variantList[0] || null;

  const barcodeSvgRef = useRef<SVGSVGElement | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");

  useEffect(() => {
    setSelectedIdx(0);
  }, [variant?.sku, variants?.length]);

  useEffect(() => {
    if (!activeVariant) return;
    QRCode.toDataURL(`MYTHRIA:${activeVariant.sku}`, {
      width: 180,
      margin: 1,
      color: { dark: "#141413", light: "#FFFFFF" },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(""));

    if (barcodeSvgRef.current) {
      try {
        JsBarcode(barcodeSvgRef.current, activeVariant.sku, {
          format: "CODE128",
          width: 1.5,
          height: 44,
          displayValue: true,
          fontSize: 11,
          margin: 4,
          background: "#ffffff",
          lineColor: "#141413",
        });
      } catch {
        // ignore invalid characters
      }
    }
  }, [activeVariant]);

  if (!activeVariant) return null;

  const openPrintWindow = (isTestPrint: boolean) => {
    const svgHtml = barcodeSvgRef.current?.outerHTML || "";
    const w = window.open("", "_blank", "width=440,height=580");
    if (!w) return;
    w.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>${isTestPrint ? "TEST PRINT - Label Check" : `Tag - ${activeVariant.sku}`}</title>
          <style>
            body { font-family: Georgia, serif; margin: 0; padding: 20px; display: flex; justify-content: center; }
            .tag { width: 280px; border: ${isTestPrint ? "2px dashed #b45309" : "1.5px solid #141413"}; padding: 16px; text-align: center; }
            .test-banner { font-family: sans-serif; font-size: 10px; font-weight: bold; letter-spacing: 2px; background: #fef3c7; color: #92400e; padding: 4px 6px; margin-bottom: 8px; border: 1px solid #f59e0b; }
            .brand { letter-spacing: 5px; font-size: 11px; color: #8c6223; margin-bottom: 6px; }
            .name { font-size: 15px; font-weight: bold; margin: 4px 0; }
            .meta { font-family: sans-serif; font-size: 11px; color: #555; margin-bottom: 10px; }
            .price { font-size: 16px; font-weight: bold; margin: 8px 0; }
            img.qr { width: 120px; height: 120px; margin: 4px auto; display: block; }
            svg { max-width: 100%; height: auto; }
            @media print { body { padding: 0; } }
          </style>
        </head>
        <body>
          <div class="tag">
            ${isTestPrint ? `<div class="test-banner">TEST PRINT · ALIGNMENT CHECK</div>` : ""}
            <div class="brand">MYTHRIA</div>
            <div class="name">${activeVariant.productName}</div>
            <div class="meta">${activeVariant.colorName} · Size ${activeVariant.size}</div>
            <div class="price">${formatINR(activeVariant.unitPricePaise)}</div>
            ${qrDataUrl ? `<img class="qr" src="${qrDataUrl}" />` : ""}
            ${svgHtml}
            ${
              isTestPrint
                ? `<p style="font-family:sans-serif;font-size:9px;color:#666;margin-top:8px;">Check border edges, QR sharpness, and scanner readability before batch printing.</p>`
                : ""
            }
          </div>
          <script>window.onload = function() { window.print(); }</script>
        </body>
      </html>
    `);
    w.document.close();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-stone-200 pb-3">
          <div className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-amber-800" />
            <h3 className="font-serif text-lg text-stone-900">Garment QR &amp; Barcode Tag</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-stone-400 hover:bg-stone-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {variantList.length > 1 && (
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-stone-500">
              Select Size / Color Variant ({variantList.length})
            </label>
            <select
              value={selectedIdx}
              onChange={(e) => setSelectedIdx(Number(e.target.value))}
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium"
            >
              {variantList.map((v, i) => (
                <option key={v.sku} value={i}>
                  {v.colorName} / Size {v.size} — {v.sku}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="mx-auto max-w-[270px] rounded-xl border-2 border-stone-900 bg-white p-4 text-center space-y-2">
          <p className="text-[10px] font-semibold tracking-[0.35em] text-amber-800">MYTHRIA</p>
          <p className="text-sm font-semibold text-stone-900 leading-snug">
            {activeVariant.productName}
          </p>
          <p className="text-[11px] text-stone-500">
            {activeVariant.colorName} · Size {activeVariant.size}
          </p>
          <p className="font-serif text-base font-bold text-stone-900">
            {formatINR(activeVariant.unitPricePaise)}
          </p>
          {qrDataUrl && (
            <img
              src={qrDataUrl}
              alt={`QR ${activeVariant.sku}`}
              className="mx-auto h-28 w-28"
            />
          )}
          <div className="flex justify-center overflow-hidden">
            <svg ref={barcodeSvgRef} />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 pt-2">
          {qrDataUrl && (
            <a
              href={qrDataUrl}
              download={`${activeVariant.sku}-qr.png`}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-stone-300 px-2.5 py-2 text-[11px] font-semibold text-stone-800 hover:bg-stone-50"
            >
              <Download className="h-3.5 w-3.5" />
              Save QR
            </a>
          )}
          <button
            type="button"
            onClick={() => openPrintWindow(true)}
            className="inline-flex items-center justify-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-2 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
            title="Print an alignment test tag to verify printer fit"
          >
            <FlaskConical className="h-3.5 w-3.5" />
            Test Print
          </button>
          <button
            type="button"
            onClick={() => openPrintWindow(false)}
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-stone-900 px-2.5 py-2 text-[11px] font-semibold text-white hover:bg-stone-800"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Tag
          </button>
        </div>
      </div>
    </div>
  );
}
