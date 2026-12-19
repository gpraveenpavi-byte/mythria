"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, MessageSquareHeart, Send, Star } from "lucide-react";

interface FeedbackRecord {
  id: string;
  category: string;
  rating: number;
  subject: string;
  message: string;
  orderNumber: string | null;
  status: string;
  adminReply: string | null;
  repliedByName: string | null;
  repliedAt: string | null;
  createdAt: string;
}

const CATEGORIES = [
  { value: "GENERAL", label: "General Shopping Experience" },
  { value: "PRODUCT", label: "Fabric, Fit & Product Quality" },
  { value: "ORDER_DELIVERY", label: "Order & Delivery Experience" },
  { value: "STORE_EXPERIENCE", label: "Offline Store Visit" },
  { value: "SUGGESTION", label: "Design / Feature Suggestion" },
];

export default function CustomerFeedbackPage() {
  const [customerName, setCustomerName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [category, setCategory] = useState("GENERAL");
  const [rating, setRating] = useState(5);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [recentOrders, setRecentOrders] = useState<string[]>([]);

  const [myFeedbacks, setMyFeedbacks] = useState<FeedbackRecord[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadMyFeedback = useCallback(async () => {
    try {
      const res = await fetch("/api/feedback", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setMyFeedbacks(data.myFeedbacks || []);
      if (data.prefill) {
        setCustomerName((prev) => prev || data.prefill.name || "");
        setEmail((prev) => prev || data.prefill.email || "");
        setPhone((prev) => prev || data.prefill.phone || "");
        setRecentOrders(data.prefill.recentOrderNumbers || []);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadMyFeedback();
  }, [loadMyFeedback]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmittedNotice(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          email,
          phone,
          category,
          rating,
          subject,
          message,
          orderNumber,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not submit feedback.");
        return;
      }

      setSubmittedNotice(
        "Thank you! Your feedback has been received by our customer support team."
      );
      setSubject("");
      setMessage("");
      setOrderNumber("");
      setRating(5);
      setMyFeedbacks((prev) => [data.feedback, ...prev]);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8 space-y-10">
      <div className="border-b border-mythria-stone pb-6 text-center max-w-2xl mx-auto">
        <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-mythria-gold">
          Customer Feedback &amp; Support
        </p>
        <h1 className="mt-2 font-editorial text-4xl font-medium text-mythria-obsidian">
          Share Your Feedback
        </h1>
        <p className="mt-2 text-sm text-mythria-muted">
          Tell us about our clothes, fit, delivery, website experience, or store visit. Our team reads and replies directly.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-mythria-stone bg-white p-6 shadow-sm space-y-4 lg:col-span-7"
        >
          <div className="flex items-center gap-2 border-b border-mythria-stone/60 pb-3">
            <MessageSquareHeart className="h-5 w-5 text-mythria-gold" />
            <h2 className="font-editorial text-2xl font-medium">Write to MYTHRIA</h2>
          </div>

          {submittedNotice && (
            <div className="flex items-center gap-2 rounded-lg border border-mythria-sage/40 bg-mythria-sage/10 p-3 text-xs font-medium text-mythria-sage">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{submittedNotice}</span>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-lg border border-mythria-terracotta/40 bg-mythria-terracotta/10 p-3 text-xs font-medium text-mythria-terracotta">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-mythria-obsidian">
              Overall Experience Rating
            </label>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setRating(num)}
                  className="rounded-md p-1 transition hover:scale-110"
                  aria-label={`Rate ${num} stars`}
                >
                  <Star
                    className={`h-6 w-6 ${
                      num <= rating
                        ? "fill-mythria-gold text-mythria-gold"
                        : "text-mythria-stone"
                    }`}
                  />
                </button>
              ))}
              <span className="ml-2 text-xs font-medium text-mythria-muted">{rating} / 5</span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
            <div>
              <label className="mb-1 block font-semibold">Your Name *</label>
              <input
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Full Name"
                className="w-full rounded-lg border border-mythria-stone px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Email Address *</label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-mythria-stone px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Mobile Number (Optional)</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91..."
                className="w-full rounded-lg border border-mythria-stone px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-mythria-stone bg-white px-3 py-2"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
            <div>
              <label className="mb-1 block font-semibold">Subject *</label>
              <input
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Kurta fabric & sizing review"
                className="w-full rounded-lg border border-mythria-stone px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Order # (Optional)</label>
              {recentOrders.length > 0 ? (
                <select
                  value={orderNumber}
                  onChange={(e) => setOrderNumber(e.target.value)}
                  className="w-full rounded-lg border border-mythria-stone bg-white px-3 py-2"
                >
                  <option value="">Not related to a specific order</option>
                  {recentOrders.map((num) => (
                    <option key={num} value={num}>
                      {num}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  value={orderNumber}
                  onChange={(e) => setOrderNumber(e.target.value)}
                  placeholder="MYT-2026-..."
                  className="w-full rounded-lg border border-mythria-stone px-3 py-2"
                />
              )}
            </div>
          </div>

          <div className="text-xs">
            <label className="mb-1 block font-semibold">Your Message *</label>
            <textarea
              required
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Share what you loved or how we can serve you better..."
              className="w-full rounded-lg border border-mythria-stone p-3"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-mythria-obsidian py-3 text-xs font-semibold uppercase tracking-widest text-white hover:bg-mythria-charcoal disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {submitting ? "Submitting..." : "Submit Feedback"}
          </button>
        </form>

        {/* Submitted History + Replies */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-2xl border border-mythria-stone bg-white p-6 space-y-4">
            <h2 className="font-editorial text-2xl font-medium">
              Your Feedback &amp; Replies
            </h2>
            {myFeedbacks.length === 0 ? (
              <p className="text-xs leading-relaxed text-mythria-muted">
                When you submit feedback (or sign in to your account), all your submitted notes and direct replies from our MYTHRIA support team appear here.
              </p>
            ) : (
              <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
                {myFeedbacks.map((fb) => (
                  <div
                    key={fb.id}
                    className="rounded-xl border border-mythria-stone/70 bg-mythria-ivory/60 p-4 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-mythria-obsidian">{fb.subject}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          fb.status === "REPLIED" || fb.status === "RESOLVED"
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            : "bg-amber-50 text-amber-800 border border-amber-200"
                        }`}
                      >
                        {fb.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 text-mythria-gold">
                      {"★".repeat(fb.rating)}
                      <span className="text-mythria-stone">{"★".repeat(Math.max(0, 5 - fb.rating))}</span>
                      <span className="ml-2 text-[10px] text-mythria-muted">
                        {new Date(fb.createdAt).toLocaleDateString("en-IN")}
                      </span>
                    </div>
                    <p className="text-mythria-charcoal">{fb.message}</p>

                    {fb.adminReply && (
                      <div className="mt-2 rounded-lg border-l-2 border-mythria-gold bg-white p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-mythria-gold">
                          MYTHRIA Reply {fb.repliedByName ? `(${fb.repliedByName})` : ""}
                        </p>
                        <p className="mt-1 text-xs text-mythria-obsidian whitespace-pre-line">
                          {fb.adminReply}
                        </p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
