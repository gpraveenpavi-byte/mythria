import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { InventoryChannel, InventoryMovementType, OrderStatus, PaymentStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { GUEST_CART_COOKIE_NAME, getCurrentUser } from "@/lib/auth";
import { applyInventoryMutation } from "@/lib/inventory";
import { verifyRazorpayPaymentSignature } from "@/lib/integrations/razorpay";
import { sendOrderConfirmedWhatsApp } from "@/lib/integrations/whatsapp";
import { buildOrderConfirmationEmailHtml, sendTransactionalEmail } from "@/lib/integrations/email";
import { formatINR } from "@/lib/currency";
import { jsonError, verifySameOrigin } from "@/lib/security";

const verifySchema = z.object({
  orderNumber: z.string().min(4),
  razorpayOrderId: z.string().min(4),
  razorpayPaymentId: z.string().min(4),
  razorpaySignature: z.string().min(4),
});

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);

  try {
    const body = await req.json();
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) return jsonError("Invalid payment verification payload.", 400);

    const { orderNumber, razorpayOrderId, razorpayPaymentId, razorpaySignature } = parsed.data;

    const order = await prisma.order.findUnique({
      where: { orderNumber },
      include: { items: true },
    });
    if (!order) return jsonError("Order not found.", 404);

    if (order.paymentStatus === PaymentStatus.PAID) {
      return NextResponse.json({ verified: true, orderNumber: order.orderNumber, alreadyPaid: true });
    }

    if (order.razorpayOrderId !== razorpayOrderId) {
      return jsonError("Razorpay order mismatch.", 400);
    }

    const valid = verifyRazorpayPaymentSignature({
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    });
    if (!valid) {
      await prisma.order.update({
        where: { id: order.id },
        data: { paymentStatus: PaymentStatus.FAILED },
      });
      return jsonError("Payment signature verification failed.", 400);
    }

    const user = await getCurrentUser(req);
    const guestToken =
      req.headers.get("x-guest-cart-token")?.trim() ||
      req.cookies.get(GUEST_CART_COOKIE_NAME)?.value;

    await prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: order.id },
        data: {
          paymentStatus: PaymentStatus.PAID,
          orderStatus: OrderStatus.CONFIRMED,
          razorpayPaymentId,
          razorpaySignature,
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
          actorId: user?.id ?? null,
          actorName: order.customerName,
          unitPricePaise: item.unitSellingPaise,
          reference: order.orderNumber,
          note: `Razorpay payment confirmed (${razorpayPaymentId})`,
        });
      }

      if (order.couponCode) {
        await tx.coupon.updateMany({
          where: { code: order.couponCode },
          data: { usedCount: { increment: 1 } },
        });
      }

      await tx.orderTimelineEvent.create({
        data: {
          orderId: order.id,
          status: OrderStatus.CONFIRMED,
          title: "Payment Confirmed",
          description: `Verified Razorpay payment (${razorpayPaymentId})`,
        },
      });

      const cart = user
        ? await tx.cart.findUnique({ where: { userId: user.id } })
        : guestToken
        ? await tx.cart.findUnique({ where: { guestToken } })
        : null;

      if (cart) {
        await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
        await tx.cart.update({ where: { id: cart.id }, data: { couponCode: null } });
      }
    });

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    await Promise.allSettled([
      order.guestPhone
        ? sendOrderConfirmedWhatsApp(
            order.guestPhone,
            order.customerName,
            order.orderNumber,
            formatINR(order.totalPaise)
          )
        : Promise.resolve(),
      order.guestEmail
        ? sendTransactionalEmail({
            to: order.guestEmail,
            subject: `MYTHRIA Order Confirmed — ${order.orderNumber}`,
            html: buildOrderConfirmationEmailHtml({
              customerName: order.customerName,
              orderNumber: order.orderNumber,
              totalFormatted: formatINR(order.totalPaise),
              orderUrl: `${appUrl}/orders/${order.orderNumber}`,
            }),
          })
        : Promise.resolve(),
    ]);

    return NextResponse.json({ verified: true, orderNumber: order.orderNumber });
  } catch (err) {
    console.error("Verify payment error:", err);
    return jsonError("Unable to verify payment.", 500);
  }
}
