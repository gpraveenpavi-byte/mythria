import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { InventoryChannel, InventoryMovementType, OrderChannel, OrderStatus, PaymentMethod, PaymentStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { logAdminAudit, requireAdmin } from "@/lib/auth";
import { applyInventoryMutation } from "@/lib/inventory";
import { computeInclusiveGst } from "@/lib/gst";
import { createShipmentDispatch } from "@/lib/integrations/shipping";
import { getClientIp, jsonError, normalizeIndianPhone, verifySameOrigin } from "@/lib/security";

const directBillSchema = z.object({
  billChannel: z.enum(["OFFLINE_POS", "WHATSAPP_MANUAL", "DIRECT_DISPATCH"]).default("DIRECT_DISPATCH"),
  storeLocationId: z.string().max(64).optional(),
  storeCity: z.string().max(80).optional(),
  customerName: z.string().max(120).optional().default("Walk-in Customer"),
  phone: z.string().max(20).optional().default(""),
  email: z.string().email().optional().or(z.literal("")),
  addressLine1: z.string().max(200).optional().default(""),
  addressLine2: z.string().max(200).optional(),
  city: z.string().max(80).optional().default(""),
  state: z.string().max(80).optional().default(""),
  pincode: z.string().max(12).optional().default(""),
  items: z
    .array(
      z.object({
        variantId: z.string().min(1),
        quantity: z.number().int().min(1).max(50),
      })
    )
    .min(1),
  discountRupees: z.number().min(0).default(0),
  shippingRupees: z.number().min(0).default(0),
  paymentMethod: z.enum(["UPI", "CASH", "CARD", "RAZORPAY", "COD"]).default("UPI"),
  paymentStatus: z.enum(["PAID", "PENDING"]).default("PAID"),
  orderStatus: z
    .enum(["CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED"])
    .default("CONFIRMED"),
  courierName: z.string().optional(),
  trackingNumber: z.string().optional(),
  dispatchWithShiprocket: z.boolean().default(false),
  notes: z.string().max(300).optional(),
});

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireAdmin("orders:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  try {
    const body = await req.json();
    const parsed = directBillSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || "Invalid billing fields.", 400);
    }

    const d = parsed.data;
    const settings = await prisma.siteSetting.findUnique({ where: { id: "default" } });
    const themeConfig = (settings?.themeConfig as Record<string, unknown>) || {};
    const gstEnabled = Boolean(themeConfig.gstEnabled);
    const sellerState = settings?.sellerState || "Tamil Nadu";

    const store = d.storeLocationId
      ? await prisma.storeLocation.findUnique({ where: { id: d.storeLocationId } })
      : null;
    const resolvedStoreCity = store?.city || d.storeCity?.trim() || null;

    const isOfflinePos = d.billChannel === "OFFLINE_POS";
    const isWhatsappManual = d.billChannel === "WHATSAPP_MANUAL";
    if (!isOfflinePos && !isWhatsappManual) {
      if (d.customerName.trim().length < 2) {
        return jsonError("Customer name is required for dispatch bills.", 400);
      }
      if (d.phone.trim().length < 10) {
        return jsonError("Valid customer phone is required for dispatch bills.", 400);
      }
      if (d.addressLine1.trim().length < 3 || !/^[1-9][0-9]{5}$/.test(d.pincode.trim())) {
        return jsonError("Valid delivery address and 6-digit PIN code are required.", 400);
      }
    }
    if (isWhatsappManual && d.customerName.trim().length < 2) {
      return jsonError("Customer name is required for WhatsApp / manual orders.", 400);
    }

    const customerName = d.customerName.trim() || "Walk-in Customer";
    const normalizedPhone = d.phone.trim()
      ? normalizeIndianPhone(d.phone) || d.phone.trim()
      : null;
    const effectiveCity = d.city.trim() || resolvedStoreCity || "Chennai";
    const effectiveState = d.state.trim() || store?.state || sellerState;
    const effectiveAddressLine1 = isOfflinePos
      ? ""
      : d.addressLine1.trim() || (isWhatsappManual ? "WhatsApp Manual Order" : "");
    const effectivePincode = isOfflinePos ? "" : d.pincode.trim() || "";

    const variantIds = Array.from(new Set(d.items.map((i) => i.variantId)));
    const variants = await prisma.productVariant.findMany({
      where: { id: { in: variantIds }, isActive: true },
      include: {
        product: {
          include: { images: { orderBy: { sortOrder: "asc" }, take: 1 } },
        },
      },
    });
    const variantMap = new Map(variants.map((v) => [v.id, v]));

    let subtotalPaise = 0;
    const computedLines: Array<{
      productId: string;
      variantId: string;
      productName: string;
      sku: string;
      size: string;
      colorName: string;
      imageUrl: string | null;
      quantity: number;
      unitOriginalPaise: number;
      unitSellingPaise: number;
      gstRate: number;
      gstRateOverride: number | null;
      lineTotalPaise: number;
    }> = [];

    for (const item of d.items) {
      const variant = variantMap.get(item.variantId);
      if (!variant) {
        return jsonError("One of the selected product variants is unavailable.", 400);
      }
      const available = Math.max(0, variant.stock - variant.reservedStock);
      if (available < item.quantity) {
        return jsonError(
          `Insufficient stock for ${variant.product.name} (${variant.size}, ${variant.colorName}). Available: ${available}.`,
          400
        );
      }
      const unitSellingPaise = variant.priceOverridePaise ?? variant.product.sellingPricePaise;
      const lineTotalPaise = unitSellingPaise * item.quantity;
      subtotalPaise += lineTotalPaise;

      computedLines.push({
        productId: variant.productId,
        variantId: variant.id,
        productName: variant.product.name,
        sku: variant.sku,
        size: variant.size,
        colorName: variant.colorName,
        imageUrl: variant.product.images[0]?.url || null,
        quantity: item.quantity,
        unitOriginalPaise: variant.product.originalPricePaise,
        unitSellingPaise,
        gstRate: variant.product.gstRateOverride ?? (unitSellingPaise <= 100000 ? 5 : 12),
        gstRateOverride: variant.product.gstRateOverride,
        lineTotalPaise,
      });
    }

    const rawDiscountPaise = Math.round(d.discountRupees * 100);
    const discountPaise = Math.min(subtotalPaise, Math.max(0, rawDiscountPaise));
    const shippingPaise = Math.round(d.shippingRupees * 100);

    let gstTotalPaise = 0;
    let cgstPaise = 0;
    let sgstPaise = 0;
    let igstPaise = 0;

    const finalLines = computedLines.map((line) => {
      const share = subtotalPaise > 0 ? line.lineTotalPaise / subtotalPaise : 0;
      const netLinePaise = Math.max(0, line.lineTotalPaise - Math.round(discountPaise * share));
      const gst = gstEnabled
        ? computeInclusiveGst(
            netLinePaise,
            line.unitSellingPaise,
            sellerState,
            effectiveState,
            line.gstRateOverride
          )
        : {
            gstRate: 0,
            gstPaise: 0,
            cgstPaise: 0,
            sgstPaise: 0,
            igstPaise: 0,
            taxableValuePaise: netLinePaise,
          };
      gstTotalPaise += gst.gstPaise;
      cgstPaise += gst.cgstPaise;
      sgstPaise += gst.sgstPaise;
      igstPaise += gst.igstPaise;

      return {
        productId: line.productId,
        variantId: line.variantId,
        productName: line.productName,
        sku: line.sku,
        size: line.size,
        colorName: line.colorName,
        imageUrl: line.imageUrl,
        quantity: line.quantity,
        unitOriginalPaise: line.unitOriginalPaise,
        unitSellingPaise: line.unitSellingPaise,
        gstRate: gst.gstRate,
        gstPaise: gst.gstPaise,
        lineTotalPaise: line.lineTotalPaise,
      };
    });

    const totalPaise = Math.max(0, subtotalPaise - discountPaise + shippingPaise);
    const year = new Date().getFullYear();
    const orderNumber = `MYT-${year}-${crypto.randomInt(100000, 999999)}`;
    const addressJson = isOfflinePos
      ? {
          isWalkIn: true,
          fullName: customerName,
          phone: normalizedPhone || "",
          email: d.email || "",
          line1: "",
          line2: "",
          city: resolvedStoreCity || effectiveCity,
          state: effectiveState,
          pincode: "",
          country: "India",
        }
      : {
          isWalkIn: false,
          fullName: customerName,
          phone: normalizedPhone || "",
          email: d.email || "",
          line1: effectiveAddressLine1,
          line2: d.addressLine2?.trim() || "",
          city: effectiveCity,
          state: effectiveState,
          pincode: effectivePincode,
          country: "India",
        };

    let courierName = d.courierName?.trim() || null;
    let trackingNumber = d.trackingNumber?.trim() || null;
    let trackingUrl: string | null = null;
    let shiprocketOrderId: string | null = null;
    let estimatedDeliveryAt = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
    let finalOrderStatus = (isOfflinePos ? "DELIVERED" : d.orderStatus) as OrderStatus;

    if (d.dispatchWithShiprocket && !isOfflinePos) {
      const shipment = await createShipmentDispatch({
        orderNumber,
        customerName,
        phone: normalizedPhone || settings?.supportPhone || "9840000000",
        email: d.email || settings?.supportEmail || "orders@mythria.in",
        shippingAddress: {
          line1: addressJson.line1,
          line2: addressJson.line2,
          city: addressJson.city,
          state: addressJson.state,
          pincode: addressJson.pincode,
        },
        items: finalLines.map((l) => ({
          name: l.productName,
          sku: l.sku,
          units: l.quantity,
          sellingPriceRupees: Math.round(l.unitSellingPaise / 100),
        })),
        subtotalRupees: Math.round(subtotalPaise / 100),
        paymentMethod: d.paymentMethod === "COD" ? "COD" : "RAZORPAY",
      });
      courierName = shipment.courierName;
      trackingNumber = shipment.trackingNumber;
      trackingUrl = shipment.trackingUrl;
      shiprocketOrderId = shipment.shiprocketOrderId ?? null;
      estimatedDeliveryAt = shipment.estimatedDeliveryAt;
      finalOrderStatus = OrderStatus.SHIPPED;
    }

    const order = await prisma.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          orderNumber,
          idempotencyKey: `bill_${crypto.randomBytes(10).toString("hex")}`,
          customerName,
          guestPhone: normalizedPhone,
          guestEmail: d.email || null,
          shippingAddress: addressJson,
          billingAddress: addressJson,
          subtotalPaise,
          discountPaise,
          shippingPaise,
          gstTotalPaise,
          cgstPaise,
          sgstPaise,
          igstPaise,
          totalPaise,
          paymentMethod: d.paymentMethod as PaymentMethod,
          paymentStatus: d.paymentStatus as PaymentStatus,
          orderStatus: finalOrderStatus,
          courierName,
          trackingNumber,
          trackingUrl,
          shiprocketOrderId,
          estimatedDeliveryAt,
          deliveredAt: finalOrderStatus === OrderStatus.DELIVERED ? new Date() : null,
          orderChannel: isOfflinePos
            ? OrderChannel.WALK_IN
            : isWhatsappManual
            ? OrderChannel.WHATSAPP_MANUAL
            : OrderChannel.WHATSAPP_MANUAL,
          storeLocationId: store?.id || null,
          storeCity: resolvedStoreCity,
          notes:
            d.notes?.trim() ||
            (isOfflinePos
              ? `Offline Store POS Bill (${resolvedStoreCity || effectiveCity})`
              : isWhatsappManual
              ? `WhatsApp / Manual Dispatch (${customerName})`
              : "Direct Admin Bill"),
          items: { create: finalLines },
          timelineEvents: {
            create: [
              {
                status: finalOrderStatus,
                title: isOfflinePos
                  ? `Offline Store POS Bill (INV-${orderNumber})`
                  : isWhatsappManual
                  ? `WhatsApp / Manual Order (INV-${orderNumber})`
                  : `Direct Bill Created (INV-${orderNumber})`,
                description:
                  trackingNumber
                    ? `Dispatched via ${courierName} · AWB: ${trackingNumber}`
                    : `${isOfflinePos ? `${store?.name || effectiveCity} Counter` : isWhatsappManual ? "WhatsApp / Manual Order" : "Admin Billing Desk"} (${d.paymentMethod} - ${d.paymentStatus}).`,
                actorId: auth.user.id,
              },
            ],
          },
        },
        include: {
          items: { include: { product: { select: { hsnCode: true } } } },
          timelineEvents: true,
          returnRequests: true,
        },
      });

      for (const line of finalLines) {
        await applyInventoryMutation(tx, {
          variantId: line.variantId,
          type: InventoryMovementType.OFFLINE_SALE,
          channel: InventoryChannel.OFFLINE,
          quantityDelta: -line.quantity,
          reservedDelta: 0,
          orderId: created.id,
          storeLocationId: store?.id || null,
          storeCity: resolvedStoreCity || effectiveCity,
          actorId: auth.user.id,
          actorName: auth.user.name || auth.user.email || "Admin",
          unitPricePaise: line.unitSellingPaise,
          reference: `INV-${orderNumber}`,
          note:
            d.notes?.trim() ||
            `${isOfflinePos ? "Store POS" : isWhatsappManual ? "WhatsApp Manual Dispatch" : "Direct Bill"} (${resolvedStoreCity || effectiveCity}) — ${customerName}`,
        });
      }

      return created;
    });

    await logAdminAudit({
      actorId: auth.user.id,
      action: "CREATE_DIRECT_BILL",
      entityType: "Order",
      entityId: order.id,
      metadata: {
        orderNumber: order.orderNumber,
        invoiceNumber: `INV-${order.orderNumber}`,
        totalPaise: order.totalPaise,
      },
      ipAddress: getClientIp(req),
    });

    return NextResponse.json(
      { order, invoiceNumber: `INV-${order.orderNumber}` },
      { status: 201 }
    );
  } catch (err) {
    console.error("Direct billing error:", err);
    return jsonError(err instanceof Error ? err.message : "Could not generate bill.", 400);
  }
}
