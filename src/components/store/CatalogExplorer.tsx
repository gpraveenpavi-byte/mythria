"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { SlidersHorizontal, X, Search } from "lucide-react";
import { ProductCard, ProductCardData } from "@/components/store/ProductCard";
import { expandProductsByColor } from "@/lib/productColors";

interface CategoryOption {
  id: string;
  name: string;
  slug: string;
  children?: Array<{ id: string; name: string; slug: string }>;
}

export function CatalogExplorer({ categories }: { categories: CategoryOption[] }) {
  const router = useRouter();
  const sp = useSearchParams();

  const [products, setProducts] = useState<ProductCardData[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const [q, setQ] = useState(sp.get("q") || "");
  const [category, setCategory] = useState(sp.get("category") || "");
  const [campaign, setCampaign] = useState(sp.get("campaign") || "");
  const [activeCampaignInfo, setActiveCampaignInfo] = useState<{
    name: string;
    discountType: string;
    discountValue: number;
    couponCode: string | null;
  } | null>(null);
  const [minPrice, setMinPrice] = useState(sp.get("minPrice") || "");
  const [maxPrice, setMaxPrice] = useState(sp.get("maxPrice") || "");
  const [size, setSize] = useState(sp.get("size") || "");
  const [color, setColor] = useState(sp.get("color") || "");
  const [brand, setBrand] = useState(sp.get("brand") || "");
  const [discount, setDiscount] = useState(sp.get("discount") || "");
  const [inStock, setInStock] = useState(sp.get("inStock") === "true");
  const [sort, setSort] = useState(sp.get("sort") || "newest");

  const [facets, setFacets] = useState<{
    sizes: string[];
    colors: Array<{ name: string; hex: string }>;
    brands: string[];
  }>({ sizes: [], colors: [], brands: [] });

  useEffect(() => {
    setQ(sp.get("q") || "");
    setCategory(sp.get("category") || "");
    setCampaign(sp.get("campaign") || "");
    setSort(sp.get("sort") || "newest");
    setDiscount(sp.get("discount") || "");
  }, [sp]);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (category) params.set("category", category);
    if (campaign) params.set("campaign", campaign);
    if (minPrice) params.set("minPrice", minPrice);
    if (maxPrice) params.set("maxPrice", maxPrice);
    if (size) params.set("size", size);
    if (color) params.set("color", color);
    if (brand) params.set("brand", brand);
    if (discount) params.set("discount", discount);
    if (inStock) params.set("inStock", "true");
    if (sort) params.set("sort", sort);

    try {
      const res = await fetch(`/api/products?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const expanded = expandProductsByColor<ProductCardData>(data.products || [], color);
        setProducts(expanded);
        setTotal(expanded.length);
        setActiveCampaignInfo(data.campaign || null);
        if (data.facets) setFacets(data.facets);
      }
    } finally {
      setLoading(false);
    }
  }, [q, category, campaign, minPrice, maxPrice, size, color, brand, discount, inStock, sort]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const clearAll = () => {
    setQ("");
    setCategory("");
    setCampaign("");
    setActiveCampaignInfo(null);
    setMinPrice("");
    setMaxPrice("");
    setSize("");
    setColor("");
    setBrand("");
    setDiscount("");
    setInStock(false);
    setSort("newest");
    router.replace("/shop");
  };

  const FilterPanel = () => (
    <div className="space-y-6 text-sm">
      <div className="flex items-center justify-between border-b border-mythria-stone pb-3">
        <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-mythria-obsidian">
          Filters
        </h3>
        <button
          type="button"
          onClick={clearAll}
          className="text-xs font-medium text-mythria-terracotta hover:underline"
        >
          Clear All
        </button>
      </div>

      {/* Search inside PLP */}
      <div>
        <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-mythria-muted">
          Keyword Search
        </label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-mythria-muted" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search products..."
            className="w-full rounded border border-mythria-stone bg-white py-1.5 pl-8 pr-3 text-xs focus:border-mythria-gold focus:outline-none"
          />
        </div>
      </div>

      {/* Category Filter */}
      <div>
        <h4 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-mythria-muted">
          Category
        </h4>
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => setCategory("")}
            className={`block w-full text-left text-xs py-1 ${
              !category ? "font-bold text-mythria-obsidian" : "text-mythria-charcoal"
            }`}
          >
            All Categories
          </button>
          {categories.map((c) => (
            <div key={c.id} className="space-y-1">
              <button
                type="button"
                onClick={() => setCategory(c.slug)}
                className={`block w-full text-left text-xs py-1 ${
                  category === c.slug ? "font-bold text-mythria-gold" : "text-mythria-charcoal"
                }`}
              >
                {c.name}
              </button>
              {c.children?.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setCategory(sub.slug)}
                  className={`block w-full pl-3 text-left text-xs py-0.5 ${
                    category === sub.slug ? "font-bold text-mythria-gold" : "text-mythria-muted"
                  }`}
                >
                  — {sub.name}
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Price Range */}
      <div>
        <h4 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-mythria-muted">
          Price (₹)
        </h4>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
            placeholder="Min ₹"
            className="rounded border border-mythria-stone bg-white px-2.5 py-1.5 text-xs"
          />
          <input
            type="number"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder="Max ₹"
            className="rounded border border-mythria-stone bg-white px-2.5 py-1.5 text-xs"
          />
        </div>
      </div>

      {/* Size Filter */}
      {facets.sizes.length > 0 && (
        <div>
          <h4 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-mythria-muted">
            Size
          </h4>
          <div className="flex flex-wrap gap-1.5">
            {facets.sizes.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSize(size === s ? "" : s)}
                className={`rounded border px-2.5 py-1 text-xs font-medium transition ${
                  size === s
                    ? "border-mythria-obsidian bg-mythria-obsidian text-white"
                    : "border-mythria-stone bg-white text-mythria-charcoal hover:border-mythria-obsidian"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Colour Filter */}
      {facets.colors.length > 0 && (
        <div>
          <h4 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-mythria-muted">
            Colour
          </h4>
          <div className="space-y-1.5">
            {facets.colors.map((c) => (
              <button
                key={c.name}
                type="button"
                onClick={() => setColor(color === c.name ? "" : c.name)}
                className={`flex w-full items-center gap-2 text-left text-xs py-1 ${
                  color === c.name ? "font-bold text-mythria-obsidian" : "text-mythria-charcoal"
                }`}
              >
                <span
                  className="h-3.5 w-3.5 rounded-full border border-mythria-stone"
                  style={{ backgroundColor: c.hex }}
                />
                <span>{c.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Brand Filter */}
      {facets.brands.length > 1 && (
        <div>
          <h4 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-mythria-muted">
            Brand
          </h4>
          <div className="space-y-1.5">
            {facets.brands.map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBrand(brand === b ? "" : b)}
                className={`block text-xs ${
                  brand === b ? "font-bold text-mythria-gold" : "text-mythria-charcoal"
                }`}
              >
                {b}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Discount Filter */}
      <div>
        <h4 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-mythria-muted">
          Discount
        </h4>
        <div className="space-y-1.5">
          {[
            { label: "10% & above", val: "10" },
            { label: "20% & above", val: "20" },
            { label: "30% & above", val: "30" },
          ].map((d) => (
            <button
              key={d.val}
              type="button"
              onClick={() => setDiscount(discount === d.val ? "" : d.val)}
              className={`block text-xs py-0.5 ${
                discount === d.val ? "font-bold text-mythria-gold" : "text-mythria-charcoal"
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>

      {/* Availability */}
      <label className="flex items-center gap-2 text-xs font-medium text-mythria-charcoal cursor-pointer">
        <input
          type="checkbox"
          checked={inStock}
          onChange={(e) => setInStock(e.target.checked)}
          className="h-4 w-4 accent-mythria-obsidian"
        />
        In Stock Only
      </label>
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Top Bar */}
      <div className="mb-6 flex flex-col justify-between gap-4 border-b border-mythria-stone pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-mythria-gold">
            MYTHRIA CATALOGUE
          </p>
          <h1 className="mt-1 font-editorial text-3xl font-medium sm:text-4xl">
            {activeCampaignInfo
              ? activeCampaignInfo.name
              : category
              ? category.replace(/-/g, " ").toUpperCase()
              : "All Collections"}
          </h1>
          <p className="mt-1 text-xs text-mythria-muted">
            {total} products found
            {activeCampaignInfo && activeCampaignInfo.discountValue > 0
              ? ` · Campaign Offer: ${
                  activeCampaignInfo.discountType === "PERCENTAGE"
                    ? `${activeCampaignInfo.discountValue}% OFF`
                    : `₹${Math.round(activeCampaignInfo.discountValue / 100)} OFF`
                }${activeCampaignInfo.couponCode ? ` (Code: ${activeCampaignInfo.couponCode})` : ""}`
              : ""}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileFilterOpen(true)}
            className="flex items-center gap-2 rounded border border-mythria-stone bg-white px-4 py-2 text-xs font-semibold uppercase tracking-wider lg:hidden"
          >
            <SlidersHorizontal className="h-4 w-4" /> Filters
          </button>

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            aria-label="Sort products"
            className="rounded border border-mythria-stone bg-white px-3.5 py-2 text-xs font-medium text-mythria-obsidian focus:border-mythria-gold focus:outline-none"
          >
            <option value="newest">Sort: Newest First</option>
            <option value="popularity">Sort: Popularity</option>
            <option value="price_asc">Sort: Price Low to High</option>
            <option value="price_desc">Sort: Price High to Low</option>
            <option value="discount">Sort: Highest Discount</option>
          </select>
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:col-span-3 lg:block">
          <div className="sticky top-24 rounded-md border border-mythria-stone bg-white/80 p-5">
            <FilterPanel />
          </div>
        </aside>

        {/* Product Grid */}
        <div className="lg:col-span-9">
          {loading ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:gap-6">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="animate-pulse space-y-3">
                  <div className="aspect-[3/4] rounded bg-mythria-stone/60" />
                  <div className="h-3 w-2/3 rounded bg-mythria-stone/60" />
                  <div className="h-3 w-1/3 rounded bg-mythria-stone/60" />
                </div>
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="rounded-lg border border-mythria-stone bg-white p-12 text-center">
              <p className="font-editorial text-2xl">No matching styles found</p>
              <p className="mt-1 text-xs text-mythria-muted">
                Try clearing one or more filters or searching for another style or keyword.
              </p>
              <button
                type="button"
                onClick={clearAll}
                className="mt-5 rounded bg-mythria-obsidian px-6 py-2.5 text-xs font-semibold uppercase tracking-widest text-white"
              >
                Reset All Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:gap-6">
              {products.map((p) => (
                <ProductCard key={p.cardKey || p.id} product={p} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      {mobileFilterOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileFilterOpen(false)} />
          <div className="relative z-10 flex h-full w-80 max-w-[88vw] flex-col bg-mythria-ivory p-5">
            <div className="mb-4 flex items-center justify-between border-b border-mythria-stone pb-3">
              <span className="font-editorial text-xl font-semibold">Filter Products</span>
              <button type="button" onClick={() => setMobileFilterOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto pr-1">
              <FilterPanel />
            </div>
            <button
              type="button"
              onClick={() => setMobileFilterOpen(false)}
              className="mt-4 w-full rounded bg-mythria-obsidian py-3 text-xs font-semibold uppercase tracking-widest text-white"
            >
              View {total} Results
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
