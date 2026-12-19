"use client";

import React, { useEffect, useState } from "react";
import { CornerDownRight, Edit, FolderPlus, Plus, Trash2, Upload, X } from "lucide-react";
import { validateMediaFileClient } from "@/lib/clientMediaValidation";
import { MEDIA_CRITERIA } from "@/lib/mediaCriteria";

interface CategoryRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  bannerUrl: string | null;
  parentId: string | null;
  parent: { id: string; name: string } | null;
  displayOrder: number;
  isActive: boolean;
  showInNav: boolean;
  _count: { products: number; children: number };
}

interface CategoryModalState {
  mode: "create" | "edit";
  id?: string;
  name: string;
  slug: string;
  description: string;
  parentId: string;
  displayOrder: number;
  imageUrl: string;
  bannerUrl: string;
  isActive: boolean;
  showInNav: boolean;
}

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [modal, setModal] = useState<CategoryModalState | null>(null);
  const [modalUploadError, setModalUploadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [allNavEnabled, setAllNavEnabled] = useState(true);
  const [allNavLabel, setAllNavLabel] = useState("Shop All");
  const [allNavLink, setAllNavLink] = useState("/shop");
  const [savingAllNav, setSavingAllNav] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [res, settingsRes] = await Promise.all([
        fetch("/api/admin/categories", { cache: "no-store" }),
        fetch("/api/admin/settings", { cache: "no-store" }),
      ]);
      if (res.ok) {
        const data = await res.json();
        setCategories(data.categories || []);
      }
      if (settingsRes.ok) {
        const sData = await settingsRes.json();
        const theme = (sData.settings?.themeConfig as Record<string, unknown>) || {};
        setAllNavEnabled(theme.allCatalogEnabled !== false);
        setAllNavLabel(
          typeof theme.allCatalogLabel === "string" && theme.allCatalogLabel
            ? theme.allCatalogLabel
            : "Shop All"
        );
        setAllNavLink(
          typeof theme.allCatalogLink === "string" && theme.allCatalogLink
            ? theme.allCatalogLink
            : "/shop"
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSaveAllNav = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAllNav(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          allCatalogEnabled: allNavEnabled,
          allCatalogLabel: allNavLabel.trim() || "Shop All",
          allCatalogLink: allNavLink.trim() || "/shop",
        }),
      });
      if (!res.ok) {
        const d = await res.json();
        setError(d.error || "Could not update header link.");
      } else {
        setFeedback("Updated top-bar catalog link!");
      }
    } finally {
      setSavingAllNav(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const topCategories = categories
    .filter((c) => !c.parentId)
    .sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));

  const getSubcategories = (parentId: string) =>
    categories
      .filter((c) => c.parentId === parentId)
      .sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));

  const openAddMain = () => {
    setError(null);
    setModal({
      mode: "create",
      name: "",
      slug: "",
      description: "",
      parentId: "",
      displayOrder: topCategories.length + 1,
      imageUrl: "/images/placeholders/cat-men.svg",
      bannerUrl: "",
      isActive: true,
      showInNav: true,
    });
  };

  const openAddSub = (parent: CategoryRow) => {
    setError(null);
    const siblings = getSubcategories(parent.id);
    setModal({
      mode: "create",
      name: "",
      slug: "",
      description: "",
      parentId: parent.id,
      displayOrder: siblings.length + 1,
      imageUrl: "",
      bannerUrl: "",
      isActive: true,
      showInNav: true,
    });
  };

  const openEdit = (cat: CategoryRow) => {
    setError(null);
    setModal({
      mode: "edit",
      id: cat.id,
      name: cat.name,
      slug: cat.slug,
      description: cat.description || "",
      parentId: cat.parentId || "",
      displayOrder: cat.displayOrder,
      imageUrl: cat.imageUrl || "",
      bannerUrl: cat.bannerUrl || "",
      isActive: cat.isActive,
      showInNav: cat.showInNav,
    });
  };

  const uploadImage = async (file: File, field: "imageUrl" | "bannerUrl") => {
    if (!modal) return;
    setModalUploadError(null);
    const purpose = field === "imageUrl" ? "category-image" : "category-banner";
    const check = await validateMediaFileClient(file, purpose);
    if (!check.valid) {
      setModalUploadError(check.error);
      return;
    }
    const fd = new FormData();
    fd.append("file", file);
    fd.append("folder", "categories");
    fd.append("purpose", purpose);
    const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
    const data = await res.json();
    if (res.ok && data.url) {
      setModal((prev) => (prev ? { ...prev, [field]: data.url } : null));
    } else {
      setModalUploadError(data.error || "Image upload failed.");
    }
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal) return;
    setSaving(true);
    setError(null);
    setFeedback(null);

    try {
      if (modal.mode === "create") {
        const res = await fetch("/api/admin/categories", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: modal.name,
            slug: modal.slug || undefined,
            description: modal.description || undefined,
            parentId: modal.parentId || null,
            displayOrder: Number(modal.displayOrder),
            imageUrl: modal.imageUrl || null,
            bannerUrl: modal.bannerUrl || null,
            isActive: modal.isActive,
            showInNav: modal.showInNav,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Could not create category.");
          return;
        }
        setFeedback(`Added "${modal.name}" to your storefront navigation.`);
      } else if (modal.id) {
        const res = await fetch(`/api/admin/categories/${modal.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: modal.name,
            slug: modal.slug,
            description: modal.description || null,
            parentId: modal.parentId || null,
            displayOrder: Number(modal.displayOrder),
            imageUrl: modal.imageUrl || null,
            bannerUrl: modal.bannerUrl || null,
            isActive: modal.isActive,
            showInNav: modal.showInNav,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Could not update category.");
          return;
        }
        setFeedback(`Updated "${modal.name}" live on storefront.`);
      }
      setModal(null);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const toggleFlag = async (cat: CategoryRow, field: "isActive" | "showInNav") => {
    await fetch(`/api/admin/categories/${cat.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [field]: !cat[field] }),
    });
    await load();
  };

  const handleDelete = async (cat: CategoryRow) => {
    setError(null);
    setFeedback(null);
    if (!confirm(`Delete category "${cat.name}"?`)) return;
    const res = await fetch(`/api/admin/categories/${cat.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Cannot delete category.");
    } else {
      setFeedback(`Deleted "${cat.name}".`);
      await load();
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-mythria-stone pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-mythria-gold">
            STOREFRONT NAVIGATION &amp; MENU
          </p>
          <h1 className="font-editorial text-4xl font-medium">Categories</h1>
          <p className="mt-1 text-xs text-mythria-muted">
            Organize your Top-Level Main Categories (shown in the top header) and their Subcategories cleanly underneath.
          </p>
        </div>

        <button
          type="button"
          onClick={openAddMain}
          className="inline-flex items-center gap-2 rounded bg-mythria-obsidian px-5 py-2.5 text-xs font-semibold uppercase tracking-widest text-white transition hover:bg-mythria-charcoal"
        >
          <FolderPlus className="h-4 w-4 text-mythria-gold-light" />
          Add Main Category
        </button>
      </div>

      {error && (
        <div className="rounded border border-mythria-terracotta/40 bg-mythria-terracotta/10 p-3 text-xs text-mythria-terracotta">
          {error}
        </div>
      )}
      {feedback && (
        <div className="rounded border border-mythria-sage/40 bg-mythria-sage/10 p-3 text-xs text-mythria-sage">
          {feedback}
        </div>
      )}

      {/* Special First Header Link ("ALL EDITS") */}
      <form
        onSubmit={handleSaveAllNav}
        className="rounded-lg border border-mythria-stone bg-white p-4 shadow-sm"
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-mythria-gold">
              First Top-Nav Item
            </p>
            <p className="text-xs text-mythria-muted">
              Rename, relink, or hide the &quot;ALL EDITS&quot; link shown before your main categories in the header.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div>
              <label className="mb-1 block text-[10px] font-semibold uppercase text-mythria-muted">
                Nav Label
              </label>
              <input
                required
                value={allNavLabel}
                onChange={(e) => setAllNavLabel(e.target.value)}
                placeholder="Shop All"
                className="w-40 rounded border border-mythria-stone px-3 py-1.5 font-medium"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-semibold uppercase text-mythria-muted">
                Destination URL
              </label>
              <input
                value={allNavLink}
                onChange={(e) => setAllNavLink(e.target.value)}
                placeholder="/shop"
                className="w-44 rounded border border-mythria-stone px-3 py-1.5 font-mono text-[11px]"
              />
            </div>
            <label className="mt-4 flex cursor-pointer items-center gap-1.5 font-medium">
              <input
                type="checkbox"
                checked={allNavEnabled}
                onChange={(e) => setAllNavEnabled(e.target.checked)}
              />
              Show in Header
            </label>
            <button
              type="submit"
              disabled={savingAllNav}
              className="mt-4 rounded bg-mythria-obsidian px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-white hover:bg-mythria-charcoal disabled:opacity-50"
            >
              {savingAllNav ? "Saving..." : "Save Link"}
            </button>
          </div>
        </div>
      </form>

      {/* Column Legend */}
      <div className="hidden md:grid md:grid-cols-12 items-center px-5 text-[11px] font-bold uppercase tracking-wider text-mythria-muted">
        <div className="col-span-5">Category</div>
        <div className="col-span-1 text-center">Order</div>
        <div className="col-span-1 text-center">Products</div>
        <div className="col-span-2 text-center">Visibility</div>
        <div className="col-span-3 text-right">Actions</div>
      </div>

      {loading ? (
        <div className="rounded-lg border border-mythria-stone bg-white p-10 text-center text-xs text-mythria-muted">
          Loading categories...
        </div>
      ) : topCategories.length === 0 ? (
        <div className="rounded-lg border border-mythria-stone bg-white p-12 text-center space-y-3">
          <p className="font-editorial text-2xl">No categories yet</p>
          <p className="text-xs text-mythria-muted">
            Click &quot;Add Main Category&quot; to create your first top-level navigation category.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {topCategories.map((mainCat) => {
            const subs = getSubcategories(mainCat.id);
            return (
              <div
                key={mainCat.id}
                className="overflow-hidden rounded-lg border border-mythria-stone bg-white shadow-sm"
              >
                {/* Main Category Row */}
                <div className="grid grid-cols-1 md:grid-cols-12 items-center gap-3 bg-mythria-sand/40 px-5 py-4">
                  <div className="md:col-span-5 flex items-center gap-3.5">
                    {mainCat.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={mainCat.imageUrl}
                        alt={mainCat.name}
                        className="h-11 w-11 shrink-0 rounded-md border border-mythria-stone object-cover bg-mythria-sand"
                      />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-mythria-stone bg-mythria-sand text-xs font-bold text-mythria-muted">
                        {mainCat.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-mythria-obsidian">
                          {mainCat.name}
                        </span>
                        <span className="rounded bg-mythria-obsidian px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-mythria-gold-light">
                          Main
                        </span>
                      </div>
                      <p className="text-[11px] text-mythria-muted">/{mainCat.slug}</p>
                    </div>
                  </div>

                  <div className="md:col-span-1 md:text-center text-xs font-semibold text-mythria-charcoal">
                    <span className="md:hidden text-mythria-muted mr-1">Order:</span>
                    #{mainCat.displayOrder}
                  </div>

                  <div className="md:col-span-1 md:text-center text-xs font-medium text-mythria-charcoal">
                    <span className="md:hidden text-mythria-muted mr-1">Products:</span>
                    {mainCat._count.products}
                  </div>

                  <div className="md:col-span-2 flex md:justify-center gap-4 text-xs">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={mainCat.isActive}
                        onChange={() => toggleFlag(mainCat, "isActive")}
                        className="accent-mythria-obsidian"
                      />
                      <span>Active</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={mainCat.showInNav}
                        onChange={() => toggleFlag(mainCat, "showInNav")}
                        className="accent-mythria-obsidian"
                      />
                      <span>Menu</span>
                    </label>
                  </div>

                  <div className="md:col-span-3 flex flex-wrap md:justify-end items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openAddSub(mainCat)}
                      className="inline-flex items-center gap-1 rounded border border-mythria-obsidian bg-white px-2.5 py-1.5 text-[11px] font-semibold text-mythria-obsidian hover:bg-mythria-sand"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Subcategory
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(mainCat)}
                      className="inline-flex items-center gap-1 rounded border border-mythria-stone bg-white px-2.5 py-1.5 text-[11px] font-semibold text-mythria-charcoal hover:bg-mythria-sand"
                    >
                      <Edit className="h-3.5 w-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(mainCat)}
                      className="rounded border border-mythria-stone bg-white p-1.5 text-mythria-terracotta hover:bg-mythria-sand"
                      title="Delete Main Category"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Subcategories Aligned Underneath */}
                {subs.length > 0 ? (
                  <div className="divide-y divide-mythria-stone/50 border-t border-mythria-stone">
                    {subs.map((sub) => (
                      <div
                        key={sub.id}
                        className="grid grid-cols-1 md:grid-cols-12 items-center gap-3 px-5 py-3 hover:bg-mythria-ivory/60"
                      >
                        <div className="md:col-span-5 flex items-center gap-3 pl-5">
                          <CornerDownRight className="h-4 w-4 shrink-0 text-mythria-muted" />
                          {sub.imageUrl && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={sub.imageUrl}
                              alt={sub.name}
                              className="h-8 w-8 shrink-0 rounded border border-mythria-stone object-cover"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-mythria-obsidian">
                              {sub.name}
                            </p>
                            <p className="text-[11px] text-mythria-muted">/{sub.slug}</p>
                          </div>
                        </div>

                        <div className="md:col-span-1 md:text-center text-xs text-mythria-charcoal">
                          <span className="md:hidden text-mythria-muted mr-1">Order:</span>
                          #{sub.displayOrder}
                        </div>

                        <div className="md:col-span-1 md:text-center text-xs text-mythria-charcoal">
                          <span className="md:hidden text-mythria-muted mr-1">Products:</span>
                          {sub._count.products}
                        </div>

                        <div className="md:col-span-2 flex md:justify-center gap-4 text-xs">
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={sub.isActive}
                              onChange={() => toggleFlag(sub, "isActive")}
                              className="accent-mythria-obsidian"
                            />
                            <span>Active</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={sub.showInNav}
                              onChange={() => toggleFlag(sub, "showInNav")}
                              className="accent-mythria-obsidian"
                            />
                            <span>Menu</span>
                          </label>
                        </div>

                        <div className="md:col-span-3 flex md:justify-end items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEdit(sub)}
                            className="inline-flex items-center gap-1 rounded border border-mythria-stone bg-white px-2.5 py-1 text-[11px] font-semibold text-mythria-charcoal hover:bg-mythria-sand"
                          >
                            <Edit className="h-3 w-3" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(sub)}
                            className="rounded border border-mythria-stone bg-white p-1.5 text-mythria-terracotta hover:bg-mythria-sand"
                            title="Delete Subcategory"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="border-t border-mythria-stone/60 px-5 py-2.5 text-[11px] text-mythria-muted">
                    No subcategories yet — click <strong>+ Add Subcategory</strong> above to nest items under {mainCat.name}.
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Clean Add / Edit Category Modal */}
      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/50" onClick={() => setModal(null)} />
          <form
            onSubmit={handleSaveModal}
            className="relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg bg-white p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-mythria-stone pb-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-mythria-gold">
                  {modal.parentId ? "SUBCATEGORY" : "TOP-LEVEL MAIN CATEGORY"}
                </p>
                <h2 className="font-editorial text-2xl font-medium">
                  {modal.mode === "create"
                    ? modal.parentId
                      ? `Add Subcategory under ${
                          topCategories.find((c) => c.id === modal.parentId)?.name || "Parent"
                        }`
                      : "Add Main Category"
                    : `Edit "${modal.name}"`}
                </h2>
              </div>
              <button type="button" onClick={() => setModal(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>

            {modalUploadError && (
              <div className="flex items-start justify-between gap-2 rounded border border-mythria-terracotta/50 bg-mythria-terracotta/10 p-2.5 text-[11px] font-medium text-mythria-terracotta">
                <span>{modalUploadError}</span>
                <button type="button" onClick={() => setModalUploadError(null)}>
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold">Category Name *</label>
                <input
                  required
                  value={modal.name}
                  onChange={(e) => setModal({ ...modal, name: e.target.value })}
                  placeholder={modal.parentId ? "e.g. Formal Shirts" : "e.g. Footwear, Bags"}
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">
                  URL Slug {modal.mode === "create" ? "(auto if blank)" : "*"}
                </label>
                <input
                  required={modal.mode === "edit"}
                  value={modal.slug}
                  onChange={(e) => setModal({ ...modal, slug: e.target.value })}
                  placeholder="auto-generated"
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold">Category Level / Parent</label>
                <select
                  value={modal.parentId}
                  onChange={(e) => setModal({ ...modal, parentId: e.target.value })}
                  className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
                >
                  <option value="">Top-Level Main Category</option>
                  {topCategories
                    .filter((c) => c.id !== modal.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        Subcategory under: {c.name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Display Order</label>
                <input
                  type="number"
                  value={modal.displayOrder}
                  onChange={(e) =>
                    setModal({ ...modal, displayOrder: Number(e.target.value) })
                  }
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block font-semibold">Description (Optional)</label>
              <textarea
                rows={2}
                value={modal.description}
                onChange={(e) => setModal({ ...modal, description: e.target.value })}
                placeholder="Collection overview shown on category page..."
                className="w-full rounded border border-mythria-stone px-3 py-2"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="font-semibold">Category Card Image (Optional)</label>
                <label className="inline-flex cursor-pointer items-center gap-1 font-semibold text-mythria-gold hover:underline">
                  <Upload className="h-3 w-3" /> Upload Image
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) uploadImage(f, "imageUrl");
                    }}
                  />
                </label>
              </div>
              <input
                value={modal.imageUrl}
                onChange={(e) => setModal({ ...modal, imageUrl: e.target.value })}
                placeholder="/images/placeholders/cat-men.svg"
                className="w-full rounded border border-mythria-stone px-3 py-2"
              />
              <p className="mt-1 text-[10px] text-mythria-muted">
                {MEDIA_CRITERIA["category-image"].hint}
              </p>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="font-semibold">Category Banner Image (Optional)</label>
                <label className="inline-flex cursor-pointer items-center gap-1 font-semibold text-mythria-gold hover:underline">
                  <Upload className="h-3 w-3" /> Upload Banner
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) uploadImage(f, "bannerUrl");
                    }}
                  />
                </label>
              </div>
              <input
                value={modal.bannerUrl}
                onChange={(e) => setModal({ ...modal, bannerUrl: e.target.value })}
                placeholder="Optional category page banner URL"
                className="w-full rounded border border-mythria-stone px-3 py-2"
              />
              <p className="mt-1 text-[10px] text-mythria-muted">
                {MEDIA_CRITERIA["category-banner"].hint}
              </p>
            </div>

            <div className="flex gap-5 pt-1">
              <label className="flex items-center gap-1.5 font-semibold">
                <input
                  type="checkbox"
                  checked={modal.isActive}
                  onChange={(e) => setModal({ ...modal, isActive: e.target.checked })}
                />
                Active on Storefront
              </label>
              <label className="flex items-center gap-1.5 font-semibold">
                <input
                  type="checkbox"
                  checked={modal.showInNav}
                  onChange={(e) => setModal({ ...modal, showInNav: e.target.checked })}
                />
                Show in Top Menu
              </label>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                disabled={saving}
                className="flex-1 rounded bg-mythria-obsidian py-3 font-semibold uppercase tracking-widest text-white disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : modal.mode === "create"
                  ? "Create Category"
                  : "Save Changes"}
              </button>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="rounded border border-mythria-stone px-5 py-3 font-semibold"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
