"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Calendar,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  RefreshCw,
  X,
} from "lucide-react";
import { formatINR } from "@/lib/currency";
import type { AnalyticsPayload } from "@/lib/analyticsService";

interface TaxStatementModalProps {
  initialData: AnalyticsPayload;
  initialPreset: string;
  initialMonth: number;
  initialYear: number;
  onClose: () => void;
}

const MONTHS = [
  { value: 1, label: "January" },
  { value: 2, label: "February" },
  { value: 3, label: "March" },
  { value: 4, label: "April" },
  { value: 5, label: "May" },
  { value: 6, label: "June" },
  { value: 7, label: "July" },
  { value: 8, label: "August" },
  { value: 9, label: "September" },
  { value: 10, label: "October" },
  { value: 11, label: "November" },
  { value: 12, label: "December" },
];

export function TaxStatementModal({
  initialData,
  initialPreset,
  initialMonth,
  initialYear,
  onClose,
}: TaxStatementModalProps) {
  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: 6 }, (_, i) => currentYear - 3 + i);

  const [mode, setMode] = useState<"month" | "year" | "fy">(
    initialPreset === "year" || initialPreset === "fy" ? initialPreset : "month"
  );
  const [selectedMonth, setSelectedMonth] = useState<number>(initialMonth);
  const [selectedYear, setSelectedYear] = useState<number>(initialYear);
  const [statementData, setStatementData] = useState<AnalyticsPayload>(initialData);
  const [loading, setLoading] = useState<boolean>(false);
  const [ledgerTab, setLedgerTab] = useState<"ALL" | "REALIZED" | "DEDUCTIONS" | "PENDING">("ALL");

  const loadStatement = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        preset: mode,
        year: String(selectedYear),
      });
      if (mode === "month") {
        params.set("month", String(selectedMonth));
      }
      const res = await fetch(`/api/admin/analytics?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        setStatementData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, [mode, selectedMonth, selectedYear]);

  useEffect(() => {
    loadStatement();
  }, [loadStatement]);

  const exportQuery = () => {
    const params = new URLSearchParams({
      preset: mode,
      year: String(selectedYear),
    });
    if (mode === "month") params.set("month", String(selectedMonth));
    return params.toString();
  };

  const r = statementData.accounting.range;
  const seller = statementData.seller;

  const filteredLedger = statementData.statementLedger.filter((row) => {
    if (ledgerTab === "REALIZED") return row.netRealizedPaise > 0;
    if (ledgerTab === "DEDUCTIONS") return row.cancelledPaise > 0 || row.returnedPaise > 0;
    if (ledgerTab === "PENDING") return row.pendingCollectionPaise > 0;
    return true;
  });

  const scheduleTotals = statementData.monthlySchedule.reduce(
    (acc, m) => ({
      orderCount: acc.orderCount + m.orderCount,
      gross: acc.gross + m.grossOrderValuePaise,
      cancelled: acc.cancelled + m.cancelledPaise,
      returned: acc.returned + m.returnedPaise,
      pending: acc.pending + m.pendingCollectionPaise,
      taxable: acc.taxable + m.taxableValuePaise,
      gst: acc.gst + m.gstTotalPaise,
      net: acc.net + m.netRealizedRevenuePaise,
    }),
    { orderCount: 0, gross: 0, cancelled: 0, returned: 0, pending: 0, taxable: 0, gst: 0, net: 0 }
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 print:static print:block print:p-0">
      <div className="no-print fixed inset-0 bg-black/60" onClick={onClose} />
      <div className="relative z-10 flex max-h-[94vh] w-full max-w-[min(68rem,calc(100vw-1rem))] flex-col overflow-hidden rounded-xl bg-white shadow-2xl print:max-h-none print:max-w-none print:overflow-visible print:rounded-none print:shadow-none">
        {/* Top Interactive Review Bar (hidden when printing) */}
        <div className="no-print border-b border-mythria-stone bg-mythria-ivory px-4 py-3.5 sm:px-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-mythria-gold">
                CA &amp; TAX FILING STATEMENT REVIEW
              </p>
              <h2 className="font-editorial text-2xl font-medium text-mythria-obsidian">
                Monthly / Yearly Revenue &amp; GST Statement
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <a
                href={`/api/admin/analytics/export?format=statement-pdf&${exportQuery()}`}
                className="inline-flex items-center gap-1.5 rounded bg-mythria-obsidian px-3 py-1.5 font-semibold text-white hover:bg-mythria-charcoal"
              >
                <Download className="h-3.5 w-3.5 text-mythria-gold-light" />
                Download PDF
              </a>
              <a
                href={`/api/admin/analytics/export?format=xlsx&${exportQuery()}`}
                className="inline-flex items-center gap-1.5 rounded border border-mythria-obsidian bg-white px-3 py-1.5 font-semibold hover:bg-mythria-sand"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-mythria-sage" />
                Excel (.xlsx)
              </a>
              <a
                href={`/api/admin/analytics/export?format=csv&${exportQuery()}`}
                className="inline-flex items-center gap-1.5 rounded border border-mythria-stone bg-white px-3 py-1.5 font-semibold hover:bg-mythria-sand"
              >
                <FileText className="h-3.5 w-3.5 text-mythria-gold" />
                Tax CSV
              </a>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded border border-mythria-stone bg-white px-3 py-1.5 font-semibold hover:bg-mythria-sand"
              >
                <Printer className="h-3.5 w-3.5" /> Print
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded p-1.5 hover:bg-mythria-sand"
                aria-label="Close statement review"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Interactive Month / Year / Financial Year Switcher */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 font-semibold text-mythria-muted mr-1">
              <Calendar className="h-3.5 w-3.5 text-mythria-gold" /> Statement Scope:
            </span>
            <button
              type="button"
              onClick={() => setMode("month")}
              className={`rounded-full px-3 py-1 font-semibold transition ${
                mode === "month"
                  ? "bg-mythria-obsidian text-white"
                  : "border border-mythria-stone bg-white hover:bg-mythria-sand"
              }`}
            >
              Monthly Return
            </button>
            <button
              type="button"
              onClick={() => setMode("year")}
              className={`rounded-full px-3 py-1 font-semibold transition ${
                mode === "year"
                  ? "bg-mythria-obsidian text-white"
                  : "border border-mythria-stone bg-white hover:bg-mythria-sand"
              }`}
            >
              Calendar Year (Jan–Dec)
            </button>
            <button
              type="button"
              onClick={() => setMode("fy")}
              className={`rounded-full px-3 py-1 font-semibold transition ${
                mode === "fy"
                  ? "bg-mythria-obsidian text-white"
                  : "border border-mythria-stone bg-white hover:bg-mythria-sand"
              }`}
            >
              Financial Year (Apr–Mar)
            </button>

            {mode === "month" && (
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="rounded border border-mythria-stone bg-white px-2.5 py-1 font-semibold"
              >
                {MONTHS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            )}

            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="rounded border border-mythria-stone bg-white px-2.5 py-1 font-semibold"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {mode === "fy" ? `FY ${y}-${String(y + 1).slice(-2)}` : String(y)}
                </option>
              ))}
            </select>

            {loading && (
              <span className="inline-flex items-center gap-1 text-mythria-gold font-medium">
                <RefreshCw className="h-3 w-3 animate-spin" /> Updating numbers...
              </span>
            )}
          </div>
        </div>

        {/* Scrollable Statement Paper Preview */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-8 bg-white print:overflow-visible print:p-0">
          <div className="mx-auto max-w-4xl space-y-7 text-xs text-mythria-obsidian">
            {/* Official Statement Masthead */}
            <div className="flex flex-col justify-between gap-4 border-b-2 border-mythria-obsidian pb-5 sm:flex-row sm:items-start">
              <div className="flex items-start gap-3.5">
                {seller.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={seller.logoUrl}
                    alt={seller.storeName}
                    className="h-12 w-auto max-w-[120px] rounded border border-mythria-stone object-contain p-1"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded border border-mythria-gold bg-mythria-obsidian font-editorial text-2xl font-bold text-mythria-ivory">
                    {(seller.storeName[0] || "M").toUpperCase()}
                  </div>
                )}
                <div>
                  <h3 className="font-editorial text-2xl font-semibold tracking-wider text-mythria-obsidian">
                    {seller.storeName.toUpperCase()}
                  </h3>
                  <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-widest text-mythria-gold">
                    Revenue Reconciliation &amp; Tax Filing Statement
                  </p>
                  <p className="mt-1 text-[11px] text-mythria-muted">{seller.sellerAddress}</p>
                  <p className="text-[11px] text-mythria-charcoal font-medium">
                    {seller.gstEnabled && seller.sellerGstin
                      ? `GSTIN: ${seller.sellerGstin} · State: ${seller.sellerState}`
                      : `Retail Tax Status: Unregistered (Non-GST) · State: ${seller.sellerState}`}
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-mythria-stone bg-mythria-ivory px-4 py-2.5 text-left sm:text-right">
                <p className="text-[10px] font-bold uppercase tracking-wider text-mythria-muted">
                  Statement Period
                </p>
                <p className="mt-0.5 font-editorial text-lg font-semibold text-mythria-obsidian">
                  {statementData.range.label}
                </p>
                <p className="text-[10px] text-mythria-muted">
                  {statementData.range.from.slice(0, 10)} to {statementData.range.to.slice(0, 10)}
                </p>
              </div>
            </div>

            {/* Section 1: Two-Column Revenue Waterfall + GST Summary */}
            <div className="grid gap-5 md:grid-cols-2">
              <div className="rounded-lg border border-mythria-stone overflow-hidden">
                <div className="bg-mythria-sand/70 px-4 py-2 font-bold uppercase tracking-wider text-[11px] text-mythria-obsidian">
                  1. Revenue Reconciliation (Gross to Net)
                </div>
                <div className="divide-y divide-mythria-stone/50 bg-white">
                  <div className="flex justify-between px-4 py-2.5">
                    <span>Gross Orders Placed ({r.orderCount} orders)</span>
                    <span className="font-semibold">{formatINR(r.grossOrderValuePaise)}</span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5 text-mythria-terracotta">
                    <span>Less: Cancelled Orders ({r.cancelledCount})</span>
                    <span className="font-semibold">− {formatINR(r.cancelledPaise)}</span>
                  </div>
                  <div className="flex justify-between px-4 py-2 text-[11px] text-mythria-muted bg-red-50/40 pl-7">
                    <span>↳ Prepaid Cancelled (Refundable/Refunded)</span>
                    <span>{formatINR(r.cancelledPaidPaise)}</span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5 text-mythria-terracotta">
                    <span>Less: Returned &amp; Refunded ({r.returnedCount})</span>
                    <span className="font-semibold">− {formatINR(r.returnedPaise)}</span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5 text-amber-800">
                    <span>Less: Pending COD / Unpaid ({r.pendingCollectionCount})</span>
                    <span className="font-semibold">− {formatINR(r.pendingCollectionPaise)}</span>
                  </div>
                  <div className="flex justify-between bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-950">
                    <span>Net Realized Revenue (Earned)</span>
                    <span>{formatINR(r.netRealizedRevenuePaise)}</span>
                  </div>
                  <div className="flex justify-between px-4 py-2 text-mythria-terracotta">
                    <span>Less: Business Expenses ({statementData.expensesSummary.rangeExpenseCount})</span>
                    <span className="font-semibold">
                      − {formatINR(statementData.expensesSummary.rangeExpensesPaise)}
                    </span>
                  </div>
                  <div className="flex justify-between bg-mythria-ivory px-4 py-2.5 text-sm font-bold text-mythria-obsidian">
                    <span>
                      Actual Net Profit ({statementData.expensesSummary.profitMarginPct}%)
                    </span>
                    <span
                      className={
                        statementData.expensesSummary.actualNetProfitPaise >= 0
                          ? "text-emerald-900"
                          : "text-red-900"
                      }
                    >
                      {formatINR(statementData.expensesSummary.actualNetProfitPaise)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-mythria-stone overflow-hidden">
                <div className="bg-mythria-sand/70 px-4 py-2 font-bold uppercase tracking-wider text-[11px] text-mythria-obsidian">
                  2. Tax &amp; GST Filing Summary
                </div>
                <div className="divide-y divide-mythria-stone/50 bg-white">
                  <div className="flex justify-between px-4 py-2.5">
                    <span>Net Taxable Sales Value (Excl. GST)</span>
                    <span className="font-semibold">{formatINR(r.taxableValuePaise)}</span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <span>CGST Output Tax (Intra-State)</span>
                    <span className="font-semibold">{formatINR(r.cgstPaise)}</span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <span>SGST Output Tax (Intra-State)</span>
                    <span className="font-semibold">{formatINR(r.sgstPaise)}</span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <span>IGST Output Tax (Inter-State)</span>
                    <span className="font-semibold">{formatINR(r.igstPaise)}</span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5 text-mythria-muted">
                    <span>Shipping Collected · Discounts Granted</span>
                    <span>
                      {formatINR(r.shippingCollectedPaise)} · −{formatINR(r.discountsGrantedPaise)}
                    </span>
                  </div>
                  <div className="flex justify-between bg-mythria-ivory px-4 py-3 text-sm font-bold text-mythria-obsidian">
                    <span>Total Output GST Liability</span>
                    <span>{formatINR(r.gstTotalPaise)}</span>
                  </div>
                </div>
              </div>
            </div>

            {r.returnHoldCount > 0 && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-[11px] text-amber-950">
                <strong>At-Risk Open Returns:</strong> {r.returnHoldCount} order(s) totalling{" "}
                <strong>{formatINR(r.returnHoldPaise)}</strong> currently have open return requests awaiting inspection/pickup.
              </div>
            )}

            {/* Section 3: 12-Month Schedule (Click any month row to inspect that month) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="font-bold uppercase tracking-wider text-[11px] text-mythria-obsidian">
                  3. Monthly Tax &amp; Revenue Schedule ({statementData.range.scheduleLabel})
                </h4>
                <span className="no-print text-[10px] text-mythria-muted">
                  Click any month row to review that month&apos;s statement
                </span>
              </div>
              <div className="overflow-x-auto rounded-lg border border-mythria-stone">
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr className="bg-mythria-obsidian text-mythria-ivory">
                      <th className="p-2.5">Month</th>
                      <th className="p-2.5 text-right">Orders</th>
                      <th className="p-2.5 text-right">Gross</th>
                      <th className="p-2.5 text-right">Cancelled</th>
                      <th className="p-2.5 text-right">Returned</th>
                      <th className="p-2.5 text-right">Pending COD</th>
                      <th className="p-2.5 text-right">Taxable</th>
                      <th className="p-2.5 text-right">GST</th>
                      <th className="p-2.5 text-right">Net Realized</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-mythria-stone/50">
                    {statementData.monthlySchedule.map((m) => {
                      const [yy, mm] = m.monthKey.split("-").map(Number);
                      const isCurrentMonthRow =
                        mode === "month" && selectedYear === yy && selectedMonth === mm;
                      return (
                        <tr
                          key={m.monthKey}
                          onClick={() => {
                            setMode("month");
                            setSelectedYear(yy);
                            setSelectedMonth(mm);
                          }}
                          className={`cursor-pointer transition hover:bg-mythria-sand/60 ${
                            isCurrentMonthRow ? "bg-amber-50 font-semibold" : "bg-white"
                          }`}
                        >
                          <td className="p-2.5 font-semibold text-mythria-obsidian">{m.monthLabel}</td>
                          <td className="p-2.5 text-right">{m.orderCount}</td>
                          <td className="p-2.5 text-right">{formatINR(m.grossOrderValuePaise)}</td>
                          <td className="p-2.5 text-right text-mythria-terracotta">
                            {m.cancelledPaise > 0 ? `−${formatINR(m.cancelledPaise)}` : "₹0"}
                          </td>
                          <td className="p-2.5 text-right text-mythria-terracotta">
                            {m.returnedPaise > 0 ? `−${formatINR(m.returnedPaise)}` : "₹0"}
                          </td>
                          <td className="p-2.5 text-right text-amber-800">
                            {m.pendingCollectionPaise > 0 ? formatINR(m.pendingCollectionPaise) : "₹0"}
                          </td>
                          <td className="p-2.5 text-right">{formatINR(m.taxableValuePaise)}</td>
                          <td className="p-2.5 text-right">{formatINR(m.gstTotalPaise)}</td>
                          <td className="p-2.5 text-right font-bold text-emerald-900">
                            {formatINR(m.netRealizedRevenuePaise)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-mythria-obsidian bg-mythria-sand font-bold">
                      <td className="p-2.5">Annual Total</td>
                      <td className="p-2.5 text-right">{scheduleTotals.orderCount}</td>
                      <td className="p-2.5 text-right">{formatINR(scheduleTotals.gross)}</td>
                      <td className="p-2.5 text-right text-mythria-terracotta">
                        −{formatINR(scheduleTotals.cancelled)}
                      </td>
                      <td className="p-2.5 text-right text-mythria-terracotta">
                        −{formatINR(scheduleTotals.returned)}
                      </td>
                      <td className="p-2.5 text-right text-amber-800">
                        {formatINR(scheduleTotals.pending)}
                      </td>
                      <td className="p-2.5 text-right">{formatINR(scheduleTotals.taxable)}</td>
                      <td className="p-2.5 text-right">{formatINR(scheduleTotals.gst)}</td>
                      <td className="p-2.5 text-right text-emerald-950">
                        {formatINR(scheduleTotals.net)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Section 4: Period Order & Credit Note Tax Register */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-bold uppercase tracking-wider text-[11px] text-mythria-obsidian">
                  4. Order, Credit Note &amp; Tax Register ({filteredLedger.length} Entries)
                </h4>
                <div className="no-print flex flex-wrap gap-1.5 text-[11px]">
                  {(
                    [
                      { key: "ALL", label: `All (${statementData.statementLedger.length})` },
                      { key: "REALIZED", label: `Realized (${r.realizedCount})` },
                      {
                        key: "DEDUCTIONS",
                        label: `Cancelled / Returned (${r.cancelledCount + r.returnedCount})`,
                      },
                      { key: "PENDING", label: `Pending COD (${r.pendingCollectionCount})` },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setLedgerTab(t.key)}
                      className={`rounded-full px-3 py-1 font-semibold transition ${
                        ledgerTab === t.key
                          ? "bg-mythria-obsidian text-white"
                          : "border border-mythria-stone bg-mythria-ivory hover:bg-mythria-sand"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-mythria-stone">
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-mythria-stone bg-mythria-sand/60 text-mythria-muted">
                      <th className="p-2.5">Invoice / Date</th>
                      <th className="p-2.5">Customer &amp; State</th>
                      <th className="p-2.5">Channel / Payment</th>
                      <th className="p-2.5">Accounting Outcome</th>
                      <th className="p-2.5 text-right">Gross</th>
                      <th className="p-2.5 text-right">Cancel / Return</th>
                      <th className="p-2.5 text-right">Taxable</th>
                      <th className="p-2.5 text-right">GST</th>
                      <th className="p-2.5 text-right">Net Realized</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-mythria-stone/50">
                    {filteredLedger.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="p-6 text-center text-mythria-muted">
                          No entries match this filter in {statementData.range.label}.
                        </td>
                      </tr>
                    ) : (
                      filteredLedger.map((row) => {
                        const ded = row.cancelledPaise + row.returnedPaise;
                        return (
                          <tr key={row.id} className="hover:bg-mythria-ivory/60">
                            <td className="p-2.5">
                              <p className="font-mono font-semibold">{row.invoiceNumber}</p>
                              <p className="text-[10px] text-mythria-muted">{row.createdAt.slice(0, 10)}</p>
                            </td>
                            <td className="p-2.5">
                              <p className="font-medium">{row.customerName}</p>
                              <p className="text-[10px] text-mythria-muted">{row.customerState}</p>
                            </td>
                            <td className="p-2.5">
                              <p className="font-medium">{row.orderChannel}</p>
                              <p className="text-[10px] text-mythria-muted">
                                {row.paymentMethod} · {row.paymentStatus}
                              </p>
                            </td>
                            <td className="p-2.5">
                              <span
                                className={`inline-block rounded px-2 py-0.5 text-[9px] font-bold uppercase ${
                                  row.outcome === "REALIZED"
                                    ? "bg-emerald-100 text-emerald-900"
                                    : row.outcome === "PARTIAL_RETURN"
                                    ? "bg-amber-100 text-amber-900"
                                    : row.outcome === "PENDING_COLLECTION"
                                    ? "bg-blue-100 text-blue-900"
                                    : "bg-red-100 text-red-900"
                                }`}
                              >
                                {row.outcome.replace(/_/g, " ")}
                              </span>
                            </td>
                            <td className="p-2.5 text-right">{formatINR(row.grossPaise)}</td>
                            <td className="p-2.5 text-right text-mythria-terracotta font-medium">
                              {ded > 0 ? `−${formatINR(ded)}` : "—"}
                            </td>
                            <td className="p-2.5 text-right">{formatINR(row.taxableValuePaise)}</td>
                            <td className="p-2.5 text-right">{formatINR(row.gstTotalPaise)}</td>
                            <td className="p-2.5 text-right font-bold text-emerald-900">
                              {formatINR(row.netRealizedPaise)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
