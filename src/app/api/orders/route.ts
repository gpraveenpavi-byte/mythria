import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { jsonError } from "@/lib/security";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser(req);
  if (!user) return jsonError("Please sign in to view your orders.", 401);

  const orders = await prisma.order.findMany({
    where: { userId: user.id },
    include: {
      items: true,
      timelineEvents: { orderBy: { createdAt: "asc" } },
      returnRequests: { orderBy: { createdAt: "desc" } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ orders });
}
