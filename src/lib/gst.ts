/**
 * Indian GST calculation for apparel & fashion accessories.
 * Selling prices in Indian retail are typically MRP-inclusive of GST;
 * this computes the GST component embedded in (or added to) taxable value
 * and splits CGST/SGST for intra-state vs IGST for inter-state shipments.
 */
export interface GstLineBreakdown {
  gstRate: number;
  gstPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  taxableValuePaise: number;
}

export function resolveApparelGstRate(
  unitNetPaise: number,
  gstRateOverride?: number | null
): number {
  if (typeof gstRateOverride === "number" && gstRateOverride >= 0) {
    return gstRateOverride;
  }
  // Indian GST Council apparel slab: 5% up to ₹1,000, 12% above ₹1,000
  return unitNetPaise <= 100000 ? 5 : 12;
}

export function computeInclusiveGst(
  lineInclusivePaise: number,
  unitNetPaise: number,
  sellerState: string,
  customerState: string,
  gstRateOverride?: number | null
): GstLineBreakdown {
  const gstRate = resolveApparelGstRate(unitNetPaise, gstRateOverride);
  if (lineInclusivePaise <= 0 || gstRate <= 0) {
    return {
      gstRate: 0,
      gstPaise: 0,
      cgstPaise: 0,
      sgstPaise: 0,
      igstPaise: 0,
      taxableValuePaise: lineInclusivePaise,
    };
  }

  const taxableValuePaise = Math.round(lineInclusivePaise / (1 + gstRate / 100));
  const gstPaise = lineInclusivePaise - taxableValuePaise;
  const isIntraState =
    sellerState.trim().toLowerCase() === customerState.trim().toLowerCase();

  if (isIntraState) {
    const cgstPaise = Math.floor(gstPaise / 2);
    const sgstPaise = gstPaise - cgstPaise;
    return {
      gstRate,
      gstPaise,
      cgstPaise,
      sgstPaise,
      igstPaise: 0,
      taxableValuePaise,
    };
  }

  return {
    gstRate,
    gstPaise,
    cgstPaise: 0,
    sgstPaise: 0,
    igstPaise: gstPaise,
    taxableValuePaise,
  };
}
