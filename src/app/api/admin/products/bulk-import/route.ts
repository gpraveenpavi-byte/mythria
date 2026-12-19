import { NextRequest, NextResponse } from "next/server";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import { ProductStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { logAdminAudit, requireAdmin } from "@/lib/auth";
import { getClientIp, jsonError, slugify, verifySameOrigin } from "@/lib/security";

interface BulkRow {
  name?: string;
  skuPrefix?: string;
  categorySlug?: string;
  description?: string;
  originalPriceRupees?: string | number;
  sellingPriceRupees?: string | number;
  size?: string;
  colorName?: string;
  colorHex?: string;
  sku?: string;
  stock?: string | number;
  imageUrl?: string;
}

export async function GET(req: NextRequest) {
  const auth = await requireAdmin("products:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const sp = req.nextUrl.searchParams;
  const format = (sp.get("format") || "xlsx").toLowerCase();
  const mode = (sp.get("mode") || "template").toLowerCase();

  const categories = await prisma.category.findMany({
    orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
    select: { name: true, slug: true, parent: { select: { name: true } } },
  });

  let rows: BulkRow[] = [];

  if (mode === "catalog") {
    const products = await prisma.product.findMany({
      include: {
        category: { select: { slug: true } },
        images: { orderBy: { sortOrder: "asc" }, take: 1 },
        variants: { orderBy: { size: "asc" } },
      },
      orderBy: { createdAt: "desc" },
    });

    for (const p of products) {
      if (p.variants.length === 0) {
        rows.push({
          name: p.name,
          skuPrefix: p.skuPrefix,
          categorySlug: p.category.slug,
          description: p.description,
          originalPriceRupees: Math.round(p.originalPricePaise / 100),
          sellingPriceRupees: Math.round(p.sellingPricePaise / 100),
          size: "M",
          colorName: "Classic",
          colorHex: "#141413",
          sku: `${p.skuPrefix}-M`,
          stock: 0,
          imageUrl: p.images[0]?.url || "",
        });
      } else {
        for (const v of p.variants) {
          rows.push({
            name: p.name,
            skuPrefix: p.skuPrefix,
            categorySlug: p.category.slug,
            description: p.description,
            originalPriceRupees: Math.round(p.originalPricePaise / 100),
            sellingPriceRupees: Math.round(p.sellingPricePaise / 100),
            size: v.size,
            colorName: v.colorName,
            colorHex: v.colorHex,
            sku: v.sku,
            stock: v.stock,
            imageUrl: p.images[0]?.url || "",
          });
        }
      }
    }
  } else {
    const sampleCatSlug = categories[0]?.slug || "men-kurtas";
    rows = [
      {
        name: "Example Handloom Linen Shirt",
        skuPrefix: "MYT-EX-101",
        categorySlug: sampleCatSlug,
        description: "Breathable pure handloom linen shirt with contemporary fit.",
        originalPriceRupees: 3499,
        sellingPriceRupees: 2799,
        size: "M",
        colorName: "Warm Ivory",
        colorHex: "#EFE9DC",
        sku: "MYT-EX-101-IVR-M",
        stock: 15,
        imageUrl: "/images/placeholders/prod-kurta-1.svg",
      },
      {
        name: "Example Handloom Linen Shirt",
        skuPrefix: "MYT-EX-101",
        categorySlug: sampleCatSlug,
        description: "Breathable pure handloom linen shirt with contemporary fit.",
        originalPriceRupees: 3499,
        sellingPriceRupees: 2799,
        size: "L",
        colorName: "Warm Ivory",
        colorHex: "#EFE9DC",
        sku: "MYT-EX-101-IVR-L",
        stock: 12,
        imageUrl: "/images/placeholders/prod-kurta-1.svg",
      },
      {
        name: "Example Handloom Linen Shirt",
        skuPrefix: "MYT-EX-101",
        categorySlug: sampleCatSlug,
        description: "Breathable pure handloom linen shirt with contemporary fit.",
        originalPriceRupees: 3499,
        sellingPriceRupees: 2799,
        size: "XXL",
        colorName: "Warm Ivory",
        colorHex: "#EFE9DC",
        sku: "MYT-EX-101-IVR-XXL",
        stock: 8,
        imageUrl: "/images/placeholders/prod-kurta-1.svg",
      },
    ];
  }

  const filePrefix = mode === "catalog" ? "mythria-products-catalog" : "mythria-bulk-import-template";

  if (format === "csv") {
    const csv = Papa.unparse(rows);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filePrefix}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), "Products");
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      categories.map((c) => ({
        categorySlug: c.slug,
        categoryName: c.name,
        parentCategory: c.parent?.name || "Main Category",
      }))
    ),
    "Available Categories"
  );

  const xlsxBuffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  return new NextResponse(new Uint8Array(xlsxBuffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filePrefix}.xlsx"`,
      "Cache-Control": "no-store",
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
    if (!(file instanceof File)) {
      return jsonError("Please upload a CSV or Excel (.xlsx) file.", 400);
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const lowerName = file.name.toLowerCase();
    let rows: BulkRow[] = [];

    if (lowerName.endsWith(".csv")) {
      const text = buffer.toString("utf-8");
      const parsed = Papa.parse<BulkRow>(text, { header: true, skipEmptyLines: true });
      rows = parsed.data;
    } else if (lowerName.endsWith(".xlsx") || lowerName.endsWith(".xls")) {
      const workbook = XLSX.read(buffer, { type: "buffer" });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      rows = XLSX.utils.sheet_to_json<BulkRow>(firstSheet);
    } else {
      return jsonError("Unsupported file format. Upload .csv or .xlsx.", 400);
    }

    if (rows.length === 0) {
      return jsonError("Uploaded file contains no rows.", 400);
    }

    const categories = await prisma.category.findMany();
    const catBySlug = new Map(categories.map((c) => [c.slug, c.id]));
    const defaultCategoryId = categories[0]?.id;
    if (!defaultCategoryId) {
      return jsonError("Please create at least one category before importing.", 400);
    }

    let createdCount = 0;
    let updatedProductsCount = 0;
    let updatedVariantsCount = 0;

    // Group rows by skuPrefix
    const grouped = new Map<string, BulkRow[]>();
    for (const r of rows) {
      const prefix = String(r.skuPrefix || "").trim();
      if (!prefix || !r.name) continue;
      const list = grouped.get(prefix) || [];
      list.push(r);
      grouped.set(prefix, list);
    }

    for (const [skuPrefix, groupRows] of grouped.entries()) {
      const first = groupRows[0];
      const name = String(first.name).trim();
      const catId = catBySlug.get(String(first.categorySlug || "").trim()) || defaultCategoryId;
      const originalPaise = Math.round(Number(first.originalPriceRupees || 1999) * 100);
      const sellingPaise = Math.round(Number(first.sellingPriceRupees || 1499) * 100);
      const slug = `${slugify(name)}-${slugify(skuPrefix)}`;
      const description = String(first.description || `${name} crafted by MYTHRIA.`);
      const imageUrl = String(first.imageUrl || "").trim();

      let product = await prisma.product.findFirst({
        where: { OR: [{ skuPrefix }, { slug }] },
        include: { images: true },
      });

      if (!product) {
        product = await prisma.product.create({
          data: {
            name,
            slug,
            skuPrefix,
            categoryId: catId,
            description,
            originalPricePaise: originalPaise,
            sellingPricePaise: sellingPaise,
            status: ProductStatus.PUBLISHED,
            publishAt: new Date(),
            images: {
              create: [
                {
                  url: imageUrl || "/images/placeholders/prod-kurta-1.svg",
                  altText: name,
                  sortOrder: 0,
                  isPrimary: true,
                },
              ],
            },
          },
          include: { images: true },
        });
        createdCount += 1;
      } else {
        product = await prisma.product.update({
          where: { id: product.id },
          data: {
            name,
            categoryId: catId,
            description,
            originalPricePaise: originalPaise,
            sellingPricePaise: sellingPaise,
          },
          include: { images: true },
        });
        if (imageUrl && product.images[0] && product.images[0].url !== imageUrl) {
          await prisma.productImage.update({
            where: { id: product.images[0].id },
            data: { url: imageUrl, altText: name },
          });
        }
        updatedProductsCount += 1;
      }

      for (const row of groupRows) {
        const size = String(row.size || "M").trim().toUpperCase();
        const colorName = String(row.colorName || "Classic Black").trim();
        const sku = String(row.sku || `${skuPrefix}-${colorName.slice(0, 3).toUpperCase()}-${size}`).trim();
        const stock = Math.max(0, Number(row.stock ?? 10));
        const colorHex = String(row.colorHex || "#141413");

        await prisma.productVariant.upsert({
          where: { sku },
          update: { stock, size, colorName, colorHex },
          create: {
            productId: product.id,
            sku,
            size,
            colorName,
            colorHex,
            stock,
            isActive: true,
          },
        });
        updatedVariantsCount += 1;
      }
    }

    await logAdminAudit({
      actorId: auth.user.id,
      action: "BULK_IMPORT_PRODUCTS",
      entityType: "Product",
      entityId: "bulk",
      metadata: { createdCount, updatedProductsCount, updatedVariantsCount },
      ipAddress: getClientIp(req),
    });

    return NextResponse.json({
      success: true,
      createdProducts: createdCount,
      updatedProducts: updatedProductsCount,
      upsertedVariants: updatedVariantsCount,
    });
  } catch (err) {
    console.error("Bulk import error:", err);
    return jsonError("Failed to parse or import file.", 400);
  }
}
