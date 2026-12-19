"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  CopyPlus,
  CornerDownRight,
  Download,
  Edit,
  FolderTree,
  Layers,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  Video,
  Wand2,
  X,
} from "lucide-react";
import { formatINR } from "@/lib/currency";
import { validateMediaFileClient } from "@/lib/clientMediaValidation";
import { MEDIA_CRITERIA, isVideoAsset } from "@/lib/mediaCriteria";
import { STANDARD_APPAREL_SIZES } from "@/lib/sizes";
import { SkuLabelPrintModal, SkuTagVariant } from "@/components/admin/SkuLabelPrintModal";

interface CategoryRef {
  id: string;
  name: string;
  slug: string;
  parentId?: string | null;
  parent?: { id: string; name: string; slug: string } | null;
}

interface AdminProductVariant {
  id?: string;
  sku: string;
  size: string;
  colorName: string;
  colorHex: string;
  stock: number;
  priceOverridePaise?: number | null;
  isActive?: boolean;
}

interface AdminProduct {
  id: string;
  name: string;
  slug: string;
  skuPrefix: string;
  brand: string;
  shortDescription: string | null;
  description: string;
  specifications?: Record<string, string> | null;
  originalPricePaise: number;
  sellingPricePaise: number;
  isFeatured: boolean;
  isBestSeller: boolean;
  isTrending: boolean;
  isNewArrival: boolean;
  status: string;
  publishAt: string | null;
  categoryId: string;
  category: CategoryRef;
  images: Array<{ id: string; url: string; altText: string | null }>;
  variants: Array<{
    id: string;
    sku: string;
    size: string;
    colorName: string;
    colorHex: string;
    stock: number;
    priceOverridePaise?: number | null;
    isActive: boolean;
  }>;
}

interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  displayOrder: number;
  isActive: boolean;
}

interface ProductFormState {
  name: string;
  brand: string;
  mainCategoryId: string;
  subCategoryId: string;
  skuPrefix: string;
  shortDescription: string;
  description: string;
  specRows: Array<{ key: string; value: string }>;
  originalPriceRupees: string;
  sellingPriceRupees: string;
  isFeatured: boolean;
  isBestSeller: boolean;
  isTrending: boolean;
  isNewArrival: boolean;
  status: string;
  publishAt: string;
  imageUrls: string[];
  variants: AdminProductVariant[];
}

const COLOR_PRESETS = [
  { name: "Ivory", hex: "#EFE9DC" },
  { name: "Obsidian", hex: "#141413" },
  { name: "Gold", hex: "#B8860B" },
  { name: "Terracotta", hex: "#B4533C" },
  { name: "Sage", hex: "#4F6B5A" },
  { name: "Navy", hex: "#1E293B" },
  { name: "Maroon", hex: "#7F1D1D" },
  { name: "Blush", hex: "#E8B4B8" },
];

const PLACEHOLDER_IMAGE = "/images/placeholders/prod-kurta-1.svg";

function cleanAlphaNum(text: string): string {
  return text.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function deriveCategoryCode(mainName?: string, subName?: string): string {
  const mainClean = (mainName || "").trim();
  const subClean = (subName || "").trim();

  if (mainClean && subClean) {
    const mChar = cleanAlphaNum(mainClean).slice(0, 1) || "X";
    const subWords = subClean.split(/\s+/).filter(Boolean);
    const sCode =
      subWords.length >= 2
        ? (cleanAlphaNum(subWords[0]).slice(0, 1) + cleanAlphaNum(subWords[1]).slice(0, 1))
        : cleanAlphaNum(subClean).slice(0, 2);
    return `${mChar}${sCode || "X"}`;
  }

  if (mainClean) {
    const words = mainClean.split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
      return (cleanAlphaNum(words[0]).slice(0, 1) + cleanAlphaNum(words[1]).slice(0, 2)).slice(0, 3);
    }
    return cleanAlphaNum(mainClean).slice(0, 3) || "GEN";
  }

  return "GEN";
}

function deriveNameCode(name: string): string {
  const stopWords = new Set(["AND", "THE", "FOR", "WITH", "IN", "OF", "BY", "A", "AN"]);
  const words = name
    .trim()
    .split(/\s+/)
    .map((w) => cleanAlphaNum(w))
    .filter((w) => w.length > 0 && !stopWords.has(w));

  if (words.length === 0) return "";
  if (words.length === 1) return words[0].slice(0, 3);
  if (words.length === 2) return `${words[0].slice(0, 2)}${words[1].slice(0, 1)}`;
  return words
    .slice(0, 3)
    .map((w) => w[0])
    .join("");
}

function deriveColorCode(colorName: string): string {
  const cleaned = cleanAlphaNum(colorName);
  if (!cleaned) return "CLR";
  return cleaned.slice(0, 3);
}

function buildVariantSku(skuPrefix: string, colorName: string, size: string): string {
  const prefix = skuPrefix.trim().toUpperCase() || "MYT-GEN-001";
  const colorCode = deriveColorCode(colorName);
  const sizeCode = cleanAlphaNum(size) || "OS";
  const prefixParts = prefix.split("-");
  // Avoid repeating colorCode twice when skuPrefix already embeds the colour token (e.g. MYT-MK-KLK-IVO-001)
  if (prefixParts.length >= 4 && prefixParts[prefixParts.length - 2] === colorCode) {
    return `${prefix}-${sizeCode}`;
  }
  return `${prefix}-${colorCode}-${sizeCode}`;
}

function buildAutoSkuPrefix(params: {
  brand: string;
  mainCategoryName?: string;
  subCategoryName?: string;
  productName: string;
  primaryColorName?: string;
  existingProducts: AdminProduct[];
  editingId: string | null;
}): string {
  const brandCode = cleanAlphaNum(params.brand || "MYTHRIA").slice(0, 3) || "MYT";
  const catCode = deriveCategoryCode(params.mainCategoryName, params.subCategoryName);
  const strippedName = params.productName
    .replace(/\s*\([^)]+\)\s*$/u, "")
    .replace(/\s+[-–—]\s+[A-Za-z0-9 &/]+$/u, "")
    .trim();
  const nameCode = deriveNameCode(strippedName || params.productName);
  const colorCode = params.primaryColorName ? deriveColorCode(params.primaryColorName) : "";
  const stem = [brandCode, catCode, nameCode, colorCode].filter(Boolean).join("-");

  const takenPrefixes = new Set(
    params.existingProducts
      .filter((p) => p.id !== params.editingId)
      .map((p) => p.skuPrefix.toUpperCase())
  );

  let seq = 1;
  while (seq < 999) {
    const candidate = `${stem}-${String(seq).padStart(3, "0")}`.slice(0, 40);
    if (!takenPrefixes.has(candidate)) {
      return candidate;
    }
    seq += 1;
  }

  return `${stem}-${Date.now().toString().slice(-3)}`.slice(0, 40);
}

function syncVariantsWithPrefix(
  variants: AdminProductVariant[],
  skuPrefix: string,
  takenExternalSkus?: Set<string>
): AdminProductVariant[] {
  const seen = new Set<string>(takenExternalSkus || []);
  return variants.map((v) => {
    const baseSku = buildVariantSku(skuPrefix, v.colorName, v.size);
    let candidate = baseSku;
    let count = 2;
    while (seen.has(candidate.toUpperCase())) {
      candidate = `${baseSku}-${count}`;
      count += 1;
    }
    seen.add(candidate.toUpperCase());
    return {
      ...v,
      sku: candidate,
    };
  });
}

export default function AdminProductsPage() {
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState("");
  const [filterMainCat, setFilterMainCat] = useState("");
  const [filterSubCat, setFilterSubCat] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [qrProductVariants, setQrProductVariants] = useState<SkuTagVariant[] | null>(null);

  // Modal & Editor State
  const [modalOpen, setModalOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [autoSku, setAutoSku] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState<string | null>(null);

  // Quick Variant Adder State
  const [activeColor, setActiveColor] = useState(COLOR_PRESETS[0]);
  const [defaultBatchStock, setDefaultBatchStock] = useState(15);
  const [cloneStyleGroup, setCloneStyleGroup] = useState<string | null>(null);

  const [form, setForm] = useState<ProductFormState>({
    name: "",
    brand: "MYTHRIA",
    mainCategoryId: "",
    subCategoryId: "",
    skuPrefix: "MYT-GEN-001",
    shortDescription: "",
    description: "",
    specRows: [
      { key: "Fabric", value: "" },
      { key: "Care", value: "" },
      { key: "Origin", value: "Handcrafted in India" },
      { key: "Dimensions", value: "" },
    ],
    originalPriceRupees: "3499",
    sellingPriceRupees: "2699",
    isFeatured: false,
    isBestSeller: false,
    isTrending: false,
    isNewArrival: true,
    status: "PUBLISHED",
    publishAt: "",
    imageUrls: [PLACEHOLDER_IMAGE],
    variants: [
      { sku: "MYT-GEN-001-IVO-M", size: "M", colorName: "Ivory", colorHex: "#EFE9DC", stock: 15 },
    ],
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, cRes] = await Promise.all([
        fetch(`/api/admin/products?q=${encodeURIComponent(search)}`, { cache: "no-store" }),
        fetch("/api/admin/categories", { cache: "no-store" }),
      ]);
      if (pRes.ok) {
        const pd = await pRes.json();
        setProducts(pd.products || []);
      }
      if (cRes.ok) {
        const cd = await cRes.json();
        setCategories(cd.categories || []);
      }
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Derived Category Trees
  const mainCategories = useMemo(
    () =>
      categories
        .filter((c) => !c.parentId)
        .sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name)),
    [categories]
  );

  const getSubcategories = useCallback(
    (parentId: string) => {
      if (!parentId) return [];
      return categories
        .filter((c) => c.parentId === parentId)
        .sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));
    },
    [categories]
  );

  const formSubcategories = useMemo(
    () => getSubcategories(form.mainCategoryId),
    [form.mainCategoryId, getSubcategories]
  );

  const filterSubcategories = useMemo(
    () => getSubcategories(filterMainCat),
    [filterMainCat, getSubcategories]
  );

  const categoryById = useMemo(() => {
    const map = new Map<string, CategoryItem>();
    categories.forEach((c) => map.set(c.id, c));
    return map;
  }, [categories]);

  // Filtered product rows
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (filterStatus && p.status !== filterStatus) return false;
      const cat = categoryById.get(p.categoryId);
      const effectiveMainId = cat?.parentId || cat?.id || p.category?.parentId || p.category?.id || "";
      const effectiveSubId = cat?.parentId ? cat.id : p.category?.parentId ? p.category.id : "";

      if (filterMainCat && effectiveMainId !== filterMainCat) return false;
      if (filterSubCat && effectiveSubId !== filterSubCat) return false;
      return true;
    });
  }, [products, filterStatus, filterMainCat, filterSubCat, categoryById]);

  // Stats overview
  const stats = useMemo(() => {
    const total = products.length;
    const published = products.filter((p) => p.status === "PUBLISHED").length;
    let lowStock = 0;
    let outOfStock = 0;
    for (const p of products) {
      const totalStock = p.variants
        .filter((v) => v.isActive !== false)
        .reduce((acc, v) => acc + v.stock, 0);
      if (totalStock === 0) outOfStock += 1;
      else if (totalStock <= 10) lowStock += 1;
    }
    return { total, published, lowStock, outOfStock };
  }, [products]);

  const getTakenExternalSkus = useCallback(
    (editTargetId: string | null) => {
      const taken = new Set<string>();
      for (const p of products) {
        if (p.id === editTargetId) continue;
        for (const v of p.variants) {
          taken.add(v.sku.toUpperCase());
        }
      }
      return taken;
    },
    [products]
  );

  // Auto-SKU Helper that applies details -> skuPrefix + all variant SKUs
  const applyAutoSku = useCallback(
    (
      nextState: ProductFormState,
      editTargetId: string | null,
      forceSync: boolean
    ): ProductFormState => {
      if (!forceSync) return nextState;
      const mainCat = categoryById.get(nextState.mainCategoryId);
      const subCat = categoryById.get(nextState.subCategoryId);
      const primaryColorName = nextState.variants[0]?.colorName || activeColor.name;
      const generatedPrefix = buildAutoSkuPrefix({
        brand: nextState.brand,
        mainCategoryName: mainCat?.name,
        subCategoryName: subCat?.name,
        productName: nextState.name,
        primaryColorName,
        existingProducts: products,
        editingId: editTargetId,
      });
      const takenExternalSkus = getTakenExternalSkus(editTargetId);
      return {
        ...nextState,
        skuPrefix: generatedPrefix,
        variants: syncVariantsWithPrefix(
          nextState.variants,
          generatedPrefix,
          takenExternalSkus
        ),
      };
    },
    [categoryById, products, activeColor.name, getTakenExternalSkus]
  );

  const openCreate = () => {
    setEditingId(null);
    setCloneStyleGroup(null);
    setAutoSku(true);
    setErrorMsg(null);
    setMediaError(null);
    setActiveColor(COLOR_PRESETS[0]);

    const defaultMain = mainCategories[0];
    const defaultSubs = defaultMain ? getSubcategories(defaultMain.id) : [];
    const defaultSub = defaultSubs[0];

    const initialBase: ProductFormState = {
      name: "",
      brand: "MYTHRIA",
      mainCategoryId: defaultMain?.id || "",
      subCategoryId: defaultSub?.id || "",
      skuPrefix: "MYT-GEN-001",
      shortDescription: "",
      description: "",
      specRows: [
        { key: "Fabric", value: "" },
        { key: "Care", value: "" },
        { key: "Origin", value: "Handcrafted in India" },
        { key: "Dimensions", value: "" },
      ],
      originalPriceRupees: "3499",
      sellingPriceRupees: "2699",
      isFeatured: false,
      isBestSeller: false,
      isTrending: false,
      isNewArrival: true,
      status: "PUBLISHED",
      publishAt: "",
      imageUrls: [PLACEHOLDER_IMAGE],
      variants: [
        { sku: "", size: "M", colorName: "Ivory", colorHex: "#EFE9DC", stock: 15 },
      ],
    };

    const withSku = applyAutoSku(initialBase, null, true);
    setForm(withSku);
    setModalOpen(true);
  };

  const openEdit = (p: AdminProduct) => {
    setEditingId(p.id);
    const existingSpecs = (p.specifications as Record<string, string>) || {};
    setCloneStyleGroup(existingSpecs.__styleGroup || null);
    setAutoSku(false);
    setErrorMsg(null);
    setMediaError(null);
    setActiveColor(COLOR_PRESETS[0]);

    const cat = categoryById.get(p.categoryId);
    const parentId = cat?.parentId || p.category?.parentId || "";
    const resolvedMainId = parentId || p.categoryId;
    const resolvedSubId = parentId ? p.categoryId : "";

    const activeVariants = p.variants.filter((v) => v.isActive !== false);
    const variantsToUse = activeVariants.length > 0 ? activeVariants : p.variants;

    setForm({
      name: p.name,
      brand: p.brand || "MYTHRIA",
      mainCategoryId: resolvedMainId,
      subCategoryId: resolvedSubId,
      skuPrefix: p.skuPrefix,
      shortDescription: p.shortDescription || "",
      description: p.description,
      specRows: (() => {
        const entries = Object.entries(existingSpecs)
          .filter(([key]) => !key.startsWith("__"))
          .map(([key, value]) => ({
            key,
            value: String(value ?? ""),
          }));
        return entries.length > 0
          ? entries
          : [
              { key: "Fabric", value: "" },
              { key: "Care", value: "" },
              { key: "Origin", value: "Handcrafted in India" },
              { key: "Dimensions", value: "" },
            ];
      })(),
      originalPriceRupees: String(p.originalPricePaise / 100),
      sellingPriceRupees: String(p.sellingPricePaise / 100),
      isFeatured: p.isFeatured,
      isBestSeller: p.isBestSeller,
      isTrending: p.isTrending,
      isNewArrival: p.isNewArrival,
      status: p.status,
      publishAt: p.publishAt ? p.publishAt.slice(0, 16) : "",
      imageUrls: p.images.length > 0 ? p.images.map((i) => i.url) : [PLACEHOLDER_IMAGE],
      variants: variantsToUse.map((v) => ({
        id: v.id,
        sku: v.sku,
        size: v.size,
        colorName: v.colorName,
        colorHex: v.colorHex,
        stock: v.stock,
        isActive: v.isActive,
      })),
    });
    setModalOpen(true);
  };

  /**
   * Opens the wizard as a brand-new separate product representing another colour
   * of the selected design, with unique colour-coded SKUs and fresh empty media slots.
   */
  const openCloneAsNewColor = (p: AdminProduct) => {
    setEditingId(null);
    setAutoSku(true);
    setErrorMsg(null);
    setMediaError(null);

    const existingSpecs = (p.specifications as Record<string, string>) || {};
    const strippedBaseName = p.name
      .replace(/\s*\([^)]+\)\s*$/u, "")
      .replace(/\s+[-–—]\s+[A-Za-z0-9 &/]+$/u, "")
      .trim();
    const styleKey =
      existingSpecs.__styleGroup ||
      strippedBaseName.toLowerCase().replace(/[^a-z0-9]+/g, "-") ||
      p.slug;
    setCloneStyleGroup(styleKey);

    const currentColors = new Set(
      p.variants.map((v) => v.colorName.trim().toLowerCase())
    );
    const nextColor =
      COLOR_PRESETS.find((c) => !currentColors.has(c.name.toLowerCase())) || COLOR_PRESETS[1];
    setActiveColor(nextColor);

    const cat = categoryById.get(p.categoryId);
    const parentId = cat?.parentId || p.category?.parentId || "";
    const resolvedMainId = parentId || p.categoryId;
    const resolvedSubId = parentId ? p.categoryId : "";

    const activeSizes = Array.from(
      new Set(
        p.variants
          .filter((v) => v.isActive !== false)
          .map((v) => v.size.toUpperCase())
      )
    );
    const sizeList = activeSizes.length > 0 ? activeSizes : ["S", "M", "L", "XL"];

    const cloneBase: ProductFormState = {
      name: `${strippedBaseName || p.name} - ${nextColor.name}`,
      brand: p.brand || "MYTHRIA",
      mainCategoryId: resolvedMainId,
      subCategoryId: resolvedSubId,
      skuPrefix: "",
      shortDescription: p.shortDescription || "",
      description: p.description,
      specRows: (() => {
        const entries = Object.entries(existingSpecs)
          .filter(([key]) => !key.startsWith("__"))
          .map(([key, value]) => ({
            key,
            value: String(value ?? ""),
          }));
        return entries.length > 0
          ? entries
          : [
              { key: "Fabric", value: "" },
              { key: "Care", value: "" },
              { key: "Origin", value: "Handcrafted in India" },
              { key: "Dimensions", value: "" },
            ];
      })(),
      originalPriceRupees: String(p.originalPricePaise / 100),
      sellingPriceRupees: String(p.sellingPricePaise / 100),
      isFeatured: p.isFeatured,
      isBestSeller: p.isBestSeller,
      isTrending: p.isTrending,
      isNewArrival: p.isNewArrival,
      status: "PUBLISHED",
      publishAt: "",
      // Fresh gallery so the admin uploads dedicated photos/videos for this colour
      imageUrls: [PLACEHOLDER_IMAGE],
      variants: sizeList.map((sz) => ({
        sku: "",
        size: sz,
        colorName: nextColor.name,
        colorHex: nextColor.hex,
        stock: defaultBatchStock,
      })),
    };

    const withSku = applyAutoSku(cloneBase, null, true);
    setForm(withSku);
    setModalOpen(true);
  };

  // Field update helpers that auto-sync SKUs when autoSku is ON
  const updateDetailField = (patch: Partial<ProductFormState>) => {
    setForm((prev) => {
      const next = { ...prev, ...patch };
      return autoSku ? applyAutoSku(next, editingId, true) : next;
    });
  };

  const handleMainCategoryChange = (newMainId: string) => {
    const subs = getSubcategories(newMainId);
    const defaultSubId = subs[0]?.id || "";
    updateDetailField({
      mainCategoryId: newMainId,
      subCategoryId: defaultSubId,
    });
  };

  const handleSubCategoryChange = (newSubId: string) => {
    updateDetailField({ subCategoryId: newSubId });
  };

  const handleMediaUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    purpose: "product-image" | "product-video" | "auto"
  ) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;

    setMediaError(null);
    setUploadingMedia(true);
    const errors: string[] = [];
    const uploadedUrls: string[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setUploadProgressText(`Uploading ${i + 1} / ${files.length}: ${file.name}`);

        const detectedPurpose: "product-image" | "product-video" =
          purpose === "auto"
            ? file.type.startsWith("video/") || /\.(mp4|webm|mov)$/i.test(file.name)
              ? "product-video"
              : "product-image"
            : purpose;

        const check = await validateMediaFileClient(file, detectedPurpose);
        if (!check.valid) {
          errors.push(`${file.name}: ${check.error}`);
          continue;
        }

        try {
          const fd = new FormData();
          fd.append("file", file);
          fd.append(
            "folder",
            detectedPurpose === "product-video" ? "product-videos" : "products"
          );
          fd.append("purpose", detectedPurpose);

          const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
          const data = await res.json();
          if (res.ok && data.url) {
            uploadedUrls.push(data.url);
          } else {
            errors.push(`${file.name}: ${data.error || "Upload failed."}`);
          }
        } catch {
          errors.push(`${file.name}: Network error while uploading.`);
        }
      }

      if (uploadedUrls.length > 0) {
        setForm((prev) => {
          const base =
            prev.imageUrls.length === 1 && prev.imageUrls[0] === PLACEHOLDER_IMAGE
              ? []
              : prev.imageUrls;
          return { ...prev, imageUrls: [...base, ...uploadedUrls] };
        });
      }

      if (errors.length > 0) {
        setMediaError(errors.join(" | "));
      }
    } finally {
      setUploadingMedia(false);
      setUploadProgressText(null);
    }
  };

  const handleAddSizesForColor = (sizesToAdd: string[]) => {
    setForm((prev) => {
      const existing = new Set(
        prev.variants
          .filter((v) => v.colorName.toLowerCase() === activeColor.name.toLowerCase())
          .map((v) => v.size.toUpperCase())
      );
      const fresh = sizesToAdd
        .filter((sz) => !existing.has(sz.toUpperCase()))
        .map((sz) => ({
          sku: buildVariantSku(prev.skuPrefix, activeColor.name, sz),
          size: sz.toUpperCase(),
          colorName: activeColor.name,
          colorHex: activeColor.hex,
          stock: defaultBatchStock,
        }));
      if (fresh.length === 0) return prev;
      return {
        ...prev,
        variants: syncVariantsWithPrefix([...prev.variants, ...fresh], prev.skuPrefix),
      };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const effectiveCategoryId = form.subCategoryId || form.mainCategoryId;
    if (!effectiveCategoryId) {
      setErrorMsg("Please select a Main Category (and Subcategory if available).");
      return;
    }
    if (form.variants.length === 0) {
      setErrorMsg("Please include at least one size & colour variant.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        skuPrefix: form.skuPrefix.trim(),
        brand: form.brand.trim() || "MYTHRIA",
        categoryId: effectiveCategoryId,
        shortDescription: form.shortDescription.trim(),
        description: form.description.trim(),
        specifications: {
          ...Object.fromEntries(
            form.specRows
              .map((r) => [r.key.trim(), r.value.trim()] as const)
              .filter(([k, v]) => k.length > 0 && v.length > 0)
          ),
          ...(cloneStyleGroup ? { __styleGroup: cloneStyleGroup } : {}),
        },
        originalPriceRupees: Number(form.originalPriceRupees),
        sellingPriceRupees: Number(form.sellingPriceRupees),
        isFeatured: form.isFeatured,
        isBestSeller: form.isBestSeller,
        isTrending: form.isTrending,
        isNewArrival: form.isNewArrival,
        status: form.status,
        publishAt: form.publishAt || null,
        images: form.imageUrls
          .filter(Boolean)
          .map((url, idx) => ({ url, isPrimary: idx === 0 })),
        variants: form.variants.map((v) => ({
          ...(v.id ? { id: v.id } : {}),
          sku: v.sku.trim(),
          size: v.size.trim().toUpperCase(),
          colorName: v.colorName.trim(),
          colorHex: v.colorHex,
          stock: Number(v.stock),
          isActive: true,
        })),
      };

      const res = await fetch(
        editingId ? `/api/admin/products/${editingId}` : "/api/admin/products",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (res.ok) {
        setModalOpen(false);
    setErrorMsg(null);
    setMediaError(null);
        setFeedback(
          editingId
            ? `Updated "${payload.name}" (${payload.skuPrefix}).`
            : `Published "${payload.name}" (${payload.skuPrefix}).`
        );
        await loadData();
      } else {
        setErrorMsg(data.error || "Failed to save product.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p: AdminProduct) => {
    if (!confirm(`Archive or delete "${p.name}" (${p.skuPrefix})?`)) return;
    const res = await fetch(`/api/admin/products/${p.id}`, { method: "DELETE" });
    if (res.ok) {
      const data = await res.json();
      setFeedback(
        data.archived
          ? `"${p.name}" has historical orders, so it was archived safely.`
          : `"${p.name}" deleted.`
      );
      await loadData();
    }
  };

  const handleBulkUpload = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const input = e.currentTarget.elements.namedItem("bulkFile") as HTMLInputElement;
    const file = input?.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/admin/products/bulk-import", { method: "POST", body: fd });
    const data = await res.json();
    if (res.ok) {
      setBulkOpen(false);
      setFeedback(
        `Bulk import complete: ${data.createdProducts} created, ${data.updatedProducts || 0} updated, ${data.upsertedVariants} variant(s) synced.`
      );
      await loadData();
    } else {
      alert(data.error || "Bulk import failed");
    }
  };

  // Discount calculation inside modal
  const mrpNum = Number(form.originalPriceRupees) || 0;
  const sellNum = Number(form.sellingPriceRupees) || 0;
  const discountPct =
    mrpNum > sellNum && mrpNum > 0 ? Math.round(((mrpNum - sellNum) / mrpNum) * 100) : 0;

  return (
    <div className="min-w-0 max-w-full space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-mythria-stone pb-5 lg:flex-row lg:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-mythria-gold">
            CATALOGUE & INVENTORY STUDIO
          </p>
          <h1 className="mt-1 font-editorial text-4xl font-medium">Products & Auto-SKU</h1>
          <p className="mt-1 text-xs text-mythria-muted">
            Assign products to a Main Category &amp; Subcategory, with automatic SKU generation as you choose details.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link
            href="/admin/categories"
            className="inline-flex items-center gap-1.5 rounded border border-mythria-stone bg-white px-3.5 py-2 text-xs font-semibold hover:bg-mythria-sand"
          >
            <FolderTree className="h-3.5 w-3.5 text-mythria-gold" /> Manage Categories
          </Link>
          <button
            type="button"
            onClick={() => setBulkOpen(true)}
            className="inline-flex items-center gap-1.5 rounded border border-mythria-obsidian bg-white px-4 py-2 text-xs font-semibold hover:bg-mythria-sand"
          >
            <Upload className="h-3.5 w-3.5" /> CSV / Excel Import
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded bg-mythria-obsidian px-4 py-2 text-xs font-semibold text-white hover:bg-mythria-charcoal"
          >
            <Plus className="h-3.5 w-3.5" /> Add Product
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-mythria-stone bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-mythria-muted">
            <span>Total Products</span>
            <Boxes className="h-4 w-4 text-mythria-gold" />
          </div>
          <p className="mt-1 font-editorial text-2xl font-medium">{stats.total}</p>
        </div>
        <div className="rounded-lg border border-mythria-stone bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-mythria-muted">
            <span>Published Live</span>
            <CheckCircle2 className="h-4 w-4 text-mythria-sage" />
          </div>
          <p className="mt-1 font-editorial text-2xl font-medium">{stats.published}</p>
        </div>
        <div className="rounded-lg border border-mythria-stone bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-mythria-muted">
            <span>Low Stock (&le;10)</span>
            <AlertTriangle className="h-4 w-4 text-mythria-gold" />
          </div>
          <p className="mt-1 font-editorial text-2xl font-medium">{stats.lowStock}</p>
        </div>
        <div className="rounded-lg border border-mythria-stone bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-mythria-muted">
            <span>Out of Stock</span>
            <Layers className="h-4 w-4 text-mythria-terracotta" />
          </div>
          <p className="mt-1 font-editorial text-2xl font-medium">{stats.outOfStock}</p>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div className="flex items-center justify-between rounded-lg border border-mythria-sage/40 bg-mythria-sage/10 px-4 py-3 text-xs text-mythria-sage">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="font-bold">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Filter Bar (Search + Main Category + Subcategory + Status) */}
      <div className="grid gap-3 rounded-lg border border-mythria-stone bg-white p-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
        <div>
          <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-mythria-muted">
            Search Name or SKU
          </label>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="e.g. Kurta or MYT-MK-001"
            className="w-full rounded border border-mythria-stone px-3 py-2"
          />
        </div>
        <div>
          <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-mythria-muted">
            Main Category
          </label>
          <select
            value={filterMainCat}
            onChange={(e) => {
              setFilterMainCat(e.target.value);
              setFilterSubCat("");
            }}
            className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
          >
            <option value="">All Main Categories</option>
            {mainCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-mythria-muted">
            Subcategory
          </label>
          <select
            value={filterSubCat}
            disabled={!filterMainCat || filterSubcategories.length === 0}
            onChange={(e) => setFilterSubCat(e.target.value)}
            className="w-full rounded border border-mythria-stone bg-white px-3 py-2 disabled:bg-mythria-sand/40 disabled:text-mythria-muted"
          >
            <option value="">
              {!filterMainCat
                ? "Select Main Category first"
                : filterSubcategories.length === 0
                ? "No subcategories"
                : "All Subcategories"}
            </option>
            {filterSubcategories.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-mythria-muted">
            Publish Status
          </label>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
          >
            <option value="">All Statuses</option>
            <option value="PUBLISHED">Published</option>
            <option value="DRAFT">Draft</option>
            <option value="SCHEDULED">Scheduled</option>
            <option value="ARCHIVED">Archived</option>
          </select>
        </div>
      </div>

      {/* Product Table */}
      <div className="w-full max-w-full overflow-x-auto rounded-lg border border-mythria-stone bg-white">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-mythria-stone bg-mythria-sand/60 text-mythria-muted">
              <th className="p-2.5 lg:p-3">Product &amp; SKU</th>
              <th className="p-2.5 lg:p-3">Category</th>
              <th className="p-2.5 lg:p-3">Variants &amp; Sizes</th>
              <th className="p-2.5 lg:p-3">Price / MRP</th>
              <th className="p-2.5 lg:p-3">Stock</th>
              <th className="p-2.5 lg:p-3">Status</th>
              <th className="p-2.5 lg:p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-mythria-stone/50">
            {loading ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-mythria-muted">
                  Loading products...
                </td>
              </tr>
            ) : filteredProducts.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-mythria-muted">
                  No products match the current filters.
                </td>
              </tr>
            ) : (
              filteredProducts.map((p) => {
                const activeVars = p.variants.filter((v) => v.isActive !== false);
                const totalStock = activeVars.reduce((acc, v) => acc + v.stock, 0);
                const cat = categoryById.get(p.categoryId);
                const parentCatName =
                  p.category?.parent?.name ||
                  (cat?.parentId ? categoryById.get(cat.parentId)?.name : null);
                const mainLabel = parentCatName || p.category?.name || "—";
                const subLabel = parentCatName ? p.category?.name : null;
                const coverUrl =
                  p.images.find((i) => !isVideoAsset(i.url))?.url || PLACEHOLDER_IMAGE;
                const hasVideo = p.images.some((i) => isVideoAsset(i.url));
                const offPct =
                  p.originalPricePaise > p.sellingPricePaise
                    ? Math.round(
                        ((p.originalPricePaise - p.sellingPricePaise) / p.originalPricePaise) * 100
                      )
                    : 0;

                return (
                  <tr key={p.id} className="hover:bg-mythria-ivory/60">
                    <td className="p-2.5 lg:p-3">
                      <div className="flex items-center gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={coverUrl}
                          alt={p.name}
                          className="h-14 w-11 rounded border border-mythria-stone object-cover bg-mythria-sand"
                        />
                        <div>
                          <p className="font-semibold text-sm text-mythria-obsidian">{p.name}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 rounded bg-mythria-sand px-1.5 py-0.5 font-mono text-[10px] font-bold text-mythria-obsidian">
                              <Tag className="h-2.5 w-2.5 text-mythria-gold" />
                              {p.skuPrefix}
                            </span>
                            {hasVideo && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-mythria-obsidian px-1.5 py-0.5 text-[9px] font-bold uppercase text-mythria-gold-light">
                                <Play className="h-2.5 w-2.5 fill-current" /> Video
                              </span>
                            )}
                            {p.isNewArrival && (
                              <span className="rounded bg-mythria-gold/15 px-1.5 py-0.5 text-[9px] font-bold uppercase text-mythria-gold">
                                New
                              </span>
                            )}
                            {p.isBestSeller && (
                              <span className="rounded bg-mythria-obsidian px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
                                Best Seller
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="p-3.5">
                      <div className="space-y-1">
                        <span className="inline-block rounded bg-mythria-sand px-2 py-0.5 text-[11px] font-semibold text-mythria-obsidian">
                          {mainLabel}
                        </span>
                        {subLabel ? (
                          <div className="flex items-center gap-1 pl-1 text-[11px] text-mythria-muted">
                            <CornerDownRight className="h-3 w-3 text-mythria-gold" />
                            <span>{subLabel}</span>
                          </div>
                        ) : (
                          <p className="pl-1 text-[10px] text-mythria-muted">Main category level</p>
                        )}
                      </div>
                    </td>
                    <td className="p-3.5">
                      <div className="flex max-w-[200px] flex-wrap gap-1">
                        {activeVars.slice(0, 6).map((v) => (
                          <span
                            key={v.id}
                            title={`${v.sku} · ${v.colorName} (${v.stock} left)`}
                            className="inline-flex items-center gap-1 rounded border border-mythria-stone bg-mythria-ivory px-1.5 py-0.5 text-[10px] font-semibold"
                          >
                            <span
                              className="h-2 w-2 rounded-full border border-black/15"
                              style={{ backgroundColor: v.colorHex }}
                            />
                            {v.size}
                          </span>
                        ))}
                        {activeVars.length > 6 && (
                          <span className="px-1 text-[10px] text-mythria-muted">
                            +{activeVars.length - 6} more
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="p-3.5">
                      <p className="font-bold text-mythria-obsidian">{formatINR(p.sellingPricePaise)}</p>
                      <div className="flex items-center gap-1.5 text-[11px]">
                        <span className="text-mythria-muted line-through">
                          {formatINR(p.originalPricePaise)}
                        </span>
                        {offPct > 0 && (
                          <span className="font-semibold text-mythria-terracotta">-{offPct}%</span>
                        )}
                      </div>
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`inline-block rounded px-2 py-0.5 text-[11px] font-semibold ${
                          totalStock === 0
                            ? "bg-mythria-terracotta/15 text-mythria-terracotta"
                            : totalStock <= 10
                            ? "bg-mythria-gold/15 text-mythria-gold"
                            : "bg-mythria-sage/15 text-mythria-sage"
                        }`}
                      >
                        {totalStock} units
                      </span>
                    </td>
                    <td className="p-3.5">
                      <span className="rounded bg-mythria-sand px-2 py-0.5 text-[10px] font-bold">
                        {p.status}
                      </span>
                    </td>
                    <td className="p-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openCloneAsNewColor(p)}
                          className="inline-flex items-center gap-1 rounded border border-mythria-gold/60 bg-amber-50/70 px-2 py-1 text-[10px] font-semibold text-amber-900 hover:bg-amber-100"
                          title="Add same design in another colour as a separate product"
                        >
                          <CopyPlus className="h-3 w-3" />
                          <span className="hidden xl:inline">+ Colour</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const list = activeVars.map((v) => ({
                              sku: v.sku,
                              size: v.size,
                              colorName: v.colorName,
                              unitPricePaise: v.priceOverridePaise ?? p.sellingPricePaise,
                              productName: p.name,
                            }));
                            if (list.length > 0) setQrProductVariants(list);
                          }}
                          className="rounded border border-mythria-stone p-1.5 text-amber-800 hover:bg-amber-50"
                          title="Print / Test Print QR & Barcode Tag"
                        >
                          <QrCode className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          className="rounded border border-mythria-stone p-1.5 hover:bg-mythria-sand"
                          title="Edit product"
                        >
                          <Edit className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(p)}
                          className="rounded border border-mythria-stone p-1.5 text-mythria-terracotta hover:bg-mythria-sand"
                          title="Delete or archive product"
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

      {/* Add / Edit Product Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/55" onClick={() => setModalOpen(false)} />
          <form
            onSubmit={handleSave}
            className="relative z-10 max-h-[92vh] w-full max-w-[min(56rem,calc(100vw-1.5rem))] overflow-y-auto rounded-xl bg-white p-4 sm:p-6 shadow-2xl space-y-6"
          >
            <div className="flex items-center justify-between border-b border-mythria-stone pb-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-mythria-gold">
                  {editingId ? "UPDATE PRODUCT" : "NEW PRODUCT WIZARD"}
                </p>
                <h2 className="font-editorial text-2xl font-medium">
                  {editingId ? "Edit Product & Variants" : "Add Product with Auto-SKU"}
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

            {errorMsg && (
              <div className="rounded border border-mythria-terracotta/40 bg-mythria-terracotta/10 p-3 text-xs text-mythria-terracotta">
                {errorMsg}
              </div>
            )}

            {/* Section 1: Category & Product Identity */}
            <div className="space-y-3 rounded-lg border border-mythria-stone bg-mythria-ivory/60 p-4 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-bold uppercase tracking-wider text-mythria-obsidian">
                  1. Category &amp; Product Details
                </h3>
                <Link
                  href="/admin/categories"
                  target="_blank"
                  className="text-[11px] font-semibold text-mythria-gold underline"
                >
                  + Add / Edit Categories
                </Link>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold">Main Category *</label>
                  <select
                    required
                    value={form.mainCategoryId}
                    onChange={(e) => handleMainCategoryChange(e.target.value)}
                    className="w-full rounded border border-mythria-stone bg-white px-3 py-2 font-medium"
                  >
                    <option value="">Select Main Category...</option>
                    {mainCategories.map((mc) => (
                      <option key={mc.id} value={mc.id}>
                        {mc.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold">
                    Subcategory {formSubcategories.length > 0 ? "" : "(Optional)"}
                  </label>
                  <select
                    value={form.subCategoryId}
                    disabled={!form.mainCategoryId}
                    onChange={(e) => handleSubCategoryChange(e.target.value)}
                    className="w-full rounded border border-mythria-stone bg-white px-3 py-2 font-medium disabled:bg-mythria-sand/50"
                  >
                    <option value="">
                      {formSubcategories.length === 0
                        ? "— No subcategories under this category —"
                        : `— Direct under ${categoryById.get(form.mainCategoryId)?.name || "Main"} —`}
                    </option>
                    {formSubcategories.map((sc) => (
                      <option key={sc.id} value={sc.id}>
                        {sc.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold">Product Name *</label>
                  <input
                    required
                    placeholder="e.g. Saffron Chanderi Kurta"
                    value={form.name}
                    onChange={(e) => updateDetailField({ name: e.target.value })}
                    className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold">Brand Name</label>
                  <input
                    value={form.brand}
                    onChange={(e) => updateDetailField({ brand: e.target.value })}
                    placeholder="MYTHRIA"
                    className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold">Short Highlight (Optional)</label>
                  <input
                    value={form.shortDescription}
                    onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
                    placeholder="Handwoven Chanderi silk-cotton blend with tonal embroidery"
                    className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
                  />
                </div>

                <div className="sm:col-span-2">
                  <div className="mb-1 flex items-center justify-between">
                    <label className="font-semibold">Product Details / Description *</label>
                    <span className="text-[10px] text-mythria-muted">
                      Shown under PRODUCT DETAILS on the product page
                    </span>
                  </div>
                  <textarea
                    required
                    rows={3}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder="Describe fabric feel, fit, comfort, wash care, and occasion..."
                    className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
                  />
                </div>

                {/* Product Specifications Editor (Fabric, Care, Origin, Dimensions, Custom) */}
                <div className="sm:col-span-2 rounded-lg border border-mythria-stone bg-white p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-bold text-mythria-obsidian">
                        Specifications (Fabric, Care, Origin, Dimensions)
                      </p>
                      <p className="text-[10px] text-mythria-muted">
                        Filled rows display in the SPECIFICATIONS box on the customer product page.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          specRows: [...prev.specRows, { key: "", value: "" }],
                        }))
                      }
                      className="inline-flex items-center gap-1 rounded border border-mythria-stone bg-mythria-ivory px-2.5 py-1 text-[11px] font-semibold hover:bg-mythria-sand"
                    >
                      <Plus className="h-3 w-3" /> Add Spec Row
                    </button>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    {form.specRows.map((row, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <input
                          value={row.key}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              specRows: prev.specRows.map((r, i) =>
                                i === idx ? { ...r, key: e.target.value } : r
                              ),
                            }))
                          }
                          placeholder="Label (e.g. Fabric)"
                          className="w-28 shrink-0 rounded border border-mythria-stone bg-mythria-ivory/60 px-2 py-1.5 font-medium"
                        />
                        <input
                          value={row.value}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              specRows: prev.specRows.map((r, i) =>
                                i === idx ? { ...r, value: e.target.value } : r
                              ),
                            }))
                          }
                          placeholder="Value (e.g. 100% Pure Linen)"
                          className="w-full rounded border border-mythria-stone px-2.5 py-1.5"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              specRows: prev.specRows.filter((_, i) => i !== idx),
                            }))
                          }
                          className="p-1 text-mythria-terracotta hover:opacity-75"
                          title="Remove spec row"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Section 2: Auto-SKU & Pricing */}
            <div className="space-y-3 rounded-lg border border-mythria-stone bg-white p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold uppercase tracking-wider text-mythria-obsidian">
                  2. Auto-Generated SKU &amp; Pricing
                </h3>
                <div className="flex items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-mythria-stone bg-mythria-ivory px-3 py-1 font-semibold">
                    <input
                      type="checkbox"
                      checked={autoSku}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setAutoSku(checked);
                        if (checked) {
                          setForm((prev) => applyAutoSku(prev, editingId, true));
                        }
                      }}
                    />
                    <Wand2 className="h-3 w-3 text-mythria-gold" />
                    Auto-SKU from details
                  </label>
                  <button
                    type="button"
                    onClick={() => setForm((prev) => applyAutoSku(prev, editingId, true))}
                    className="inline-flex items-center gap-1 rounded border border-mythria-obsidian px-2.5 py-1 font-semibold hover:bg-mythria-sand"
                  >
                    <RefreshCw className="h-3 w-3" /> Regenerate SKU
                  </button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 flex items-center justify-between font-semibold">
                    <span>SKU Prefix *</span>
                    {autoSku && (
                      <span className="rounded bg-mythria-gold/15 px-1.5 py-0.5 text-[9px] font-bold uppercase text-mythria-gold">
                        Auto-Synced
                      </span>
                    )}
                  </label>
                  <input
                    required
                    value={form.skuPrefix}
                    onChange={(e) => {
                      const nextPrefix = e.target.value.toUpperCase();
                      setAutoSku(false);
                      setForm((prev) => ({
                        ...prev,
                        skuPrefix: nextPrefix,
                        variants: syncVariantsWithPrefix(prev.variants, nextPrefix),
                      }));
                    }}
                    className="w-full rounded border border-mythria-stone px-3 py-2 font-mono font-bold text-mythria-obsidian"
                  />
                  <p className="mt-1 text-[10px] text-mythria-muted">
                    Format: Brand + Main/Sub Category + Product Initials + Seq
                  </p>
                </div>

                <div>
                  <label className="mb-1 block font-semibold">MRP (&#8377;) *</label>
                  <input
                    required
                    type="number"
                    min="1"
                    value={form.originalPriceRupees}
                    onChange={(e) => setForm({ ...form, originalPriceRupees: e.target.value })}
                    className="w-full rounded border border-mythria-stone px-3 py-2"
                  />
                </div>

                <div>
                  <label className="mb-1 flex items-center justify-between font-semibold">
                    <span>Selling Price (&#8377;) *</span>
                    {discountPct > 0 && (
                      <span className="rounded bg-mythria-terracotta/15 px-1.5 py-0.5 text-[10px] font-bold text-mythria-terracotta">
                        {discountPct}% OFF
                      </span>
                    )}
                  </label>
                  <input
                    required
                    type="number"
                    min="1"
                    value={form.sellingPriceRupees}
                    onChange={(e) => setForm({ ...form, sellingPriceRupees: e.target.value })}
                    className="w-full rounded border border-mythria-stone px-3 py-2 font-semibold"
                  />
                </div>
              </div>
            </div>

            {/* Section 3: Status & Merchandising Badges */}
            <div className="grid gap-3 rounded-lg border border-mythria-stone bg-white p-4 sm:grid-cols-2 text-xs">
              <div>
                <label className="mb-1 block font-semibold">Publish Status</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
                >
                  <option value="PUBLISHED">Published (Live on Storefront)</option>
                  <option value="DRAFT">Draft (Hidden)</option>
                  <option value="SCHEDULED">Scheduled</option>
                  <option value="ARCHIVED">Archived</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Schedule Date (Optional)</label>
                <input
                  type="datetime-local"
                  value={form.publishAt}
                  onChange={(e) => setForm({ ...form, publishAt: e.target.value })}
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2 flex flex-wrap gap-4 pt-1">
                {[
                  { key: "isNewArrival", label: "New Arrival" },
                  { key: "isBestSeller", label: "Best Seller" },
                  { key: "isTrending", label: "Trending" },
                  { key: "isFeatured", label: "Featured Collection" },
                ].map((flag) => (
                  <label key={flag.key} className="flex items-center gap-1.5 font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(form[flag.key as keyof ProductFormState])}
                      onChange={(e) => setForm({ ...form, [flag.key]: e.target.checked })}
                    />
                    {flag.label}
                  </label>
                ))}
              </div>
            </div>

            {/* Section 4: Images & Product Videos */}
            <div className="space-y-3 rounded-lg border border-mythria-stone bg-white p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold uppercase tracking-wider">
                    4. Product Images &amp; Videos
                  </span>
                  <p className="mt-0.5 text-[11px] text-mythria-muted">
                    Images: {MEDIA_CRITERIA["product-image"].hint}
                  </p>
                  <p className="text-[11px] text-mythria-muted">
                    Videos: {MEDIA_CRITERIA["product-video"].hint}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <label className="cursor-pointer inline-flex items-center gap-1.5 rounded bg-mythria-gold px-3 py-1.5 font-semibold text-white hover:bg-mythria-gold-light">
                    <Plus className="h-3.5 w-3.5" />
                    {uploadingMedia ? uploadProgressText || "Uploading..." : "Upload Photos / Videos (Multi)"}
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp,image/avif,image/svg+xml,video/mp4,video/webm,video/quicktime"
                      onChange={(e) => handleMediaUpload(e, "auto")}
                      className="hidden"
                      disabled={uploadingMedia}
                    />
                  </label>
                  <label className="cursor-pointer inline-flex items-center gap-1.5 rounded border border-mythria-obsidian px-3 py-1.5 font-semibold hover:bg-mythria-sand">
                    <Upload className="h-3.5 w-3.5" />
                    + Photos
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp,image/avif,image/svg+xml"
                      onChange={(e) => handleMediaUpload(e, "product-image")}
                      className="hidden"
                      disabled={uploadingMedia}
                    />
                  </label>
                  <label className="cursor-pointer inline-flex items-center gap-1.5 rounded bg-mythria-obsidian px-3 py-1.5 font-semibold text-white hover:bg-mythria-charcoal">
                    <Video className="h-3.5 w-3.5 text-mythria-gold-light" />
                    + Videos
                    <input
                      type="file"
                      multiple
                      accept="video/mp4,video/webm,video/quicktime"
                      onChange={(e) => handleMediaUpload(e, "product-video")}
                      className="hidden"
                      disabled={uploadingMedia}
                    />
                  </label>
                </div>
              </div>

              {mediaError && (
                <div className="flex items-start justify-between gap-2 rounded border border-mythria-terracotta/50 bg-mythria-terracotta/10 p-3 text-xs font-medium text-mythria-terracotta">
                  <span>{mediaError}</span>
                  <button type="button" onClick={() => setMediaError(null)} className="shrink-0">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              <div className="space-y-2">
                {form.imageUrls.length > 0 && (
                  <p className="text-[11px] font-semibold text-mythria-muted">
                    Gallery ({form.imageUrls.length} item{form.imageUrls.length === 1 ? "" : "s"} — 1st image is used as card cover; videos play on product page &amp; card hover)
                  </p>
                )}
                {form.imageUrls.map((url, idx) => {
                  const itemIsVideo = isVideoAsset(url);
                  return (
                    <div key={idx} className="flex items-center gap-2.5">
                      {itemIsVideo ? (
                        <video
                          src={url}
                          muted
                          playsInline
                          preload="metadata"
                          className="h-12 w-10 rounded border border-mythria-stone object-cover bg-black"
                        />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={url || PLACEHOLDER_IMAGE}
                          alt={`Product ${idx + 1}`}
                          className="h-12 w-10 rounded border border-mythria-stone object-cover bg-mythria-sand"
                        />
                      )}
                      <input
                        value={url}
                        onChange={(e) => {
                          const next = [...form.imageUrls];
                          next[idx] = e.target.value;
                          setForm({ ...form, imageUrls: next });
                        }}
                        placeholder="Image or MP4/WebM video URL"
                        className="flex-1 rounded border border-mythria-stone px-3 py-1.5"
                      />
                      {itemIsVideo ? (
                        <span className="inline-flex items-center gap-1 rounded bg-mythria-obsidian px-2 py-1 text-[10px] font-bold uppercase text-mythria-gold-light">
                          <Play className="h-2.5 w-2.5 fill-current" /> Video
                        </span>
                      ) : idx === 0 ? (
                        <span className="rounded bg-mythria-gold/15 px-2 py-1 text-[10px] font-bold uppercase text-mythria-gold">
                          Primary
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            const target = form.imageUrls[idx];
                            const rest = form.imageUrls.filter((_, i) => i !== idx);
                            setForm({ ...form, imageUrls: [target, ...rest] });
                          }}
                          className="rounded border border-mythria-stone px-2 py-1 text-[10px] font-semibold hover:bg-mythria-sand"
                        >
                          Make Primary
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={form.imageUrls.length <= 1}
                        onClick={() =>
                          setForm({
                            ...form,
                            imageUrls: form.imageUrls.filter((_, i) => i !== idx),
                          })
                        }
                        className="text-mythria-terracotta px-1.5 disabled:opacity-30"
                      >
                        Remove
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Section 5: Size & Colour Variants (Auto-SKU Synced) */}
            <div className="space-y-3 rounded-lg border border-mythria-stone bg-white p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold uppercase tracking-wider">
                    5. Size &amp; Colour Variants
                  </span>
                  <p className="text-[11px] text-mythria-muted">
                    Select a colour &amp; click sizes — SKUs auto-fill using{" "}
                    <code className="font-mono font-semibold text-mythria-obsidian">
                      {form.skuPrefix}-CLR-SIZE
                    </code>
                    .
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const nextPrefix = autoSku
                        ? buildAutoSkuPrefix({
                            brand: form.brand,
                            mainCategoryName: categoryById.get(form.mainCategoryId)?.name,
                            subCategoryName: categoryById.get(form.subCategoryId)?.name,
                            productName: form.name,
                            primaryColorName: form.variants[0]?.colorName || activeColor.name,
                            existingProducts: products,
                            editingId,
                          })
                        : form.skuPrefix;
                      setForm((prev) => ({
                        ...prev,
                        skuPrefix: nextPrefix,
                        variants: syncVariantsWithPrefix(
                          prev.variants,
                          nextPrefix,
                          getTakenExternalSkus(editingId)
                        ),
                      }));
                    }}
                    className="inline-flex items-center gap-1 rounded border border-mythria-stone px-2.5 py-1 font-semibold hover:bg-mythria-sand"
                  >
                    <Sparkles className="h-3 w-3 text-mythria-gold" /> Sync All SKUs
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddSizesForColor(["S", "M", "L", "XL", "XXL"])}
                    className="rounded border border-mythria-gold px-2.5 py-1 font-semibold text-mythria-gold hover:bg-mythria-sand"
                  >
                    + Add S–XXL ({activeColor.name})
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        variants: [
                          ...prev.variants,
                          {
                            sku: buildVariantSku(prev.skuPrefix, activeColor.name, "FREE"),
                            size: "FREE",
                            colorName: activeColor.name,
                            colorHex: activeColor.hex,
                            stock: defaultBatchStock,
                          },
                        ],
                      }))
                    }
                    className="rounded border border-mythria-obsidian px-2.5 py-1 font-semibold"
                  >
                    + Custom Row
                  </button>
                </div>
              </div>

              {/* Active Color Selector + Quick Sizes */}
              <div className="space-y-2 rounded-md border border-mythria-stone/70 bg-mythria-ivory p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-mythria-obsidian">
                    Batch Colour:
                  </span>
                  {COLOR_PRESETS.map((c) => {
                    const selected = activeColor.name === c.name;
                    return (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => {
                          setActiveColor(c);
                          if (!editingId && cloneStyleGroup) {
                            setForm((prev) => {
                              const stripped = prev.name
                                .replace(/\s*\([^)]+\)\s*$/u, "")
                                .replace(/\s+[-–—]\s+[A-Za-z0-9 &/]+$/u, "")
                                .trim();
                              const updatedName = `${stripped} - ${c.name}`;
                              const recolored = prev.variants.map((v) => ({
                                ...v,
                                colorName: c.name,
                                colorHex: c.hex,
                              }));
                              const nextState = {
                                ...prev,
                                name: updatedName,
                                variants: recolored,
                              };
                              return autoSku ? applyAutoSku(nextState, editingId, true) : nextState;
                            });
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                          selected
                            ? "border-mythria-obsidian bg-mythria-obsidian text-white"
                            : "border-mythria-stone bg-white hover:border-mythria-obsidian"
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-black/20"
                          style={{ backgroundColor: c.hex }}
                        />
                        {c.name}
                      </button>
                    );
                  })}
                  <div className="ml-auto flex items-center gap-1.5">
                    <span className="text-[11px] text-mythria-muted">Default Stock:</span>
                    <input
                      type="number"
                      min="0"
                      value={defaultBatchStock}
                      onChange={(e) => setDefaultBatchStock(Math.max(0, Number(e.target.value)))}
                      className="w-16 rounded border border-mythria-stone bg-white px-2 py-1 text-center font-semibold"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-mythria-obsidian mr-1">
                    Quick add size ({activeColor.name}):
                  </span>
                  {STANDARD_APPAREL_SIZES.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => handleAddSizesForColor([sz])}
                      className="rounded border border-mythria-stone bg-white px-2.5 py-1 text-[11px] font-semibold hover:border-mythria-obsidian hover:bg-mythria-sand"
                    >
                      + {sz}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-12 gap-2 text-[10px] font-semibold uppercase text-mythria-muted">
                <span className="col-span-4">Variant SKU (Auto)</span>
                <span className="col-span-2">Size</span>
                <span className="col-span-3">Colour</span>
                <span className="col-span-1">Hex</span>
                <span className="col-span-1">Stock</span>
                <span className="col-span-1 text-right">Del</span>
              </div>

              {form.variants.map((v, idx) => (
                <div key={idx} className="grid grid-cols-12 items-center gap-2">
                  <input
                    placeholder="SKU"
                    value={v.sku}
                    onChange={(e) => {
                      const next = [...form.variants];
                      next[idx] = { ...next[idx], sku: e.target.value.toUpperCase() };
                      setForm({ ...form, variants: next });
                    }}
                    className="col-span-4 rounded border border-mythria-stone px-2.5 py-1.5 font-mono text-[11px] font-semibold"
                  />
                  <input
                    placeholder="Size"
                    value={v.size}
                    onChange={(e) => {
                      const nextSize = e.target.value.toUpperCase();
                      const next = [...form.variants];
                      next[idx] = {
                        ...next[idx],
                        size: nextSize,
                        sku: buildVariantSku(form.skuPrefix, next[idx].colorName, nextSize),
                      };
                      setForm({ ...form, variants: next });
                    }}
                    className="col-span-2 rounded border border-mythria-stone px-2 py-1.5 font-semibold"
                  />
                  <input
                    placeholder="Colour"
                    value={v.colorName}
                    onChange={(e) => {
                      const nextColor = e.target.value;
                      const next = [...form.variants];
                      next[idx] = {
                        ...next[idx],
                        colorName: nextColor,
                        sku: buildVariantSku(form.skuPrefix, nextColor, next[idx].size),
                      };
                      setForm({ ...form, variants: next });
                    }}
                    className="col-span-3 rounded border border-mythria-stone px-2 py-1.5"
                  />
                  <input
                    type="color"
                    value={v.colorHex}
                    onChange={(e) => {
                      const next = [...form.variants];
                      next[idx] = { ...next[idx], colorHex: e.target.value };
                      setForm({ ...form, variants: next });
                    }}
                    className="col-span-1 h-8 w-full rounded border border-mythria-stone"
                  />
                  <input
                    type="number"
                    min="0"
                    placeholder="Stock"
                    value={v.stock}
                    onChange={(e) => {
                      const next = [...form.variants];
                      next[idx] = { ...next[idx], stock: Math.max(0, Number(e.target.value)) };
                      setForm({ ...form, variants: next });
                    }}
                    className="col-span-1 rounded border border-mythria-stone px-2 py-1.5 text-center"
                  />
                  <div className="col-span-1 text-right">
                    <button
                      type="button"
                      disabled={form.variants.length <= 1}
                      onClick={() =>
                        setForm({
                          ...form,
                          variants: form.variants.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-mythria-terracotta disabled:opacity-30"
                      title="Remove variant"
                    >
                      <Trash2 className="h-3.5 w-3.5 inline" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex gap-3 pt-1">
              <button
                type="submit"
                disabled={saving}
                className="flex-1 rounded bg-mythria-obsidian py-3 text-xs font-semibold uppercase tracking-widest text-white hover:bg-mythria-charcoal disabled:opacity-60"
              >
                {saving
                  ? "Saving..."
                  : editingId
                  ? "Save Product Changes"
                  : "Publish Product"}
              </button>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded border border-mythria-stone px-6 py-3 text-xs font-semibold"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bulk CSV / Excel Import Modal */}
      {bulkOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/50" onClick={() => setBulkOpen(false)} />
          <form
            onSubmit={handleBulkUpload}
            className="relative z-10 w-full max-w-lg rounded-lg bg-white p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-mythria-stone pb-3">
              <h2 className="font-editorial text-2xl">Bulk Product Import &amp; Update</h2>
              <button type="button" onClick={() => setBulkOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-md border border-mythria-stone bg-mythria-ivory p-3.5 space-y-2.5">
              <p className="font-semibold text-mythria-obsidian">
                Step 1: Download Template or Existing Catalog
              </p>
              <div className="flex flex-wrap gap-2">
                <a
                  href="/api/admin/products/bulk-import?format=xlsx"
                  className="inline-flex items-center gap-1.5 rounded border border-mythria-obsidian bg-white px-3 py-1.5 font-semibold hover:bg-mythria-sand"
                >
                  <Download className="h-3.5 w-3.5 text-mythria-gold" />
                  Excel Template (.xlsx)
                </a>
                <a
                  href="/api/admin/products/bulk-import?format=csv"
                  className="inline-flex items-center gap-1.5 rounded border border-mythria-stone bg-white px-3 py-1.5 font-semibold hover:bg-mythria-sand"
                >
                  <Download className="h-3.5 w-3.5 text-mythria-gold" />
                  CSV Template (.csv)
                </a>
                <a
                  href="/api/admin/products/bulk-import?format=xlsx&mode=catalog"
                  className="inline-flex items-center gap-1.5 rounded bg-mythria-gold px-3 py-1.5 font-semibold text-white hover:bg-mythria-gold-light"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export Current Products (.xlsx)
                </a>
              </div>
              <p className="text-[11px] text-mythria-muted">
                Tip: Edit prices, stock, sizes (e.g. XXL), or descriptions in Excel—matching{" "}
                <code>skuPrefix</code> &amp; <code>sku</code> updates existing products automatically!
              </p>
            </div>

            <div className="space-y-2">
              <p className="font-semibold text-mythria-obsidian">
                Step 2: Upload Filled CSV or Excel File
              </p>
              <p className="text-mythria-muted">
                Columns:{" "}
                <code>
                  name, skuPrefix, categorySlug, description, originalPriceRupees,
                  sellingPriceRupees, size, colorName, colorHex, sku, stock, imageUrl
                </code>
              </p>
              <input type="file" name="bulkFile" accept=".csv,.xlsx,.xls" required />
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                className="flex-1 rounded bg-mythria-obsidian py-2.5 font-semibold uppercase text-white"
              >
                Import File
              </button>
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="rounded border border-mythria-stone px-4 py-2.5"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      <SkuLabelPrintModal
        variants={qrProductVariants}
        onClose={() => setQrProductVariants(null)}
      />
    </div>
  );
}
