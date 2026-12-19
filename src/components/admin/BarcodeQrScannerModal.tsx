"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  CheckCircle2,
  ImageUp,
  Keyboard,
  Minus,
  Plus,
  QrCode,
  RefreshCw,
  ScanBarcode,
  X,
} from "lucide-react";
import { formatINR } from "@/lib/currency";

export interface ScannedVariantMatch {
  id: string;
  sku: string;
  size: string;
  colorName: string;
  colorHex: string;
  stock: number;
  reservedStock: number;
  availableStock: number;
  lowStockThreshold: number;
  unitPricePaise: number;
  product: {
    id: string;
    name: string;
    slug: string;
    skuPrefix: string;
    categoryName: string;
    thumbnailUrl: string | null;
  };
}

interface BarcodeQrScannerModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  mode?: "inventory" | "select";
  onSelectVariant?: (variant: ScannedVariantMatch) => void;
  onStockUpdated?: () => void;
}

export function BarcodeQrScannerModal({
  open,
  onClose,
  title = "QR & Barcode Stock Scanner",
  mode = "inventory",
  onSelectVariant,
  onStockUpdated,
}: BarcodeQrScannerModalProps) {
  const scannerRegionId = useId().replace(/:/g, "");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scannerRef = useRef<any>(null);
  const manualInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraRunning, setCameraRunning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState("");
  const [lookingUp, setLookingUp] = useState(false);
  const [lastScannedCode, setLastScannedCode] = useState<string | null>(null);
  const [matchedVariant, setMatchedVariant] = useState<ScannedVariantMatch | null>(null);
  const [candidateVariants, setCandidateVariants] = useState<ScannedVariantMatch[]>([]);
  const [lookupError, setLookupError] = useState<string | null>(null);

  // Stock action controls inside scanner
  const [qty, setQty] = useState(1);
  const [exactCount, setExactCount] = useState(0);
  const [note, setNote] = useState("");
  const [savingStock, setSavingStock] = useState(false);
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  const stopCamera = useCallback(async () => {
    const inst = scannerRef.current;
    if (!inst) return;
    try {
      if (inst.isScanning) {
        await inst.stop();
      }
      await inst.clear();
    } catch {
      // ignore cleanup errors
    } finally {
      scannerRef.current = null;
      setCameraRunning(false);
    }
  }, []);

  const lookupCode = useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim();
      if (!code) return;
      setLookingUp(true);
      setLookupError(null);
      setActionBanner(null);
      setLastScannedCode(code);

      try {
        const res = await fetch(
          `/api/admin/inventory/lookup?code=${encodeURIComponent(code)}`
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Lookup failed");

        if (data.matchType === "NONE" || !data.variant) {
          setMatchedVariant(null);
          setCandidateVariants([]);
          setLookupError(`No product or SKU found for "${code}".`);
          return;
        }

        if (data.matchType === "VARIANT") {
          setMatchedVariant(data.variant);
          setCandidateVariants([]);
          setQty(1);
          setExactCount(data.variant.stock);
        } else {
          const list = (data.variants || []) as ScannedVariantMatch[];
          setCandidateVariants(list);
          setMatchedVariant(list[0] || null);
          if (list[0]) {
            setQty(1);
            setExactCount(list[0].stock);
          }
        }
      } catch (err) {
        setLookupError(err instanceof Error ? err.message : "Could not look up code.");
      } finally {
        setLookingUp(false);
      }
    },
    []
  );

  const startCamera = useCallback(async () => {
    if (scannerRef.current) return;
    setCameraError(null);
    try {
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
      const html5QrCode = new Html5Qrcode(scannerRegionId, {
        formatsToSupport: [
          Html5QrcodeSupportedFormats.QR_CODE,
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.CODE_39,
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
          Html5QrcodeSupportedFormats.ITF,
        ],
        verbose: false,
      });
      scannerRef.current = html5QrCode;

      await html5QrCode.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 250, height: 180 } },
        (decodedText) => {
          lookupCode(decodedText);
          stopCamera();
        },
        () => {
          // ignore per-frame decode misses
        }
      );
      setCameraRunning(true);
    } catch (err) {
      scannerRef.current = null;
      setCameraRunning(false);
      setCameraError(
        err instanceof Error
          ? err.message
          : "Camera unavailable or permission denied. Use USB barcode gun, manual SKU, or image upload."
      );
    }
  }, [lookupCode, scannerRegionId, stopCamera]);

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }
    setTimeout(() => manualInputRef.current?.focus(), 120);
    return () => {
      stopCamera();
    };
  }, [open, stopCamera]);

  const handleScanImageFile = async (file?: File | null) => {
    if (!file) return;
    setCameraError(null);
    try {
      await stopCamera();
      const { Html5Qrcode } = await import("html5-qrcode");
      const tempScanner = new Html5Qrcode(scannerRegionId, { verbose: false });
      const decoded = await tempScanner.scanFile(file, true);
      await tempScanner.clear();
      await lookupCode(decoded);
    } catch {
      setCameraError("Could not detect a valid QR code or barcode in that image.");
    }
  };

  const applyStockUpdate = async (
    actionType: "OFFLINE_SALE" | "RESTOCK" | "ADJUSTMENT" | "DAMAGE_LOSS"
  ) => {
    if (!matchedVariant) return;
    setSavingStock(true);
    setLookupError(null);
    setActionBanner(null);

    try {
      const itemPayload =
        actionType === "ADJUSTMENT"
          ? { variantId: matchedVariant.id, targetStock: exactCount }
          : { variantId: matchedVariant.id, quantity: qty };

      const res = await fetch("/api/admin/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: actionType,
          channel: actionType === "OFFLINE_SALE" ? "OFFLINE" : "WAREHOUSE",
          reference: `SCAN-${new Date().toISOString().slice(0, 10)}`,
          note: note.trim() || `Scanned ${matchedVariant.sku}`,
          items: [itemPayload],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Stock update failed");

      const move = data.movements?.[0];
      const nextStock = move?.stockAfter ?? matchedVariant.stock;
      const nextAvailable = Math.max(0, nextStock - matchedVariant.reservedStock);
      setMatchedVariant((prev) =>
        prev ? { ...prev, stock: nextStock, availableStock: nextAvailable } : prev
      );
      setExactCount(nextStock);
      setActionBanner(
        `Updated ${matchedVariant.sku}: ${move?.stockBefore ?? "?"} → ${nextStock} physical units.`
      );
      onStockUpdated?.();
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : "Could not update stock.");
    } finally {
      setSavingStock(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-200 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-stone-900 text-amber-300">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-serif text-xl text-stone-900">{title}</h2>
              <p className="text-xs text-stone-500">
                Scan QR tag, Code-128 / EAN barcode via camera or handheld USB/Bluetooth scanner.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* Handheld Scanner / Manual SKU Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              lookupCode(manualCode);
            }}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <div className="relative flex-1">
              <Keyboard className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                ref={manualInputRef}
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Scan with USB/Bluetooth barcode gun or type SKU (e.g. MYT-MK-001-SLT-L)..."
                className="w-full rounded-xl border border-stone-300 py-2.5 pl-9 pr-3 font-mono text-xs focus:border-stone-900 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={lookingUp || !manualCode.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
            >
              <ScanBarcode className="h-4 w-4" />
              {lookingUp ? "Finding..." : "Identify SKU"}
            </button>
          </form>

          {/* Camera & Photo Controls */}
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {!cameraRunning ? (
                  <button
                    type="button"
                    onClick={startCamera}
                    className="inline-flex items-center gap-2 rounded-lg bg-amber-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-900"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Start Live Camera Scan
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700"
                  >
                    <CameraOff className="h-3.5 w-3.5" />
                    Stop Camera
                  </button>
                )}

                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-100">
                  <ImageUp className="h-3.5 w-3.5" />
                  Scan Tag Photo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleScanImageFile(e.target.files?.[0])}
                  />
                </label>
              </div>

              {lastScannedCode && (
                <span className="font-mono text-[11px] text-stone-500">
                  Last scan: <strong className="text-stone-800">{lastScannedCode}</strong>
                </span>
              )}
            </div>

            <div
              id={scannerRegionId}
              className={`mt-3 overflow-hidden rounded-lg bg-stone-900 ${
                cameraRunning ? "min-h-[240px]" : "min-h-[0px]"
              }`}
            />

            {cameraError && (
              <p className="mt-2 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900 border border-amber-200">
                {cameraError}
              </p>
            )}
          </div>

          {/* Lookup Error */}
          {lookupError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
              {lookupError}
            </div>
          )}

          {/* Action Success Banner */}
          {actionBanner && (
            <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                {actionBanner}
              </div>
              <button
                type="button"
                onClick={() => {
                  setActionBanner(null);
                  setManualCode("");
                  startCamera();
                }}
                className="inline-flex items-center gap-1 font-semibold underline"
              >
                <RefreshCw className="h-3 w-3" />
                Scan Next
              </button>
            </div>
          )}

          {/* Multi-variant selector if user scanned a Product QR/prefix */}
          {candidateVariants.length > 1 && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-stone-700">
                Product matched ({candidateVariants.length} sizes/colors) — pick variant:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {candidateVariants.map((cv) => (
                  <button
                    key={cv.id}
                    type="button"
                    onClick={() => {
                      setMatchedVariant(cv);
                      setExactCount(cv.stock);
                      setQty(1);
                    }}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                      matchedVariant?.id === cv.id
                        ? "border-stone-900 bg-stone-900 text-white"
                        : "border-stone-300 bg-white text-stone-700 hover:bg-stone-100"
                    }`}
                  >
                    {cv.colorName} / {cv.size} (Avail: {cv.availableStock})
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Identified Product + Stock Controls */}
          {matchedVariant && (
            <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm space-y-4">
              <div className="flex items-start gap-3.5">
                {matchedVariant.product.thumbnailUrl ? (
                  <img
                    src={matchedVariant.product.thumbnailUrl}
                    alt={matchedVariant.product.name}
                    className="h-16 w-12 rounded-lg object-cover border border-stone-200"
                  />
                ) : (
                  <div className="flex h-16 w-12 items-center justify-center rounded-lg border border-stone-200 bg-stone-100 text-[10px] text-stone-400">
                    SKU
                  </div>
                )}
                <div className="flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-stone-900">
                        {matchedVariant.product.name}
                      </p>
                      <p className="font-mono text-xs text-stone-500">
                        {matchedVariant.sku} · {matchedVariant.product.categoryName}
                      </p>
                    </div>
                    <span className="font-serif text-base font-semibold text-stone-900">
                      {formatINR(matchedVariant.unitPricePaise)}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-stone-100 px-2 py-0.5 font-medium text-stone-800">
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-stone-300"
                        style={{ backgroundColor: matchedVariant.colorHex }}
                      />
                      {matchedVariant.colorName} · Size {matchedVariant.size}
                    </span>
                    <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-mono font-semibold text-emerald-800 border border-emerald-200">
                      Available: {matchedVariant.availableStock}
                    </span>
                    <span className="rounded-md bg-stone-100 px-2 py-0.5 font-mono text-stone-600">
                      Physical: {matchedVariant.stock} (Reserved: {matchedVariant.reservedStock})
                    </span>
                  </div>
                </div>
              </div>

              {mode === "select" && onSelectVariant ? (
                <div className="flex justify-end border-t border-stone-100 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectVariant(matchedVariant);
                      setManualCode("");
                    }}
                    className="rounded-xl bg-stone-900 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-stone-800"
                  >
                    Add Scanned SKU
                  </button>
                </div>
              ) : (
                <div className="space-y-3 border-t border-stone-100 pt-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-stone-700">Qty:</span>
                      <button
                        type="button"
                        onClick={() => setQty((q) => Math.max(1, q - 1))}
                        className="rounded-lg border border-stone-300 p-1.5 hover:bg-stone-100"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={999}
                        value={qty}
                        onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
                        className="w-16 rounded-lg border border-stone-300 py-1 text-center font-mono text-xs font-semibold"
                      />
                      <button
                        type="button"
                        onClick={() => setQty((q) => q + 1)}
                        className="rounded-lg border border-stone-300 p-1.5 hover:bg-stone-100"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <input
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Optional note (e.g. Store Rack A, Walk-in)"
                      className="flex-1 min-w-[180px] rounded-lg border border-stone-300 px-3 py-1.5 text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <button
                      type="button"
                      disabled={savingStock || matchedVariant.availableStock < qty}
                      onClick={() => applyStockUpdate("OFFLINE_SALE")}
                      className="rounded-xl bg-amber-700 px-3 py-2.5 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-40"
                    >
                      - {qty} Offline Sale
                    </button>
                    <button
                      type="button"
                      disabled={savingStock}
                      onClick={() => applyStockUpdate("RESTOCK")}
                      className="rounded-xl bg-emerald-700 px-3 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-40"
                    >
                      + {qty} Add Restock
                    </button>
                    <button
                      type="button"
                      disabled={savingStock || matchedVariant.stock < qty}
                      onClick={() => applyStockUpdate("DAMAGE_LOSS")}
                      className="rounded-xl border border-red-300 bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-800 hover:bg-red-100 disabled:opacity-40"
                    >
                      - {qty} Damage / Loss
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-stone-50 px-3 py-2 border border-stone-200">
                    <span className="text-[11px] font-medium text-stone-600">
                      Physical Audit Count Override:
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        max={99999}
                        value={exactCount}
                        onChange={(e) => setExactCount(Math.max(0, Number(e.target.value) || 0))}
                        className="w-20 rounded-md border border-stone-300 bg-white px-2 py-1 text-center font-mono text-xs"
                      />
                      <button
                        type="button"
                        disabled={savingStock}
                        onClick={() => applyStockUpdate("ADJUSTMENT")}
                        className="rounded-lg bg-stone-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-stone-800 disabled:opacity-40"
                      >
                        Set Exact Stock
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
