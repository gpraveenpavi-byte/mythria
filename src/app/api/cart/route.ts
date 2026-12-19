import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser, getOrCreateGuestCartToken } from "@/lib/auth";
import { priceLineItems } from "@/lib/pricing";
import { jsonError, verifySameOrigin } from "@/lib/security";

async function resolveCart(
  req: NextRequest,
  userId: string | null,
  createIfMissing = false
) {
  if (userId) {
    let cart = await prisma.cart.findUnique({
      where: { userId },
      include: { items: true },
    });
    if (!cart && createIfMissing) {
      cart = await prisma.cart.create({
        data: { userId },
        include: { items: true },
      });
    }
    return { cart, guestToken: null as string | null };
  }

  const headerGuestToken = req.headers.get("x-guest-cart-token")?.trim();
  const guestToken =
    headerGuestToken && headerGuestToken.length >= 16
      ? headerGuestToken
      : await getOrCreateGuestCartToken();

  let cart = await prisma.cart.findUnique({
    where: { guestToken },
    include: { items: true },
  });
  if (!cart && createIfMissing) {
    cart = await prisma.cart.create({
      data: { guestToken },
      include: { items: true },
    });
  }
  return { cart, guestToken };
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser(req);
  const shippingState = req.nextUrl.searchParams.get("state") || undefined;
  const pmRaw = req.nextUrl.searchParams.get("paymentMethod");
  const paymentMethod = pmRaw === "COD" ? "COD" : "RAZORPAY";
  const { cart, guestToken } = await resolveCart(req, user?.id ?? null, false);

  if (!cart) {
    const empty = await priceLineItems({
      rawItems: [],
      userId: user?.id,
      shippingState,
      paymentMethod,
    });
    return NextResponse.json({ cartId: null, guestCartToken: guestToken, ...empty });
  }

  const priced = await priceLineItems({
    rawItems: cart.items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
    couponCode: cart.couponCode,
    userId: user?.id,
    shippingState,
    paymentMethod,
  });

  return NextResponse.json({ cartId: cart.id, guestCartToken: guestToken, ...priced });
}

const addItemSchema = z.object({
  variantId: z.string().min(1),
  quantity: z.number().int().min(1).max(10).default(1),
});

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);

  try {
    const body = await req.json();
    const parsed = addItemSchema.safeParse(body);
    if (!parsed.success) return jsonError("Invalid cart item payload.", 400);

    const variant = await prisma.productVariant.findUnique({
      where: { id: parsed.data.variantId },
      include: { product: true },
    });
    if (!variant || !variant.isActive || variant.product.status !== "PUBLISHED") {
      return jsonError("Selected product variant is unavailable.", 404);
    }

    const available = Math.max(0, variant.stock - variant.reservedStock);
    if (available < parsed.data.quantity) {
      return jsonError(`Only ${available} left in stock for ${variant.size}.`, 400);
    }

    const user = await getCurrentUser(req);
    const { cart, guestToken } = await resolveCart(req, user?.id ?? null, true);
    if (!cart) return jsonError("Unable to initialize bag.", 500);

    const existing = cart.items.find((i) => i.variantId === parsed.data.variantId);
    const nextQty = Math.min(available, (existing?.quantity ?? 0) + parsed.data.quantity);

    await prisma.cartItem.upsert({
      where: {
        cartId_variantId: { cartId: cart.id, variantId: parsed.data.variantId },
      },
      update: { quantity: nextQty },
      create: {
        cartId: cart.id,
        variantId: parsed.data.variantId,
        quantity: nextQty,
      },
    });

    const refreshed = await prisma.cart.findUnique({
      where: { id: cart.id },
      include: { items: true },
    });

    const priced = await priceLineItems({
      rawItems: (refreshed?.items ?? []).map((i) => ({
        variantId: i.variantId,
        quantity: i.quantity,
      })),
      couponCode: refreshed?.couponCode,
      userId: user?.id,
    });

    return NextResponse.json({ cartId: cart.id, guestCartToken: guestToken, ...priced });
  } catch (err) {
    console.error("Add to cart error:", err);
    return jsonError("Failed to add item to shopping bag.", 500);
  }
}

const patchCartSchema = z.object({
  variantId: z.string().optional(),
  quantity: z.number().int().min(0).max(20).optional(),
  couponCode: z.string().max(40).nullable().optional(),
  shippingState: z.string().max(60).optional(),
});

export async function PATCH(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);

  try {
    const body = await req.json();
    const parsed = patchCartSchema.safeParse(body);
    if (!parsed.success) return jsonError("Invalid bag update payload.", 400);

    const user = await getCurrentUser(req);
    const { cart, guestToken } = await resolveCart(req, user?.id ?? null, false);
    if (!cart) return jsonError("Bag not found.", 404);

    if (parsed.data.variantId !== undefined && parsed.data.quantity !== undefined) {
      if (parsed.data.quantity <= 0) {
        await prisma.cartItem.deleteMany({
          where: { cartId: cart.id, variantId: parsed.data.variantId },
        });
      } else {
        const variant = await prisma.productVariant.findUnique({
          where: { id: parsed.data.variantId },
        });
        if (!variant) return jsonError("Variant not found.", 404);
        const available = Math.max(0, variant.stock - variant.reservedStock);
        if (parsed.data.quantity > available) {
          return jsonError(`Only ${available} units available.`, 400);
        }
        await prisma.cartItem.updateMany({
          where: { cartId: cart.id, variantId: parsed.data.variantId },
          data: { quantity: parsed.data.quantity },
        });
      }
    }

    if (parsed.data.couponCode !== undefined) {
      await prisma.cart.update({
        where: { id: cart.id },
        data: { couponCode: parsed.data.couponCode ? parsed.data.couponCode.trim().toUpperCase() : null },
      });
    }

    const refreshed = await prisma.cart.findUnique({
      where: { id: cart.id },
      include: { items: true },
    });

    const priced = await priceLineItems({
      rawItems: (refreshed?.items ?? []).map((i) => ({
        variantId: i.variantId,
        quantity: i.quantity,
      })),
      couponCode: refreshed?.couponCode,
      userId: user?.id,
      shippingState: parsed.data.shippingState,
    });

    return NextResponse.json({ cartId: cart.id, guestCartToken: guestToken, ...priced });
  } catch (err) {
    console.error("Update cart error:", err);
    return jsonError("Failed to update shopping bag.", 500);
  }
}

export async function DELETE(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const variantId = req.nextUrl.searchParams.get("variantId");
  const user = await getCurrentUser(req);
  const { cart, guestToken } = await resolveCart(req, user?.id ?? null, false);
  if (!cart) return NextResponse.json({ items: [] });

  if (variantId) {
    await prisma.cartItem.deleteMany({ where: { cartId: cart.id, variantId } });
  } else {
    await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
  }

  const refreshed = await prisma.cart.findUnique({
    where: { id: cart.id },
    include: { items: true },
  });
  const priced = await priceLineItems({
    rawItems: (refreshed?.items ?? []).map((i) => ({
      variantId: i.variantId,
      quantity: i.quantity,
    })),
    couponCode: refreshed?.couponCode,
    userId: user?.id,
  });

  return NextResponse.json({ cartId: cart.id, guestCartToken: guestToken, ...priced });
}
