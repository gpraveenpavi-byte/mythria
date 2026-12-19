import {
  InventoryChannel,
  InventoryMovementType,
  Order,
  OrderItem,
  PaymentMethod,
  PaymentStatus,
  Prisma,
} from "@prisma/client";

export interface InventoryMutationInput {
  variantId: string;
  type: InventoryMovementType;
  channel?: InventoryChannel;
  quantityDelta?: number;
  reservedDelta?: number;
  orderId?: string | null;
  storeLocationId?: string | null;
  storeCity?: string | null;
  actorId?: string | null;
  actorName?: string | null;
  unitPricePaise?: number | null;
  reference?: string | null;
  note?: string | null;
  /** Enforce stock - reservedStock >= 0 when deducting stock or adding reservation */
  enforceAvailableCheck?: boolean;
  /** Override minimum stock check only for deliberate reconciliation counts */
  allowBelowZero?: boolean;
}

/**
 * Applies an atomic stock/reservation mutation to a ProductVariant inside an
 * active Prisma transaction and records an immutable InventoryMovement entry.
 */
export async function applyInventoryMutation(
  tx: Prisma.TransactionClient,
  input: InventoryMutationInput
) {
  const quantityDelta = input.quantityDelta ?? 0;
  const reservedDelta = input.reservedDelta ?? 0;

  const variant = await tx.productVariant.findUnique({
    where: { id: input.variantId },
    include: {
      product: {
        select: {
          id: true,
          name: true,
          sellingPricePaise: true,
        },
      },
    },
  });

  if (!variant) {
    throw new Error(`Product variant not found (${input.variantId}).`);
  }

  const stockBefore = variant.stock;
  const reservedBefore = variant.reservedStock;
  const stockAfter = stockBefore + quantityDelta;
  const reservedAfter = Math.max(0, reservedBefore + reservedDelta);
  const actualReservedDelta = reservedAfter - reservedBefore;

  if (!input.allowBelowZero && stockAfter < 0) {
    throw new Error(
      `Insufficient stock for ${variant.product.name} (${variant.sku} · ${variant.size}/${variant.colorName}). Available physical stock: ${stockBefore}.`
    );
  }

  const enforceAvailable = input.enforceAvailableCheck ?? true;
  if (enforceAvailable && (quantityDelta < 0 || actualReservedDelta > 0)) {
    // Only reject if new unreserved available becomes negative (converting existing reserve to sale keeps available unchanged).
    const availableBefore = stockBefore - reservedBefore;
    const availableAfter = stockAfter - reservedAfter;
    if (availableAfter < 0 && availableAfter < availableBefore) {
      throw new Error(
        `Insufficient unreserved stock for ${variant.product.name} (${variant.sku}). Available to sell: ${Math.max(0, availableBefore)} (${reservedBefore} reserved for pending online orders).`
      );
    }
  }

  const updatedVariant = await tx.productVariant.update({
    where: { id: variant.id },
    data: {
      stock: stockAfter,
      reservedStock: reservedAfter,
    },
  });

  const movement = await tx.inventoryMovement.create({
    data: {
      variantId: variant.id,
      productId: variant.productId,
      orderId: input.orderId ?? null,
      storeLocationId: input.storeLocationId ?? null,
      storeCity: input.storeCity ?? null,
      actorId: input.actorId ?? null,
      actorName: input.actorName ?? null,
      type: input.type,
      channel: input.channel ?? InventoryChannel.WAREHOUSE,
      quantityDelta,
      reservedDelta: actualReservedDelta,
      stockBefore,
      stockAfter,
      reservedBefore,
      reservedAfter,
      unitPricePaise:
        input.unitPricePaise ?? variant.priceOverridePaise ?? variant.product.sellingPricePaise,
      reference: input.reference ?? null,
      note: input.note ?? null,
    },
  });

  return { variant: updatedVariant, movement };
}

/**
 * Releases reserved stock or restores physical stock when an order is cancelled or returned.
 */
export async function restoreOrderInventory(
  tx: Prisma.TransactionClient,
  order: Pick<Order, "id" | "orderNumber" | "paymentMethod" | "paymentStatus" | "notes"> & {
    items: Pick<OrderItem, "variantId" | "quantity" | "unitSellingPaise">[];
  },
  options: {
    type?: InventoryMovementType;
    actorId?: string | null;
    actorName?: string | null;
    reference?: string | null;
    note?: string | null;
  } = {}
) {
  const isUnpaidRazorpayReserve =
    order.paymentMethod === PaymentMethod.RAZORPAY &&
    order.paymentStatus !== PaymentStatus.PAID &&
    order.paymentStatus !== PaymentStatus.REFUNDED;

  const isDirectOfflineBill = (order.notes || "").toLowerCase().includes("direct admin bill");

  for (const item of order.items) {
    if (isUnpaidRazorpayReserve) {
      await applyInventoryMutation(tx, {
        variantId: item.variantId,
        type: InventoryMovementType.RESERVE_RELEASE,
        channel: InventoryChannel.ONLINE,
        quantityDelta: 0,
        reservedDelta: -item.quantity,
        orderId: order.id,
        actorId: options.actorId ?? null,
        actorName: options.actorName ?? null,
        unitPricePaise: item.unitSellingPaise,
        reference: options.reference ?? order.orderNumber,
        note: options.note ?? "Released online reservation after order cancellation",
        enforceAvailableCheck: false,
      });
    } else {
      await applyInventoryMutation(tx, {
        variantId: item.variantId,
        type: options.type ?? InventoryMovementType.RETURN_RESTOCK,
        channel: isDirectOfflineBill ? InventoryChannel.OFFLINE : InventoryChannel.ONLINE,
        quantityDelta: item.quantity,
        reservedDelta: 0,
        orderId: order.id,
        actorId: options.actorId ?? null,
        actorName: options.actorName ?? null,
        unitPricePaise: item.unitSellingPaise,
        reference: options.reference ?? order.orderNumber,
        note: options.note ?? `Restored stock from order ${order.orderNumber}`,
        enforceAvailableCheck: false,
      });
    }
  }
}
