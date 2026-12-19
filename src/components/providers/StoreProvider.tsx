"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { usePathname } from "next/navigation";

export interface CartLineItem {
  variantId: string;
  productId: string;
  productName: string;
  slug: string;
  sku: string;
  size: string;
  colorName: string;
  colorHex: string;
  imageUrl: string | null;
  quantity: number;
  availableStock: number;
  unitOriginalPaise: number;
  unitSellingPaise: number;
  lineTotalPaise: number;
}

export interface CartState {
  items: CartLineItem[];
  subtotalPaise: number;
  originalSubtotalPaise: number;
  productSavingsPaise: number;
  couponDiscountPaise: number;
  appliedCouponCode: string | null;
  couponMessage: string | null;
  shippingPaise: number;
  baseShippingPaise?: number;
  flatShippingPaise?: number;
  freeShippingEnabled?: boolean;
  freeShippingThresholdPaise: number;
  codEnabled?: boolean;
  codShippingEnabled?: boolean;
  codExtraFeePaise?: number;
  codShippingFeePaise?: number;
  gstTotalPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
}

export interface CurrentUser {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  role: "CUSTOMER" | "ADMIN";
  adminRole?: string | null;
}

interface StoreContextValue {
  user: CurrentUser | null;
  cart: CartState;
  wishlistIds: string[];
  recentlyViewedIds: string[];
  isBagOpen: boolean;
  isAuthOpen: boolean;
  setIsBagOpen: (open: boolean) => void;
  setIsAuthOpen: (open: boolean) => void;
  refreshUser: () => Promise<void>;
  refreshCart: (shippingState?: string, paymentMethod?: "RAZORPAY" | "COD") => Promise<void>;
  addToCart: (variantId: string, quantity?: number, openDrawer?: boolean) => Promise<boolean>;
  updateCartQty: (variantId: string, quantity: number) => Promise<void>;
  applyCoupon: (code: string | null) => Promise<void>;
  toggleWishlist: (productId: string) => Promise<void>;
  recordRecentlyViewed: (productId: string) => void;
  logout: () => Promise<void>;
}

const emptyCart: CartState = {
  items: [],
  subtotalPaise: 0,
  originalSubtotalPaise: 0,
  productSavingsPaise: 0,
  couponDiscountPaise: 0,
  appliedCouponCode: null,
  couponMessage: null,
  shippingPaise: 0,
  baseShippingPaise: 0,
  flatShippingPaise: 9900,
  freeShippingEnabled: false,
  freeShippingThresholdPaise: 199900,
  codEnabled: true,
  codShippingEnabled: false,
  codExtraFeePaise: 0,
  codShippingFeePaise: 0,
  gstTotalPaise: 0,
  cgstPaise: 0,
  sgstPaise: 0,
  igstPaise: 0,
  totalPaise: 0,
};

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [cart, setCart] = useState<CartState>(emptyCart);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>([]);
  const [isBagOpen, setIsBagOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user || null);
      }
    } catch {
      // ignore
    }
  }, []);

  const refreshWishlist = useCallback(async () => {
    try {
      const res = await fetch("/api/wishlist", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setWishlistIds((data.items || []).map((i: { productId: string }) => i.productId));
      }
    } catch {
      // ignore
    }
  }, []);

  const refreshCart = useCallback(
    async (shippingState?: string, paymentMethod?: "RAZORPAY" | "COD") => {
      try {
        const qs = new URLSearchParams();
        if (shippingState) qs.set("state", shippingState);
        if (paymentMethod) qs.set("paymentMethod", paymentMethod);
        const qStr = qs.toString();
        const url = qStr ? `/api/cart?${qStr}` : "/api/cart";
        const res = await fetch(url, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          setCart({ ...emptyCart, ...data });
        }
      } catch {
        // ignore
      }
    },
    []
  );

  useEffect(() => {
    refreshUser();
    refreshCart();
    try {
      const stored = JSON.parse(localStorage.getItem("mythria_recent") || "[]");
      if (Array.isArray(stored)) setRecentlyViewedIds(stored);
    } catch {
      // ignore
    }
  }, [refreshUser, refreshCart]);

  useEffect(() => {
    if (user) {
      refreshWishlist();
    } else {
      setWishlistIds([]);
    }
  }, [user, refreshWishlist]);

  // Active visitor heartbeat for real-time admin metric
  useEffect(() => {
    if (pathname.startsWith("/admin")) return;
    let sid = "";
    try {
      sid = localStorage.getItem("mythria_vid") || "";
      if (!sid) {
        sid = `v_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
        localStorage.setItem("mythria_vid", sid);
      }
    } catch {
      return;
    }

    const ping = () => {
      fetch("/api/analytics/heartbeat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: sid, path: pathname }),
      }).catch(() => null);
    };
    ping();
    const timer = setInterval(ping, 60000);
    return () => clearInterval(timer);
  }, [pathname]);

  const addToCart = useCallback(
    async (variantId: string, quantity = 1, openDrawer = true) => {
      const res = await fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ variantId, quantity }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(err.error || "Unable to add to bag");
        return false;
      }
      const data = await res.json();
      setCart({ ...emptyCart, ...data });
      if (openDrawer) setIsBagOpen(true);
      return true;
    },
    []
  );

  const updateCartQty = useCallback(async (variantId: string, quantity: number) => {
    const res = await fetch("/api/cart", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ variantId, quantity }),
    });
    if (res.ok) {
      const data = await res.json();
      setCart({ ...emptyCart, ...data });
    }
  }, []);

  const applyCoupon = useCallback(async (code: string | null) => {
    const res = await fetch("/api/cart", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ couponCode: code }),
    });
    if (res.ok) {
      const data = await res.json();
      setCart({ ...emptyCart, ...data });
    }
  }, []);

  const toggleWishlist = useCallback(
    async (productId: string) => {
      if (!user) {
        setIsAuthOpen(true);
        return;
      }
      const res = await fetch("/api/wishlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId }),
      });
      if (res.ok) {
        const data = await res.json();
        setWishlistIds((prev) =>
          data.wishlisted
            ? Array.from(new Set([...prev, productId]))
            : prev.filter((id) => id !== productId)
        );
      }
    },
    [user]
  );

  const recordRecentlyViewed = useCallback((productId: string) => {
    setRecentlyViewedIds((prev) => {
      const next = [productId, ...prev.filter((id) => id !== productId)].slice(0, 8);
      try {
        localStorage.setItem("mythria_recent", JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setWishlistIds([]);
    await refreshCart();
  }, [refreshCart]);

  return (
    <StoreContext.Provider
      value={{
        user,
        cart,
        wishlistIds,
        recentlyViewedIds,
        isBagOpen,
        isAuthOpen,
        setIsBagOpen,
        setIsAuthOpen,
        refreshUser,
        refreshCart,
        addToCart,
        updateCartQty,
        applyCoupon,
        toggleWishlist,
        recordRecentlyViewed,
        logout,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside StoreProvider");
  return ctx;
}
