import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { jsonError, verifySameOrigin } from "@/lib/security";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser(req);
  if (!user) return NextResponse.json({ items: [] });

  const items = await prisma.wishlistItem.findMany({
    where: { userId: user.id },
    include: {
      product: {
        include: {
          images: { orderBy: { sortOrder: "asc" }, take: 2 },
          variants: { where: { isActive: true } },
          category: { select: { name: true, slug: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ items });
}

const toggleSchema = z.object({ productId: z.string().min(1) });

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const user = await getCurrentUser(req);
  if (!user) return jsonError("Please sign in to save items to your wishlist.", 401);

  const body = await req.json();
  const parsed = toggleSchema.safeParse(body);
  if (!parsed.success) return jsonError("Invalid product ID", 400);

  const existing = await prisma.wishlistItem.findUnique({
    where: {
      userId_productId: { userId: user.id, productId: parsed.data.productId },
    },
  });

  if (existing) {
    await prisma.wishlistItem.delete({ where: { id: existing.id } });
    return NextResponse.json({ wishlisted: false });
  }

  await prisma.wishlistItem.create({
    data: { userId: user.id, productId: parsed.data.productId },
  });
  return NextResponse.json({ wishlisted: true });
}
