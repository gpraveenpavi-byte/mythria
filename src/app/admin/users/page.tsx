"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Activity, RefreshCw, Search, UserCheck, UserPlus, UserX, Users } from "lucide-react";

interface UserRow {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  loginMethod: string;
  isActive: boolean;
  orderCount: number;
  totalSpentPaise: number;
  lastLoginAt: string | null;
  createdAt: string;
}

interface UserStats {
  totalCustomers: number;
  newToday: number;
  new7d: number;
  new30d: number;
  activeVisitorsNow: number;
  recentVisitors24h: number;
}

export default function AdminUsersPage() {
  const [stats, setStats] = useState<UserStats>({
    totalCustomers: 0,
    newToday: 0,
    new7d: 0,
    new30d: 0,
    activeVisitorsNow: 0,
    recentVisitors24h: 0,
  });
  const [items, setItems] = useState<UserRow[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const load = useCallback(async (search: string) => {
    setLoading(true);
    setError(null);
    try {
      const qs = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : "";
      const res = await fetch(`/api/admin/users${qs}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to load users");
      } else {
        setStats(data.stats);
        setItems(data.items || []);
      }
    } catch {
      setError("Network error while loading customers.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load("");
  }, [load]);

  const toggleActive = async (row: UserRow) => {
    setUpdatingId(row.id);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: row.id, isActive: !row.isActive }),
      });
      if (res.ok) {
        setItems((prev) =>
          prev.map((u) => (u.id === row.id ? { ...u, isActive: !row.isActive } : u))
        );
      }
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-mythria-gold">
            Customer Insights
          </p>
          <h1 className="mt-1 font-editorial text-3xl font-medium text-mythria-obsidian">
            Customers &amp; Visitors
          </h1>
          <p className="mt-1 text-xs text-mythria-muted">
            Track live visitors, new account sign-ups, and manage customer access.
          </p>
        </div>
        <button
          type="button"
          onClick={() => load(query)}
          className="inline-flex items-center gap-2 rounded-lg border border-mythria-stone bg-white px-4 py-2 text-xs font-semibold text-mythria-obsidian hover:bg-mythria-sand"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-mythria-stone bg-white p-4">
          <div className="flex items-center justify-between text-xs text-mythria-muted">
            <span>Active Visitors Now</span>
            <Activity className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-mythria-obsidian">
            {stats.activeVisitorsNow}
          </p>
          <p className="mt-1 text-[11px] text-mythria-muted">
            {stats.recentVisitors24h} in last 24h
          </p>
        </div>

        <div className="rounded-xl border border-mythria-stone bg-white p-4">
          <div className="flex items-center justify-between text-xs text-mythria-muted">
            <span>Total Accounts</span>
            <Users className="h-4 w-4 text-mythria-gold" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-mythria-obsidian">
            {stats.totalCustomers}
          </p>
          <p className="mt-1 text-[11px] text-mythria-muted">
            Registered customers
          </p>
        </div>

        <div className="rounded-xl border border-mythria-stone bg-white p-4">
          <div className="flex items-center justify-between text-xs text-mythria-muted">
            <span>New Sign-Ups (24h)</span>
            <UserPlus className="h-4 w-4 text-mythria-gold" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-mythria-obsidian">
            {stats.newToday}
          </p>
          <p className="mt-1 text-[11px] text-mythria-muted">
            {stats.new7d} in last 7 days
          </p>
        </div>

        <div className="rounded-xl border border-mythria-stone bg-white p-4">
          <div className="flex items-center justify-between text-xs text-mythria-muted">
            <span>New Sign-Ups (30d)</span>
            <UserCheck className="h-4 w-4 text-mythria-sage" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-mythria-obsidian">
            {stats.new30d}
          </p>
          <p className="mt-1 text-[11px] text-mythria-muted">
            Last 30 days
          </p>
        </div>
      </div>

      {/* Search */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          load(query);
        }}
        className="flex flex-wrap items-center gap-2"
      >
        <div className="relative flex-1 min-w-[240px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mythria-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by customer name, email, or phone..."
            className="w-full rounded-lg border border-mythria-stone bg-white py-2.5 pl-9 pr-4 text-sm focus:border-mythria-gold focus:outline-none"
          />
        </div>
        <button
          type="submit"
          className="rounded-lg bg-mythria-obsidian px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-mythria-charcoal"
        >
          Search
        </button>
      </form>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-mythria-stone bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-mythria-stone bg-mythria-ivory/60 text-[11px] font-semibold uppercase tracking-wider text-mythria-muted">
            <tr>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Sign-In</th>
              <th className="px-4 py-3">Orders</th>
              <th className="px-4 py-3">Total Spent</th>
              <th className="px-4 py-3">Joined</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-mythria-stone/60">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-xs text-mythria-muted">
                  Loading customers...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-xs text-mythria-muted">
                  No customers found yet.
                </td>
              </tr>
            ) : (
              items.map((u) => (
                <tr key={u.id} className="hover:bg-mythria-ivory/40">
                  <td className="px-4 py-3">
                    <p className="font-medium text-mythria-obsidian">{u.name}</p>
                    <p className="text-xs text-mythria-muted">{u.email || u.phone || "—"}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-mythria-charcoal">{u.loginMethod}</td>
                  <td className="px-4 py-3 text-xs text-mythria-obsidian">{u.orderCount}</td>
                  <td className="px-4 py-3 text-xs font-medium text-mythria-obsidian">
                    ₹{(u.totalSpentPaise / 100).toLocaleString("en-IN")}
                  </td>
                  <td className="px-4 py-3 text-xs text-mythria-muted">
                    {new Date(u.createdAt).toLocaleDateString("en-IN")}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        u.isActive
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-red-50 text-red-700"
                      }`}
                    >
                      {u.isActive ? "Active" : "Blocked"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      disabled={updatingId === u.id}
                      onClick={() => toggleActive(u)}
                      className="inline-flex items-center gap-1 rounded border border-mythria-stone px-2.5 py-1 text-xs font-medium text-mythria-obsidian hover:bg-mythria-sand disabled:opacity-50"
                    >
                      {u.isActive ? (
                        <>
                          <UserX className="h-3.5 w-3.5 text-red-600" />
                          Block
                        </>
                      ) : (
                        <>
                          <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                          Activate
                        </>
                      )}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
