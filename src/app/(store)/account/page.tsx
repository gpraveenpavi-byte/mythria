"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Download, Heart, LogOut, MapPin, Package, Plus, Trash2, User } from "lucide-react";
import { useStore } from "@/components/providers/StoreProvider";
import { formatINR } from "@/lib/currency";
import { ProductCard, ProductCardData } from "@/components/store/ProductCard";

interface OrderSummary {
  id: string;
  orderNumber: string;
  orderStatus: string;
  paymentStatus: string;
  totalPaise: number;
  createdAt: string;
  courierName: string | null;
  trackingNumber: string | null;
  items: Array<{ id: string; productName: string; size: string; quantity: number }>;
}

interface AddressRecord {
  id: string;
  label: string;
  fullName: string;
  phone: string;
  line1: string;
  city: string;
  state: string;
  pincode: string;
}

export default function AccountPage() {
  const { user, setIsAuthOpen, logout, refreshUser } = useStore();
  const [tab, setTab] = useState<"orders" | "addresses" | "wishlist" | "profile">("orders");
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [addresses, setAddresses] = useState<AddressRecord[]>([]);
  const [wishlistProducts, setWishlistProducts] = useState<ProductCardData[]>([]);

  const [profileName, setProfileName] = useState("");
  const [profileEmail, setProfileEmail] = useState("");
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  const [newAddr, setNewAddr] = useState({
    label: "Home",
    fullName: "",
    phone: "",
    line1: "",
    city: "",
    state: "Tamil Nadu",
    pincode: "",
  });

  useEffect(() => {
    if (typeof window !== "undefined") {
      const t = new URLSearchParams(window.location.search).get("tab");
      if (t === "wishlist" || t === "addresses" || t === "profile") setTab(t);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    setProfileName(user.name || "");
    setProfileEmail(user.email || "");

    fetch("/api/orders")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.orders && setOrders(d.orders));
    fetch("/api/addresses")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.addresses && setAddresses(d.addresses));
    fetch("/api/wishlist")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.items) {
          setWishlistProducts(d.items.map((w: { product: ProductCardData }) => w.product));
        }
      });
  }, [user]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <User className="mx-auto h-12 w-12 text-mythria-gold" />
        <h1 className="mt-4 font-editorial text-4xl font-medium">Your MYTHRIA Account</h1>
        <p className="mt-2 text-sm text-mythria-muted">
          Sign in with your mobile OTP or Google to access order tracking, GST invoices, saved addresses, and your wishlist.
        </p>
        <button
          type="button"
          onClick={() => setIsAuthOpen(true)}
          className="mt-6 rounded bg-mythria-obsidian px-8 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-white"
        >
          Sign In Now
        </button>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: profileName, email: profileEmail }),
    });
    if (res.ok) {
      await refreshUser();
      setProfileMsg("Profile updated.");
    } else {
      const err = await res.json();
      setProfileMsg(err.error || "Update failed.");
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/addresses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newAddr),
    });
    if (res.ok) {
      const d = await res.json();
      setAddresses((prev) => [d.address, ...prev]);
      setNewAddr({
        label: "Home",
        fullName: "",
        phone: "",
        line1: "",
        city: "",
        state: "Tamil Nadu",
        pincode: "",
      });
    }
  };

  const handleDeleteAddress = async (id: string) => {
    await fetch(`/api/addresses?id=${id}`, { method: "DELETE" });
    setAddresses((prev) => prev.filter((a) => a.id !== id));
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-mythria-stone pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-mythria-gold">
            MYTHRIA PRIVÉ
          </p>
          <h1 className="font-editorial text-4xl font-medium">
            Welcome, {user.name || user.phone || "Guest"}
          </h1>
          <p className="mt-1 text-xs text-mythria-muted">
            {user.phone} {user.email ? `· ${user.email}` : ""}
          </p>
        </div>

        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center gap-2 rounded border border-mythria-stone bg-white px-4 py-2 text-xs font-semibold text-mythria-charcoal hover:bg-mythria-sand"
        >
          <LogOut className="h-3.5 w-3.5" /> Sign Out
        </button>
      </div>

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-2 border-b border-mythria-stone pb-3">
        {[
          { id: "orders", label: "Orders & Tracking", icon: Package },
          { id: "addresses", label: "Saved Addresses", icon: MapPin },
          { id: "wishlist", label: "Wishlist", icon: Heart },
          { id: "profile", label: "Profile & Contact", icon: User },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
                tab === item.id
                  ? "bg-mythria-obsidian text-white"
                  : "bg-white text-mythria-charcoal hover:bg-mythria-sand"
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {item.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="mt-8">
        {tab === "orders" && (
          <div className="space-y-4">
            {orders.length === 0 ? (
              <div className="rounded-lg border border-mythria-stone bg-white p-10 text-center">
                <p className="font-editorial text-2xl">No orders placed yet</p>
                <Link
                  href="/shop"
                  className="mt-4 inline-block rounded bg-mythria-obsidian px-6 py-2.5 text-xs font-semibold uppercase tracking-widest text-white"
                >
                  Discover Collections
                </Link>
              </div>
            ) : (
              orders.map((o) => (
                <div
                  key={o.id}
                  className="flex flex-col justify-between gap-4 rounded-md border border-mythria-stone bg-white p-5 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-bold">{o.orderNumber}</span>
                      <span className="rounded bg-mythria-sand px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-mythria-obsidian">
                        {o.orderStatus.replace(/_/g, " ")}
                      </span>
                    </div>
                    <p className="text-xs text-mythria-muted">
                      Placed on {new Date(o.createdAt).toLocaleDateString("en-IN")} ·{" "}
                      {o.items.map((i) => `${i.productName} (${i.size}) × ${i.quantity}`).join(", ")}
                    </p>
                    {o.trackingNumber && (
                      <p className="text-xs text-mythria-sage">
                        {o.courierName} · AWB: {o.trackingNumber}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-base font-bold">{formatINR(o.totalPaise)}</span>
                    <a
                      href={`/api/orders/${encodeURIComponent(o.orderNumber)}/bill`}
                      className="inline-flex items-center gap-1.5 rounded border border-mythria-stone bg-mythria-ivory px-3 py-2 text-xs font-semibold hover:bg-mythria-sand"
                    >
                      <Download className="h-3.5 w-3.5 text-mythria-gold" /> Download Bill
                    </a>
                    <Link
                      href={`/orders/${o.orderNumber}`}
                      className="rounded border border-mythria-obsidian px-4 py-2 text-xs font-semibold uppercase tracking-wider hover:bg-mythria-obsidian hover:text-white"
                    >
                      Track &amp; Invoice →
                    </Link>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === "addresses" && (
          <div className="grid gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-3">
              {addresses.map((a) => (
                <div
                  key={a.id}
                  className="flex items-start justify-between rounded-md border border-mythria-stone bg-white p-4 text-xs"
                >
                  <div>
                    <span className="rounded bg-mythria-sand px-2 py-0.5 text-[10px] font-bold uppercase">
                      {a.label}
                    </span>
                    <p className="mt-2 font-bold text-sm">{a.fullName}</p>
                    <p className="text-mythria-charcoal">
                      {a.line1}, {a.city}, {a.state} - {a.pincode}
                    </p>
                    <p className="mt-1 text-mythria-muted">Mobile: {a.phone}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteAddress(a.id)}
                    className="text-mythria-muted hover:text-mythria-terracotta"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleAddAddress}
              className="lg:col-span-5 rounded-md border border-mythria-stone bg-white p-5 space-y-3"
            >
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider">
                <Plus className="h-4 w-4" /> Add New Address
              </h3>
              <input
                required
                placeholder="Label (Home / Office)"
                value={newAddr.label}
                onChange={(e) => setNewAddr({ ...newAddr, label: e.target.value })}
                className="w-full rounded border border-mythria-stone px-3 py-2 text-xs"
              />
              <input
                required
                placeholder="Full Name"
                value={newAddr.fullName}
                onChange={(e) => setNewAddr({ ...newAddr, fullName: e.target.value })}
                className="w-full rounded border border-mythria-stone px-3 py-2 text-xs"
              />
              <input
                required
                placeholder="Mobile (+91...)"
                value={newAddr.phone}
                onChange={(e) => setNewAddr({ ...newAddr, phone: e.target.value })}
                className="w-full rounded border border-mythria-stone px-3 py-2 text-xs"
              />
              <input
                required
                placeholder="Street Address"
                value={newAddr.line1}
                onChange={(e) => setNewAddr({ ...newAddr, line1: e.target.value })}
                className="w-full rounded border border-mythria-stone px-3 py-2 text-xs"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  required
                  placeholder="City"
                  value={newAddr.city}
                  onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })}
                  className="rounded border border-mythria-stone px-3 py-2 text-xs"
                />
                <input
                  required
                  placeholder="State"
                  value={newAddr.state}
                  onChange={(e) => setNewAddr({ ...newAddr, state: e.target.value })}
                  className="rounded border border-mythria-stone px-3 py-2 text-xs"
                />
                <input
                  required
                  maxLength={6}
                  placeholder="PIN"
                  value={newAddr.pincode}
                  onChange={(e) => setNewAddr({ ...newAddr, pincode: e.target.value })}
                  className="rounded border border-mythria-stone px-3 py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded bg-mythria-obsidian py-2.5 text-xs font-semibold uppercase tracking-widest text-white"
              >
                Save Address
              </button>
            </form>
          </div>
        )}

        {tab === "wishlist" && (
          <div>
            {wishlistProducts.length === 0 ? (
              <p className="text-sm text-mythria-muted">No saved pieces in your wishlist yet.</p>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {wishlistProducts.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "profile" && (
          <form
            onSubmit={handleSaveProfile}
            className="max-w-md rounded-md border border-mythria-stone bg-white p-6 space-y-4"
          >
            <div>
              <label className="mb-1 block text-xs font-semibold">Full Name</label>
              <input
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                className="w-full rounded border border-mythria-stone px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Email Address</label>
              <input
                type="email"
                value={profileEmail}
                onChange={(e) => setProfileEmail(e.target.value)}
                className="w-full rounded border border-mythria-stone px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Mobile Number</label>
              <input
                disabled
                value={user.phone || ""}
                className="w-full rounded border border-mythria-stone bg-mythria-sand/60 px-3 py-2 text-sm text-mythria-muted"
              />
            </div>
            <button
              type="submit"
              className="rounded bg-mythria-obsidian px-6 py-2.5 text-xs font-semibold uppercase tracking-widest text-white"
            >
              Update Profile
            </button>
            {profileMsg && <p className="text-xs text-mythria-sage">{profileMsg}</p>}
          </form>
        )}
      </div>
    </div>
  );
}
