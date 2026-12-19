import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { BillPdfAddress, buildBillPdfBufferAsync } from "@/lib/billPdf";
import { jsonError } from "@/lib/security";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ orderNumber: string }> }
) {
  const { orderNumber } = await context.params;
  const user = await getCurrentUser(req);
  const phoneQuery = req.nextUrl.searchParams.get("phone")?.replace(/\D/g, "").slice(-10);

  const order = await prisma.order.findUnique({
    where: { orderNumber },
    include: {
      items: {
        include: {
          product: { select: { hsnCode: true } },
        },
      },
    },
  });

  if (!order) return jsonError("Order not found", 404);

  const isOwner = user && order.userId === user.id;
  const isAdmin = user && user.role === "ADMIN";
  const matchesGuestPhone =
    phoneQuery && order.guestPhone && order.guestPhone.endsWith(phoneQuery);

  if (!isOwner && !isAdmin && !matchesGuestPhone && order.userId !== null) {
    return jsonError("Please sign in or verify your mobile number to download this bill.", 403);
  }

  const settings = await prisma.siteSetting.findUnique({ where: { id: "default" } });
  const themeConfig = (settings?.themeConfig as Record<string, unknown>) || {};
  const gstEnabled = Boolean(themeConfig.gstEnabled);

  const seller = {
    storeName: settings?.storeName || "MYTHRIA",
    logoUrl: settings?.logoUrl || null,
    sellerGstin: gstEnabled ? settings?.sellerGstin || "" : "",
    sellerAddress:
      settings?.sellerAddress || "14 Cathedral Road, Gopalapuram, Chennai, Tamil Nadu 600086",
    supportPhone: settings?.supportPhone || "+91 98400 00000",
    supportEmail: settings?.supportEmail || "concierge@mythria.in",
    gstEnabled,
  };

  const pdfBuffer = await buildBillPdfBufferAsync(
    {
      orderNumber: order.orderNumber,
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
    "invoice"
  );

  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="INV-${order.orderNumber}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
