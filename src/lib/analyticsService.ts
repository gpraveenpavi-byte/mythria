import { OrderChannel, OrderStatus, PaymentMethod, PaymentStatus, ReturnStatus, ReturnType as PrismaReturnType, UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import { formatINR } from "@/lib/currency";
import { getServerEnv } from "@/lib/env";

export interface AnalyticsDateOptions {
  month?: string | null;
  year?: string | null;
}

export function resolveDateRange(
  preset: string,
  fromStr?: string | null,
  toStr?: string | null,
  options?: AnalyticsDateOptions
) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endOfToday = new Date(startOfToday.getTime() + 24 * 60 * 60 * 1000 - 1);

  const parsedYear = Number(options?.year);
  const targetYear =
    Number.isInteger(parsedYear) && parsedYear >= 2020 && parsedYear <= 2100
      ? parsedYear
      : now.getFullYear();

  const parsedMonth = Number(options?.month); // 1..12
  const targetMonthIdx =
    Number.isInteger(parsedMonth) && parsedMonth >= 1 && parsedMonth <= 12
      ? parsedMonth - 1
      : now.getMonth();

  switch (preset) {
    case "today":
      return { from: startOfToday, to: endOfToday, label: "Today" };
    case "yesterday": {
      const y = new Date(startOfToday.getTime() - 24 * 60 * 60 * 1000);
      return { from: y, to: new Date(startOfToday.getTime() - 1), label: "Yesterday" };
    }
    case "7d":
      return {
        from: new Date(startOfToday.getTime() - 6 * 24 * 60 * 60 * 1000),
        to: endOfToday,
        label: "Last 7 Days",
      };
    case "30d":
      return {
        from: new Date(startOfToday.getTime() - 29 * 24 * 60 * 60 * 1000),
        to: endOfToday,
        label: "Last 30 Days",
      };
    case "this_month":
      return {
        from: new Date(now.getFullYear(), now.getMonth(), 1),
        to: endOfToday,
        label: `${now.toLocaleString("en-IN", { month: "long" })} ${now.getFullYear()}`,
      };
    case "prev_month": {
      const pmStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      return {
        from: pmStart,
        to: new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999),
        label: `${pmStart.toLocaleString("en-IN", { month: "long" })} ${pmStart.getFullYear()}`,
      };
    }
    case "month": {
      const mStart = new Date(targetYear, targetMonthIdx, 1);
      const mEnd = new Date(targetYear, targetMonthIdx + 1, 0, 23, 59, 59, 999);
      return {
        from: mStart,
        to: mEnd,
        label: `${mStart.toLocaleString("en-IN", { month: "long" })} ${targetYear}`,
      };
    }
    case "year":
      return {
        from: new Date(targetYear, 0, 1, 0, 0, 0, 0),
        to: new Date(targetYear, 11, 31, 23, 59, 59, 999),
        label: `Calendar Year ${targetYear}`,
      };
    case "fy":
      return {
        from: new Date(targetYear, 3, 1, 0, 0, 0, 0),
        to: new Date(targetYear + 1, 2, 31, 23, 59, 59, 999),
        label: `FY ${targetYear}-${String(targetYear + 1).slice(-2)} (Apr ${targetYear} – Mar ${targetYear + 1})`,
      };
    case "custom": {
      const f = fromStr ? new Date(fromStr) : new Date(startOfToday.getTime() - 29 * 86400000);
      const t = toStr ? new Date(toStr + "T23:59:59.999Z") : endOfToday;
      const safeFrom = Number.isNaN(f.getTime()) ? startOfToday : f;
      const safeTo = Number.isNaN(t.getTime()) ? endOfToday : t;
      return {
        from: safeFrom,
        to: safeTo,
        label: `${safeFrom.toISOString().slice(0, 10)} to ${safeTo.toISOString().slice(0, 10)}`,
      };
    }
    default:
      return {
        from: new Date(startOfToday.getTime() - 29 * 24 * 60 * 60 * 1000),
        to: endOfToday,
        label: "Last 30 Days",
      };
  }
}

export type OrderAccountingOutcome =
  | "REALIZED"
  | "PARTIAL_RETURN"
  | "RETURNED"
  | "CANCELLED"
  | "PENDING_COLLECTION"
  | "FAILED";

export interface RawAccountingOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  guestPhone: string | null;
  orderChannel: OrderChannel;
  storeCity: string | null;
  shippingAddress: unknown;
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number;
  gstTotalPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  createdAt: Date;
  returnRequests: Array<{
    id: string;
    type: PrismaReturnType;
    status: ReturnStatus;
    refundAmountPaise: number | null;
  }>;
}

export interface ClassifiedOrder {
  order: RawAccountingOrder;
  outcome: OrderAccountingOutcome;
  grossPaise: number;
  realizedPaise: number;
  cancelledPaise: number;
  cancelledPaidPaise: number;
  cancelledUnpaidPaise: number;
  returnedPaise: number;
  pendingCollectionPaise: number;
  returnHoldPaise: number;
  hasPendingReturnRequest: boolean;
  taxableValuePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  gstTotalPaise: number;
  shippingPaise: number;
  discountPaise: number;
  reversedTaxablePaise: number;
  reversedGstPaise: number;
  customerState: string;
}

export interface AccountingTotals {
  orderCount: number;
  realizedCount: number;
  cancelledCount: number;
  returnedCount: number;
  pendingCollectionCount: number;
  returnHoldCount: number;
  grossOrderValuePaise: number;
  netRealizedRevenuePaise: number;
  cancelledPaise: number;
  cancelledPaidPaise: number;
  cancelledUnpaidPaise: number;
  returnedPaise: number;
  pendingCollectionPaise: number;
  returnHoldPaise: number;
  taxableValuePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  gstTotalPaise: number;
  shippingCollectedPaise: number;
  discountsGrantedPaise: number;
  reversedTaxablePaise: number;
  reversedGstPaise: number;
}

function classifyOrderAccounting(o: RawAccountingOrder): ClassifiedOrder {
  const grossPaise = o.totalPaise;
  const addr = (o.shippingAddress as { state?: string } | null) || null;
  const customerState = (addr?.state || o.storeCity || "Tamil Nadu").trim();

  const fullGoodsTaxable = Math.max(
    0,
    o.subtotalPaise - o.discountPaise - o.gstTotalPaise
  );

  // Completed / approved partial/full return refunds recorded in ReturnRequest
  const completedReturnRefundSum = o.returnRequests
    .filter(
      (r) =>
        r.type === PrismaReturnType.RETURN &&
        (r.status === ReturnStatus.COMPLETED || r.status === ReturnStatus.APPROVED)
    )
    .reduce((acc, r) => acc + (r.refundAmountPaise ?? o.totalPaise), 0);

  const hasPendingReturnRequest =
    o.orderStatus === OrderStatus.RETURN_REQUESTED ||
    o.returnRequests.some(
      (r) =>
        r.type === PrismaReturnType.RETURN &&
        r.status === ReturnStatus.REQUESTED
    );

  // 1. Cancelled orders (even if paymentStatus still reads PAID prior to Razorpay settlement, realized = 0)
  if (o.orderStatus === OrderStatus.CANCELLED) {
    const wasPaidOrRefunded =
      o.paymentStatus === PaymentStatus.PAID ||
      o.paymentStatus === PaymentStatus.REFUNDED;
    return {
      order: o,
      outcome: "CANCELLED",
      grossPaise,
      realizedPaise: 0,
      cancelledPaise: grossPaise,
      cancelledPaidPaise: wasPaidOrRefunded ? grossPaise : 0,
      cancelledUnpaidPaise: wasPaidOrRefunded ? 0 : grossPaise,
      returnedPaise: 0,
      pendingCollectionPaise: 0,
      returnHoldPaise: 0,
      hasPendingReturnRequest: false,
      taxableValuePaise: 0,
      cgstPaise: 0,
      sgstPaise: 0,
      igstPaise: 0,
      gstTotalPaise: 0,
      shippingPaise: 0,
      discountPaise: o.discountPaise,
      reversedTaxablePaise: fullGoodsTaxable,
      reversedGstPaise: o.gstTotalPaise,
      customerState,
    };
  }

  // 2. Full return or full refund (returned orders deduct full value from realized)
  if (o.orderStatus === OrderStatus.RETURNED || o.paymentStatus === PaymentStatus.REFUNDED) {
    return {
      order: o,
      outcome: "RETURNED",
      grossPaise,
      realizedPaise: 0,
      cancelledPaise: 0,
      cancelledPaidPaise: 0,
      cancelledUnpaidPaise: 0,
      returnedPaise: grossPaise,
      pendingCollectionPaise: 0,
      returnHoldPaise: 0,
      hasPendingReturnRequest: false,
      taxableValuePaise: 0,
      cgstPaise: 0,
      sgstPaise: 0,
      igstPaise: 0,
      gstTotalPaise: 0,
      shippingPaise: 0,
      discountPaise: o.discountPaise,
      reversedTaxablePaise: fullGoodsTaxable,
      reversedGstPaise: o.gstTotalPaise,
      customerState,
    };
  }

  // 3. Payment failed orders (never realized)
  if (o.paymentStatus === PaymentStatus.FAILED) {
    return {
      order: o,
      outcome: "FAILED",
      grossPaise,
      realizedPaise: 0,
      cancelledPaise: grossPaise,
      cancelledPaidPaise: 0,
      cancelledUnpaidPaise: grossPaise,
      returnedPaise: 0,
      pendingCollectionPaise: 0,
      returnHoldPaise: 0,
      hasPendingReturnRequest: false,
      taxableValuePaise: 0,
      cgstPaise: 0,
      sgstPaise: 0,
      igstPaise: 0,
      gstTotalPaise: 0,
      shippingPaise: 0,
      discountPaise: 0,
      reversedTaxablePaise: 0,
      reversedGstPaise: 0,
      customerState,
    };
  }

  // 4. Pending collection (COD in transit / unpaid active order)
  if (o.paymentStatus === PaymentStatus.PENDING) {
    return {
      order: o,
      outcome: "PENDING_COLLECTION",
      grossPaise,
      realizedPaise: 0,
      cancelledPaise: 0,
      cancelledPaidPaise: 0,
      cancelledUnpaidPaise: 0,
      returnedPaise: 0,
      pendingCollectionPaise: grossPaise,
      returnHoldPaise: hasPendingReturnRequest ? grossPaise : 0,
      hasPendingReturnRequest,
      taxableValuePaise: 0,
      cgstPaise: 0,
      sgstPaise: 0,
      igstPaise: 0,
      gstTotalPaise: 0,
      shippingPaise: 0,
      discountPaise: o.discountPaise,
      reversedTaxablePaise: 0,
      reversedGstPaise: 0,
      customerState,
    };
  }

  // 5. Partial refund / Partial approved return on Paid order
  const partialRefundPaise = Math.min(grossPaise, Math.max(0, completedReturnRefundSum));
  const isPartialReturn = partialRefundPaise > 0;
  const realizedPaise = Math.max(0, grossPaise - partialRefundPaise);
  const ratio = grossPaise > 0 ? realizedPaise / grossPaise : 1;

  const realizedTaxable = Math.round(fullGoodsTaxable * ratio);
  const realizedGst = Math.round(o.gstTotalPaise * ratio);
  const realizedCgst = Math.round(o.cgstPaise * ratio);
  const realizedSgst = Math.round(o.sgstPaise * ratio);
  const realizedIgst = Math.max(0, realizedGst - realizedCgst - realizedSgst);
  const realizedShipping = Math.round(o.shippingPaise * ratio);

  return {
    order: o,
    outcome: isPartialReturn ? (realizedPaise === 0 ? "RETURNED" : "PARTIAL_RETURN") : "REALIZED",
    grossPaise,
    realizedPaise,
    cancelledPaise: 0,
    cancelledPaidPaise: 0,
    cancelledUnpaidPaise: 0,
    returnedPaise: partialRefundPaise,
    pendingCollectionPaise: 0,
    returnHoldPaise: hasPendingReturnRequest ? realizedPaise : 0,
    hasPendingReturnRequest,
    taxableValuePaise: realizedTaxable,
    cgstPaise: realizedCgst,
    sgstPaise: realizedSgst,
    igstPaise: realizedIgst,
    gstTotalPaise: realizedGst,
    shippingPaise: realizedShipping,
    discountPaise: o.discountPaise,
    reversedTaxablePaise: fullGoodsTaxable - realizedTaxable,
    reversedGstPaise: o.gstTotalPaise - realizedGst,
    customerState,
  };
}

function summarizeClassified(list: ClassifiedOrder[]): AccountingTotals {
  const totals: AccountingTotals = {
    orderCount: list.length,
    realizedCount: 0,
    cancelledCount: 0,
    returnedCount: 0,
    pendingCollectionCount: 0,
    returnHoldCount: 0,
    grossOrderValuePaise: 0,
    netRealizedRevenuePaise: 0,
    cancelledPaise: 0,
    cancelledPaidPaise: 0,
    cancelledUnpaidPaise: 0,
    returnedPaise: 0,
    pendingCollectionPaise: 0,
    returnHoldPaise: 0,
    taxableValuePaise: 0,
    cgstPaise: 0,
    sgstPaise: 0,
    igstPaise: 0,
    gstTotalPaise: 0,
    shippingCollectedPaise: 0,
    discountsGrantedPaise: 0,
    reversedTaxablePaise: 0,
    reversedGstPaise: 0,
  };

  for (const c of list) {
    totals.grossOrderValuePaise += c.grossPaise;
    totals.netRealizedRevenuePaise += c.realizedPaise;
    totals.cancelledPaise += c.cancelledPaise;
    totals.cancelledPaidPaise += c.cancelledPaidPaise;
    totals.cancelledUnpaidPaise += c.cancelledUnpaidPaise;
    totals.returnedPaise += c.returnedPaise;
    totals.pendingCollectionPaise += c.pendingCollectionPaise;
    totals.returnHoldPaise += c.returnHoldPaise;
    totals.taxableValuePaise += c.taxableValuePaise;
    totals.cgstPaise += c.cgstPaise;
    totals.sgstPaise += c.sgstPaise;
    totals.igstPaise += c.igstPaise;
    totals.gstTotalPaise += c.gstTotalPaise;
    totals.shippingCollectedPaise += c.shippingPaise;
    totals.discountsGrantedPaise += c.discountPaise;
    totals.reversedTaxablePaise += c.reversedTaxablePaise;
    totals.reversedGstPaise += c.reversedGstPaise;

    if (c.realizedPaise > 0) totals.realizedCount += 1;
    if (c.cancelledPaise > 0) totals.cancelledCount += 1;
    if (c.returnedPaise > 0) totals.returnedCount += 1;
    if (c.pendingCollectionPaise > 0) totals.pendingCollectionCount += 1;
    if (c.hasPendingReturnRequest) totals.returnHoldCount += 1;
  }

  return totals;
}

export async function getAdminAnalyticsData(
  preset = "30d",
  fromStr?: string | null,
  toStr?: string | null,
  options?: AnalyticsDateOptions
) {
  const rangeResolved = resolveDateRange(preset, fromStr, toStr, options);
  const { from, to } = rangeResolved;
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const activeCutoff = new Date(now.getTime() - 5 * 60 * 1000);

  // Determine 12-month schedule window (Financial Year Apr–Mar if preset=fy, else Jan–Dec of target/range year)
  const parsedYear = Number(options?.year);
  const scheduleBaseYear =
    Number.isInteger(parsedYear) && parsedYear >= 2020 && parsedYear <= 2100
      ? parsedYear
      : from.getFullYear();
  const isFyMode = preset === "fy";
  const scheduleStart = isFyMode
    ? new Date(scheduleBaseYear, 3, 1, 0, 0, 0, 0)
    : new Date(scheduleBaseYear, 0, 1, 0, 0, 0, 0);
  const scheduleEnd = isFyMode
    ? new Date(scheduleBaseYear + 1, 2, 31, 23, 59, 59, 999)
    : new Date(scheduleBaseYear, 11, 31, 23, 59, 59, 999);

  const orderAccountingSelect = {
    id: true,
    orderNumber: true,
    customerName: true,
    guestPhone: true,
    orderChannel: true,
    storeCity: true,
    shippingAddress: true,
    subtotalPaise: true,
    discountPaise: true,
    shippingPaise: true,
    gstTotalPaise: true,
    cgstPaise: true,
    sgstPaise: true,
    igstPaise: true,
    totalPaise: true,
    paymentMethod: true,
    paymentStatus: true,
    orderStatus: true,
    createdAt: true,
    returnRequests: {
      select: {
        id: true,
        type: true,
        status: true,
        refundAmountPaise: true,
      },
    },
  } as const;

  // Same date window 1 year prior for YoY restock demand comparison
  const prevFrom = new Date(from);
  prevFrom.setFullYear(from.getFullYear() - 1);
  const prevTo = new Date(to);
  prevTo.setFullYear(to.getFullYear() - 1);

  const [
    allOrdersForTotals,
    scheduleOrdersRaw,
    totalCustomers,
    newCustomersInRange,
    activeVisitorsCount,
    totalActiveVariantsCount,
    lowStockCount,
    outOfStockCount,
    lowStockVariants,
    outOfStockVariants,
    rangeOrderItems,
    rangeDemandItems,
    prevYearDemandItems,
    allActiveVariants,
    allExpenses,
    siteSettings,
  ] = await Promise.all([
    prisma.order.findMany({
      orderBy: { createdAt: "desc" },
      select: orderAccountingSelect,
    }),
    prisma.order.findMany({
      where: { createdAt: { gte: scheduleStart, lte: scheduleEnd } },
      orderBy: { createdAt: "asc" },
      select: orderAccountingSelect,
    }),
    prisma.user.count({ where: { role: UserRole.CUSTOMER } }),
    prisma.user.count({
      where: { role: UserRole.CUSTOMER, createdAt: { gte: from, lte: to } },
    }),
    prisma.activeVisitor.count({ where: { lastSeenAt: { gte: activeCutoff } } }),
    prisma.productVariant.count({ where: { isActive: true } }),
    prisma.productVariant.count({ where: { isActive: true, stock: { gt: 0, lte: 5 } } }),
    prisma.productVariant.count({ where: { isActive: true, stock: { lte: 0 } } }),
    prisma.productVariant.findMany({
      where: { isActive: true, stock: { gt: 0, lte: 5 } },
      include: { product: { select: { id: true, name: true, slug: true } } },
      orderBy: { stock: "asc" },
      take: 15,
    }),
    prisma.productVariant.findMany({
      where: { isActive: true, stock: { lte: 0 } },
      include: { product: { select: { id: true, name: true, slug: true } } },
      take: 15,
    }),
    prisma.orderItem.findMany({
      where: {
        order: {
          createdAt: { gte: from, lte: to },
          orderStatus: { notIn: [OrderStatus.CANCELLED, OrderStatus.RETURNED] },
          paymentStatus: PaymentStatus.PAID,
        },
      },
      select: {
        productId: true,
        productName: true,
        quantity: true,
        lineTotalPaise: true,
        orderId: true,
        product: {
          select: {
            category: {
              select: {
                name: true,
                parent: { select: { name: true } },
              },
            },
          },
        },
      },
    }),
    prisma.orderItem.findMany({
      where: {
        order: {
          createdAt: { gte: from, lte: to },
          orderStatus: { notIn: [OrderStatus.CANCELLED, OrderStatus.RETURNED] },
        },
      },
      select: {
        productId: true,
        productName: true,
        variantId: true,
        sku: true,
        size: true,
        colorName: true,
        quantity: true,
        lineTotalPaise: true,
      },
    }),
    prisma.orderItem.findMany({
      where: {
        order: {
          createdAt: { gte: prevFrom, lte: prevTo },
          orderStatus: { notIn: [OrderStatus.CANCELLED, OrderStatus.RETURNED] },
        },
      },
      select: {
        productId: true,
        productName: true,
        variantId: true,
        sku: true,
        size: true,
        colorName: true,
        quantity: true,
        lineTotalPaise: true,
      },
    }),
    prisma.productVariant.findMany({
      where: { isActive: true },
      select: {
        id: true,
        productId: true,
        sku: true,
        size: true,
        colorName: true,
        colorHex: true,
        stock: true,
        product: { select: { name: true } },
      },
    }),
    prisma.businessExpense.findMany({
      orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
    }),
    prisma.siteSetting.findUnique({ where: { id: "default" } }),
  ]);

  const allClassified = allOrdersForTotals.map(classifyOrderAccounting);
  const lifetimeTotals = summarizeClassified(allClassified);

  const todayClassified = allClassified.filter((c) => c.order.createdAt >= startOfToday);
  const todayTotals = summarizeClassified(todayClassified);

  const thisMonthClassified = allClassified.filter((c) => c.order.createdAt >= startOfMonth);
  const thisMonthTotals = summarizeClassified(thisMonthClassified);

  const rangeClassified = allClassified.filter(
    (c) => c.order.createdAt >= from && c.order.createdAt <= to
  );
  const rangeTotals = summarizeClassified(rangeClassified);

  const aovPaise =
    rangeTotals.realizedCount > 0
      ? Math.round(rangeTotals.netRealizedRevenuePaise / rangeTotals.realizedCount)
      : 0;

  const statusCounts = {
    pending: rangeClassified.filter(
      (c) =>
        c.order.orderStatus === OrderStatus.PENDING ||
        c.order.orderStatus === OrderStatus.CONFIRMED
    ).length,
    processing: rangeClassified.filter((c) => c.order.orderStatus === OrderStatus.PROCESSING)
      .length,
    shipped: rangeClassified.filter(
      (c) =>
        c.order.orderStatus === OrderStatus.SHIPPED ||
        c.order.orderStatus === OrderStatus.OUT_FOR_DELIVERY
    ).length,
    delivered: rangeClassified.filter((c) => c.order.orderStatus === OrderStatus.DELIVERED)
      .length,
    cancelled: rangeTotals.cancelledCount,
    returned: rangeClassified.filter(
      (c) =>
        c.order.orderStatus === OrderStatus.RETURNED ||
        c.order.paymentStatus === PaymentStatus.REFUNDED
    ).length,
  };

  // Daily net realized revenue series
  const dailyMap = new Map<
    string,
    {
      revenuePaise: number;
      grossPaise: number;
      cancelledPaise: number;
      returnedPaise: number;
      orderCount: number;
    }
  >();
  for (const c of rangeClassified) {
    const dayKey = c.order.createdAt.toISOString().slice(0, 10);
    const prev = dailyMap.get(dayKey) || {
      revenuePaise: 0,
      grossPaise: 0,
      cancelledPaise: 0,
      returnedPaise: 0,
      orderCount: 0,
    };
    dailyMap.set(dayKey, {
      revenuePaise: prev.revenuePaise + c.realizedPaise,
      grossPaise: prev.grossPaise + c.grossPaise,
      cancelledPaise: prev.cancelledPaise + c.cancelledPaise,
      returnedPaise: prev.returnedPaise + c.returnedPaise,
      orderCount: prev.orderCount + 1,
    });
  }
  const revenueSeries = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, stats]) => ({
      date,
      revenuePaise: stats.revenuePaise,
      grossPaise: stats.grossPaise,
      cancelledPaise: stats.cancelledPaise,
      returnedPaise: stats.returnedPaise,
      orderCount: stats.orderCount,
    }));

  // Payment method distribution across realized / active paid orders in range
  const paymentMap = new Map<string, { count: number; revenuePaise: number }>();
  for (const c of rangeClassified) {
    if (c.realizedPaise <= 0) continue;
    const key = c.order.paymentMethod;
    const prev = paymentMap.get(key) || { count: 0, revenuePaise: 0 };
    paymentMap.set(key, {
      count: prev.count + 1,
      revenuePaise: prev.revenuePaise + c.realizedPaise,
    });
  }
  const paymentBreakdown = Array.from(paymentMap.entries()).map(([method, s]) => ({
    method,
    count: s.count,
    revenuePaise: s.revenuePaise,
  }));

  // Channel distribution (ONLINE vs WALK_IN vs WHATSAPP_MANUAL)
  const channelMap = new Map<
    string,
    { orderCount: number; netRealizedPaise: number; cancelledPaise: number; returnedPaise: number }
  >();
  for (const c of rangeClassified) {
    const ch = c.order.orderChannel || "ONLINE";
    const prev = channelMap.get(ch) || {
      orderCount: 0,
      netRealizedPaise: 0,
      cancelledPaise: 0,
      returnedPaise: 0,
    };
    channelMap.set(ch, {
      orderCount: prev.orderCount + 1,
      netRealizedPaise: prev.netRealizedPaise + c.realizedPaise,
      cancelledPaise: prev.cancelledPaise + c.cancelledPaise,
      returnedPaise: prev.returnedPaise + c.returnedPaise,
    });
  }
  const channelBreakdown = Array.from(channelMap.entries()).map(([channel, s]) => ({
    channel,
    ...s,
  }));

  // Best-sellers & category breakdown strictly from settled realized orders
  const orderRealizedRatioMap = new Map<string, number>();
  for (const c of rangeClassified) {
    orderRealizedRatioMap.set(
      c.order.id,
      c.grossPaise > 0 ? c.realizedPaise / c.grossPaise : 0
    );
  }

  const bestSellerMap = new Map<
    string,
    { productId: string; productName: string; unitsSold: number; revenuePaise: number }
  >();
  const categoryMap = new Map<string, { unitsSold: number; revenuePaise: number }>();

  for (const item of rangeOrderItems) {
    const ratio = orderRealizedRatioMap.get(item.orderId) ?? 1;
    if (ratio <= 0) continue;
    const itemNet = Math.round(item.lineTotalPaise * ratio);

    const prevBest = bestSellerMap.get(item.productId) || {
      productId: item.productId,
      productName: item.productName,
      unitsSold: 0,
      revenuePaise: 0,
    };
    bestSellerMap.set(item.productId, {
      ...prevBest,
      unitsSold: prevBest.unitsSold + item.quantity,
      revenuePaise: prevBest.revenuePaise + itemNet,
    });

    const catName =
      item.product?.category?.parent?.name ||
      item.product?.category?.name ||
      "Other";
    const prevCat = categoryMap.get(catName) || { unitsSold: 0, revenuePaise: 0 };
    categoryMap.set(catName, {
      unitsSold: prevCat.unitsSold + item.quantity,
      revenuePaise: prevCat.revenuePaise + itemNet,
    });
  }

  const bestSellers = Array.from(bestSellerMap.values())
    .sort((a, b) => b.unitsSold - a.unitsSold || b.revenuePaise - a.revenuePaise)
    .slice(0, 6);

  const categoryBreakdown = Array.from(categoryMap.entries())
    .map(([categoryName, s]) => ({
      categoryName,
      unitsSold: s.unitsSold,
      revenuePaise: s.revenuePaise,
    }))
    .sort((a, b) => b.revenuePaise - a.revenuePaise);

  // 12-Month Schedule for Annual / Financial Year Tax Filing review (includes Expenses & Net Profit)
  const scheduleClassified = scheduleOrdersRaw.map(classifyOrderAccounting);
  const monthlySchedule: Array<
    AccountingTotals & {
      monthKey: string;
      monthLabel: string;
      expensesPaise: number;
      gstInputPaise: number;
      netProfitPaise: number;
    }
  > = [];
  for (let i = 0; i < 12; i++) {
    const monthDate = isFyMode
      ? new Date(scheduleBaseYear, 3 + i, 1)
      : new Date(scheduleBaseYear, i, 1);
    const mStart = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1, 0, 0, 0, 0);
    const mEnd = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0, 23, 59, 59, 999);
    const monthOrders = scheduleClassified.filter(
      (c) => c.order.createdAt >= mStart && c.order.createdAt <= mEnd
    );
    const summary = summarizeClassified(monthOrders);
    const monthExp = allExpenses.filter(
      (ex) => ex.expenseDate >= mStart && ex.expenseDate <= mEnd
    );
    const expensesPaise = monthExp.reduce((s, ex) => s + ex.amountPaise, 0);
    const gstInputPaise = monthExp.reduce((s, ex) => s + ex.gstPaidPaise, 0);
    const monthKey = `${monthDate.getFullYear()}-${String(monthDate.getMonth() + 1).padStart(2, "0")}`;
    const monthLabel = monthDate.toLocaleDateString("en-IN", {
      month: "short",
      year: "numeric",
    });
    monthlySchedule.push({
      monthKey,
      monthLabel,
      ...summary,
      expensesPaise,
      gstInputPaise,
      netProfitPaise: summary.netRealizedRevenuePaise - expensesPaise,
    });
  }

  // Ledger rows for CA / Tax Filing Statement preview & exports
  const statementLedger = rangeClassified.map((c) => ({
    id: c.order.id,
    orderNumber: c.order.orderNumber,
    invoiceNumber: `INV-${c.order.orderNumber}`,
    createdAt: c.order.createdAt.toISOString(),
    customerName: c.order.customerName,
    customerState: c.customerState,
    orderChannel: c.order.orderChannel,
    paymentMethod: c.order.paymentMethod,
    paymentStatus: c.order.paymentStatus,
    orderStatus: c.order.orderStatus,
    outcome: c.outcome,
    grossPaise: c.grossPaise,
    discountPaise: c.discountPaise,
    shippingPaise: c.shippingPaise,
    taxableValuePaise: c.taxableValuePaise,
    cgstPaise: c.cgstPaise,
    sgstPaise: c.sgstPaise,
    igstPaise: c.igstPaise,
    gstTotalPaise: c.gstTotalPaise,
    cancelledPaise: c.cancelledPaise,
    returnedPaise: c.returnedPaise,
    pendingCollectionPaise: c.pendingCollectionPaise,
    netRealizedPaise: c.realizedPaise,
    reversedGstPaise: c.reversedGstPaise,
  }));

  const recentTransactions = rangeClassified.slice(0, 20).map((c) => ({
    id: c.order.id,
    orderNumber: c.order.orderNumber,
    customerName: c.order.customerName,
    totalPaise: c.grossPaise,
    netRealizedPaise: c.realizedPaise,
    cancelledPaise: c.cancelledPaise,
    returnedPaise: c.returnedPaise,
    pendingCollectionPaise: c.pendingCollectionPaise,
    outcome: c.outcome,
    paymentMethod: c.order.paymentMethod,
    paymentStatus: c.order.paymentStatus,
    orderStatus: c.order.orderStatus,
    createdAt: c.order.createdAt,
  }));

  const healthyStockCount = Math.max(0, totalActiveVariantsCount - lowStockCount - outOfStockCount);
  const themeConfig = (siteSettings?.themeConfig as Record<string, unknown>) || {};

  // Fast-Moving Products, Sizes, Colours & Exact SKUs (+ Same Period Last Year YoY Restock Guide)
  const productStockMap = new Map<string, number>();
  const sizeStockMap = new Map<string, number>();
  const colorStockMap = new Map<string, { name: string; hex: string; stock: number }>();
  const variantStockById = new Map<string, number>();
  const variantHexBySku = new Map<string, string>();
  const variantStockBySku = new Map<string, number>();

  for (const v of allActiveVariants) {
    productStockMap.set(v.productId, (productStockMap.get(v.productId) || 0) + v.stock);
    const szKey = v.size.trim().toUpperCase();
    sizeStockMap.set(szKey, (sizeStockMap.get(szKey) || 0) + v.stock);
    const colKey = v.colorName.trim().toLowerCase();
    const prevCol = colorStockMap.get(colKey);
    colorStockMap.set(colKey, {
      name: prevCol?.name || v.colorName.trim(),
      hex: prevCol?.hex || v.colorHex,
      stock: (prevCol?.stock || 0) + v.stock,
    });
    variantStockById.set(v.id, v.stock);
    variantStockBySku.set(v.sku.toUpperCase(), v.stock);
    variantHexBySku.set(v.sku.toUpperCase(), v.colorHex);
  }

  const sizeCurr = new Map<string, number>();
  const sizePrev = new Map<string, number>();
  const colorCurr = new Map<string, { name: string; units: number }>();
  const colorPrev = new Map<string, { name: string; units: number }>();
  const prodCurr = new Map<string, { name: string; units: number; revPaise: number }>();
  const prodPrev = new Map<string, { name: string; units: number }>();
  const varCurr = new Map<
    string,
    {
      variantId: string;
      sku: string;
      productName: string;
      colorName: string;
      colorHex: string;
      size: string;
      units: number;
    }
  >();
  const varPrev = new Map<string, number>();

  let totalCurrUnits = 0;
  for (const item of rangeDemandItems) {
    totalCurrUnits += item.quantity;
    const sz = item.size.trim().toUpperCase();
    sizeCurr.set(sz, (sizeCurr.get(sz) || 0) + item.quantity);

    const colKey = item.colorName.trim().toLowerCase();
    const pc = colorCurr.get(colKey);
    colorCurr.set(colKey, {
      name: pc?.name || item.colorName.trim(),
      units: (pc?.units || 0) + item.quantity,
    });

    const pp = prodCurr.get(item.productId);
    prodCurr.set(item.productId, {
      name: pp?.name || item.productName,
      units: (pp?.units || 0) + item.quantity,
      revPaise: (pp?.revPaise || 0) + item.lineTotalPaise,
    });

    const vKey = item.sku.toUpperCase();
    const pv = varCurr.get(vKey);
    const matchedColorHex =
      variantHexBySku.get(vKey) || colorStockMap.get(colKey)?.hex || "#141413";
    varCurr.set(vKey, {
      variantId: item.variantId,
      sku: item.sku,
      productName: item.productName,
      colorName: item.colorName,
      colorHex: matchedColorHex,
      size: sz,
      units: (pv?.units || 0) + item.quantity,
    });
  }

  let totalPrevUnits = 0;
  for (const item of prevYearDemandItems) {
    totalPrevUnits += item.quantity;
    const sz = item.size.trim().toUpperCase();
    sizePrev.set(sz, (sizePrev.get(sz) || 0) + item.quantity);

    const colKey = item.colorName.trim().toLowerCase();
    const pc = colorPrev.get(colKey);
    colorPrev.set(colKey, {
      name: pc?.name || item.colorName.trim(),
      units: (pc?.units || 0) + item.quantity,
    });

    const pp = prodPrev.get(item.productId);
    prodPrev.set(item.productId, {
      name: pp?.name || item.productName,
      units: (pp?.units || 0) + item.quantity,
    });

    const vKey = item.sku.toUpperCase();
    varPrev.set(vKey, (varPrev.get(vKey) || 0) + item.quantity);
  }

  const allSizeKeys = Array.from(new Set([...sizeCurr.keys(), ...sizePrev.keys()]));
  const fastMovingSizes = allSizeKeys
    .map((size) => {
      const unitsSold = sizeCurr.get(size) || 0;
      const prevYearUnitsSold = sizePrev.get(size) || 0;
      const stockLeft = sizeStockMap.get(size) || 0;
      const targetDemand = Math.max(unitsSold, prevYearUnitsSold);
      return {
        size,
        unitsSold,
        sharePct: totalCurrUnits > 0 ? Math.round((unitsSold / totalCurrUnits) * 100) : 0,
        prevYearUnitsSold,
        prevYearSharePct: totalPrevUnits > 0 ? Math.round((prevYearUnitsSold / totalPrevUnits) * 100) : 0,
        stockLeft,
        recommendedRestock: Math.max(0, targetDemand - stockLeft),
      };
    })
    .sort((a, b) => b.unitsSold - a.unitsSold || b.prevYearUnitsSold - a.prevYearUnitsSold);

  const allColorKeys = Array.from(new Set([...colorCurr.keys(), ...colorPrev.keys()]));
  const fastMovingColors = allColorKeys
    .map((colKey) => {
      const unitsSold = colorCurr.get(colKey)?.units || 0;
      const prevYearUnitsSold = colorPrev.get(colKey)?.units || 0;
      const info = colorStockMap.get(colKey);
      const colorName = info?.name || colorCurr.get(colKey)?.name || colorPrev.get(colKey)?.name || colKey;
      const colorHex = info?.hex || "#141413";
      const stockLeft = info?.stock || 0;
      const targetDemand = Math.max(unitsSold, prevYearUnitsSold);
      return {
        colorName,
        colorHex,
        unitsSold,
        sharePct: totalCurrUnits > 0 ? Math.round((unitsSold / totalCurrUnits) * 100) : 0,
        prevYearUnitsSold,
        prevYearSharePct: totalPrevUnits > 0 ? Math.round((prevYearUnitsSold / totalPrevUnits) * 100) : 0,
        stockLeft,
        recommendedRestock: Math.max(0, targetDemand - stockLeft),
      };
    })
    .sort((a, b) => b.unitsSold - a.unitsSold || b.prevYearUnitsSold - a.prevYearUnitsSold)
    .slice(0, 10);

  const allProdIds = Array.from(new Set([...prodCurr.keys(), ...prodPrev.keys()]));
  const fastMovingProducts = allProdIds
    .map((productId) => {
      const c = prodCurr.get(productId);
      const p = prodPrev.get(productId);
      const unitsSold = c?.units || 0;
      const prevYearUnitsSold = p?.units || 0;
      const stockLeft = productStockMap.get(productId) || 0;
      const targetDemand = Math.max(unitsSold, prevYearUnitsSold);
      return {
        productId,
        productName: c?.name || p?.name || "Product",
        unitsSold,
        prevYearUnitsSold,
        netRevenuePaise: c?.revPaise || 0,
        stockLeft,
        recommendedRestock: Math.max(0, targetDemand - stockLeft),
      };
    })
    .sort((a, b) => b.unitsSold - a.unitsSold || b.prevYearUnitsSold - a.prevYearUnitsSold)
    .slice(0, 10);

  const fastMovingVariants = Array.from(varCurr.entries())
    .map(([vKey, v]) => {
      const prevYearUnitsSold = varPrev.get(vKey) || 0;
      const stockLeft = variantStockById.get(v.variantId) ?? variantStockBySku.get(vKey) ?? 0;
      const targetDemand = Math.max(v.units, prevYearUnitsSold);
      return {
        sku: v.sku,
        productName: v.productName,
        colorName: v.colorName,
        colorHex: v.colorHex,
        size: v.size,
        unitsSold: v.units,
        prevYearUnitsSold,
        stockLeft,
        recommendedRestock: Math.max(0, targetDemand - stockLeft),
      };
    })
    .sort((a, b) => b.unitsSold - a.unitsSold || b.recommendedRestock - a.recommendedRestock)
    .slice(0, 12);

  // Aggregate Business Expenses & Actual Net Profit (Revenue - Expenses)
  const lifetimeExpensesPaise = allExpenses.reduce((s, ex) => s + ex.amountPaise, 0);
  const todayExpensesPaise = allExpenses
    .filter((ex) => ex.expenseDate >= startOfToday)
    .reduce((s, ex) => s + ex.amountPaise, 0);
  const monthExpensesPaise = allExpenses
    .filter((ex) => ex.expenseDate >= startOfMonth)
    .reduce((s, ex) => s + ex.amountPaise, 0);
  const rangeExpenses = allExpenses.filter(
    (ex) => ex.expenseDate >= from && ex.expenseDate <= to
  );
  const rangeExpensesPaise = rangeExpenses.reduce((s, ex) => s + ex.amountPaise, 0);
  const rangeGstInputPaise = rangeExpenses.reduce((s, ex) => s + ex.gstPaidPaise, 0);
  const actualNetProfitPaise = rangeTotals.netRealizedRevenuePaise - rangeExpensesPaise;
  const lifetimeNetProfitPaise = lifetimeTotals.netRealizedRevenuePaise - lifetimeExpensesPaise;
  const profitMarginPct =
    rangeTotals.netRealizedRevenuePaise > 0
      ? Number(((actualNetProfitPaise / rangeTotals.netRealizedRevenuePaise) * 100).toFixed(1))
      : rangeExpensesPaise > 0
      ? -100
      : 0;

  const expenseCategoryMap = new Map<
    string,
    { category: string; count: number; amountPaise: number; gstPaidPaise: number }
  >();
  for (const ex of rangeExpenses) {
    const prev = expenseCategoryMap.get(ex.category) || {
      category: ex.category,
      count: 0,
      amountPaise: 0,
      gstPaidPaise: 0,
    };
    expenseCategoryMap.set(ex.category, {
      category: ex.category,
      count: prev.count + 1,
      amountPaise: prev.amountPaise + ex.amountPaise,
      gstPaidPaise: prev.gstPaidPaise + ex.gstPaidPaise,
    });
  }
  const expensesByCategory = Array.from(expenseCategoryMap.values()).sort(
    (a, b) => b.amountPaise - a.amountPaise
  );

  return {
    range: {
      preset,
      label: rangeResolved.label,
      from: from.toISOString(),
      to: to.toISOString(),
      scheduleLabel: isFyMode
        ? `FY ${scheduleBaseYear}-${String(scheduleBaseYear + 1).slice(-2)}`
        : `Year ${scheduleBaseYear}`,
    },
    seller: {
      storeName: siteSettings?.storeName || "MYTHRIA",
      logoUrl: siteSettings?.logoUrl || null,
      sellerGstin: siteSettings?.sellerGstin || "",
      sellerState: siteSettings?.sellerState || "Tamil Nadu",
      sellerAddress: siteSettings?.sellerAddress || "",
      gstEnabled: Boolean(themeConfig.gstEnabled),
    },
    kpis: {
      // Accurate Net Realized Revenue (excludes cancelled, returned/refunded, and uncollected pending COD)
      totalRevenuePaise: lifetimeTotals.netRealizedRevenuePaise,
      todayRevenuePaise: todayTotals.netRealizedRevenuePaise,
      monthlyRevenuePaise: thisMonthTotals.netRealizedRevenuePaise,
      rangeRevenuePaise: rangeTotals.netRealizedRevenuePaise,
      totalOrders: rangeTotals.orderCount,
      averageOrderValuePaise: aovPaise,
      totalCustomers,
      newCustomers: newCustomersInRange,
      activeVisitors: activeVisitorsCount,
      ...statusCounts,
    },
    accounting: {
      lifetime: lifetimeTotals,
      range: rangeTotals,
    },
    expensesSummary: {
      lifetimeExpensesPaise,
      todayExpensesPaise,
      monthExpensesPaise,
      rangeExpensesPaise,
      rangeGstInputPaise,
      rangeExpenseCount: rangeExpenses.length,
      actualNetProfitPaise,
      lifetimeNetProfitPaise,
      profitMarginPct,
      netGstAfterItcPaise: Math.max(0, rangeTotals.gstTotalPaise - rangeGstInputPaise),
      byCategory: expensesByCategory,
    },
    monthlySchedule,
    statementLedger,
    channelBreakdown,
    revenueSeries,
    paymentBreakdown,
    categoryBreakdown,
    inventoryHealth: {
      healthy: healthyStockCount,
      lowStock: lowStockCount,
      outOfStock: outOfStockCount,
      total: totalActiveVariantsCount,
    },
    bestSellers,
    velocity: {
      prevYearRange: {
        from: prevFrom.toISOString(),
        to: prevTo.toISOString(),
        label: `${prevFrom.toISOString().slice(0, 10)} to ${prevTo.toISOString().slice(0, 10)}`,
      },
      totalCurrentUnits: totalCurrUnits,
      totalPrevYearUnits: totalPrevUnits,
      sizes: fastMovingSizes,
      colors: fastMovingColors,
      products: fastMovingProducts,
      variants: fastMovingVariants,
    },
    lowStockVariants,
    outOfStockVariants,
    recentTransactions,
  };
}

export type AnalyticsPayload = Awaited<ReturnType<typeof getAdminAnalyticsData>>;

export interface AiExecutiveSummary {
  provider: "gemini" | "builtin";
  headline: string;
  overviewParagraph: string;
  highlights: string[];
  actionItems: string[];
  generatedAt: string;
}

function buildDeterministicSummary(
  data: AnalyticsPayload,
  question?: string
): AiExecutiveSummary {
  const { kpis, accounting, bestSellers, lowStockVariants, outOfStockVariants } = data;
  const r = accounting.range;
  const topSeller = bestSellers[0];
  const openQueue = kpis.pending + kpis.processing;
  const qLower = (question || "").toLowerCase();

  let headline = `Net realized revenue of ${formatINR(r.netRealizedRevenuePaise)} across ${kpis.totalOrders} order(s) (${data.range.label})`;
  if (qLower.includes("stock") || qLower.includes("inventory")) {
    headline = `Inventory Watch: ${outOfStockVariants.length} out-of-stock & ${lowStockVariants.length} low-stock variant(s)`;
  } else if (qLower.includes("order") || qLower.includes("backlog") || qLower.includes("fulfill")) {
    headline = `Fulfillment Pulse: ${openQueue} order(s) awaiting dispatch, ${kpis.shipped} in transit`;
  }

  const overviewParagraph = [
    `Lifetime net realized revenue stands at ${formatINR(kpis.totalRevenuePaise)}, with ${formatINR(
      kpis.monthlyRevenuePaise
    )} this month and ${formatINR(kpis.todayRevenuePaise)} today.`,
    `In ${data.range.label}, gross orders placed totalled ${formatINR(
      r.grossOrderValuePaise
    )}, less ${formatINR(r.cancelledPaise)} cancelled (${r.cancelledCount}), ${formatINR(
      r.returnedPaise
    )} returned/refunded (${r.returnedCount}), and ${formatINR(
      r.pendingCollectionPaise
    )} awaiting COD/payment collection (${r.pendingCollectionCount}), yielding ${formatINR(
      r.netRealizedRevenuePaise
    )} net realized revenue.`,
    topSeller
      ? `Top-performing style is "${topSeller.productName}" (${topSeller.unitsSold} unit(s), ${formatINR(
          topSeller.revenuePaise
        )}).`
      : `No net realized units were recorded in this window.`,
  ].join(" ");

  const highlights: string[] = [
    `Net Realized Revenue: ${formatINR(r.netRealizedRevenuePaise)} · Gross: ${formatINR(
      r.grossOrderValuePaise
    )} · AOV: ${formatINR(kpis.averageOrderValuePaise)}`,
    `Deductions: Cancelled ${formatINR(r.cancelledPaise)} (${r.cancelledCount}) · Returned/Refunded ${formatINR(
      r.returnedPaise
    )} (${r.returnedCount}) · Pending COD ${formatINR(r.pendingCollectionPaise)}`,
    `Tax Position: Net Taxable ${formatINR(r.taxableValuePaise)} · Output GST ${formatINR(
      r.gstTotalPaise
    )} (CGST ${formatINR(r.cgstPaise)}, SGST ${formatINR(r.sgstPaise)}, IGST ${formatINR(r.igstPaise)})`,
    topSeller
      ? `Best Seller: ${topSeller.productName} (${topSeller.unitsSold} sold · ${formatINR(
          topSeller.revenuePaise
        )})`
      : "Best Seller: Waiting for sales in the selected window",
  ];

  const actionItems: string[] = [];
  if (r.returnHoldCount > 0) {
    actionItems.push(
      `Review ${r.returnHoldCount} open return request(s) holding ${formatINR(r.returnHoldPaise)} in Orders & Returns.`
    );
  }
  if (openQueue > 0) {
    actionItems.push(
      `Dispatch ${openQueue} pending/processing order(s) from Orders & Returns.`
    );
  }
  if (outOfStockVariants.length > 0) {
    actionItems.push(
      `Restock ${outOfStockVariants.length} out-of-stock SKU(s), starting with ${outOfStockVariants
        .slice(0, 2)
        .map((v) => `${v.product.name} (${v.size})`)
        .join(", ")}.`
    );
  }
  if (actionItems.length === 0) {
    actionItems.push("All revenue accounts, fulfillment queues, and inventory levels look healthy.");
  }

  return {
    provider: "builtin",
    headline,
    overviewParagraph,
    highlights,
    actionItems,
    generatedAt: new Date().toISOString(),
  };
}

export async function generateAiExecutiveSummary(
  data: AnalyticsPayload,
  question?: string
): Promise<AiExecutiveSummary> {
  const apiKey = getServerEnv().GEMINI_API_KEY;
  if (!apiKey) {
    return buildDeterministicSummary(data, question);
  }

  try {
    const compactContext = {
      range: data.range,
      kpis: data.kpis,
      accounting: data.accounting.range,
      bestSellers: data.bestSellers,
      lowStock: data.lowStockVariants.map((v) => ({
        product: v.product.name,
        sku: v.sku,
        size: v.size,
        stock: v.stock,
      })),
      outOfStock: data.outOfStockVariants.map((v) => ({
        product: v.product.name,
        sku: v.sku,
        size: v.size,
      })),
    };

    const prompt = `You are the executive retail analyst AI for MYTHRIA, a contemporary Indian fashion e-commerce brand.
All money amounts in JSON are in Indian Paise (divide by 100 for INR ₹).
User focus question: "${question || "Provide a concise executive business summary with highlights and recommended next actions."}"
Real PostgreSQL snapshot:
${JSON.stringify(compactContext)}

Respond ONLY with valid JSON matching this schema:
{
  "headline": "short 1-sentence executive headline",
  "overviewParagraph": "2-3 sentence summary using exact INR figures from the snapshot",
  "highlights": ["bullet 1", "bullet 2", "bullet 3", "bullet 4"],
  "actionItems": ["action 1", "action 2", "action 3"]
}`;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
        apiKey
      )}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json" },
        }),
      }
    );

    if (!res.ok) {
      return buildDeterministicSummary(data, question);
    }

    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return buildDeterministicSummary(data, question);

    const parsed = JSON.parse(rawText) as {
      headline: string;
      overviewParagraph: string;
      highlights: string[];
      actionItems: string[];
    };

    return {
      provider: "gemini",
      headline: parsed.headline,
      overviewParagraph: parsed.overviewParagraph,
      highlights: parsed.highlights || [],
      actionItems: parsed.actionItems || [],
      generatedAt: new Date().toISOString(),
    };
  } catch (err) {
    console.warn("Gemini summary fallback triggered:", err);
    return buildDeterministicSummary(data, question);
  }
}
