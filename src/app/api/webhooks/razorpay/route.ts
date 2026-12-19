import { NextRequest, NextResponse } from "next/server";
import { InventoryChannel, InventoryMovementType, OrderStatus, PaymentStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { applyInventoryMutation } from "@/lib/inventory";
import { verifyRazorpayWebhookSignature } from "@/lib/integrations/razorpay";

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-razorpay-signature");

  if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  try {
    const event = JSON.parse(rawBody) as {
      event: string;
      payload?: {
        payment?: {
          entity?: {
            id?: string;
            order_id?: string;
          };
        };
      };
    };

    if (event.event === "payment.captured") {
      const rzpOrderId = event.payload?.payment?.entity?.order_id;
      const rzpPaymentId = event.payload?.payment?.entity?.id;
      if (rzpOrderId && rzpPaymentId) {
        const order = await prisma.order.findUnique({
          where: { razorpayOrderId: rzpOrderId },
          include: { items: true },
        });
        if (order && order.paymentStatus !== PaymentStatus.PAID) {
          await prisma.$transaction(async (tx) => {
            await tx.order.update({
              where: { id: order.id },
              data: {
                paymentStatus: PaymentStatus.PAID,
                orderStatus: OrderStatus.CONFIRMED,
                razorpayPaymentId: rzpPaymentId,
              },
            });
            for (const item of order.items) {
              await applyInventoryMutation(tx, {
                variantId: item.variantId,
                type: InventoryMovementType.ONLINE_ORDER,
                channel: InventoryChannel.ONLINE,
                quantityDelta: -item.quantity,
                reservedDelta: -item.quantity,
                orderId: order.id,
                actorName: order.customerName,
                unitPricePaise: item.unitSellingPaise,
                reference: order.orderNumber,
                note: `Razorpay payment captured via webhook (${rzpPaymentId})`,
              });
            }
            await tx.orderTimelineEvent.create({
              data: {
                orderId: order.id,
                status: OrderStatus.CONFIRMED,
                title: "Payment Captured (Webhook)",
                description: `Razorpay payment ${rzpPaymentId} captured`,
              },
            });
          });
        }
      }
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("Razorpay webhook error:", err);
    return NextResponse.json({ error: "Webhook processing error" }, { status: 500 });
  }
}
