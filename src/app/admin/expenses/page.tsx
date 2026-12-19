"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Edit,
  FileDown,
  FileSpreadsheet,
  IndianRupee,
  Plus,
  Printer,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import { formatINR } from "@/lib/currency";
import type { AnalyticsPayload } from "@/lib/analyticsService";
import { EXPENSE_CATEGORY_META, getExpenseCategoryMeta } from "@/lib/expenseCategories";

interface ExpenseRow {
  id: string;
  title: string;
  category: string;
  amountPaise: number;
  gstPaidPaise: number;
  vendorName: string | null;
  invoiceNumber: string | null;
  paymentMethod: string;
  storeCity: string | null;
  expenseDate: string;
  notes: string | null;
  createdByName: string | null;
}

interface ExpensesApiResponse {
  range: AnalyticsPayload["range"];
  seller: AnalyticsPayload["seller"];
  accounting: AnalyticsPayload["accounting"];
  expensesSummary: AnalyticsPayload["expensesSummary"];
  monthlySchedule: AnalyticsPayload["monthlySchedule"];
  filteredTotalPaise: number;
  filteredGstInputPaise: number;
  expenses: ExpenseRow[];
}

const PRESETS = [
  { id: "today", label: "Today" },
  { id: "7d", label: "Last 7 Days" },
  { id: "30d", label: "Last 30 Days" },
  { id: "this_month", label: "This Month" },
  { id: "prev_month", label: "Previous Month" },
  { id: "month", label: "Select Month" },
  { id: "year", label: "Full Year" },
  { id: "fy", label: "Financial Year (Apr–Mar)" },
  { id: "custom", label: "Custom" },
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

export default function AdminExpensesPage() {
  const now = new Date();
  const [preset, setPreset] = useState("30d");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [selMonth, setSelMonth] = useState<number>(now.getMonth() + 1);
  const [selYear, setSelYear] = useState<number>(now.getFullYear());
  const [categoryFilter, setCategoryFilter] = useState("");
  const [search, setSearch] = useState("");

  const [data, setData] = useState<ExpensesApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Add / Edit Expense Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: "",
    category: "FABRIC_INVENTORY",
    amountRupees: "",
    gstPaidRupees: "0",
    vendorName: "",
    invoiceNumber: "",
    paymentMethod: "UPI",
    storeCity: "",
    expenseDate: now.toISOString().slice(0, 10),
    notes: "",
  });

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
    if (categoryFilter) params.set("category", categoryFilter);
    if (search.trim()) params.set("q", search.trim());
    return params;
  }, [preset, fromDate, toDate, selMonth, selYear, categoryFilter, search]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/expenses?${buildQueryParams().toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, [buildQueryParams]);

  useEffect(() => {
    if (preset !== "custom" || (fromDate && toDate)) {
      loadData();
    }
  }, [preset, fromDate, toDate, loadData]);

  const exportUrl = (format: "pdf" | "xlsx" | "csv") => {
    const params = buildQueryParams();
    params.set("format", format);
    return `/api/admin/expenses/export?${params.toString()}`;
  };

  const openCreate = () => {
    setEditingId(null);
    setFormError(null);
    setForm({
      title: "",
      category: "FABRIC_INVENTORY",
      amountRupees: "",
      gstPaidRupees: "0",
      vendorName: "",
      invoiceNumber: "",
      paymentMethod: "UPI",
      storeCity: "",
      expenseDate: new Date().toISOString().slice(0, 10),
      notes: "",
    });
    setModalOpen(true);
  };

  const openEdit = (ex: ExpenseRow) => {
    setEditingId(ex.id);
    setFormError(null);
    setForm({
      title: ex.title,
      category: ex.category,
      amountRupees: String(ex.amountPaise / 100),
      gstPaidRupees: String(ex.gstPaidPaise / 100),
      vendorName: ex.vendorName || "",
      invoiceNumber: ex.invoiceNumber || "",
      paymentMethod: ex.paymentMethod,
      storeCity: ex.storeCity || "",
      expenseDate: ex.expenseDate.slice(0, 10),
      notes: ex.notes || "",
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const amt = Number(form.amountRupees);
    const gst = Number(form.gstPaidRupees || 0);
    if (!Number.isFinite(amt) || amt <= 0) {
      setFormError("Please enter a valid positive amount in ₹.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        category: form.category,
        amountRupees: amt,
        gstPaidRupees: Number.isFinite(gst) && gst >= 0 ? gst : 0,
        vendorName: form.vendorName.trim() || null,
        invoiceNumber: form.invoiceNumber.trim() || null,
        paymentMethod: form.paymentMethod,
        storeCity: form.storeCity.trim() || null,
        expenseDate: form.expenseDate,
        notes: form.notes.trim() || null,
      };
      const res = await fetch(
        editingId ? `/api/admin/expenses/${editingId}` : "/api/admin/expenses",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const out = await res.json();
      if (!res.ok) {
        setFormError(out.error || "Could not save expense.");
        return;
      }
      setModalOpen(false);
      setFeedback(
        editingId
          ? `Updated expense "${payload.title}".`
          : `Logged expense "${payload.title}" (${formatINR(Math.round(amt * 100))}).`
      );
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (ex: ExpenseRow) => {
    if (!confirm(`Delete expense "${ex.title}" (${formatINR(ex.amountPaise)})?`)) return;
    const res = await fetch(`/api/admin/expenses/${ex.id}`, { method: "DELETE" });
    if (res.ok) {
      setFeedback(`Deleted expense "${ex.title}".`);
      await loadData();
    }
  };

  const r = data?.accounting.range;
  const exSum = data?.expensesSummary;
  const isProfit = (exSum?.actualNetProfitPaise ?? 0) >= 0;

  return (
    <div className="min-w-0 max-w-full space-y-6">
      {/* Header & Exports */}
      <div className="no-print flex flex-col justify-between gap-4 border-b border-mythria-stone pb-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-mythria-gold">
              PROFIT &amp; LOSS ACCOUNTING
            </p>
            <h1 className="font-editorial text-4xl font-medium">Expenses &amp; Net Profit</h1>
            <p className="mt-1 text-xs text-mythria-muted">
              Track fabric, tailoring, ads, rent &amp; shipping costs alongside Net Realized Revenue to see true profit &amp; Input GST credit.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 rounded bg-mythria-obsidian px-4 py-2 font-semibold text-white hover:bg-mythria-charcoal"
            >
              <Plus className="h-4 w-4 text-mythria-gold-light" />
              Log Expense
            </button>
            <a
              href={exportUrl("pdf")}
              className="inline-flex items-center gap-1.5 rounded border border-mythria-obsidian bg-white px-3.5 py-2 font-semibold hover:bg-mythria-sand"
            >
              <FileDown className="h-4 w-4 text-mythria-gold" />
              P&amp;L Report PDF
            </a>
            <a
              href={exportUrl("xlsx")}
              className="inline-flex items-center gap-1.5 rounded border border-mythria-stone bg-white px-3.5 py-2 font-semibold hover:bg-mythria-sand"
            >
              <FileSpreadsheet className="h-4 w-4 text-mythria-sage" />
              Excel (.xlsx)
            </a>
            <a
              href={exportUrl("csv")}
              className="inline-flex items-center gap-1.5 rounded border border-mythria-stone bg-white px-3 py-2 font-semibold hover:bg-mythria-sand"
            >
              <FileDown className="h-3.5 w-3.5" /> CSV
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded border border-mythria-stone bg-white px-3 py-2 font-semibold hover:bg-mythria-sand"
            >
              <Printer className="h-3.5 w-3.5" /> Print
            </button>
          </div>
        </div>

        {/* Period & Filters */}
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
                  className="bg-transparent font-semibold focus:outline-none"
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
                className="bg-transparent font-semibold focus:outline-none"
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
            <div className="flex items-center gap-2 text-xs">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="rounded border border-mythria-stone bg-white px-2.5 py-1"
              />
              <span>to</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="rounded border border-mythria-stone bg-white px-2.5 py-1"
              />
            </div>
          )}
        </div>
      </div>

      {feedback && (
        <div className="no-print flex items-center justify-between rounded-lg border border-mythria-sage/40 bg-mythria-sage/10 px-4 py-2.5 text-xs text-mythria-sage font-medium">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="py-12 text-center text-sm text-mythria-muted">
          Loading Revenue vs Expense Profit Statement...
        </div>
      ) : data && r && exSum ? (
        <>
          {/* Print Header */}
          <div className="hidden print:block border-b-2 border-mythria-obsidian pb-3 mb-4">
            <h2 className="font-editorial text-2xl font-bold">
              {data.seller.storeName} — Revenue, Expenses &amp; Actual Net Profit Report
            </h2>
            <p className="text-xs text-mythria-muted">
              Period: {data.range.label} ({data.range.from.slice(0, 10)} to {data.range.to.slice(0, 10)})
            </p>
          </div>

          {/* 4 Headline Comparison Cards: Revenue vs Expenses vs Actual Net Profit vs GST */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-mythria-stone bg-white p-5">
              <div className="flex items-center justify-between text-xs text-mythria-muted">
                <span>Net Realized Revenue</span>
                <IndianRupee className="h-4 w-4 text-mythria-gold" />
              </div>
              <p className="mt-2 font-editorial text-3xl font-bold text-mythria-obsidian">
                {formatINR(r.netRealizedRevenuePaise)}
              </p>
              <p className="mt-1 text-[11px] text-mythria-muted">
                Gross {formatINR(r.grossOrderValuePaise)} · Cancel/Ret −
                {formatINR(r.cancelledPaise + r.returnedPaise)}
              </p>
            </div>

            <div className="rounded-lg border border-red-200 bg-red-50/40 p-5">
              <div className="flex items-center justify-between text-xs text-mythria-terracotta font-semibold">
                <span>Total Business Expenses</span>
                <Wallet className="h-4 w-4 text-mythria-terracotta" />
              </div>
              <p className="mt-2 font-editorial text-3xl font-bold text-mythria-terracotta">
                −{formatINR(exSum.rangeExpensesPaise)}
              </p>
              <p className="mt-1 text-[11px] text-red-900/80">
                {exSum.rangeExpenseCount} expense(s) · Lifetime:{" "}
                {formatINR(exSum.lifetimeExpensesPaise)}
              </p>
            </div>

            <div
              className={`rounded-lg border p-5 ${
                isProfit
                  ? "border-emerald-300 bg-emerald-50"
                  : "border-red-300 bg-red-100/70"
              }`}
            >
              <div className="flex items-center justify-between text-xs font-bold">
                <span className={isProfit ? "text-emerald-900" : "text-red-900"}>
                  Actual Net {isProfit ? "Profit" : "Loss"}
                </span>
                {isProfit ? (
                  <ArrowUpRight className="h-4 w-4 text-emerald-700" />
                ) : (
                  <ArrowDownRight className="h-4 w-4 text-red-700" />
                )}
              </div>
              <p
                className={`mt-2 font-editorial text-3xl font-bold ${
                  isProfit ? "text-emerald-950" : "text-red-950"
                }`}
              >
                {formatINR(exSum.actualNetProfitPaise)}
              </p>
              <p className={`mt-1 text-[11px] font-semibold ${isProfit ? "text-emerald-900" : "text-red-900"}`}>
                Margin: {exSum.profitMarginPct}% · Lifetime Profit:{" "}
                {formatINR(exSum.lifetimeNetProfitPaise)}
              </p>
            </div>

            <div className="rounded-lg border border-mythria-stone bg-mythria-ivory/60 p-5">
              <div className="flex items-center justify-between text-xs text-mythria-muted">
                <span>Net GST Position (Output − ITC)</span>
                <TrendingUp className="h-4 w-4 text-mythria-gold" />
              </div>
              <p className="mt-2 font-editorial text-3xl font-bold text-mythria-obsidian">
                {formatINR(exSum.netGstAfterItcPaise)}
              </p>
              <p className="mt-1 text-[11px] text-mythria-muted">
                Output GST {formatINR(r.gstTotalPaise)} − Input ITC{" "}
                {formatINR(exSum.rangeGstInputPaise)}
              </p>
            </div>
          </div>

          {/* Visual Comparison: Expenses by Category + Month-by-Month Revenue vs Expenses vs Profit */}
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Category Breakdown */}
            <div className="lg:col-span-5 rounded-xl border border-mythria-stone bg-white p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-mythria-stone/60 pb-2.5">
                <h2 className="font-editorial text-2xl font-medium">
                  Spend by Category
                </h2>
                <span className="text-[11px] font-semibold text-mythria-muted">
                  {formatINR(exSum.rangeExpensesPaise)} total
                </span>
              </div>

              {exSum.byCategory.length === 0 ? (
                <p className="py-8 text-center text-xs text-mythria-muted">
                  No expenses logged in this period yet. Click &ldquo;Log Expense&rdquo; above to add fabric, courier, ad spend, rent, or salary entries.
                </p>
              ) : (
                <div className="space-y-3">
                  {exSum.byCategory.map((c) => {
                    const meta = getExpenseCategoryMeta(c.category);
                    const pct =
                      exSum.rangeExpensesPaise > 0
                        ? Math.round((c.amountPaise / exSum.rangeExpensesPaise) * 100)
                        : 0;
                    return (
                      <div key={c.category} className="space-y-1 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-mythria-obsidian">
                            {meta.label}{" "}
                            <span className="text-[10px] font-normal text-mythria-muted">
                              ({c.count})
                            </span>
                          </span>
                          <span className="font-bold">
                            {formatINR(c.amountPaise)}{" "}
                            <span className="text-[10px] font-normal text-mythria-muted">
                              ({pct}%)
                            </span>
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-mythria-sand">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{ width: `${Math.max(4, pct)}%`, backgroundColor: meta.color }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Month-by-Month Revenue vs Expenses vs Profit Comparison Table */}
            <div className="lg:col-span-7 rounded-xl border border-mythria-stone bg-white p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-mythria-stone/60 pb-2.5">
                <h2 className="font-editorial text-2xl font-medium">
                  Monthly Revenue vs Expenses vs Profit ({data.range.scheduleLabel})
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-mythria-stone bg-mythria-sand/60 text-mythria-muted">
                      <th className="p-2.5">Month</th>
                      <th className="p-2.5 text-right">Net Revenue</th>
                      <th className="p-2.5 text-right">Expenses</th>
                      <th className="p-2.5 text-right">Actual Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-mythria-stone/50">
                    {data.monthlySchedule.map((m) => (
                      <tr key={m.monthKey} className="hover:bg-mythria-ivory/60">
                        <td className="p-2.5 font-semibold">{m.monthLabel}</td>
                        <td className="p-2.5 text-right">{formatINR(m.netRealizedRevenuePaise)}</td>
                        <td className="p-2.5 text-right text-mythria-terracotta">
                          {m.expensesPaise > 0 ? `−${formatINR(m.expensesPaise)}` : "₹0"}
                        </td>
                        <td
                          className={`p-2.5 text-right font-bold ${
                            m.netProfitPaise >= 0 ? "text-emerald-900" : "text-red-800"
                          }`}
                        >
                          {formatINR(m.netProfitPaise)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Search & Category Filter + Itemized Expense Ledger */}
          <div className="rounded-xl border border-mythria-stone bg-white p-5 space-y-4">
            <div className="no-print flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-editorial text-2xl font-medium">
                Itemized Expense Register ({data.expenses.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search vendor, title, bill #..."
                  className="rounded border border-mythria-stone px-3 py-1.5"
                />
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="rounded border border-mythria-stone bg-white px-3 py-1.5"
                >
                  <option value="">All Categories</option>
                  {EXPENSE_CATEGORY_META.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-mythria-stone bg-mythria-sand/60 text-mythria-muted">
                    <th className="p-2.5">Date</th>
                    <th className="p-2.5">Expense &amp; Vendor</th>
                    <th className="p-2.5">Category</th>
                    <th className="p-2.5">Payment / Branch</th>
                    <th className="p-2.5 text-right">GST ITC</th>
                    <th className="p-2.5 text-right">Amount</th>
                    <th className="no-print p-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-mythria-stone/50">
                  {data.expenses.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-mythria-muted">
                        No matching expense records found for this filter.
                      </td>
                    </tr>
                  ) : (
                    data.expenses.map((ex) => {
                      const meta = getExpenseCategoryMeta(ex.category);
                      return (
                        <tr key={ex.id} className="hover:bg-mythria-ivory/60">
                          <td className="p-2.5 whitespace-nowrap font-mono text-[11px]">
                            {ex.expenseDate.slice(0, 10)}
                          </td>
                          <td className="p-2.5">
                            <p className="font-semibold text-mythria-obsidian">{ex.title}</p>
                            <p className="text-[10px] text-mythria-muted">
                              {ex.vendorName || "No vendor"}
                              {ex.invoiceNumber ? ` · Ref: ${ex.invoiceNumber}` : ""}
                            </p>
                          </td>
                          <td className="p-2.5">
                            <span className="inline-block rounded bg-mythria-sand px-2 py-0.5 text-[10px] font-semibold text-mythria-obsidian">
                              {meta.label}
                            </span>
                          </td>
                          <td className="p-2.5 text-[11px] text-mythria-muted">
                            {ex.paymentMethod}
                            {ex.storeCity ? ` · ${ex.storeCity}` : ""}
                          </td>
                          <td className="p-2.5 text-right text-mythria-sage">
                            {ex.gstPaidPaise > 0 ? formatINR(ex.gstPaidPaise) : "—"}
                          </td>
                          <td className="p-2.5 text-right font-bold text-mythria-terracotta">
                            {formatINR(ex.amountPaise)}
                          </td>
                          <td className="no-print p-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEdit(ex)}
                                className="rounded border border-mythria-stone p-1.5 hover:bg-mythria-sand"
                                title="Edit expense"
                              >
                                <Edit className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(ex)}
                                className="rounded border border-mythria-stone p-1.5 text-mythria-terracotta hover:bg-red-50"
                                title="Delete expense"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}

      {/* Add / Edit Expense Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/55" onClick={() => setModalOpen(false)} />
          <form
            onSubmit={handleSave}
            className="relative z-10 w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl bg-white p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-mythria-stone pb-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-mythria-gold">
                  {editingId ? "EDIT EXPENSE RECORD" : "RECORD BUSINESS EXPENSE"}
                </p>
                <h2 className="font-editorial text-2xl font-medium">
                  {editingId ? "Update Expense Details" : "Log New Expense"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded p-1 hover:bg-mythria-sand"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="rounded border border-red-200 bg-red-50 p-3 text-mythria-terracotta font-medium">
                {formError}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block font-semibold">Expense Title / Description *</label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Chanderi Silk Fabric Lot — Surat Looms"
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold">Category *</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
                >
                  {EXPENSE_CATEGORY_META.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block font-semibold">Expense Date *</label>
                <input
                  required
                  type="date"
                  value={form.expenseDate}
                  onChange={(e) => setForm({ ...form, expenseDate: e.target.value })}
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold">Total Amount Paid (&#8377;) *</label>
                <input
                  required
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={form.amountRupees}
                  onChange={(e) => setForm({ ...form, amountRupees: e.target.value })}
                  placeholder="e.g. 12500"
                  className="w-full rounded border border-mythria-stone px-3 py-2 font-bold"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold">GST Paid / Input Credit (&#8377;)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.gstPaidRupees}
                  onChange={(e) => setForm({ ...form, gstPaidRupees: e.target.value })}
                  placeholder="0 if non-GST vendor"
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold">Vendor / Party Name</label>
                <input
                  value={form.vendorName}
                  onChange={(e) => setForm({ ...form, vendorName: e.target.value })}
                  placeholder="e.g. Kaveri Handlooms / Meta Ads"
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold">Vendor Bill / Invoice #</label>
                <input
                  value={form.invoiceNumber}
                  onChange={(e) => setForm({ ...form, invoiceNumber: e.target.value })}
                  placeholder="e.g. INV-SUR-409"
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold">Payment Method</label>
                <select
                  value={form.paymentMethod}
                  onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                  className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
                >
                  <option value="UPI">UPI</option>
                  <option value="BANK_TRANSFER">Bank Transfer / NEFT / IMPS</option>
                  <option value="CASH">Cash</option>
                  <option value="CARD">Business Card</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block font-semibold">Branch / City (Optional)</label>
                <input
                  value={form.storeCity}
                  onChange={(e) => setForm({ ...form, storeCity: e.target.value })}
                  placeholder="e.g. Chennai"
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block font-semibold">Notes</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Any audit details or remarks..."
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-mythria-stone pt-3">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded border border-mythria-stone px-4 py-2 font-semibold hover:bg-mythria-sand"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded bg-mythria-obsidian px-5 py-2 font-semibold uppercase tracking-wider text-white disabled:opacity-50"
              >
                {saving ? "Saving..." : editingId ? "Save Changes" : "Log Expense"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
