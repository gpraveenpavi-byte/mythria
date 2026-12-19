"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  Ban,
  Clock,
  FileDown,
  FileSpreadsheet,
  FileText,
  IndianRupee,
  Layers,
  Package,
  Palette,
  RotateCcw,
  Ruler,
  ShoppingBag,
  TrendingUp,
  Users,
} from "lucide-react";
import { formatINR } from "@/lib/currency";
import type { AnalyticsPayload } from "@/lib/analyticsService";
import {
  BestSellersBarChart,
  InteractiveDonutChart,
  RevenueTrendChart,
} from "@/components/admin/OverviewCharts";
import { TaxStatementModal } from "@/components/admin/TaxStatementModal";

const PRESETS = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "7d", label: "Last 7 Days" },
  { id: "30d", label: "Last 30 Days" },
  { id: "this_month", label: "This Month" },
  { id: "prev_month", label: "Previous Month" },
  { id: "month", label: "Select Month" },
  { id: "year", label: "Full Year" },
  { id: "fy", label: "Financial Year (Apr–Mar)" },
  { id: "custom", label: "Custom Range" },
];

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

export default function AdminDashboardPage() {
  const now = new Date();
  const [preset, setPreset] = useState("30d");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [selMonth, setSelMonth] = useState<number>(now.getMonth() + 1);
  const [selYear, setSelYear] = useState<number>(now.getFullYear());
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [statementOpen, setStatementOpen] = useState(false);

  const yearOptions = Array.from({ length: 6 }, (_, i) => now.getFullYear() - 3 + i);

  const buildQueryParams = useCallback(() => {
    const params = new URLSearchParams({ preset });
    if (preset === "custom" && fromDate && toDate) {
      params.set("from", fromDate);
      params.set("to", toDate);
    }
    if (preset === "month" || preset === "year" || preset === "fy") {
      params.set("year", String(selYear));
    }
    if (preset === "month") {
      params.set("month", String(selMonth));
    }
    return params;
  }, [preset, fromDate, toDate, selMonth, selYear]);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/analytics?${buildQueryParams().toString()}`, {
        cache: "no-store",
      });
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, [buildQueryParams]);

  useEffect(() => {
    if (preset !== "custom" || (fromDate && toDate)) {
      loadAnalytics();
    }
  }, [preset, fromDate, toDate, loadAnalytics]);

  const exportUrl = (format: "pdf" | "xlsx" | "csv") => {
    const params = buildQueryParams();
    params.set("format", format);
    return `/api/admin/analytics/export?${params.toString()}`;
  };

  const categoryPalette = ["#141413", "#B8860B", "#4F6B5A", "#B4533C", "#3B4D6B", "#8B6B4A"];
  const r = data?.accounting.range;

  return (
    <div className="min-w-0 max-w-full space-y-6">
      <div className={statementOpen ? "no-print space-y-6" : "space-y-6"}>
      {/* Header + Date Filters + Statement Review & Exports */}
      <div className="flex flex-col justify-between gap-4 border-b border-mythria-stone pb-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-mythria-gold">
              REAL-TIME REVENUE &amp; TAX INTELLIGENCE
            </p>
            <h1 className="font-editorial text-4xl font-medium">Executive Overview</h1>
            {data && (
              <p className="mt-1 text-xs text-mythria-muted">
                Active window: <strong className="text-mythria-obsidian">{data.range.label}</strong> (
                {data.range.from.slice(0, 10)} to {data.range.to.slice(0, 10)})
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {data && (
              <button
                type="button"
                onClick={() => setStatementOpen(true)}
                className="inline-flex items-center gap-1.5 rounded border border-mythria-gold bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-950 transition hover:bg-amber-100"
              >
                <FileText className="h-4 w-4 text-mythria-gold" />
                Review Monthly / Yearly Tax Statement
              </button>
            )}
            <a
              href={exportUrl("xlsx")}
              className="inline-flex items-center gap-1.5 rounded border border-mythria-obsidian bg-white px-4 py-2 text-xs font-semibold text-mythria-obsidian transition hover:bg-mythria-sand"
            >
              <FileSpreadsheet className="h-4 w-4 text-mythria-sage" />
              Excel (.xlsx)
            </a>
            <a
              href={exportUrl("pdf")}
              className="inline-flex items-center gap-1.5 rounded bg-mythria-obsidian px-4 py-2 text-xs font-semibold text-white transition hover:bg-mythria-charcoal"
            >
              <FileDown className="h-4 w-4 text-mythria-gold-light" />
              Statement PDF
            </a>
          </div>
        </div>

        {/* Date Filter Pills + Month/Year/Custom Inputs */}
        <div className="flex flex-wrap items-center gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPreset(p.id)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                preset === p.id
                  ? "bg-mythria-obsidian text-white"
                  : "border border-mythria-stone bg-white text-mythria-charcoal hover:bg-mythria-sand"
              }`}
            >
              {p.label}
            </button>
          ))}

          {(preset === "month" || preset === "year" || preset === "fy") && (
            <div className="flex items-center gap-2 rounded-full border border-mythria-gold/50 bg-amber-50/70 px-3 py-1 text-xs">
              {preset === "month" && (
                <select
                  value={selMonth}
                  onChange={(e) => setSelMonth(Number(e.target.value))}
                  aria-label="Select month"
                  className="bg-transparent font-semibold text-mythria-obsidian focus:outline-none"
                >
                  {MONTHS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              )}
              <select
                value={selYear}
                onChange={(e) => setSelYear(Number(e.target.value))}
                aria-label="Select year"
                className="bg-transparent font-semibold text-mythria-obsidian focus:outline-none"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {preset === "fy" ? `FY ${y}-${String(y + 1).slice(-2)}` : String(y)}
                  </option>
                ))}
              </select>
            </div>
          )}

          {preset === "custom" && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="rounded border border-mythria-stone bg-white px-2.5 py-1 text-xs"
              />
              <span className="text-xs">to</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="rounded border border-mythria-stone bg-white px-2.5 py-1 text-xs"
              />
            </div>
          )}
        </div>
      </div>

      {loading && !data ? (
        <div className="py-12 text-center text-sm text-mythria-muted">
          Calculating real-time net revenue &amp; tax metrics from PostgreSQL...
        </div>
      ) : data && r ? (
        <>
          {/* Primary Net Realized Revenue & Audience KPIs */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-mythria-stone bg-white p-5">
              <div className="flex items-center justify-between text-xs text-mythria-muted">
                <span>Lifetime Net Realized Revenue</span>
                <IndianRupee className="h-4 w-4 text-mythria-gold" />
              </div>
              <p className="mt-2 text-2xl font-bold text-mythria-obsidian">
                {formatINR(data.kpis.totalRevenuePaise)}
              </p>
              <p className="mt-1 text-[11px] text-mythria-muted">
                Today Net: {formatINR(data.kpis.todayRevenuePaise)} · This Month:{" "}
                {formatINR(data.kpis.monthlyRevenuePaise)}
              </p>
            </div>

            <div className="rounded-lg border border-mythria-stone bg-white p-5">
              <div className="flex items-center justify-between text-xs text-mythria-muted">
                <span>Orders (Selected Period)</span>
                <ShoppingBag className="h-4 w-4 text-mythria-gold" />
              </div>
              <p className="mt-2 text-2xl font-bold">{data.kpis.totalOrders}</p>
              <p className="mt-1 text-[11px] text-mythria-muted">
                Realized: {r.realizedCount} · Avg. Order Value: {formatINR(data.kpis.averageOrderValuePaise)}
              </p>
            </div>

            <div className="rounded-lg border border-mythria-stone bg-white p-5">
              <div className="flex items-center justify-between text-xs text-mythria-muted">
                <span>Customers</span>
                <Users className="h-4 w-4 text-mythria-gold" />
              </div>
              <p className="mt-2 text-2xl font-bold">{data.kpis.totalCustomers}</p>
              <p className="mt-1 text-[11px] text-mythria-sage font-medium">
                +{data.kpis.newCustomers} new in selected period
              </p>
            </div>

            <div className="rounded-lg border border-mythria-stone bg-white p-5">
              <div className="flex items-center justify-between text-xs text-mythria-muted">
                <span>Active Storefront Browsers</span>
                <Activity className="h-4 w-4 text-mythria-sage" />
              </div>
              <p className="mt-2 text-2xl font-bold">{data.kpis.activeVisitors}</p>
              <p className="mt-1 text-[11px] text-mythria-muted">
                Measured via live 5-min session heartbeats
              </p>
            </div>
          </div>

          {/* Accurate Revenue Waterfall & Tax Reconciliation Panel */}
          <div className="rounded-xl border border-mythria-stone bg-white p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-mythria-stone/60 pb-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-mythria-gold">
                  ACCOUNTING RECONCILIATION ({data.range.label.toUpperCase()})
                </p>
                <h2 className="font-editorial text-2xl font-medium">
                  Accurate Net Revenue &amp; Tax Summary
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={exportUrl("csv")}
                  className="inline-flex items-center gap-1 rounded border border-mythria-stone px-3 py-1.5 text-xs font-semibold hover:bg-mythria-sand"
                >
                  <FileDown className="h-3.5 w-3.5 text-mythria-gold" /> Tax Register CSV
                </a>
                <button
                  type="button"
                  onClick={() => setStatementOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded bg-mythria-obsidian px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-mythria-charcoal"
                >
                  <FileText className="h-3.5 w-3.5 text-mythria-gold-light" />
                  Open Full Tax Statement Review &rarr;
                </button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="rounded-lg border border-mythria-stone bg-mythria-ivory/60 p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-mythria-muted">
                  Gross Orders Placed
                </p>
                <p className="mt-1 font-editorial text-2xl font-semibold text-mythria-obsidian">
                  {formatINR(r.grossOrderValuePaise)}
                </p>
                <p className="mt-0.5 text-[11px] text-mythria-muted">
                  {r.orderCount} total order(s)
                </p>
              </div>

              <div className="rounded-lg border border-red-200 bg-red-50/50 p-3.5">
                <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-mythria-terracotta">
                  <Ban className="h-3 w-3" /> Less: Cancelled
                </p>
                <p className="mt-1 font-editorial text-2xl font-semibold text-mythria-terracotta">
                  −{formatINR(r.cancelledPaise)}
                </p>
                <p className="mt-0.5 text-[11px] text-red-900/80">
                  {r.cancelledCount} cancelled ({formatINR(r.cancelledPaidPaise)} prepaid)
                </p>
              </div>

              <div className="rounded-lg border border-red-200 bg-red-50/50 p-3.5">
                <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-mythria-terracotta">
                  <RotateCcw className="h-3 w-3" /> Less: Returned / Refunded
                </p>
                <p className="mt-1 font-editorial text-2xl font-semibold text-mythria-terracotta">
                  −{formatINR(r.returnedPaise)}
                </p>
                <p className="mt-0.5 text-[11px] text-red-900/80">
                  {r.returnedCount} refunded
                  {r.returnHoldCount > 0
                    ? ` · ${r.returnHoldCount} open hold (${formatINR(r.returnHoldPaise)})`
                    : ""}
                </p>
              </div>

              <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3.5">
                <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-900">
                  <Clock className="h-3 w-3" /> Pending COD / Unpaid
                </p>
                <p className="mt-1 font-editorial text-2xl font-semibold text-amber-900">
                  {formatINR(r.pendingCollectionPaise)}
                </p>
                <p className="mt-0.5 text-[11px] text-amber-900/80">
                  {r.pendingCollectionCount} awaiting collection
                </p>
              </div>

              <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-900">
                  = Net Realized Revenue
                </p>
                <p className="mt-1 font-editorial text-2xl font-bold text-emerald-950">
                  {formatINR(r.netRealizedRevenuePaise)}
                </p>
                <p className="mt-0.5 text-[11px] text-emerald-900">
                  Settled &amp; retained earnings
                </p>
              </div>
            </div>

            {/* Tax & Channel Summary Strip */}
            <div className="grid gap-3 rounded-lg border border-mythria-stone/70 bg-mythria-ivory/50 p-3.5 text-xs sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-mythria-muted">
                  Net Taxable Value (Excl. GST)
                </p>
                <p className="mt-0.5 font-semibold text-mythria-obsidian">
                  {formatINR(r.taxableValuePaise)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-mythria-muted">
                  Output GST (CGST + SGST + IGST)
                </p>
                <p className="mt-0.5 font-semibold text-mythria-obsidian">
                  {formatINR(r.gstTotalPaise)}{" "}
                  <span className="text-[10px] font-normal text-mythria-muted">
                    ({formatINR(r.cgstPaise)} + {formatINR(r.sgstPaise)} + {formatINR(r.igstPaise)})
                  </span>
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-mythria-muted">
                  GST Reversed (Cancel / Return)
                </p>
                <p className="mt-0.5 font-semibold text-mythria-terracotta">
                  {formatINR(r.reversedGstPaise)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-mythria-muted">
                  Shipping · Discounts Granted
                </p>
                <p className="mt-0.5 font-semibold text-mythria-obsidian">
                  {formatINR(r.shippingCollectedPaise)} · −{formatINR(r.discountsGrantedPaise)}
                </p>
              </div>
            </div>

            {/* Business Expenses & Actual Net Profit Strip */}
            {data.expensesSummary && (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-mythria-gold/40 bg-amber-50/40 px-4 py-3 text-xs">
                <div className="flex flex-wrap items-center gap-6">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-mythria-terracotta">
                      Period Expenses ({data.expensesSummary.rangeExpenseCount})
                    </p>
                    <p className="font-editorial text-xl font-bold text-mythria-terracotta">
                      −{formatINR(data.expensesSummary.rangeExpensesPaise)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-900">
                      Actual Net {data.expensesSummary.actualNetProfitPaise >= 0 ? "Profit" : "Loss"} ({data.expensesSummary.profitMarginPct}%)
                    </p>
                    <p
                      className={`font-editorial text-xl font-bold ${
                        data.expensesSummary.actualNetProfitPaise >= 0
                          ? "text-emerald-950"
                          : "text-red-900"
                      }`}
                    >
                      {formatINR(data.expensesSummary.actualNetProfitPaise)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-mythria-muted">
                      Input GST Credit (ITC)
                    </p>
                    <p className="font-semibold text-mythria-obsidian">
                      {formatINR(data.expensesSummary.rangeGstInputPaise)}
                    </p>
                  </div>
                </div>
                <Link
                  href="/admin/expenses"
                  className="inline-flex items-center gap-1 rounded border border-mythria-obsidian bg-white px-3.5 py-1.5 font-semibold hover:bg-mythria-sand"
                >
                  Log Expenses &amp; Pull P&amp;L Report &rarr;
                </Link>
              </div>
            )}
          </div>

          {/* Revenue Area/Bar Chart + Top Performing Styles */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <RevenueTrendChart series={data.revenueSeries} />
            </div>
            <div className="lg:col-span-5">
              <BestSellersBarChart items={data.bestSellers} />
            </div>
          </div>

          {/* 4 Interactive Pie / Donut Charts */}
          <div className="grid gap-6 lg:grid-cols-2">
            <InteractiveDonutChart
              title="Order Status Breakdown"
              subtitle="Live order fulfillment & deduction mix for selected period"
              centerValue={String(data.kpis.totalOrders)}
              centerLabel="Orders"
              emptyText="No orders placed in this period."
              slices={[
                { label: "Pending / Confirmed", value: data.kpis.pending, color: "#B8860B" },
                { label: "Processing", value: data.kpis.processing, color: "#3B4D6B" },
                { label: "Shipped", value: data.kpis.shipped, color: "#141413" },
                { label: "Delivered", value: data.kpis.delivered, color: "#4F6B5A" },
                { label: "Cancelled", value: data.kpis.cancelled, color: "#B4533C" },
                { label: "Returned / Refunded", value: data.kpis.returned, color: "#7F1D1D" },
              ]}
            />

            <InteractiveDonutChart
              title="Net Revenue by Category"
              subtitle="Settled category contribution (after cancellations & returns)"
              centerValue={formatINR(
                data.categoryBreakdown.reduce((s, c) => s + c.revenuePaise, 0)
              )}
              centerLabel="Net Category Sales"
              emptyText="No realized category sales in this period."
              slices={data.categoryBreakdown.map((c, idx) => ({
                label: c.categoryName,
                sublabel: `${c.unitsSold} sold`,
                value: c.revenuePaise,
                displayValue: formatINR(c.revenuePaise),
                color: categoryPalette[idx % categoryPalette.length],
              }))}
            />

            <InteractiveDonutChart
              title="Settled Payment Method Split"
              subtitle="Realized collections across Razorpay, UPI, Cash, Card & COD"
              centerValue={String(
                data.paymentBreakdown.reduce((s, p) => s + p.count, 0)
              )}
              centerLabel="Settled Orders"
              emptyText="No settled payments in this period."
              slices={data.paymentBreakdown.map((p, idx) => ({
                label:
                  p.method === "RAZORPAY"
                    ? "Razorpay (UPI/Cards)"
                    : p.method === "COD"
                    ? "Cash on Delivery (Collected)"
                    : p.method,
                sublabel: `${p.count} orders`,
                value: p.revenuePaise,
                displayValue: formatINR(p.revenuePaise),
                color: categoryPalette[idx % categoryPalette.length],
              }))}
            />

            <InteractiveDonutChart
              title="Inventory Stock Health"
              subtitle="Active SKU variant stock distribution"
              centerValue={String(data.inventoryHealth.total)}
              centerLabel="Active SKUs"
              emptyText="No active variants in catalog."
              slices={[
                {
                  label: "Healthy Stock (>5)",
                  value: data.inventoryHealth.healthy,
                  sublabel: "SKUs",
                  color: "#4F6B5A",
                },
                {
                  label: "Low Stock (1–5)",
                  value: data.inventoryHealth.lowStock,
                  sublabel: "SKUs",
                  color: "#B8860B",
                },
                {
                  label: "Out of Stock (0)",
                  value: data.inventoryHealth.outOfStock,
                  sublabel: "SKUs",
                  color: "#B4533C",
                },
              ]}
            />
          </div>

          {/* Fast-Moving Sizes, Colours & Products (YoY Restock Guide) */}
          {data.velocity && (
            <div className="rounded-xl border border-mythria-stone bg-white p-5 shadow-sm space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-mythria-stone/60 pb-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-mythria-gold">
                    RESTOCK &amp; DEMAND VELOCITY · VS LAST YEAR ({data.velocity.prevYearRange.label})
                  </p>
                  <h2 className="flex items-center gap-2 font-editorial text-2xl font-medium">
                    <TrendingUp className="h-5 w-5 text-mythria-gold" />
                    Fast-Moving Sizes, Colours &amp; Products
                  </h2>
                  <p className="mt-0.5 text-xs text-mythria-muted">
                    Total moved in period: <strong>{data.velocity.totalCurrentUnits} unit(s)</strong>{" "}
                    vs <strong>{data.velocity.totalPrevYearUnits} unit(s)</strong> during the exact same window last year.
                  </p>
                </div>
                <Link
                  href="/admin/inventory"
                  className="inline-flex items-center gap-1.5 rounded border border-mythria-obsidian bg-mythria-ivory px-3.5 py-1.5 text-xs font-semibold hover:bg-mythria-sand"
                >
                  Open Inventory &amp; Restock Ledger &rarr;
                </Link>
              </div>

              <div className="grid gap-5 lg:grid-cols-2">
                {/* Fast-Moving Sizes + Last Year Comparison */}
                <div className="rounded-lg border border-mythria-stone/80 bg-mythria-ivory/40 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-mythria-obsidian">
                      <Ruler className="h-4 w-4 text-mythria-gold" />
                      Fast-Moving Sizes (Restock Priority)
                    </h3>
                    <span className="text-[10px] text-mythria-muted">Now vs Last Year</span>
                  </div>

                  {data.velocity.sizes.length === 0 ? (
                    <p className="py-4 text-xs text-mythria-muted">
                      No size demand recorded in this period or the same period last year.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {data.velocity.sizes.map((s) => (
                        <div key={s.size} className="space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2">
                              <span className="inline-flex min-w-[38px] justify-center rounded border border-mythria-stone bg-white px-2 py-0.5 font-mono text-[11px] font-bold">
                                {s.size}
                              </span>
                              <span className="font-semibold text-mythria-obsidian">
                                {s.unitsSold} sold ({s.sharePct}%)
                              </span>
                              <span className="text-[11px] text-mythria-muted">
                                · Last Yr: {s.prevYearUnitsSold}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-[11px]">
                              <span className="text-mythria-muted">Stock: {s.stockLeft}</span>
                              {s.recommendedRestock > 0 ? (
                                <span className="rounded bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-900">
                                  Restock +{s.recommendedRestock}
                                </span>
                              ) : (
                                <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
                                  OK
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-mythria-sand">
                            <div
                              className="h-full rounded-full bg-mythria-obsidian transition-all"
                              style={{ width: `${Math.max(6, s.sharePct)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Fast-Moving Colours + Last Year Comparison */}
                <div className="rounded-lg border border-mythria-stone/80 bg-mythria-ivory/40 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-mythria-obsidian">
                      <Palette className="h-4 w-4 text-mythria-gold" />
                      Fast-Moving Colours (Shade Demand)
                    </h3>
                    <span className="text-[10px] text-mythria-muted">Now vs Last Year</span>
                  </div>

                  {data.velocity.colors.length === 0 ? (
                    <p className="py-4 text-xs text-mythria-muted">
                      No colour demand recorded in this period or the same period last year.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {data.velocity.colors.map((c) => (
                        <div key={c.colorName} className="space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2">
                              <span
                                className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/20"
                                style={{ backgroundColor: c.colorHex }}
                              />
                              <span className="font-semibold text-mythria-obsidian">
                                {c.colorName}
                              </span>
                              <span className="text-[11px] font-medium">
                                {c.unitsSold} sold ({c.sharePct}%)
                              </span>
                              <span className="text-[11px] text-mythria-muted">
                                · Last Yr: {c.prevYearUnitsSold}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-[11px]">
                              <span className="text-mythria-muted">Stock: {c.stockLeft}</span>
                              {c.recommendedRestock > 0 ? (
                                <span className="rounded bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-900">
                                  Restock +{c.recommendedRestock}
                                </span>
                              ) : (
                                <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
                                  OK
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-mythria-sand">
                            <div
                              className="h-full rounded-full bg-mythria-gold transition-all"
                              style={{ width: `${Math.max(6, c.sharePct)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Fast-Moving Products & Exact Size × Colour SKU Matrix */}
              <div className="grid gap-5 lg:grid-cols-2">
                <div className="overflow-x-auto rounded-lg border border-mythria-stone">
                  <div className="bg-mythria-sand/60 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-mythria-obsidian">
                    Fast-Moving Products (This Year vs Last Year)
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-mythria-stone text-mythria-muted">
                        <th className="p-2.5">Product</th>
                        <th className="p-2.5 text-right">Now</th>
                        <th className="p-2.5 text-right">Last Yr</th>
                        <th className="p-2.5 text-right">Stock</th>
                        <th className="p-2.5 text-right">Restock</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-mythria-stone/50">
                      {data.velocity.products.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="p-4 text-center text-mythria-muted">
                            No fast-moving product data in range.
                          </td>
                        </tr>
                      ) : (
                        data.velocity.products.map((p) => (
                          <tr key={p.productId}>
                            <td className="p-2.5 font-medium text-mythria-obsidian">
                              {p.productName}
                            </td>
                            <td className="p-2.5 text-right font-bold">{p.unitsSold}</td>
                            <td className="p-2.5 text-right text-mythria-muted">
                              {p.prevYearUnitsSold}
                            </td>
                            <td className="p-2.5 text-right">{p.stockLeft}</td>
                            <td className="p-2.5 text-right">
                              {p.recommendedRestock > 0 ? (
                                <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-900">
                                  +{p.recommendedRestock}
                                </span>
                              ) : (
                                <span className="text-[10px] font-semibold text-emerald-800">OK</span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="overflow-x-auto rounded-lg border border-mythria-stone">
                  <div className="flex items-center justify-between bg-mythria-sand/60 px-4 py-2">
                    <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-mythria-obsidian">
                      <Layers className="h-3.5 w-3.5 text-mythria-gold" />
                      Top Product × Colour × Size SKUs Moving Fast
                    </span>
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-mythria-stone text-mythria-muted">
                        <th className="p-2.5">Item / Colour / Size</th>
                        <th className="p-2.5 text-right">Now</th>
                        <th className="p-2.5 text-right">Last Yr</th>
                        <th className="p-2.5 text-right">Stock</th>
                        <th className="p-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-mythria-stone/50">
                      {data.velocity.variants.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="p-4 text-center text-mythria-muted">
                            No variant movement recorded yet.
                          </td>
                        </tr>
                      ) : (
                        data.velocity.variants.map((v) => (
                          <tr key={v.sku}>
                            <td className="p-2.5">
                              <p className="font-medium text-mythria-obsidian">
                                {v.productName}
                              </p>
                              <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-mythria-muted">
                                <span
                                  className="h-2.5 w-2.5 rounded-full border border-black/15"
                                  style={{ backgroundColor: v.colorHex }}
                                />
                                <span>{v.colorName}</span>
                                <span>·</span>
                                <span className="font-mono font-bold text-mythria-obsidian">
                                  {v.size}
                                </span>
                                <span>·</span>
                                <span className="font-mono">{v.sku}</span>
                              </div>
                            </td>
                            <td className="p-2.5 text-right font-bold">{v.unitsSold}</td>
                            <td className="p-2.5 text-right text-mythria-muted">
                              {v.prevYearUnitsSold}
                            </td>
                            <td className="p-2.5 text-right">{v.stockLeft}</td>
                            <td className="p-2.5 text-right">
                              {v.recommendedRestock > 0 ? (
                                <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-900">
                                  Restock +{v.recommendedRestock}
                                </span>
                              ) : (
                                <span className="text-[10px] font-semibold text-emerald-800">
                                  Stocked
                                </span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Inventory Alerts + Recent Transactions */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-5 rounded-lg border border-mythria-stone bg-white p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 font-editorial text-2xl font-medium">
                  <AlertTriangle className="h-5 w-5 text-mythria-terracotta" />
                  Inventory Alerts
                </h2>
                <Link href="/admin/products" className="text-xs font-semibold text-mythria-gold underline">
                  Manage Stock
                </Link>
              </div>

              <div>
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-mythria-terracotta">
                  Out of Stock ({data.outOfStockVariants.length})
                </p>
                {data.outOfStockVariants.length === 0 ? (
                  <p className="text-xs text-mythria-muted">All active variants have stock.</p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {data.outOfStockVariants.map((v) => (
                      <li key={v.id} className="flex justify-between">
                        <span>{v.product.name} ({v.size})</span>
                        <span className="font-mono text-mythria-terracotta">{v.sku}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="border-t border-mythria-stone pt-3">
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-mythria-gold">
                  Low Stock ≤ 5 ({data.lowStockVariants.length})
                </p>
                {data.lowStockVariants.length === 0 ? (
                  <p className="text-xs text-mythria-muted">No low-stock variants.</p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {data.lowStockVariants.map((v) => (
                      <li key={v.id} className="flex justify-between">
                        <span>{v.product.name} ({v.size})</span>
                        <span className="font-bold text-mythria-terracotta">{v.stock} left</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="lg:col-span-7 rounded-lg border border-mythria-stone bg-white p-6">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 font-editorial text-2xl font-medium">
                  <Package className="h-5 w-5 text-mythria-gold" />
                  Recent Transactions &amp; Settlement
                </h2>
                <Link href="/admin/orders" className="text-xs font-semibold text-mythria-gold underline">
                  View All Orders
                </Link>
              </div>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-mythria-stone text-mythria-muted">
                      <th className="py-2">Order</th>
                      <th className="py-2">Customer</th>
                      <th className="py-2">Outcome</th>
                      <th className="py-2 text-right">Order Value</th>
                      <th className="py-2 text-right">Net Realized</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-mythria-stone/50">
                    {data.recentTransactions.map((t) => (
                      <tr key={t.id}>
                        <td className="py-2.5 font-semibold">{t.orderNumber}</td>
                        <td className="py-2.5">
                          <p>{t.customerName}</p>
                          <p className="text-[10px] text-mythria-muted">
                            {t.paymentMethod} · {t.paymentStatus}
                          </p>
                        </td>
                        <td className="py-2.5">
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                              t.outcome === "REALIZED"
                                ? "bg-emerald-100 text-emerald-900"
                                : t.outcome === "PENDING_COLLECTION"
                                ? "bg-amber-100 text-amber-900"
                                : "bg-red-100 text-red-900"
                            }`}
                          >
                            {t.outcome.replace(/_/g, " ")}
                          </span>
                        </td>
                        <td className="py-2.5 text-right text-mythria-muted">
                          {formatINR(t.totalPaise)}
                        </td>
                        <td className="py-2.5 text-right font-bold">
                          {t.cancelledPaise > 0 ? (
                            <span className="text-mythria-terracotta">₹0 (Cancelled)</span>
                          ) : t.returnedPaise > 0 && t.netRealizedPaise === 0 ? (
                            <span className="text-mythria-terracotta">₹0 (Returned)</span>
                          ) : (
                            <span className="text-emerald-900">{formatINR(t.netRealizedPaise)}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      ) : null}
      </div>

      {/* Monthly / Yearly Tax Filing Statement Review Modal */}
      {statementOpen && data && (
        <TaxStatementModal
          initialData={data}
          initialPreset={preset}
          initialMonth={selMonth}
          initialYear={selYear}
          onClose={() => setStatementOpen(false)}
        />
      )}
    </div>
  );
}
