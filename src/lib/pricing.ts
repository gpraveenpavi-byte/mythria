import { CustomerEligibility, DiscountType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { computeInclusiveGst } from "@/lib/gst";

export interface PricedLineItem {
  variantId: string;
  productId: string;
  categoryId: string;
  productName: string;
  slug: string;
  sku: string;
  size: string;
  colorName: string;
  colorHex: string;
  imageUrl: string | null;
  quantity: number;
  availableStock: number;
  unitOriginalPaise: number;
  unitSellingPaise: number;
  lineTotalPaise: number;
  gstRateOverride: number | null;
  gstRate: number;
  gstPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
}

export interface CartPricingSummary {
  items: PricedLineItem[];
  subtotalPaise: number;
  originalSubtotalPaise: number;
  productSavingsPaise: number;
  couponDiscountPaise: number;
  appliedCouponCode: string | null;
  couponMessage: string | null;
  shippingPaise: number;
  baseShippingPaise: number;
  flatShippingPaise: number;
  freeShippingEnabled: boolean;
  freeShippingThresholdPaise: number;
  codEnabled: boolean;
  codShippingEnabled: boolean;
  codExtraFeePaise: number;
  codShippingFeePaise: number;
  gstTotalPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
}

export async function priceLineItems(params: {
  rawItems: Array<{
    variantId: string;
    quantity: number;
  }>;
  couponCode?: string | null;
  userId?: string | null;
  shippingState?: string;
  paymentMethod?: "RAZORPAY" | "COD";
}): Promise<CartPricingSummary> {
  const settings = await prisma.siteSetting.findUnique({ where: { id: "default" } });
  const themeConfig = (settings?.themeConfig as Record<string, unknown>) || {};
  const gstEnabled = Boolean(themeConfig.gstEnabled);
  const sellerState = settings?.sellerState || "Tamil Nadu";
  const customerState = params.shippingState || sellerState;
  const freeShippingThresholdPaise = settings?.freeShippingThresholdPaise ?? 199900;
  const flatShippingPaise = settings?.flatShippingPaise ?? 9900;
  const freeShippingEnabled = Boolean(themeConfig.freeShippingEnabled);
  const codEnabled = settings?.codEnabled ?? true;
  const codShippingEnabled = Boolean(themeConfig.codShippingEnabled);
  const codExtraFeePaise =
    typeof themeConfig.codExtraFeeRupees === "number" && Number.isFinite(themeConfig.codExtraFeeRupees)
      ? Math.max(0, Math.round(themeConfig.codExtraFeeRupees * 100))
      : 0;
  const paymentMethod = params.paymentMethod || "RAZORPAY";

  if (params.rawItems.length === 0) {
    return {
      items: [],
      subtotalPaise: 0,
      originalSubtotalPaise: 0,
      productSavingsPaise: 0,
      couponDiscountPaise: 0,
      appliedCouponCode: null,
      couponMessage: null,
      shippingPaise: 0,
      baseShippingPaise: 0,
      flatShippingPaise,
      freeShippingEnabled,
      freeShippingThresholdPaise,
      codEnabled,
      codShippingEnabled,
      codExtraFeePaise,
      codShippingFeePaise: 0,
      gstTotalPaise: 0,
      cgstPaise: 0,
      sgstPaise: 0,
      igstPaise: 0,
      totalPaise: 0,
    };
  }

  const variantIds = params.rawItems.map((i) => i.variantId);
  const variants = await prisma.productVariant.findMany({
    where: { id: { in: variantIds }, isActive: true },
    include: {
      product: {
        include: {
          images: { orderBy: { sortOrder: "asc" }, take: 1 },
        },
      },
    },
  });

  const variantMap = new Map(variants.map((v) => [v.id, v]));

  let subtotalPaise = 0;
  let originalSubtotalPaise = 0;

  const baseItems: Array<{
    variantId: string;
    productId: string;
    categoryId: string;
    productName: string;
    slug: string;
    sku: string;
    size: string;
    colorName: string;
    colorHex: string;
    imageUrl: string | null;
    quantity: number;
    availableStock: number;
    unitOriginalPaise: number;
    unitSellingPaise: number;
    lineTotalPaise: number;
    gstRateOverride: number | null;
  }> = [];

  for (const raw of params.rawItems) {
    const v = variantMap.get(raw.variantId);
    if (!v || v.product.status !== "PUBLISHED") continue;
    const availableStock = Math.max(0, v.stock - v.reservedStock);
    const qty = Math.max(1, Math.min(raw.quantity, Math.max(1, availableStock)));
    const unitSelling = v.priceOverridePaise ?? v.product.sellingPricePaise;
    const unitOriginal = Math.max(unitSelling, v.product.originalPricePaise);
    const lineTotal = unitSelling * qty;

    subtotalPaise += lineTotal;
    originalSubtotalPaise += unitOriginal * qty;

    baseItems.push({
      variantId: v.id,
      productId: v.productId,
      categoryId: v.product.categoryId,
      productName: v.product.name,
      slug: v.product.slug,
      sku: v.sku,
      size: v.size,
      colorName: v.colorName,
      colorHex: v.colorHex,
      imageUrl: v.product.images[0]?.url ?? null,
      quantity: qty,
      availableStock,
      unitOriginalPaise: unitOriginal,
      unitSellingPaise: unitSelling,
      lineTotalPaise: lineTotal,
      gstRateOverride: v.product.gstRateOverride,
    });
  }

  // Validate coupon if supplied
  let couponDiscountPaise = 0;
  let appliedCouponCode: string | null = null;
  let couponMessage: string | null = null;

  if (params.couponCode && params.couponCode.trim()) {
    const code = params.couponCode.trim().toUpperCase();
    const now = new Date();
    const coupon = await prisma.coupon.findUnique({ where: { code } });

    if (!coupon || !coupon.isActive || coupon.startsAt > now || coupon.endsAt < now) {
      couponMessage = "Coupon code is invalid or expired.";
    } else if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
      couponMessage = "Coupon usage limit has been reached.";
    } else if (
      coupon.customerEligibility === CustomerEligibility.REGISTERED_ONLY &&
      !params.userId
    ) {
      couponMessage = "Please sign in to apply this coupon.";
    } else {
      let eligible = true;

      if (coupon.customerEligibility === CustomerEligibility.NEW_CUSTOMERS) {
        if (params.userId) {
          const priorOrders = await prisma.order.count({
            where: { userId: params.userId, orderStatus: { not: "CANCELLED" } },
          });
          if (priorOrders > 0) {
            eligible = false;
            couponMessage = "This coupon is valid only on first-time orders.";
          }
        }
      }

      if (eligible && params.userId && coupon.perUserLimit > 0) {
        const userUses = await prisma.order.count({
          where: {
            userId: params.userId,
            couponCode: code,
            orderStatus: { not: "CANCELLED" },
          },
        });
        if (userUses >= coupon.perUserLimit) {
          eligible = false;
          couponMessage = "You have already used this coupon the maximum number of times.";
        }
      }

      if (eligible) {
        const eligibleSubtotal = baseItems
          .filter((item) => {
            const catMatch =
              coupon.applicableCategoryIds.length === 0 ||
              coupon.applicableCategoryIds.includes(item.categoryId);
            const prodMatch =
              coupon.applicableProductIds.length === 0 ||
              coupon.applicableProductIds.includes(item.productId);
            return catMatch && prodMatch;
          })
          .reduce((acc, item) => acc + item.lineTotalPaise, 0);

        if (eligibleSubtotal <= 0) {
          couponMessage = "This coupon is not applicable to the items in your bag.";
        } else if (eligibleSubtotal < coupon.minOrderPaise) {
          const minRupees = Math.ceil(coupon.minOrderPaise / 100);
          couponMessage = `Minimum order of ₹${minRupees} required for ${code}.`;
        } else {
          if (coupon.discountType === DiscountType.PERCENTAGE) {
            couponDiscountPaise = Math.round((eligibleSubtotal * coupon.discountValue) / 100);
            if (coupon.maxDiscountPaise !== null) {
              couponDiscountPaise = Math.min(couponDiscountPaise, coupon.maxDiscountPaise);
            }
          } else {
            couponDiscountPaise = Math.min(eligibleSubtotal, coupon.discountValue);
          }
          appliedCouponCode = code;
          couponMessage = `${code} applied successfully!`;
        }
      }
    }
  }

  const netMerchandisePaise = Math.max(0, subtotalPaise - couponDiscountPaise);
  const baseShippingPaise =
    subtotalPaise === 0
      ? 0
      : freeShippingEnabled && netMerchandisePaise >= freeShippingThresholdPaise
      ? 0
      : flatShippingPaise;
  const codAddonPaise = subtotalPaise > 0 && codShippingEnabled ? codExtraFeePaise : 0;
  const codShippingFeePaise = baseShippingPaise + codAddonPaise;
  const shippingPaise = paymentMethod === "COD" ? codShippingFeePaise : baseShippingPaise;

  // Allocate coupon discount proportionally across lines to compute accurate GST
  let gstTotalPaise = 0;
  let cgstPaise = 0;
  let sgstPaise = 0;
  let igstPaise = 0;

  const pricedItems: PricedLineItem[] = baseItems.map((item) => {
    const share = subtotalPaise > 0 ? item.lineTotalPaise / subtotalPaise : 0;
    const lineDiscount = Math.round(couponDiscountPaise * share);
    const netLinePaise = Math.max(0, item.lineTotalPaise - lineDiscount);
    const unitNetPaise = Math.round(netLinePaise / item.quantity);
    const gst = gstEnabled
      ? computeInclusiveGst(
          netLinePaise,
          unitNetPaise,
          sellerState,
          customerState,
          item.gstRateOverride
        )
      : {
          gstRate: 0,
          gstPaise: 0,
          cgstPaise: 0,
          sgstPaise: 0,
          igstPaise: 0,
          taxableValuePaise: netLinePaise,
        };

    gstTotalPaise += gst.gstPaise;
    cgstPaise += gst.cgstPaise;
    sgstPaise += gst.sgstPaise;
    igstPaise += gst.igstPaise;

    return {
      ...item,
      gstRate: gst.gstRate,
      gstPaise: gst.gstPaise,
      cgstPaise: gst.cgstPaise,
      sgstPaise: gst.sgstPaise,
      igstPaise: gst.igstPaise,
    };
  });

  return {
    items: pricedItems,
    subtotalPaise,
    originalSubtotalPaise,
    productSavingsPaise: Math.max(0, originalSubtotalPaise - subtotalPaise),
    couponDiscountPaise,
    appliedCouponCode,
    couponMessage,
    shippingPaise,
    baseShippingPaise,
    flatShippingPaise,
    freeShippingEnabled,
    freeShippingThresholdPaise,
    codEnabled,
    codShippingEnabled,
    codExtraFeePaise,
    codShippingFeePaise,
    gstTotalPaise,
    cgstPaise,
    sgstPaise,
    igstPaise,
    totalPaise: netMerchandisePaise + shippingPaise,
  };
}
