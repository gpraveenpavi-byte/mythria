import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { jsonError, verifySameOrigin } from "@/lib/security";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser(req);
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const notifications = await prisma.customerNotification.findMany({
    where: {
      createdAt: { gte: thirtyDaysAgo },
      OR: user ? [{ userId: user.id }, { userId: null }] : [{ userId: null }],
    },
    orderBy: { createdAt: "desc" },
    take: 25,
  });

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  return NextResponse.json({ notifications, unreadCount });
}

export async function PATCH(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const user = await getCurrentUser(req);
  if (!user) return jsonError("Authentication required", 401);

  try {
    const body = (await req.json()) as { notificationId?: string; markAll?: boolean };
    if (body.markAll) {
      await prisma.customerNotification.updateMany({
        where: { userId: user.id, isRead: false },
        data: { isRead: true },
      });
    } else if (body.notificationId) {
      await prisma.customerNotification.updateMany({
        where: { id: body.notificationId, userId: user.id },
        data: { isRead: true },
      });
    }
    return NextResponse.json({ success: true });
  } catch {
    return jsonError("Could not update notifications.", 400);
  }
}
