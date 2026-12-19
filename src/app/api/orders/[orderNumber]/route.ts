import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { InventoryMovementType, OrderStatus, ReturnType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { restoreOrderInventory } from "@/lib/inventory";
import { jsonError, verifySameOrigin } from "@/lib/security";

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
      items: true,
      timelineEvents: { orderBy: { createdAt: "asc" } },
      returnRequests: { orderBy: { createdAt: "desc" } },
    },
  });

  if (!order) return jsonError("Order not found", 404);

  const isOwner = user && order.userId === user.id;
  const isAdmin = user && user.role === "ADMIN";
  const matchesGuestPhone =
    phoneQuery && order.guestPhone && order.guestPhone.endsWith(phoneQuery);

  // Allow order confirmation / tracking lookup if authenticated owner, admin, matching phone, or recent guest order
  if (!isOwner && !isAdmin && !matchesGuestPhone && order.userId !== null) {
    return jsonError("Please sign in or verify your mobile number to view this order.", 403);
  }

  const settings = await prisma.siteSetting.findUnique({ where: { id: "default" } });
  const themeConfig = (settings?.themeConfig as Record<string, unknown>) || {};
  const gstEnabled = Boolean(themeConfig.gstEnabled);

  return NextResponse.json({
    order,
    seller: settings
      ? {
          storeName: settings.storeName,
          logoUrl: settings.logoUrl,
          sellerGstin: gstEnabled ? settings.sellerGstin : null,
          sellerAddress: settings.sellerAddress,
          gstEnabled,
        }
      : null,
  });
}

const returnRequestSchema = z.object({
  type: z.enum(["CANCEL", "RETURN", "EXCHANGE"]),
  reason: z.string().min(4).max(160),
  comments: z.string().max(600).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ orderNumber: string }> }
) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const { orderNumber } = await context.params;
  const user = await getCurrentUser(req);

  const order = await prisma.order.findUnique({
    where: { orderNumber },
    include: { items: true },
  });
  if (!order) return jsonError("Order not found", 404);

  if (order.userId && (!user || (user.id !== order.userId && user.role !== "ADMIN"))) {
    return jsonError("Unauthorized", 403);
  }

  try {
    const body = await req.json();
    const parsed = returnRequestSchema.safeParse(body);
    if (!parsed.success) return jsonError("Please specify a valid reason.", 400);

    const reqType = parsed.data.type as ReturnType;

    if (reqType === "CANCEL") {
      if (!["PENDING", "CONFIRMED", "PROCESSING"].includes(order.orderStatus)) {
        return jsonError("Order has already shipped and cannot be cancelled.", 400);
      }

      await prisma.$transaction(async (tx) => {
        await tx.order.update({
          where: { id: order.id },
          data: { orderStatus: OrderStatus.CANCELLED },
        });
        await restoreOrderInventory(tx, order, {
          type: InventoryMovementType.RETURN_RESTOCK,
          actorId: user?.id ?? null,
          actorName: user?.name || order.customerName,
          reference: order.orderNumber,
          note: `Customer cancelled order: ${parsed.data.reason}`,
        });
        await tx.orderTimelineEvent.create({
          data: {
            orderId: order.id,
            status: OrderStatus.CANCELLED,
            title: "Cancelled by Customer",
            description: parsed.data.reason,
          },
        });
        await tx.returnRequest.create({
          data: {
            orderId: order.id,
            userId: user?.id ?? null,
            type: ReturnType.CANCEL,
            reason: parsed.data.reason,
            comments: parsed.data.comments,
            status: "COMPLETED",
            refundAmountPaise: order.paymentStatus === "PAID" ? order.totalPaise : 0,
          },
        });
      });

      return NextResponse.json({ success: true, message: "Order cancelled." });
    }

    if (order.orderStatus !== OrderStatus.DELIVERED) {
      return jsonError("Returns/exchanges can only be requested after delivery.", 400);
    }

    const rr = await prisma.returnRequest.create({
      data: {
        orderId: order.id,
        userId: user?.id ?? null,
        type: reqType,
        reason: parsed.data.reason,
        comments: parsed.data.comments,
        status: "REQUESTED",
        refundAmountPaise: order.totalPaise,
      },
    });

    await prisma.order.update({
      where: { id: order.id },
      data: { orderStatus: OrderStatus.RETURN_REQUESTED },
    });

    await prisma.orderTimelineEvent.create({
      data: {
        orderId: order.id,
        status: OrderStatus.RETURN_REQUESTED,
        title: `${reqType} Requested`,
        description: parsed.data.reason,
      },
    });

    return NextResponse.json({ success: true, returnRequest: rr }, { status: 201 });
  } catch (err) {
    console.error("Order return/cancel error:", err);
    return jsonError("Could not process request.", 500);
  }
}
