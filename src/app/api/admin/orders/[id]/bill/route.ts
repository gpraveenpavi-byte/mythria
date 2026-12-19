import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { BillDocMode, BillPdfAddress, buildBillPdfBufferAsync } from "@/lib/billPdf";
import { jsonError } from "@/lib/security";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin("orders:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const { id } = await context.params;
  const format = (req.nextUrl.searchParams.get("format") || "pdf").toLowerCase();
  const docParam = (req.nextUrl.searchParams.get("doc") || "combined").toLowerCase();
  const docMode: BillDocMode =
    docParam === "invoice" || docParam === "shipping" ? docParam : "combined";

  const [order, settings] = await Promise.all([
    prisma.order.findUnique({
      where: { id },
      include: {
        items: {
          include: {
            product: { select: { hsnCode: true } },
          },
        },
      },
    }),
    prisma.siteSetting.findUnique({ where: { id: "default" } }),
  ]);

  if (!order) {
    return jsonError("Order / bill not found.", 404);
  }

  const themeConfig = (settings?.themeConfig as Record<string, unknown>) || {};
  const gstEnabled = Boolean(themeConfig.gstEnabled);

  const seller = {
    storeName: settings?.storeName || "MYTHRIA",
    logoUrl: settings?.logoUrl || null,
    sellerGstin: gstEnabled ? settings?.sellerGstin || "" : "",
    sellerAddress: settings?.sellerAddress || "14 Cathedral Road, Gopalapuram, Chennai, Tamil Nadu 600086",
    supportPhone: settings?.supportPhone || "+91 98400 00000",
    supportEmail: settings?.supportEmail || "concierge@mythria.in",
    gstEnabled,
  };

  if (format === "json") {
    return NextResponse.json({
      invoiceNumber: `INV-${order.orderNumber}`,
      order,
      seller,
    });
  }

  const pdfBuffer = await buildBillPdfBufferAsync(
    {
      orderNumber: order.orderNumber,
      orderChannel: order.orderChannel,
      storeCity: order.storeCity,
      customerName: order.customerName,
      guestPhone: order.guestPhone,
      guestEmail: order.guestEmail,
      shippingAddress: order.shippingAddress as unknown as BillPdfAddress,
      billingAddress: order.billingAddress as unknown as BillPdfAddress,
      subtotalPaise: order.subtotalPaise,
      discountPaise: order.discountPaise,
      couponCode: order.couponCode,
      shippingPaise: order.shippingPaise,
      gstTotalPaise: order.gstTotalPaise,
      cgstPaise: order.cgstPaise,
      sgstPaise: order.sgstPaise,
      igstPaise: order.igstPaise,
      totalPaise: order.totalPaise,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      orderStatus: order.orderStatus,
      courierName: order.courierName,
      trackingNumber: order.trackingNumber,
      notes: order.notes,
      createdAt: order.createdAt,
      items: order.items.map((it) => ({
        productName: it.productName,
        sku: it.sku,
        hsnCode: it.product?.hsnCode || "6205",
        size: it.size,
        colorName: it.colorName,
        quantity: it.quantity,
        unitSellingPaise: it.unitSellingPaise,
        gstRate: it.gstRate,
        gstPaise: it.gstPaise,
        lineTotalPaise: it.lineTotalPaise,
      })),
    },
    seller,
    docMode
  );

  const prefix = docMode === "shipping" ? "SHIP-LABEL" : docMode === "invoice" ? "INV" : "BILL-SHIP";
  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${prefix}-${order.orderNumber}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
