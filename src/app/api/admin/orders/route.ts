import { NextRequest, NextResponse } from "next/server";
import { OrderChannel, OrderStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { jsonError } from "@/lib/security";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin("orders:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const sp = req.nextUrl.searchParams;
  const q = sp.get("q")?.trim() || "";
  const status = sp.get("status") || "";
  const channel = (sp.get("channel") || "").toUpperCase();
  const from = sp.get("from");
  const to = sp.get("to");

  const where: Prisma.OrderWhereInput = {};

  if (q) {
    where.OR = [
      { orderNumber: { contains: q, mode: "insensitive" } },
      { customerName: { contains: q, mode: "insensitive" } },
      { guestPhone: { contains: q, mode: "insensitive" } },
      { guestEmail: { contains: q, mode: "insensitive" } },
    ];
  }

  if (status) {
    where.orderStatus = status as OrderStatus;
  }

  if (channel && Object.values(OrderChannel).includes(channel as OrderChannel)) {
    where.orderChannel = channel as OrderChannel;
  }

  if (from || to) {
    where.createdAt = {
      ...(from ? { gte: new Date(from) } : {}),
      ...(to ? { lte: new Date(to + "T23:59:59.999Z") } : {}),
    };
  }

  const orders = await prisma.order.findMany({
    where,
    include: {
      items: {
        include: {
          product: { select: { hsnCode: true } },
        },
      },
      timelineEvents: { orderBy: { createdAt: "desc" } },
      returnRequests: true,
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return NextResponse.json({ orders });
}
