import { NextRequest, NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { jsonError, verifySameOrigin } from "@/lib/security";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin("users:manage", req);
  if ("error" in auth && auth.error) return jsonError(auth.error, auth.status);

  try {
    const q = (req.nextUrl.searchParams.get("q") || "").trim();
    const now = Date.now();
    const oneDayAgo = new Date(now - 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(now - 7 * 24 * 60 * 60 * 1000);
    const thirtyDaysAgo = new Date(now - 30 * 24 * 60 * 60 * 1000);
    const fiveMinAgo = new Date(now - 5 * 60 * 1000);

    const whereClause = q
      ? {
          role: UserRole.CUSTOMER,
          OR: [
            { name: { contains: q, mode: "insensitive" as const } },
            { email: { contains: q, mode: "insensitive" as const } },
            { phone: { contains: q } },
          ],
        }
      : { role: UserRole.CUSTOMER };

    const [
      totalCustomers,
      newToday,
      new7d,
      new30d,
      activeVisitorsNow,
      recentVisitors24h,
      users,
    ] = await Promise.all([
      prisma.user.count({ where: { role: UserRole.CUSTOMER } }),
      prisma.user.count({ where: { role: UserRole.CUSTOMER, createdAt: { gte: oneDayAgo } } }),
      prisma.user.count({ where: { role: UserRole.CUSTOMER, createdAt: { gte: sevenDaysAgo } } }),
      prisma.user.count({ where: { role: UserRole.CUSTOMER, createdAt: { gte: thirtyDaysAgo } } }),
      prisma.activeVisitor.count({ where: { lastSeenAt: { gte: fiveMinAgo } } }),
      prisma.activeVisitor.count({ where: { lastSeenAt: { gte: oneDayAgo } } }),
      prisma.user.findMany({
        where: whereClause,
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          googleId: true,
          isActive: true,
          lastLoginAt: true,
          createdAt: true,
          orders: {
            select: {
              totalPaise: true,
              orderStatus: true,
            },
          },
        },
      }),
    ]);

    const items = users.map((u) => {
      const validOrders = u.orders.filter(
        (o) => o.orderStatus !== "CANCELLED" && o.orderStatus !== "RETURNED"
      );
      const totalSpentPaise = validOrders.reduce((sum, o) => sum + o.totalPaise, 0);
      return {
        id: u.id,
        name: u.name || "Guest Customer",
        email: u.email,
        phone: u.phone,
        loginMethod: u.googleId ? "Google" : u.phone ? "Mobile OTP" : "Email",
        isActive: u.isActive,
        orderCount: validOrders.length,
        totalSpentPaise,
        lastLoginAt: u.lastLoginAt?.toISOString() || null,
        createdAt: u.createdAt.toISOString(),
      };
    });

    return NextResponse.json({
      stats: {
        totalCustomers,
        newToday,
        new7d,
        new30d,
        activeVisitorsNow,
        recentVisitors24h,
      },
      items,
    });
  } catch (err) {
    console.error("Admin users GET error:", err);
    return jsonError("Failed to load customers.", 500);
  }
}

export async function PATCH(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid request origin", 403);
  const auth = await requireAdmin("users:manage", req);
  if ("error" in auth && auth.error) return jsonError(auth.error, auth.status);

  try {
    const body = (await req.json()) as { id?: string; isActive?: boolean };
    if (!body.id || typeof body.isActive !== "boolean") {
      return jsonError("Invalid payload.", 400);
    }

    const updated = await prisma.user.update({
      where: { id: body.id },
      data: { isActive: body.isActive },
      select: { id: true, isActive: true },
    });

    return NextResponse.json({ user: updated });
  } catch (err) {
    console.error("Admin users PATCH error:", err);
    return jsonError("Failed to update user status.", 500);
  }
}
