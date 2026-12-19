"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Mail,
  MessageSquareHeart,
  Search,
  Send,
  Star,
} from "lucide-react";

interface AdminFeedbackItem {
  id: string;
  customerName: string;
  email: string;
  phone: string | null;
  category: string;
  rating: number;
  subject: string;
  message: string;
  orderNumber: string | null;
  status: "NEW" | "IN_REVIEW" | "REPLIED" | "RESOLVED";
  adminReply: string | null;
  repliedByName: string | null;
  repliedAt: string | null;
  createdAt: string;
}

interface FeedbackSummary {
  total: number;
  newCount: number;
  repliedCount: number;
  avgRating: number;
}

export default function AdminFeedbackPage() {
  const [feedbacks, setFeedbacks] = useState<AdminFeedbackItem[]>([]);
  const [summary, setSummary] = useState<FeedbackSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [q, setQ] = useState("");

  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set("status", statusFilter);
      if (q.trim()) params.set("q", q.trim());
      const res = await fetch(`/api/admin/feedback?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setFeedbacks(data.feedbacks || []);
        setSummary(data.summary || null);
      }
    } finally {
      setLoading(false);
    }
  }, [statusFilter, q]);

  useEffect(() => {
    const t = setTimeout(load, 180);
    return () => clearTimeout(t);
  }, [load]);

  const sendReply = async (fb: AdminFeedbackItem, nextStatus?: AdminFeedbackItem["status"]) => {
    const replyText = (replyDrafts[fb.id] ?? fb.adminReply ?? "").trim();
    if (!nextStatus && !replyText) return;

    setSavingId(fb.id);
    try {
      const res = await fetch("/api/admin/feedback", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: fb.id,
          status: nextStatus || "REPLIED",
          ...(replyText ? { adminReply: replyText } : {}),
        }),
      });
      if (res.ok) {
        setToast(
          replyText
            ? `Reply sent & emailed to ${fb.customerName} (${fb.email}).`
            : `Updated status for ${fb.subject}.`
        );
        setTimeout(() => setToast(null), 5000);
        await load();
      }
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-amber-800">
          Client Listening &amp; Support
        </p>
        <h1 className="font-serif text-2xl font-normal tracking-tight text-stone-900">
          Customer Feedback &amp; Replies
        </h1>
        <p className="mt-1 text-xs text-stone-500">
          Review feedback from /feedback and reply directly — customers receive an email and live notification.
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-stone-200 bg-white p-4">
          <p className="text-xs font-medium text-stone-500">Total Submissions</p>
          <p className="mt-1 font-serif text-2xl font-semibold text-stone-900">
            {summary?.total ?? "—"}
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-4">
          <p className="text-xs font-medium text-stone-500">Awaiting Reply</p>
          <p className="mt-1 font-serif text-2xl font-semibold text-amber-700">
            {summary?.newCount ?? "—"}
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-4">
          <p className="text-xs font-medium text-stone-500">Replied / Resolved</p>
          <p className="mt-1 font-serif text-2xl font-semibold text-emerald-700">
            {summary?.repliedCount ?? "—"}
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-4">
          <p className="text-xs font-medium text-stone-500">Average Rating</p>
          <p className="mt-1 flex items-center gap-1 font-serif text-2xl font-semibold text-stone-900">
            {summary?.avgRating ?? "—"} <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
          </p>
        </div>
      </div>

      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-700" />
          {toast}
        </div>
      )}

      {/* Search & Status Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-stone-200 bg-white p-4 text-xs">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search customer, email, subject, or order #..."
            className="w-full rounded-lg border border-stone-300 py-2 pl-9 pr-3"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-stone-300 bg-white px-3 py-2"
        >
          <option value="">All Statuses</option>
          <option value="NEW">New</option>
          <option value="IN_REVIEW">In Review</option>
          <option value="REPLIED">Replied</option>
          <option value="RESOLVED">Resolved</option>
        </select>
      </div>

      {/* Feedback Cards */}
      <div className="space-y-4">
        {loading ? (
          <div className="rounded-xl border border-stone-200 bg-white p-10 text-center text-xs text-stone-500">
            Loading customer feedback...
          </div>
        ) : feedbacks.length === 0 ? (
          <div className="rounded-xl border border-stone-200 bg-white p-12 text-center space-y-2">
            <MessageSquareHeart className="mx-auto h-7 w-7 text-stone-300" />
            <p className="text-sm font-medium text-stone-700">No feedback entries match yet</p>
            <p className="text-xs text-stone-500">
              Customers can submit feedback at <code className="font-mono">/feedback</code>.
            </p>
          </div>
        ) : (
          feedbacks.map((fb) => {
            const draft = replyDrafts[fb.id] ?? fb.adminReply ?? "";
            return (
              <div
                key={fb.id}
                className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-stone-900">{fb.subject}</h3>
                      <span className="rounded bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-stone-600">
                        {fb.category.replace(/_/g, " ")}
                      </span>
                      {fb.orderNumber && (
                        <span className="rounded bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-800 border border-amber-200">
                          #{fb.orderNumber}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-stone-500">
                      <strong className="text-stone-800">{fb.customerName}</strong>
                      <span className="inline-flex items-center gap-1">
                        <Mail className="h-3 w-3" /> {fb.email}
                      </span>
                      {fb.phone && <span>{fb.phone}</span>}
                      <span>{new Date(fb.createdAt).toLocaleString("en-IN")}</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs text-amber-600 font-bold">
                      {"★".repeat(fb.rating)}
                      <span className="text-stone-300">{"★".repeat(Math.max(0, 5 - fb.rating))}</span>
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        fb.status === "NEW"
                          ? "bg-amber-100 text-amber-900"
                          : fb.status === "REPLIED" || fb.status === "RESOLVED"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-stone-100 text-stone-700"
                      }`}
                    >
                      {fb.status}
                    </span>
                  </div>
                </div>

                <p className="rounded-xl bg-stone-50 p-3.5 text-xs leading-relaxed text-stone-800 border border-stone-100">
                  {fb.message}
                </p>

                <div className="space-y-2 pt-1">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600">
                    Admin Reply (emailed &amp; notified to customer)
                  </label>
                  <textarea
                    rows={2}
                    value={draft}
                    onChange={(e) =>
                      setReplyDrafts((prev) => ({ ...prev, [fb.id]: e.target.value }))
                    }
                    placeholder="Write your thoughtful reply to this customer..."
                    className="w-full rounded-xl border border-stone-300 p-2.5 text-xs focus:border-stone-900 focus:outline-none"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] text-stone-400">
                      {fb.repliedAt
                        ? `Last replied by ${fb.repliedByName || "Admin"} on ${new Date(
                            fb.repliedAt
                          ).toLocaleString("en-IN")}`
                        : "Not replied yet"}
                    </div>
                    <div className="flex items-center gap-2">
                      {fb.status !== "RESOLVED" && (
                        <button
                          type="button"
                          disabled={savingId === fb.id}
                          onClick={() => sendReply(fb, "RESOLVED")}
                          className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
                        >
                          Mark Resolved
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={savingId === fb.id || !draft.trim()}
                        onClick={() => sendReply(fb, "REPLIED")}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-40"
                      >
                        <Send className="h-3.5 w-3.5" />
                        {savingId === fb.id ? "Sending..." : fb.adminReply ? "Update Reply" : "Send Reply"}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
