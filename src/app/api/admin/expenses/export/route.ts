import { NextRequest, NextResponse } from "next/server";
import { ExpenseCategory } from "@prisma/client";
import * as XLSX from "xlsx";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { getAdminAnalyticsData, resolveDateRange } from "@/lib/analyticsService";
import { getExpenseCategoryMeta } from "@/lib/expenseCategories";
import { buildProfitAndLossPdfBuffer } from "@/lib/pdfReport";
import { jsonError } from "@/lib/security";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin("analytics:read", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const sp = req.nextUrl.searchParams;
  const format = (sp.get("format") || "xlsx").toLowerCase();
  const preset = sp.get("preset") || "30d";
  const fromStr = sp.get("from");
  const toStr = sp.get("to");
  const month = sp.get("month");
  const year = sp.get("year");
  const category = sp.get("category") || "";
  const city = sp.get("city") || "";

  const { from, to } = resolveDateRange(preset, fromStr, toStr, { month, year });

  const [analytics, expenses] = await Promise.all([
    getAdminAnalyticsData(preset, fromStr, toStr, { month, year }),
    prisma.businessExpense.findMany({
      where: {
        expenseDate: { gte: from, lte: to },
        ...(category ? { category: category as ExpenseCategory } : {}),
        ...(city ? { storeCity: { equals: city, mode: "insensitive" } } : {}),
      },
      orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
    }),
  ]);

  const stamp = new Date().toISOString().slice(0, 10);
  const tag = `${preset}${year ? `-${year}` : ""}${month ? `-m${month}` : ""}-${stamp}`;

  if (format === "pdf") {
    const pdfBuf = await buildProfitAndLossPdfBuffer(analytics, expenses);
    return new NextResponse(new Uint8Array(pdfBuf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="mythria-profit-loss-${tag}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  }

  if (format === "csv") {
    const headers = [
      "Date",
      "Title",
      "Category",
      "Vendor",
      "Invoice / Bill Ref",
      "Payment Method",
      "Branch / City",
      "Amount Paid (INR)",
      "GST Input Paid ITC (INR)",
      "Notes",
    ];
    const rows = expenses.map((ex) => [
      ex.expenseDate.toISOString().slice(0, 10),
      `"${ex.title.replace(/"/g, '""')}"`,
      `"${getExpenseCategoryMeta(ex.category).label}"`,
      `"${(ex.vendorName || "").replace(/"/g, '""')}"`,
      `"${(ex.invoiceNumber || "").replace(/"/g, '""')}"`,
      ex.paymentMethod,
      `"${(ex.storeCity || "").replace(/"/g, '""')}"`,
      (ex.amountPaise / 100).toFixed(2),
      (ex.gstPaidPaise / 100).toFixed(2),
      `"${(ex.notes || "").replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="mythria-expenses-${tag}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  // Multi-sheet Profit & Loss Comparison Excel (.xlsx)
  const wb = XLSX.utils.book_new();
  const r = analytics.accounting.range;
  const exSum = analytics.expensesSummary;

  const pnlSummaryRows = [
    { LineItem: "Statement Period", Value: analytics.range.label },
    { LineItem: "Gross Orders Placed (INR)", Value: r.grossOrderValuePaise / 100 },
    { LineItem: "Less: Cancelled Orders (INR)", Value: -(r.cancelledPaise / 100) },
    { LineItem: "Less: Returned & Refunded (INR)", Value: -(r.returnedPaise / 100) },
    { LineItem: "Less: Pending COD Collection (INR)", Value: -(r.pendingCollectionPaise / 100) },
    { LineItem: "NET REALIZED REVENUE (INR)", Value: r.netRealizedRevenuePaise / 100 },
    { LineItem: "Less: Total Business Expenses (INR)", Value: -(exSum.rangeExpensesPaise / 100) },
    { LineItem: "ACTUAL NET PROFIT / LOSS (INR)", Value: exSum.actualNetProfitPaise / 100 },
    { LineItem: "Net Profit Margin (%)", Value: `${exSum.profitMarginPct}%` },
    { LineItem: "Output GST Collected on Sales (INR)", Value: r.gstTotalPaise / 100 },
    { LineItem: "Input GST Credit (ITC) on Expenses (INR)", Value: exSum.rangeGstInputPaise / 100 },
    { LineItem: "Net GST Payable After ITC (INR)", Value: exSum.netGstAfterItcPaise / 100 },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(pnlSummaryRows), "Profit & Loss Summary");

  const monthlyComparisonRows = analytics.monthlySchedule.map((m) => ({
    Month: m.monthLabel,
    "Gross Placed (INR)": m.grossOrderValuePaise / 100,
    "Cancelled + Returned (INR)": (m.cancelledPaise + m.returnedPaise) / 100,
    "Net Realized Revenue (INR)": m.netRealizedRevenuePaise / 100,
    "Total Expenses (INR)": m.expensesPaise / 100,
    "Actual Net Profit (INR)": m.netProfitPaise / 100,
    "Output GST (INR)": m.gstTotalPaise / 100,
    "Input GST Credit (INR)": m.gstInputPaise / 100,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(monthlyComparisonRows),
    "Monthly Revenue vs Profit"
  );

  const categoryRows = exSum.byCategory.map((c) => ({
    Category: getExpenseCategoryMeta(c.category).label,
    "Entries": c.count,
    "Total Spent (INR)": c.amountPaise / 100,
    "Input GST ITC (INR)": c.gstPaidPaise / 100,
    "Share (%)":
      exSum.rangeExpensesPaise > 0
        ? `${Math.round((c.amountPaise / exSum.rangeExpensesPaise) * 100)}%`
        : "0%",
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(categoryRows.length ? categoryRows : [{ Category: "No expenses recorded", "Total Spent (INR)": 0 }]),
    "Expenses by Category"
  );

  const itemRows = expenses.map((ex) => ({
    Date: ex.expenseDate.toISOString().slice(0, 10),
    Title: ex.title,
    Category: getExpenseCategoryMeta(ex.category).label,
    Vendor: ex.vendorName || "-",
    "Bill Ref": ex.invoiceNumber || "-",
    "Payment Method": ex.paymentMethod,
    "City / Branch": ex.storeCity || "-",
    "Amount (INR)": ex.amountPaise / 100,
    "GST Paid ITC (INR)": ex.gstPaidPaise / 100,
    Notes: ex.notes || "",
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(itemRows.length ? itemRows : [{ Date: "-", Title: "No expense entries in range" }]),
    "Expense Ledger"
  );

  const xlsxBuf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  return new NextResponse(new Uint8Array(xlsxBuf), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="mythria-profit-loss-${tag}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
