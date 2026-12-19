import { NextRequest, NextResponse } from "next/server";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import { InventoryChannel, InventoryMovementType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { logAdminAudit, requireAdmin } from "@/lib/auth";
import { applyInventoryMutation } from "@/lib/inventory";
import { getClientIp, jsonError, verifySameOrigin } from "@/lib/security";

interface StockCountRow {
  sku?: string;
  productName?: string;
  category?: string;
  size?: string;
  colorName?: string;
  currentStock?: string | number;
  reservedStock?: string | number;
  availableStock?: string | number;
  newStock?: string | number;
  lowStockThreshold?: string | number;
  note?: string;
}

export async function GET(req: NextRequest) {
  const auth = await requireAdmin("products:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const format = (req.nextUrl.searchParams.get("format") || "xlsx").toLowerCase();

  const variants = await prisma.productVariant.findMany({
    orderBy: [{ product: { name: "asc" } }, { size: "asc" }],
    include: {
      product: {
        select: {
          name: true,
          category: { select: { name: true, parent: { select: { name: true } } } },
        },
      },
    },
  });

  const rows: StockCountRow[] = variants.map((v) => ({
    sku: v.sku,
    productName: v.product.name,
    category: v.product.category.parent
      ? `${v.product.category.parent.name} > ${v.product.category.name}`
      : v.product.category.name,
    size: v.size,
    colorName: v.colorName,
    currentStock: v.stock,
    reservedStock: v.reservedStock,
    availableStock: Math.max(0, v.stock - v.reservedStock),
    newStock: v.stock,
    lowStockThreshold: v.lowStockThreshold,
    note: "",
  }));

  if (format === "csv") {
    const csv = Papa.unparse(rows);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="mythria-stock-audit.csv"',
      },
    });
  }

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, "StockAudit");
  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="mythria-stock-audit.xlsx"',
    },
  });
}

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireAdmin("products:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const reference = String(formData.get("reference") || "Bulk Stock Audit").slice(0, 120);

    if (!file || !(file instanceof File)) {
      return jsonError("Please attach a .csv or .xlsx stock count file.", 400);
    }

    const bytes = await file.arrayBuffer();
    const lowerName = file.name.toLowerCase();
    let rows: StockCountRow[] = [];

    if (lowerName.endsWith(".csv")) {
      const text = new TextDecoder("utf-8").decode(bytes);
      const parsed = Papa.parse<StockCountRow>(text, {
        header: true,
        skipEmptyLines: true,
      });
      rows = parsed.data;
    } else if (lowerName.endsWith(".xlsx") || lowerName.endsWith(".xls")) {
      const workbook = XLSX.read(bytes, { type: "array" });
      const firstSheet = workbook.SheetNames[0];
      if (!firstSheet) return jsonError("Spreadsheet is empty.", 400);
      rows = XLSX.utils.sheet_to_json<StockCountRow>(workbook.Sheets[firstSheet]);
    } else {
      return jsonError("Only .csv and .xlsx files are supported.", 400);
    }

    if (rows.length === 0) return jsonError("No stock rows found in file.", 400);

    let updatedCount = 0;
    let unchangedCount = 0;
    const errors: string[] = [];

    await prisma.$transaction(async (tx) => {
      for (const [idx, row] of rows.entries()) {
        const sku = String(row.sku || "").trim().toUpperCase();
        if (!sku) continue;

        const targetRaw =
          row.newStock !== undefined && row.newStock !== ""
            ? row.newStock
            : (row as { stock?: string | number }).stock;
        const targetStock = Number(targetRaw);

        if (!Number.isFinite(targetStock) || targetStock < 0) {
          errors.push(`Row ${idx + 2} (${sku}): invalid newStock value.`);
          continue;
        }

        const variant = await tx.productVariant.findUnique({ where: { sku } });
        if (!variant) {
          errors.push(`Row ${idx + 2} (${sku}): SKU not found in catalog.`);
          continue;
        }

        const parsedThreshold =
          row.lowStockThreshold !== undefined && row.lowStockThreshold !== ""
            ? Math.max(0, Math.round(Number(row.lowStockThreshold)))
            : undefined;

        if (
          parsedThreshold !== undefined &&
          Number.isFinite(parsedThreshold) &&
          parsedThreshold !== variant.lowStockThreshold
        ) {
          await tx.productVariant.update({
            where: { id: variant.id },
            data: { lowStockThreshold: parsedThreshold },
          });
        }

        const roundedTarget = Math.round(targetStock);
        const delta = roundedTarget - variant.stock;

        if (delta === 0) {
          unchangedCount += 1;
          continue;
        }

        await applyInventoryMutation(tx, {
          variantId: variant.id,
          type: InventoryMovementType.ADJUSTMENT,
          channel: InventoryChannel.WAREHOUSE,
          quantityDelta: delta,
          reservedDelta: 0,
          actorId: auth.user.id,
          actorName: auth.user.name || auth.user.email || "Admin",
          reference,
          note: String(row.note || "Bulk stocktake reconciliation").slice(0, 350),
          enforceAvailableCheck: false,
        });

        updatedCount += 1;
      }
    });

    await logAdminAudit({
      actorId: auth.user.id,
      action: "BULK_INVENTORY_AUDIT",
      entityType: "InventoryMovement",
      entityId: "bulk",
      metadata: { updatedCount, unchangedCount, errorCount: errors.length, reference },
      ipAddress: getClientIp(req),
    });

    return NextResponse.json({
      success: true,
      updatedCount,
      unchangedCount,
      errors,
    });
  } catch (err) {
    console.error("Bulk inventory audit error:", err);
    return jsonError(err instanceof Error ? err.message : "Bulk stock import failed.", 400);
  }
}
