import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { InventoryChannel, InventoryMovementType, OrderStatus, PaymentMethod, PaymentStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { GUEST_CART_COOKIE_NAME, getCurrentUser } from "@/lib/auth";
import { applyInventoryMutation } from "@/lib/inventory";
import { priceLineItems } from "@/lib/pricing";
import { createRazorpayOrder } from "@/lib/integrations/razorpay";
import { sendOrderConfirmedWhatsApp } from "@/lib/integrations/whatsapp";
import { buildOrderConfirmationEmailHtml, sendTransactionalEmail } from "@/lib/integrations/email";
import { formatINR } from "@/lib/currency";
import { jsonError, normalizeIndianPhone, verifySameOrigin } from "@/lib/security";

const addressPayloadSchema = z.object({
  fullName: z.string().min(2).max(80),
  phone: z.string().min(10).max(20),
  email: z.string().email(),
  line1: z.string().min(4).max(180),
  line2: z.string().max(180).optional().default(""),
  city: z.string().min(2).max(60),
  state: z.string().min(2).max(60),
  pincode: z.string().regex(/^[1-9][0-9]{5}$/),
});

const createOrderSchema = z.object({
  idempotencyKey: z.string().min(12).max(120),
  paymentMethod: z.enum(["RAZORPAY", "COD"]),
  couponCode: z.string().max(40).nullable().optional(),
  shippingAddress: addressPayloadSchema,
  billingSameAsShipping: z.boolean().default(true),
  billingAddress: addressPayloadSchema.optional(),
  items: z
    .array(
      z.object({
        variantId: z.string().min(1),
        quantity: z.number().int().min(1).max(10),
      })
    )
    .optional(),
});

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);

  try {
    const body = await req.json();
    const parsed = createOrderSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError("Please complete all required address and payment fields.", 400);
    }

    const data = parsed.data;
    const normalizedPhone = normalizeIndianPhone(data.shippingAddress.phone);
    if (!normalizedPhone) return jsonError("Please enter a valid Indian mobile number.", 400);

    // 1. Idempotency check to prevent duplicate orders on retries/double-clicks
    const existingOrder = await prisma.order.findUnique({
      where: { idempotencyKey: data.idempotencyKey },
      include: { items: true },
    });

    if (existingOrder) {
      return NextResponse.json({
        orderNumber: existingOrder.orderNumber,
        orderId: existingOrder.id,
        totalPaise: existingOrder.totalPaise,
        paymentMethod: existingOrder.paymentMethod,
        razorpayOrderId: existingOrder.razorpayOrderId,
        razorpayKeyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "",
        simulatedRazorpay: Boolean(existingOrder.razorpayOrderId?.startsWith("order_sim_")),
        idempotentReplay: true,
      });
    }

    const user = await getCurrentUser(req);
    const guestToken =
      req.headers.get("x-guest-cart-token")?.trim() ||
      req.cookies.get(GUEST_CART_COOKIE_NAME)?.value;

    // Resolve cart items from DB cart or explicit Buy-Now items
    let rawItems = data.items || [];
    let cartIdToClear: string | null = null;
    let cartCoupon: string | null = null;

    if (rawItems.length === 0) {
      const cart = user
        ? await prisma.cart.findUnique({ where: { userId: user.id }, include: { items: true } })
        : guestToken
        ? await prisma.cart.findUnique({ where: { guestToken }, include: { items: true } })
        : null;

      if (cart) {
        rawItems = cart.items.map((i) => ({ variantId: i.variantId, quantity: i.quantity }));
        cartIdToClear = cart.id;
        cartCoupon = cart.couponCode;
      }
    }

    if (rawItems.length === 0) {
      return jsonError("Your shopping bag is empty.", 400);
    }

    const effectiveCoupon = data.couponCode !== undefined ? data.couponCode : cartCoupon;
    const priced = await priceLineItems({
      rawItems,
      couponCode: effectiveCoupon,
      userId: user?.id,
      shippingState: data.shippingAddress.state,
      paymentMethod: data.paymentMethod,
    });

    if (priced.items.length === 0) {
      return jsonError("No purchasable items found in your bag.", 400);
    }

    const settings = await prisma.siteSetting.findUnique({ where: { id: "default" } });
    if (data.paymentMethod === "COD" && settings && !settings.codEnabled) {
      return jsonError("Cash on Delivery is currently disabled.", 400);
    }

    const orderNumber = `MYT-${new Date().getFullYear()}-${crypto
      .randomInt(100000, 999999)
      .toString()}`;

    const billingAddr = data.billingSameAsShipping
      ? data.shippingAddress
      : data.billingAddress || data.shippingAddress;

    // 2. Create Razorpay order BEFORE committing transaction if prepaid
    let razorpayOrder: { id: string; simulated: boolean } | null = null;
    if (data.paymentMethod === "RAZORPAY") {
      const rzp = await createRazorpayOrder({
        amountPaise: priced.totalPaise,
        receipt: orderNumber,
        notes: { orderNumber, customerPhone: normalizedPhone },
      });
      razorpayOrder = { id: rzp.id, simulated: rzp.simulated };
    }

    // 3. Atomic transaction: create order, verify stock, reserve/decrement stock + record ledger
    const createdOrder = await prisma.$transaction(async (tx) => {
      if (data.paymentMethod === "COD" && priced.appliedCouponCode) {
        await tx.coupon.updateMany({
          where: { code: priced.appliedCouponCode },
          data: { usedCount: { increment: 1 } },
        });
      }

      const order = await tx.order.create({
        data: {
          orderNumber,
          idempotencyKey: data.idempotencyKey,
          userId: user?.id ?? null,
          customerName: data.shippingAddress.fullName,
          guestEmail: data.shippingAddress.email,
          guestPhone: normalizedPhone,
          shippingAddress: { ...data.shippingAddress, phone: normalizedPhone, country: "India" },
          billingAddress: { ...billingAddr, country: "India" },
          subtotalPaise: priced.subtotalPaise,
          discountPaise: priced.couponDiscountPaise,
          couponCode: priced.appliedCouponCode,
          shippingPaise: priced.shippingPaise,
          gstTotalPaise: priced.gstTotalPaise,
          cgstPaise: priced.cgstPaise,
          sgstPaise: priced.sgstPaise,
          igstPaise: priced.igstPaise,
          totalPaise: priced.totalPaise,
          paymentMethod:
            data.paymentMethod === "COD" ? PaymentMethod.COD : PaymentMethod.RAZORPAY,
          paymentStatus: PaymentStatus.PENDING,
          orderStatus:
            data.paymentMethod === "COD" ? OrderStatus.CONFIRMED : OrderStatus.PENDING,
          razorpayOrderId: razorpayOrder?.id ?? null,
          estimatedDeliveryAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
          items: {
            create: priced.items.map((i) => ({
              productId: i.productId,
              variantId: i.variantId,
              productName: i.productName,
              sku: i.sku,
              size: i.size,
              colorName: i.colorName,
              imageUrl: i.imageUrl,
              quantity: i.quantity,
              unitOriginalPaise: i.unitOriginalPaise,
              unitSellingPaise: i.unitSellingPaise,
              gstRate: i.gstRate,
              gstPaise: i.gstPaise,
              lineTotalPaise: i.lineTotalPaise,
            })),
          },
          timelineEvents: {
            create: [
              {
                status: data.paymentMethod === "COD" ? OrderStatus.CONFIRMED : OrderStatus.PENDING,
                title:
                  data.paymentMethod === "COD"
                    ? "Order Confirmed (Cash on Delivery)"
                    : "Awaiting Online Payment",
                description:
                  data.paymentMethod === "COD"
                    ? "Order received and queued for packing."
                    : "Razorpay checkout initiated.",
              },
            ],
          },
        },
      });

      for (const item of priced.items) {
        if (data.paymentMethod === "COD") {
          await applyInventoryMutation(tx, {
            variantId: item.variantId,
            type: InventoryMovementType.ONLINE_ORDER,
            channel: InventoryChannel.ONLINE,
            quantityDelta: -item.quantity,
            reservedDelta: 0,
            orderId: order.id,
            actorId: user?.id ?? null,
            actorName: data.shippingAddress.fullName,
            unitPricePaise: item.unitSellingPaise,
            reference: order.orderNumber,
            note: "Website COD order confirmed",
          });
        } else {
          await applyInventoryMutation(tx, {
            variantId: item.variantId,
            type: InventoryMovementType.ONLINE_RESERVE,
            channel: InventoryChannel.ONLINE,
            quantityDelta: 0,
            reservedDelta: item.quantity,
            orderId: order.id,
            actorId: user?.id ?? null,
            actorName: data.shippingAddress.fullName,
            unitPricePaise: item.unitSellingPaise,
            reference: order.orderNumber,
            note: "Reserved during Razorpay checkout",
          });
        }
      }

      if (data.paymentMethod === "COD" && cartIdToClear) {
        await tx.cartItem.deleteMany({ where: { cartId: cartIdToClear } });
        await tx.cart.update({ where: { id: cartIdToClear }, data: { couponCode: null } });
      }

      return order;
    });

    if (data.paymentMethod === "COD") {
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
      await Promise.allSettled([
        sendOrderConfirmedWhatsApp(
          normalizedPhone,
          data.shippingAddress.fullName,
          createdOrder.orderNumber,
          formatINR(createdOrder.totalPaise)
        ),
        sendTransactionalEmail({
          to: data.shippingAddress.email,
          subject: `MYTHRIA Order Confirmed — ${createdOrder.orderNumber}`,
          html: buildOrderConfirmationEmailHtml({
            customerName: data.shippingAddress.fullName,
            orderNumber: createdOrder.orderNumber,
            totalFormatted: formatINR(createdOrder.totalPaise),
            orderUrl: `${appUrl}/orders/${createdOrder.orderNumber}`,
          }),
        }),
      ]);
    }

    return NextResponse.json({
      orderNumber: createdOrder.orderNumber,
      orderId: createdOrder.id,
      totalPaise: createdOrder.totalPaise,
      paymentMethod: createdOrder.paymentMethod,
      razorpayOrderId: createdOrder.razorpayOrderId,
      razorpayKeyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "",
      simulatedRazorpay: razorpayOrder?.simulated ?? false,
    });
  } catch (err) {
    console.error("Create order error:", err);
    return jsonError(err instanceof Error ? err.message : "Could not place order.", 400);
  }
}
