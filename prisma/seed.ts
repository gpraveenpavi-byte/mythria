import { Prisma, PrismaClient, AdminPermissionRole, BannerPlacement, CustomerEligibility, DiscountType, FestivalType, HomepageSectionType, OrderStatus, PaymentMethod, PaymentStatus, ProductStatus, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding MYTHRIA database...");

  // 1. Site Settings
  await prisma.siteSetting.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      storeName: "MYTHRIA",
      tagline: "Modern Indian Clothing, Made for Every Day",
      supportEmail: "concierge@mythria.in",
      supportPhone: "+91 98400 00000",
      sellerState: "Tamil Nadu",
      sellerGstin: "33AABCM1234F1Z5",
      sellerAddress: "14 Cathedral Road, Gopalapuram, Chennai, Tamil Nadu 600086",
      freeShippingThresholdPaise: 199900,
      flatShippingPaise: 9900,
      codEnabled: true,
    },
  });

  // 2. Users (Super Admin + Demo Customer)
  const adminPasswordHash = await bcrypt.hash(process.env.SEED_ADMIN_PASSWORD || "MythriaAdmin@2026!", 12);
  const adminUser = await prisma.user.upsert({
    where: { email: "admin@mythria.in" },
    update: { role: UserRole.ADMIN, adminRole: AdminPermissionRole.SUPER_ADMIN },
    create: {
      email: "admin@mythria.in",
      phone: "+919840000000",
      name: "Mythria Founder",
      passwordHash: adminPasswordHash,
      role: UserRole.ADMIN,
      adminRole: AdminPermissionRole.SUPER_ADMIN,
      isActive: true,
    },
  });

  const customerUser = await prisma.user.upsert({
    where: { phone: "+919876543210" },
    update: {},
    create: {
      phone: "+919876543210",
      email: "ananya.rao@example.com",
      name: "Ananya Rao",
      role: UserRole.CUSTOMER,
      isActive: true,
    },
  });

  await prisma.address.upsert({
    where: { id: "seed-addr-1" },
    update: {},
    create: {
      id: "seed-addr-1",
      userId: customerUser.id,
      label: "Home",
      fullName: "Ananya Rao",
      phone: "+919876543210",
      line1: "42 Indiranagar 100 Feet Road",
      line2: "Near CMH Park",
      city: "Bengaluru",
      state: "Karnataka",
      pincode: "560038",
      country: "India",
      isDefaultShipping: true,
      isDefaultBilling: true,
    },
  });

  // 3. Dynamic Categories (Parent + Subcategories)
  const menCat = await prisma.category.upsert({
    where: { slug: "men" },
    update: {},
    create: {
      name: "Men",
      slug: "men",
      description: "Comfortable everyday shirts, kurtas, and smart trousers for men.",
      imageUrl: "/images/placeholders/cat-men.svg",
      bannerUrl: "/images/placeholders/hero-1.svg",
      displayOrder: 1,
      isActive: true,
      showInNav: true,
    },
  });

  const womenCat = await prisma.category.upsert({
    where: { slug: "women" },
    update: {},
    create: {
      name: "Women",
      slug: "women",
      description: "Stylish cotton & silk-blend tops, kurtis, dresses, and festive wear for women.",
      imageUrl: "/images/placeholders/cat-women.svg",
      bannerUrl: "/images/placeholders/hero-2.svg",
      displayOrder: 2,
      isActive: true,
      showInNav: true,
    },
  });

  const ethnicCat = await prisma.category.upsert({
    where: { slug: "ethnic-wear" },
    update: {},
    create: {
      name: "Ethnic Wear",
      slug: "ethnic-wear",
      description: "Traditional & modern festive wear made for family celebrations and weddings.",
      imageUrl: "/images/placeholders/cat-ethnic.svg",
      bannerUrl: "/images/placeholders/promo-festive.svg",
      displayOrder: 3,
      isActive: true,
      showInNav: true,
    },
  });

  const accCat = await prisma.category.upsert({
    where: { slug: "accessories" },
    update: {},
    create: {
      name: "Accessories",
      slug: "accessories",
      description: "Soft stoles, belts, bags, and everyday accessories.",
      imageUrl: "/images/placeholders/cat-accessories.svg",
      displayOrder: 4,
      isActive: true,
      showInNav: true,
    },
  });

  const subCategories = [
    { name: "Shirts & Overshirts", slug: "men-shirts", parentId: menCat.id, order: 1 },
    { name: "Kurtas", slug: "men-kurtas", parentId: menCat.id, order: 2 },
    { name: "Trousers", slug: "men-trousers", parentId: menCat.id, order: 3 },
    { name: "T-Shirts", slug: "men-tshirts", parentId: menCat.id, order: 4 },
    { name: "Dresses", slug: "women-dresses", parentId: womenCat.id, order: 1 },
    { name: "Co-ord Sets", slug: "women-coords", parentId: womenCat.id, order: 2 },
    { name: "Tunics & Kurtis", slug: "women-tunics", parentId: womenCat.id, order: 3 },
    { name: "Stoles & Scarves", slug: "stoles-scarves", parentId: accCat.id, order: 1 },
  ];

  const subCatMap: Record<string, string> = {};
  for (const sc of subCategories) {
    const rec = await prisma.category.upsert({
      where: { slug: sc.slug },
      update: {},
      create: {
        name: sc.name,
        slug: sc.slug,
        parentId: sc.parentId,
        displayOrder: sc.order,
        isActive: true,
        showInNav: true,
      },
    });
    subCatMap[sc.slug] = rec.id;
  }

  // 4. Products with Variants & Images
  const productSeeds = [
    {
      name: "Kaveri Handloom Linen Kurta Shirt",
      slug: "kaveri-handloom-linen-kurta-shirt",
      skuPrefix: "MYT-MK-001",
      categoryId: subCatMap["men-kurtas"],
      shortDescription: "Breathable 100% pure European-Indian spun linen with mandarin collar.",
      description:
        "Woven for humid Indian summers and evening gatherings alike, the Kaveri Linen Kurta Shirt bridges heritage tailoring with contemporary minimalism. Features concealed mother-of-pearl buttons, gusseted side slits, and soft enzyme wash.",
      specifications: {
        Fabric: "100% Pure Handloom Linen (160 GSM)",
        Fit: "Relaxed Contemporary Fit",
        Collar: "Mandarin Band Collar",
        Care: "Gentle machine wash cold or dry clean",
        Origin: "Crafted in Chennai, India",
      },
      originalPricePaise: 349900,
      sellingPricePaise: 269900,
      isFeatured: true,
      isBestSeller: true,
      isTrending: true,
      isNewArrival: true,
      popularityScore: 98,
      images: [
        { url: "/images/placeholders/prod-kurta-1.svg", alt: "Kaveri Linen Kurta Shirt Front", isPrimary: true },
        { url: "/images/placeholders/prod-kurta-2.svg", alt: "Kaveri Linen Kurta Detail", isPrimary: false },
      ],
      variants: [
        { sku: "MYT-MK-001-IVR-S", size: "S", colorName: "Warm Ivory", colorHex: "#EFE9DC", stock: 12 },
        { sku: "MYT-MK-001-IVR-M", size: "M", colorName: "Warm Ivory", colorHex: "#EFE9DC", stock: 24 },
        { sku: "MYT-MK-001-IVR-L", size: "L", colorName: "Warm Ivory", colorHex: "#EFE9DC", stock: 18 },
        { sku: "MYT-MK-001-IVR-XL", size: "XL", colorName: "Warm Ivory", colorHex: "#EFE9DC", stock: 8 },
        { sku: "MYT-MK-001-IVR-XXL", size: "XXL", colorName: "Warm Ivory", colorHex: "#EFE9DC", stock: 6 },
        { sku: "MYT-MK-001-SLT-M", size: "M", colorName: "Slate Blue", colorHex: "#394652", stock: 10 },
        { sku: "MYT-MK-001-SLT-L", size: "L", colorName: "Slate Blue", colorHex: "#394652", stock: 3 },
      ],
    },
    {
      name: "Deccan Raw Silk Structured Overshirt",
      slug: "deccan-raw-silk-structured-overshirt",
      skuPrefix: "MYT-MS-002",
      categoryId: subCatMap["men-shirts"],
      shortDescription: "Textured mulberry raw silk overshirt with horn buttons.",
      description:
        "A versatile outer layer cut from textured raw silk-cotton blend. Styled with twin architectural chest pockets and French seams for effortless transition from studio to evening dinner.",
      specifications: {
        Fabric: "60% Mulberry Raw Silk, 40% Organic Cotton",
        Fit: "Boxy Structured",
        Closure: "Natural Horn Buttons",
        Care: "Dry clean only",
        Origin: "Crafted in Bengaluru, India",
      },
      originalPricePaise: 499900,
      sellingPricePaise: 399900,
      isFeatured: true,
      isBestSeller: false,
      isTrending: true,
      isNewArrival: true,
      popularityScore: 86,
      images: [
        { url: "/images/placeholders/prod-overshirt-1.svg", alt: "Deccan Raw Silk Overshirt", isPrimary: true },
        { url: "/images/placeholders/prod-overshirt-2.svg", alt: "Deccan Overshirt Detail", isPrimary: false },
      ],
      variants: [
        { sku: "MYT-MS-002-ESP-M", size: "M", colorName: "Espresso", colorHex: "#3B332B", stock: 14 },
        { sku: "MYT-MS-002-ESP-L", size: "L", colorName: "Espresso", colorHex: "#3B332B", stock: 11 },
        { sku: "MYT-MS-002-ESP-XL", size: "XL", colorName: "Espresso", colorHex: "#3B332B", stock: 6 },
        { sku: "MYT-MS-002-ESP-XXL", size: "XXL", colorName: "Espresso", colorHex: "#3B332B", stock: 5 },
      ],
    },
    {
      name: "Madras Pleated Gurkha Trouser",
      slug: "madras-pleated-gurkha-trouser",
      skuPrefix: "MYT-MT-003",
      categoryId: subCatMap["men-trousers"],
      shortDescription: "High-waisted double-pleat trouser with signature side-buckle tabs.",
      description:
        "Tailored with a generous rise, double front pleats, and adjustable Gurkha waist tabs that remove the need for a belt. Crafted in breathable linen-twill with crisp drape.",
      specifications: {
        Fabric: "70% Linen, 30% Tencel Twill",
        Fit: "Tapered Tailored",
        Waist: "Extended Gurkha Buckle Waistband",
        Care: "Dry clean recommended",
        Origin: "Crafted in Chennai, India",
      },
      originalPricePaise: 399900,
      sellingPricePaise: 319900,
      isFeatured: false,
      isBestSeller: true,
      isTrending: false,
      isNewArrival: false,
      popularityScore: 91,
      images: [
        { url: "/images/placeholders/prod-trouser-1.svg", alt: "Madras Pleated Gurkha Trouser", isPrimary: true },
      ],
      variants: [
        { sku: "MYT-MT-003-OBS-30", size: "30", colorName: "Obsidian Black", colorHex: "#191A1C", stock: 9 },
        { sku: "MYT-MT-003-OBS-32", size: "32", colorName: "Obsidian Black", colorHex: "#191A1C", stock: 16 },
        { sku: "MYT-MT-003-OBS-34", size: "34", colorName: "Obsidian Black", colorHex: "#191A1C", stock: 12 },
        { sku: "MYT-MT-003-OBS-36", size: "36", colorName: "Obsidian Black", colorHex: "#191A1C", stock: 4 },
      ],
    },
    {
      name: "Supima Heavyweight Essential Tee",
      slug: "supima-heavyweight-essential-tee",
      skuPrefix: "MYT-ME-004",
      categoryId: subCatMap["men-tshirts"],
      shortDescription: "260 GSM extra-long staple Supima cotton relaxed-fit t-shirt.",
      description:
        "Our foundational everyday tee knitted from extra-long staple Supima cotton for zero pilling, structured collar retention, and ultra-soft handfeel.",
      specifications: {
        Fabric: "100% Supima Cotton (260 GSM)",
        Fit: "Relaxed Drop-Shoulder",
        Neckline: "High-Rib Crewneck",
        Care: "Machine wash cold inside-out",
        Origin: "Crafted in Tiruppur, India",
      },
      originalPricePaise: 149900,
      sellingPricePaise: 119900,
      isFeatured: false,
      isBestSeller: true,
      isTrending: true,
      isNewArrival: false,
      popularityScore: 95,
      images: [
        { url: "/images/placeholders/prod-tshirt-1.svg", alt: "Supima Heavyweight Essential Tee", isPrimary: true },
      ],
      variants: [
        { sku: "MYT-ME-004-CHR-S", size: "S", colorName: "Charcoal", colorHex: "#2B2927", stock: 30 },
        { sku: "MYT-ME-004-CHR-M", size: "M", colorName: "Charcoal", colorHex: "#2B2927", stock: 35 },
        { sku: "MYT-ME-004-CHR-L", size: "L", colorName: "Charcoal", colorHex: "#2B2927", stock: 28 },
        { sku: "MYT-ME-004-CHR-XL", size: "XL", colorName: "Charcoal", colorHex: "#2B2927", stock: 15 },
        { sku: "MYT-ME-004-CHR-XXL", size: "XXL", colorName: "Charcoal", colorHex: "#2B2927", stock: 12 },
      ],
    },
    {
      name: "Zari Chanderi Silk Festive Co-ord Set",
      slug: "zari-chanderi-silk-festive-coord-set",
      skuPrefix: "MYT-WC-005",
      categoryId: subCatMap["women-coords"],
      shortDescription: "Luminous handwoven Chanderi tunic & wide-leg palazzo co-ord.",
      description:
        "Celebrate modern festivity in our signature Chanderi silk-cotton co-ord. Designed with subtle antique gold zari selvedge, breathable mulmul lining, and fluid wide-leg trousers with side pockets.",
      specifications: {
        Fabric: "Handwoven Chanderi Silk-Cotton with Mulmul Lining",
        Fit: "Fluid Relaxed Set (Top + Bottom)",
        Occasion: "Festive, Wedding Sangeet, Evening",
        Care: "Dry clean only",
        Origin: "Woven in Chanderi, Tailored in Chennai",
      },
      originalPricePaise: 649900,
      sellingPricePaise: 519900,
      isFeatured: true,
      isBestSeller: true,
      isTrending: true,
      isNewArrival: true,
      popularityScore: 99,
      images: [
        { url: "/images/placeholders/prod-coord-1.svg", alt: "Zari Chanderi Silk Festive Co-ord", isPrimary: true },
        { url: "/images/placeholders/prod-coord-2.svg", alt: "Chanderi Zari Border Detail", isPrimary: false },
      ],
      variants: [
        { sku: "MYT-WC-005-TER-XS", size: "XS", colorName: "Terracotta", colorHex: "#9E4733", stock: 7 },
        { sku: "MYT-WC-005-TER-S", size: "S", colorName: "Terracotta", colorHex: "#9E4733", stock: 15 },
        { sku: "MYT-WC-005-TER-M", size: "M", colorName: "Terracotta", colorHex: "#9E4733", stock: 19 },
        { sku: "MYT-WC-005-TER-L", size: "L", colorName: "Terracotta", colorHex: "#9E4733", stock: 11 },
        { sku: "MYT-WC-005-TER-XL", size: "XL", colorName: "Terracotta", colorHex: "#9E4733", stock: 9 },
        { sku: "MYT-WC-005-TER-XXL", size: "XXL", colorName: "Terracotta", colorHex: "#9E4733", stock: 6 },
      ],
    },
    {
      name: "Nilgiri Sage Asymmetric Wrap Midi Dress",
      slug: "nilgiri-sage-asymmetric-wrap-midi-dress",
      skuPrefix: "MYT-WD-006",
      categoryId: subCatMap["women-dresses"],
      shortDescription: "Fluid viscose-crepe midi dress with sculpted waist tie.",
      description:
        "Inspired by Nilgiri hills, this comfortable wrap midi dress features a flattering waist tie, soft sleeves, and an inner button for easy movement.",
      specifications: {
        Fabric: "65% Ecovero Viscose, 35% Modal Silk",
        Fit: "Tailored Wrap with Adjustable Tie",
        Length: "Midi (46 inches)",
        Care: "Gentle hand wash cold",
        Origin: "Crafted in Bengaluru, India",
      },
      originalPricePaise: 429900,
      sellingPricePaise: 329900,
      isFeatured: true,
      isBestSeller: false,
      isTrending: true,
      isNewArrival: true,
      popularityScore: 89,
      images: [
        { url: "/images/placeholders/prod-dress-1.svg", alt: "Nilgiri Sage Wrap Midi Dress", isPrimary: true },
        { url: "/images/placeholders/prod-dress-2.svg", alt: "Nilgiri Dress Drape Detail", isPrimary: false },
      ],
      variants: [
        { sku: "MYT-WD-006-SAG-XS", size: "XS", colorName: "Nilgiri Sage", colorHex: "#4C6352", stock: 8 },
        { sku: "MYT-WD-006-SAG-S", size: "S", colorName: "Nilgiri Sage", colorHex: "#4C6352", stock: 14 },
        { sku: "MYT-WD-006-SAG-M", size: "M", colorName: "Nilgiri Sage", colorHex: "#4C6352", stock: 18 },
        { sku: "MYT-WD-006-SAG-L", size: "L", colorName: "Nilgiri Sage", colorHex: "#4C6352", stock: 6 },
        { sku: "MYT-WD-006-SAG-XL", size: "XL", colorName: "Nilgiri Sage", colorHex: "#4C6352", stock: 7 },
        { sku: "MYT-WD-006-SAG-XXL", size: "XXL", colorName: "Nilgiri Sage", colorHex: "#4C6352", stock: 5 },
      ],
    },
    {
      name: "Vellore Zardozi Bandcollar Tunic",
      slug: "vellore-zardozi-bandcollar-tunic",
      skuPrefix: "MYT-WT-007",
      categoryId: subCatMap["women-tunics"],
      shortDescription: "Hand-embroidered silk-modal tunic in deep plum.",
      description:
        "Minimalist geometric zardozi accents along the placket elevate this fluid tunic for intimate dinners and cultural celebrations.",
      specifications: {
        Fabric: "Silk-Modal Satin Blend",
        Fit: "Straight A-Line",
        Work: "Hand Zardozi Neckline Detail",
        Care: "Dry clean only",
        Origin: "Crafted in Chennai, India",
      },
      originalPricePaise: 379900,
      sellingPricePaise: 299900,
      isFeatured: false,
      isBestSeller: true,
      isTrending: false,
      isNewArrival: true,
      popularityScore: 84,
      images: [
        { url: "/images/placeholders/prod-tunic-1.svg", alt: "Vellore Zardozi Bandcollar Tunic", isPrimary: true },
      ],
      variants: [
        { sku: "MYT-WT-007-PLM-S", size: "S", colorName: "Deep Plum", colorHex: "#482D3A", stock: 9 },
        { sku: "MYT-WT-007-PLM-M", size: "M", colorName: "Deep Plum", colorHex: "#482D3A", stock: 14 },
        { sku: "MYT-WT-007-PLM-L", size: "L", colorName: "Deep Plum", colorHex: "#482D3A", stock: 10 },
        { sku: "MYT-WT-007-PLM-XL", size: "XL", colorName: "Deep Plum", colorHex: "#482D3A", stock: 8 },
        { sku: "MYT-WT-007-PLM-XXL", size: "XXL", colorName: "Deep Plum", colorHex: "#482D3A", stock: 6 },
      ],
    },
    {
      name: "Kashmir Jacquard Woven Wool Stole",
      slug: "kashmir-jacquard-woven-wool-stole",
      skuPrefix: "MYT-AC-008",
      categoryId: subCatMap["stoles-scarves"],
      shortDescription: "Fine merino-modal jacquard stole with hand-knotted tassels.",
      description:
        "An heirloom-inspired finishing layer for winter evenings and festive tailoring. Soft drape in warm bronze and sand jacquard.",
      specifications: {
        Fabric: "70% Fine Merino Wool, 30% Modal",
        Dimensions: "200 cm x 70 cm",
        Care: "Dry clean only",
        Origin: "Artisan Loomed in India",
      },
      originalPricePaise: 249900,
      sellingPricePaise: 189900,
      isFeatured: true,
      isBestSeller: false,
      isTrending: true,
      isNewArrival: true,
      popularityScore: 79,
      images: [
        { url: "/images/placeholders/prod-stole-1.svg", alt: "Kashmir Jacquard Woven Stole", isPrimary: true },
      ],
      variants: [
        { sku: "MYT-AC-008-BRZ-OS", size: "ONE SIZE", colorName: "Burnished Bronze", colorHex: "#8C6D46", stock: 20 },
      ],
    },
  ];

  const createdProducts: Record<string, { id: string; variantId: string; price: number }> = {};

  for (const p of productSeeds) {
    const existing = await prisma.product.findUnique({ where: { slug: p.slug } });
    if (existing) {
      const firstVariant = await prisma.productVariant.findFirst({ where: { productId: existing.id } });
      if (firstVariant) {
        createdProducts[p.slug] = { id: existing.id, variantId: firstVariant.id, price: existing.sellingPricePaise };
      }
      continue;
    }

    const created = await prisma.product.create({
      data: {
        name: p.name,
        slug: p.slug,
        skuPrefix: p.skuPrefix,
        brand: "MYTHRIA",
        categoryId: p.categoryId,
        shortDescription: p.shortDescription,
        description: p.description,
        specifications: p.specifications,
        originalPricePaise: p.originalPricePaise,
        sellingPricePaise: p.sellingPricePaise,
        isFeatured: p.isFeatured,
        isBestSeller: p.isBestSeller,
        isTrending: p.isTrending,
        isNewArrival: p.isNewArrival,
        popularityScore: p.popularityScore,
        status: ProductStatus.PUBLISHED,
        publishAt: new Date(),
        images: {
          create: p.images.map((img, idx) => ({
            url: img.url,
            altText: img.alt,
            sortOrder: idx,
            isPrimary: img.isPrimary,
          })),
        },
        variants: {
          create: p.variants.map((v) => ({
            sku: v.sku,
            size: v.size,
            colorName: v.colorName,
            colorHex: v.colorHex,
            stock: v.stock,
            isActive: true,
          })),
        },
        reviews: {
          create: [
            {
              userId: customerUser.id,
              rating: 5,
              title: "Immaculate drape and breathable fabric",
              comment:
                "The finishing and stitching quality rivals international luxury labels. True to size and arrived in premium plastic-free packaging.",
              isVerifiedPurchase: true,
              isApproved: true,
            },
          ],
        },
      },
      include: { variants: true },
    });

    createdProducts[p.slug] = {
      id: created.id,
      variantId: created.variants[0].id,
      price: created.sellingPricePaise,
    };
  }

  // 5. Banners
  const existingBanners = await prisma.banner.count();
  if (existingBanners === 0) {
    await prisma.banner.createMany({
      data: [
        {
          title: "New Linen & Cotton Collection",
          subtitle: "Comfortable everyday shirts and festive styles made for Indian weather.",
          promoText: "NEW SEASON ARRIVALS",
          ctaText: "Explore New Arrivals",
          ctaLink: "/shop?sort=newest",
          desktopImageUrl: "/images/placeholders/hero-1.svg",
          mobileImageUrl: "/images/placeholders/hero-mobile-1.svg",
          placement: BannerPlacement.HERO,
          sortOrder: 1,
          isActive: true,
        },
        {
          title: "Festive Special Collection",
          subtitle: "Comfortable festive wear, soft fabrics, and affordable celebration styles.",
          promoText: "FESTIVE SPECIAL",
          ctaText: "Shop Festive Wear",
          ctaLink: "/shop?category=women",
          desktopImageUrl: "/images/placeholders/hero-2.svg",
          mobileImageUrl: "/images/placeholders/hero-mobile-1.svg",
          placement: BannerPlacement.HERO,
          sortOrder: 2,
          isActive: true,
        },
        {
          title: "Festival Celebration — Up to 25% Off",
          subtitle: "Use code MYTHRIA15 for an extra 15% off orders above ₹2,499.",
          promoText: "DIWALI & PONGAL OFFERS",
          ctaText: "Claim Offer",
          ctaLink: "/shop?discount=10",
          desktopImageUrl: "/images/placeholders/promo-festive.svg",
          mobileImageUrl: "/images/placeholders/promo-festive.svg",
          placement: BannerPlacement.FESTIVAL,
          sortOrder: 1,
          isActive: true,
        },
      ],
    });
  }

  // 6. Dynamic Homepage Sections
  const sections: Array<{
    key: string;
    title: string;
    subtitle: string;
    type: HomepageSectionType;
    sortOrder: number;
    config: Record<string, unknown>;
  }> = [
    { key: "hero-carousel", title: "Featured Banners", subtitle: "Seasonal offers and new collections", type: HomepageSectionType.HERO_CAROUSEL, sortOrder: 1, config: {} },
    { key: "promo-strip", title: "Why Shop With Us", subtitle: "Free delivery above ₹1,999 · Easy 14-day exchanges", type: HomepageSectionType.PROMO_STRIP, sortOrder: 2, config: {} },
    { key: "new-arrivals", title: "New Arrivals", subtitle: "Latest styles freshly added to the MYTHRIA store", type: HomepageSectionType.NEW_ARRIVALS, sortOrder: 3, config: { maxItems: 4, ctaHref: "/shop?sort=newest" } },
    { key: "featured-collections", title: "Shop by Category", subtitle: "Browse collections for Men, Women & Ethnic Wear", type: HomepageSectionType.FEATURED_COLLECTIONS, sortOrder: 4, config: {} },
    { key: "festival-offers", title: "Festival & Seasonal Offers", subtitle: "Special festival discounts and limited-time deals", type: HomepageSectionType.FESTIVAL_OFFERS, sortOrder: 5, config: {} },
    { key: "trending", title: "Trending Now", subtitle: "Most popular styles across India this week", type: HomepageSectionType.TRENDING, sortOrder: 6, config: { maxItems: 4, ctaHref: "/shop?sort=popularity" } },
    { key: "mens-fashion", title: "Men's Collection", subtitle: "Comfortable linen shirts, casual shirts & trousers", type: HomepageSectionType.MENS_FASHION, sortOrder: 7, config: { categorySlug: "men", maxItems: 4, ctaHref: "/shop?category=men" } },
    { key: "womens-fashion", title: "Women's Collection", subtitle: "Kurtis, co-ord sets, dresses & festive wear", type: HomepageSectionType.WOMENS_FASHION, sortOrder: 8, config: { categorySlug: "women", maxItems: 4, ctaHref: "/shop?category=women" } },
    { key: "best-sellers", title: "Best Sellers", subtitle: "Customer favourites loved for comfort and value", type: HomepageSectionType.BEST_SELLERS, sortOrder: 9, config: { maxItems: 4, ctaHref: "/shop?sort=popularity" } },
    { key: "accessories", title: "Accessories & Lifestyle", subtitle: "Soft stoles and everyday accessories", type: HomepageSectionType.ACCESSORIES, sortOrder: 10, config: { categorySlug: "accessories", maxItems: 4, ctaHref: "/shop?category=accessories" } },
    { key: "special-offers", title: "Special Value Offers", subtitle: "Great discounts & seasonal deals", type: HomepageSectionType.SPECIAL_OFFERS, sortOrder: 11, config: { maxItems: 4, ctaHref: "/shop?discount=15" } },
    { key: "recently-viewed", title: "Recently Viewed", subtitle: "Pick up right where you left off", type: HomepageSectionType.RECENTLY_VIEWED, sortOrder: 12, config: { maxItems: 4 } },
    { key: "instagram-feed", title: "@mythria.official", subtitle: "Worn by happy customers across Mumbai, Delhi, Bengaluru & Chennai", type: HomepageSectionType.INSTAGRAM_FEED, sortOrder: 13, config: {} },
    { key: "newsletter", title: "Stay Updated on Offers", subtitle: "Get festival offer alerts, new arrivals & special discount codes", type: HomepageSectionType.NEWSLETTER, sortOrder: 14, config: {} },
  ];

  for (const s of sections) {
    await prisma.homepageSection.upsert({
      where: { key: s.key },
      update: {},
      create: {
        key: s.key,
        title: s.title,
        subtitle: s.subtitle,
        type: s.type,
        config: s.config as Prisma.InputJsonValue,
        sortOrder: s.sortOrder,
        isEnabled: true,
      },
    });
  }

  // 7. Festival Campaigns & Coupons
  const now = new Date();
  const nextYear = new Date(now.getTime() + 180 * 24 * 60 * 60 * 1000);

  const diwaliCampaign = await prisma.campaign.upsert({
    where: { slug: "festive-season-celebration" },
    update: {},
    create: {
      name: "Festival Season Celebration",
      slug: "festive-season-celebration",
      festivalType: FestivalType.DIWALI,
      description: "Celebrate Pongal, Diwali, and festive milestones with exclusive atelier savings.",
      badgeText: "FESTIVE EDIT",
      bannerImageDesktop: "/images/placeholders/promo-festive.svg",
      bannerImageMobile: "/images/placeholders/promo-festive.svg",
      startsAt: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000),
      endsAt: nextYear,
      isActive: true,
    },
  });

  await prisma.coupon.upsert({
    where: { code: "MYTHRIA15" },
    update: {},
    create: {
      code: "MYTHRIA15",
      title: "15% Off Festive Offer",
      description: "Enjoy 15% off (up to ₹1,500) on orders above ₹2,499.",
      campaignId: diwaliCampaign.id,
      discountType: DiscountType.PERCENTAGE,
      discountValue: 15,
      minOrderPaise: 249900,
      maxDiscountPaise: 150000,
      usageLimit: 1000,
      perUserLimit: 3,
      customerEligibility: CustomerEligibility.ALL,
      startsAt: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000),
      endsAt: nextYear,
      isActive: true,
    },
  });

  await prisma.coupon.upsert({
    where: { code: "WELCOME500" },
    update: {},
    create: {
      code: "WELCOME500",
      title: "Flat ₹500 Off First Order",
      description: "Flat ₹500 off on your first MYTHRIA order above ₹2,999.",
      discountType: DiscountType.FLAT,
      discountValue: 50000,
      minOrderPaise: 299900,
      usageLimit: 500,
      perUserLimit: 1,
      customerEligibility: CustomerEligibility.NEW_CUSTOMERS,
      startsAt: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000),
      endsAt: nextYear,
      isActive: true,
    },
  });

  // 8. Seed Initial Real Orders for Analytics & Tracking Demo
  const existingOrders = await prisma.order.count();
  if (existingOrders === 0 && createdProducts["kaveri-handloom-linen-kurta-shirt"] && createdProducts["zari-chanderi-silk-festive-coord-set"]) {
    const k = createdProducts["kaveri-handloom-linen-kurta-shirt"];
    const z = createdProducts["zari-chanderi-silk-festive-coord-set"];

    await prisma.order.create({
      data: {
        orderNumber: "MYT-2026-1001",
        idempotencyKey: "seed-order-1001",
        userId: customerUser.id,
        customerName: "Ananya Rao",
        guestEmail: "ananya.rao@example.com",
        guestPhone: "+919876543210",
        shippingAddress: {
          fullName: "Ananya Rao",
          phone: "+919876543210",
          line1: "42 Indiranagar 100 Feet Road",
          city: "Bengaluru",
          state: "Karnataka",
          pincode: "560038",
          country: "India",
        },
        billingAddress: {
          fullName: "Ananya Rao",
          phone: "+919876543210",
          line1: "42 Indiranagar 100 Feet Road",
          city: "Bengaluru",
          state: "Karnataka",
          pincode: "560038",
          country: "India",
        },
        subtotalPaise: 519900,
        discountPaise: 77985,
        couponCode: "MYTHRIA15",
        shippingPaise: 0,
        gstTotalPaise: 53030,
        cgstPaise: 0,
        sgstPaise: 0,
        igstPaise: 53030,
        totalPaise: 441915,
        paymentMethod: PaymentMethod.RAZORPAY,
        paymentStatus: PaymentStatus.PAID,
        orderStatus: OrderStatus.DELIVERED,
        courierName: "BlueDart Express",
        trackingNumber: "BD78451290IN",
        trackingUrl: "https://www.bluedart.com/tracking",
        estimatedDeliveryAt: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000),
        deliveredAt: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000),
        createdAt: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000),
        items: {
          create: [
            {
              productId: z.id,
              variantId: z.variantId,
              productName: "Zari Chanderi Silk Festive Co-ord Set",
              sku: "MYT-WC-005-TER-XS",
              size: "XS",
              colorName: "Terracotta",
              imageUrl: "/images/placeholders/prod-coord-1.svg",
              quantity: 1,
              unitOriginalPaise: 649900,
              unitSellingPaise: 519900,
              gstRate: 12,
              gstPaise: 53030,
              lineTotalPaise: 519900,
            },
          ],
        },
        timelineEvents: {
          create: [
            { status: OrderStatus.CONFIRMED, title: "Order Confirmed", description: "Payment verified via Razorpay", actorId: adminUser.id },
            { status: OrderStatus.PROCESSING, title: "Packed at Chennai Warehouse", description: "Quality checked and sealed" },
            { status: OrderStatus.SHIPPED, title: "Dispatched via BlueDart Express", description: "AWB: BD78451290IN" },
            { status: OrderStatus.DELIVERED, title: "Delivered", description: "Signed by Ananya Rao" },
          ],
        },
      },
    });

    await prisma.order.create({
      data: {
        orderNumber: "MYT-2026-1002",
        idempotencyKey: "seed-order-1002",
        userId: customerUser.id,
        customerName: "Ananya Rao",
        guestEmail: "ananya.rao@example.com",
        guestPhone: "+919876543210",
        shippingAddress: {
          fullName: "Ananya Rao",
          phone: "+919876543210",
          line1: "42 Indiranagar 100 Feet Road",
          city: "Bengaluru",
          state: "Karnataka",
          pincode: "560038",
          country: "India",
        },
        billingAddress: {
          fullName: "Ananya Rao",
          phone: "+919876543210",
          line1: "42 Indiranagar 100 Feet Road",
          city: "Bengaluru",
          state: "Karnataka",
          pincode: "560038",
          country: "India",
        },
        subtotalPaise: 269900,
        discountPaise: 0,
        shippingPaise: 0,
        gstTotalPaise: 28918,
        cgstPaise: 0,
        sgstPaise: 0,
        igstPaise: 28918,
        totalPaise: 269900,
        paymentMethod: PaymentMethod.RAZORPAY,
        paymentStatus: PaymentStatus.PAID,
        orderStatus: OrderStatus.SHIPPED,
        courierName: "Delhivery Air",
        trackingNumber: "DLV99281741IN",
        estimatedDeliveryAt: new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000),
        createdAt: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000),
        items: {
          create: [
            {
              productId: k.id,
              variantId: k.variantId,
              productName: "Kaveri Handloom Linen Kurta Shirt",
              sku: "MYT-MK-001-IVR-S",
              size: "S",
              colorName: "Warm Ivory",
              imageUrl: "/images/placeholders/prod-kurta-1.svg",
              quantity: 1,
              unitOriginalPaise: 349900,
              unitSellingPaise: 269900,
              gstRate: 12,
              gstPaise: 28918,
              lineTotalPaise: 269900,
            },
          ],
        },
        timelineEvents: {
          create: [
            { status: OrderStatus.CONFIRMED, title: "Order Confirmed", description: "Payment verified via Razorpay" },
            { status: OrderStatus.SHIPPED, title: "In Transit via Delhivery Air", description: "AWB: DLV99281741IN" },
          ],
        },
      },
    });
  }

  console.log("MYTHRIA seed completed successfully.");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
