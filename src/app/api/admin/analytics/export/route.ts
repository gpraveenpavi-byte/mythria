import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { requireAdmin } from "@/lib/auth";
import {
  generateAiExecutiveSummary,
  getAdminAnalyticsData,
} from "@/lib/analyticsService";
import { buildOverviewPdfBuffer } from "@/lib/pdfReport";
import { jsonError } from "@/lib/security";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin("analytics:read", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const sp = req.nextUrl.searchParams;
  const format = (sp.get("format") || "xlsx").toLowerCase();
  const preset = sp.get("preset") || "30d";
  const from = sp.get("from");
  const to = sp.get("to");
  const month = sp.get("month");
  const year = sp.get("year");

  const data = await getAdminAnalyticsData(preset, from, to, { month, year });
  const summary = await generateAiExecutiveSummary(data);
  const stamp = new Date().toISOString().slice(0, 10);
  const fileTag = `${preset}${year ? `-${year}` : ""}${month ? `-m${month}` : ""}-${stamp}`;

  if (format === "pdf" || format === "statement-pdf") {
    const pdfBuffer = await buildOverviewPdfBuffer(data, summary);
    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="mythria-tax-statement-${fileTag}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  }

  if (format === "csv") {
    const headers = [
      "Invoice Number",
      "Order Number",
      "Date",
      "Channel",
      "Customer",
      "Place of Supply",
      "Payment Method",
      "Payment Status",
      "Order Status",
      "Accounting Outcome",
      "Gross Order (INR)",
      "Cancelled Deduction (INR)",
      "Return/Refund Deduction (INR)",
      "Pending COD Collection (INR)",
      "Net Realized Revenue (INR)",
      "Net Taxable Value (INR)",
      "CGST (INR)",
      "SGST (INR)",
      "IGST (INR)",
      "Total Output GST (INR)",
      "Shipping (INR)",
      "Discount (INR)",
      "Reversed GST on Cancel/Return (INR)",
    ];
    const rows = data.statementLedger.map((r) => [
      r.invoiceNumber,
      r.orderNumber,
      r.createdAt.slice(0, 10),
      r.orderChannel,
      `"${(r.customerName || "").replace(/"/g, '""')}"`,
      `"${(r.customerState || "").replace(/"/g, '""')}"`,
      r.paymentMethod,
      r.paymentStatus,
      r.orderStatus,
      r.outcome,
      (r.grossPaise / 100).toFixed(2),
      (r.cancelledPaise / 100).toFixed(2),
      (r.returnedPaise / 100).toFixed(2),
      (r.pendingCollectionPaise / 100).toFixed(2),
      (r.netRealizedPaise / 100).toFixed(2),
      (r.taxableValuePaise / 100).toFixed(2),
      (r.cgstPaise / 100).toFixed(2),
      (r.sgstPaise / 100).toFixed(2),
      (r.igstPaise / 100).toFixed(2),
      (r.gstTotalPaise / 100).toFixed(2),
      (r.shippingPaise / 100).toFixed(2),
      (r.discountPaise / 100).toFixed(2),
      (r.reversedGstPaise / 100).toFixed(2),
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="mythria-tax-register-${fileTag}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  // Multi-sheet CA / Tax Filing & Executive Excel (.xlsx) workbook
  const wb = XLSX.utils.book_new();
  const r = data.accounting.range;

  const summaryRows = [
    { Metric: "Store Legal Name", Value: data.seller.storeName },
    { Metric: "Seller GSTIN", Value: data.seller.gstEnabled ? data.seller.sellerGstin : "Unregistered / Non-GST" },
    { Metric: "Seller State", Value: data.seller.sellerState },
    { Metric: "Statement Period", Value: data.range.label },
    { Metric: "Period From", Value: data.range.from.slice(0, 10) },
    { Metric: "Period To", Value: data.range.to.slice(0, 10) },
    { Metric: "Total Orders Placed", Value: r.orderCount },
    { Metric: "Gross Order Value (INR)", Value: r.grossOrderValuePaise / 100 },
    { Metric: "Less: Cancelled Orders Value (INR)", Value: -(r.cancelledPaise / 100) },
    { Metric: "  - Cancelled Prepaid/Refunded (INR)", Value: r.cancelledPaidPaise / 100 },
    { Metric: "  - Cancelled Unpaid/COD (INR)", Value: r.cancelledUnpaidPaise / 100 },
    { Metric: "Less: Returned & Refunded Value (INR)", Value: -(r.returnedPaise / 100) },
    { Metric: "Less: Pending Collection COD/Unpaid (INR)", Value: -(r.pendingCollectionPaise / 100) },
    { Metric: "Open Return Requests At-Risk Hold (INR)", Value: r.returnHoldPaise / 100 },
    { Metric: "NET REALIZED REVENUE (INR)", Value: r.netRealizedRevenuePaise / 100 },
    { Metric: "Less: Total Business Expenses (INR)", Value: -(data.expensesSummary.rangeExpensesPaise / 100) },
    { Metric: "ACTUAL NET PROFIT / LOSS (INR)", Value: data.expensesSummary.actualNetProfitPaise / 100 },
    { Metric: "Net Profit Margin (%)", Value: `${data.expensesSummary.profitMarginPct}%` },
    { Metric: "Net Taxable Goods Value (INR)", Value: r.taxableValuePaise / 100 },
    { Metric: "CGST Output Tax (INR)", Value: r.cgstPaise / 100 },
    { Metric: "SGST Output Tax (INR)", Value: r.sgstPaise / 100 },
    { Metric: "IGST Output Tax (INR)", Value: r.igstPaise / 100 },
    { Metric: "TOTAL OUTPUT GST PAYABLE (INR)", Value: r.gstTotalPaise / 100 },
    { Metric: "Input GST Credit (ITC) on Expenses (INR)", Value: data.expensesSummary.rangeGstInputPaise / 100 },
    { Metric: "Net GST Payable After ITC (INR)", Value: data.expensesSummary.netGstAfterItcPaise / 100 },
    { Metric: "GST Reversed on Cancellations & Returns (INR)", Value: r.reversedGstPaise / 100 },
    { Metric: "Shipping Collected (INR)", Value: r.shippingCollectedPaise / 100 },
    { Metric: "Discounts Granted (INR)", Value: r.discountsGrantedPaise / 100 },
    { Metric: "Lifetime Net Realized Revenue (INR)", Value: data.kpis.totalRevenuePaise / 100 },
    { Metric: "Average Realized Order Value (INR)", Value: data.kpis.averageOrderValuePaise / 100 },
    { Metric: "Executive Audit Summary", Value: summary.overviewParagraph },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), "Revenue & Tax Summary");

  const monthlyRows = data.monthlySchedule.map((m) => ({
    Month: m.monthLabel,
    "Orders Placed": m.orderCount,
    "Realized Orders": m.realizedCount,
    "Cancelled Orders": m.cancelledCount,
    "Returned/Refunded Orders": m.returnedCount,
    "Gross Order Value (INR)": m.grossOrderValuePaise / 100,
    "Cancelled Value (INR)": m.cancelledPaise / 100,
    "Returned/Refunded (INR)": m.returnedPaise / 100,
    "Pending COD (INR)": m.pendingCollectionPaise / 100,
    "Net Realized Revenue (INR)": m.netRealizedRevenuePaise / 100,
    "Business Expenses (INR)": m.expensesPaise / 100,
    "Actual Net Profit (INR)": m.netProfitPaise / 100,
    "Net Taxable Value (INR)": m.taxableValuePaise / 100,
    "CGST (INR)": m.cgstPaise / 100,
    "SGST (INR)": m.sgstPaise / 100,
    "IGST (INR)": m.igstPaise / 100,
    "Total GST (INR)": m.gstTotalPaise / 100,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(monthlyRows), "Monthly Tax Schedule");

  const registerRows = data.statementLedger.map((row) => ({
    "Invoice Number": row.invoiceNumber,
    "Order Number": row.orderNumber,
    Date: row.createdAt.slice(0, 10),
    Channel: row.orderChannel,
    Customer: row.customerName,
    "Place of Supply": row.customerState,
    "Payment Method": row.paymentMethod,
    "Payment Status": row.paymentStatus,
    "Order Status": row.orderStatus,
    Outcome: row.outcome,
    "Gross (INR)": row.grossPaise / 100,
    "Cancelled (INR)": row.cancelledPaise / 100,
    "Returned/Refunded (INR)": row.returnedPaise / 100,
    "Pending COD (INR)": row.pendingCollectionPaise / 100,
    "Net Realized (INR)": row.netRealizedPaise / 100,
    "Taxable Value (INR)": row.taxableValuePaise / 100,
    "CGST (INR)": row.cgstPaise / 100,
    "SGST (INR)": row.sgstPaise / 100,
    "IGST (INR)": row.igstPaise / 100,
    "Total GST (INR)": row.gstTotalPaise / 100,
    "Reversed GST (INR)": row.reversedGstPaise / 100,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(registerRows.length ? registerRows : [{ "Invoice Number": "No orders in range" }]),
    "Sales & GST Register"
  );

  const cancelledReturnedRows = data.statementLedger
    .filter((row) => row.cancelledPaise > 0 || row.returnedPaise > 0)
    .map((row) => ({
      "Order Number": row.orderNumber,
      Date: row.createdAt.slice(0, 10),
      Customer: row.customerName,
      Type: row.outcome,
      "Payment Status": row.paymentStatus,
      "Gross Value (INR)": row.grossPaise / 100,
      "Cancelled Amount (INR)": row.cancelledPaise / 100,
      "Returned/Refunded (INR)": row.returnedPaise / 100,
      "Reversed GST (INR)": row.reversedGstPaise / 100,
    }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      cancelledReturnedRows.length ? cancelledReturnedRows : [{ "Order Number": "No cancellations or returns in period" }]
    ),
    "Cancelled & Returns"
  );

  const dailyRows = data.revenueSeries.map((d) => ({
    Date: d.date,
    Orders: d.orderCount,
    "Gross Placed (INR)": d.grossPaise / 100,
    "Cancelled (INR)": d.cancelledPaise / 100,
    "Returned (INR)": d.returnedPaise / 100,
    "Net Realized (INR)": d.revenuePaise / 100,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(dailyRows.length ? dailyRows : [{ Date: "-", "Net Realized (INR)": 0 }]),
    "Daily Revenue"
  );

  const bestRows = data.bestSellers.map((b) => ({
    Product: b.productName,
    "Units Sold (Net)": b.unitsSold,
    "Net Revenue (INR)": b.revenuePaise / 100,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(bestRows.length ? bestRows : [{ Product: "No realized sales", "Units Sold (Net)": 0, "Net Revenue (INR)": 0 }]),
    "Best Sellers"
  );

  const xlsxBuffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

  return new NextResponse(new Uint8Array(xlsxBuffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="mythria-tax-statement-${fileTag}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
