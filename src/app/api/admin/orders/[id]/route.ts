import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { InventoryMovementType, OrderStatus, PaymentStatus, ReturnStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { logAdminAudit, requireAdmin } from "@/lib/auth";
import { restoreOrderInventory } from "@/lib/inventory";
import { createShipmentDispatch } from "@/lib/integrations/shipping";
import { sendOrderShippedWhatsApp } from "@/lib/integrations/whatsapp";
import { getClientIp, jsonError, verifySameOrigin } from "@/lib/security";

const updateOrderSchema = z.object({
  orderStatus: z.nativeEnum(OrderStatus).optional(),
  paymentStatus: z.nativeEnum(PaymentStatus).optional(),
  courierName: z.string().optional(),
  trackingNumber: z.string().optional(),
  trackingUrl: z.string().optional(),
  dispatchWithShiprocket: z.boolean().optional(),
  returnRequestId: z.string().optional(),
  returnDecision: z.nativeEnum(ReturnStatus).optional(),
  note: z.string().max(400).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireAdmin("orders:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const { id } = await context.params;
  const order = await prisma.order.findUnique({
    where: { id },
    include: { items: true },
  });
  if (!order) return jsonError("Order not found", 404);

  try {
    const body = await req.json();
    const parsed = updateOrderSchema.safeParse(body);
    if (!parsed.success) return jsonError("Invalid order update payload.", 400);
    const d = parsed.data;

    let courierName = d.courierName ?? order.courierName;
    let trackingNumber = d.trackingNumber ?? order.trackingNumber;
    let trackingUrl = d.trackingUrl ?? order.trackingUrl;
    let shiprocketOrderId = order.shiprocketOrderId;
    let estimatedDeliveryAt = order.estimatedDeliveryAt;
    let nextStatus = d.orderStatus ?? order.orderStatus;

    if (d.dispatchWithShiprocket) {
      const addr = order.shippingAddress as {
        line1: string;
        line2?: string;
        city: string;
        state: string;
        pincode: string;
      };
      const shipment = await createShipmentDispatch({
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        phone: order.guestPhone || "9840000000",
        email: order.guestEmail || "orders@mythria.in",
        shippingAddress: addr,
        items: order.items.map((i) => ({
          name: i.productName,
          sku: i.sku,
          units: i.quantity,
          sellingPriceRupees: Math.round(i.unitSellingPaise / 100),
        })),
        subtotalRupees: Math.round(order.subtotalPaise / 100),
        paymentMethod: order.paymentMethod === "COD" ? "COD" : "RAZORPAY",
      });

      courierName = shipment.courierName;
      trackingNumber = shipment.trackingNumber;
      trackingUrl = shipment.trackingUrl;
      shiprocketOrderId = shipment.shiprocketOrderId ?? shiprocketOrderId;
      estimatedDeliveryAt = shipment.estimatedDeliveryAt;
      nextStatus = OrderStatus.SHIPPED;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const nextOrder = await tx.order.update({
        where: { id },
        data: {
          orderStatus: nextStatus,
          ...(d.paymentStatus ? { paymentStatus: d.paymentStatus } : {}),
          courierName,
          trackingNumber,
          trackingUrl,
          shiprocketOrderId,
          estimatedDeliveryAt,
          ...(nextStatus === OrderStatus.DELIVERED ? { deliveredAt: new Date() } : {}),
        },
        include: {
          items: { include: { product: { select: { hsnCode: true } } } },
          timelineEvents: true,
          returnRequests: true,
        },
      });

      // Restore stock cleanly if admin transitions order into CANCELLED or RETURNED from a non-restored state
      const alreadyRestored =
        order.orderStatus === OrderStatus.CANCELLED ||
        order.orderStatus === OrderStatus.RETURNED;
      if (
        !alreadyRestored &&
        (nextStatus === OrderStatus.CANCELLED || nextStatus === OrderStatus.RETURNED)
      ) {
        await restoreOrderInventory(tx, order, {
          type: InventoryMovementType.RETURN_RESTOCK,
          actorId: auth.user.id,
          actorName: auth.user.name || auth.user.email || "Admin",
          reference: order.orderNumber,
          note: d.note || `Admin marked order ${nextStatus}`,
        });
      }

      if (d.orderStatus || d.dispatchWithShiprocket) {
        await tx.orderTimelineEvent.create({
          data: {
            orderId: id,
            status: nextStatus,
            title: `Order marked ${nextStatus.replace(/_/g, " ")}`,
            description:
              d.note ||
              (trackingNumber ? `Courier: ${courierName} · AWB: ${trackingNumber}` : undefined),
            actorId: auth.user.id,
          },
        });
      }

      if (d.returnRequestId && d.returnDecision) {
        await tx.returnRequest.update({
          where: { id: d.returnRequestId },
          data: { status: d.returnDecision, adminNotes: d.note },
        });
        if (d.returnDecision === ReturnStatus.COMPLETED) {
          await tx.order.update({
            where: { id },
            data: { orderStatus: OrderStatus.RETURNED, paymentStatus: PaymentStatus.REFUNDED },
          });
          if (!alreadyRestored && nextStatus !== OrderStatus.RETURNED) {
            await restoreOrderInventory(tx, order, {
              type: InventoryMovementType.RETURN_RESTOCK,
              actorId: auth.user.id,
              actorName: auth.user.name || auth.user.email || "Admin",
              reference: order.orderNumber,
              note: d.note || "Return completed & restocked",
            });
          }
        }
      }

      return tx.order.findUniqueOrThrow({
        where: { id },
        include: {
          items: { include: { product: { select: { hsnCode: true } } } },
          timelineEvents: { orderBy: { createdAt: "desc" } },
          returnRequests: true,
        },
      });
    });

    if (nextStatus === OrderStatus.SHIPPED && order.guestPhone && trackingNumber) {
      await sendOrderShippedWhatsApp(
        order.guestPhone,
        order.orderNumber,
        courierName || "Courier",
        trackingNumber
      ).catch(() => null);
    }

    await logAdminAudit({
      actorId: auth.user.id,
      action: "UPDATE_ORDER",
      entityType: "Order",
      entityId: id,
      metadata: { orderStatus: nextStatus, trackingNumber },
      ipAddress: getClientIp(req),
    });

    return NextResponse.json({ order: updated });
  } catch (err) {
    console.error("Update order error:", err);
    return jsonError("Failed to update order.", 400);
  }
}
