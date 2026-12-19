import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ProductStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getServerEnv } from "@/lib/env";
import { formatINR } from "@/lib/currency";
import { sortSizeStrings } from "@/lib/sizes";
import { checkPincodeServiceability } from "@/lib/integrations/shipping";
import { checkRateLimit, getClientIp, jsonError, verifySameOrigin } from "@/lib/security";

const chatSchema = z.object({
  message: z.string().min(1).max(500),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(1000),
      })
    )
    .max(10)
    .optional()
    .default([]),
});

interface SuggestedProduct {
  name: string;
  slug: string;
  priceFormatted: string;
  imageUrl: string | null;
  sizes: string[];
}

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);

  const ip = getClientIp(req);
  const limit = checkRateLimit(`chat:${ip}`, 30, 5 * 60 * 1000);
  if (!limit.allowed) {
    return jsonError("You are sending messages too fast. Please wait a moment.", 429);
  }

  try {
    const body = await req.json();
    const parsed = chatSchema.safeParse(body);
    if (!parsed.success) return jsonError("Please enter a valid question.", 400);

    const msg = parsed.data.message.trim();
    const lower = msg.toLowerCase();
    const now = new Date();

    const [settings, activeCoupons, user] = await Promise.all([
      prisma.siteSetting.findUnique({ where: { id: "default" } }),
      prisma.coupon.findMany({
        where: { isActive: true, startsAt: { lte: now }, endsAt: { gte: now } },
        select: { code: true, title: true, description: true, minOrderPaise: true },
        take: 4,
      }),
      getCurrentUser(req),
    ]);

    const theme = (settings?.themeConfig as Record<string, unknown>) || {};
    const customKnowledge =
      typeof theme.chatbotKnowledge === "string" ? theme.chatbotKnowledge.trim() : "";
    const supportEmail = settings?.supportEmail || "concierge@mythria.in";
    const supportPhone = settings?.supportPhone || "+91 98400 00000";
    const freeShipRupees = Math.round((settings?.freeShippingThresholdPaise ?? 199900) / 100);
    const flatShipRupees = Math.round((settings?.flatShippingPaise ?? 9900) / 100);

    // 1. Check for 6-digit Indian PIN code in message
    const pinMatch = msg.match(/\b([1-9][0-9]{5})\b/);
    let deliverySnippet: string | null = null;
    if (pinMatch) {
      try {
        const svc = await checkPincodeServiceability(pinMatch[1]);
        deliverySnippet = `Delivery to PIN ${svc.pincode} (${svc.cityHint}) is estimated by ${svc.estimatedDeliveryDate} via ${svc.courierName}. ${
          svc.codAvailable ? "Cash on Delivery is available." : "Prepaid only."
        }`;
      } catch {
        // ignore invalid pin
      }
    }

    // 2. Check for Order Number lookup (e.g. MYT-2026-1001)
    const orderMatch = msg.match(/\b(MYT-\d{4}-\d{4,8})\b/i);
    let orderSnippet: string | null = null;
    if (orderMatch) {
      const orderNum = orderMatch[1].toUpperCase();
      const order = await prisma.order.findUnique({
        where: { orderNumber: orderNum },
        select: {
          orderNumber: true,
          userId: true,
          orderStatus: true,
          courierName: true,
          trackingNumber: true,
          estimatedDeliveryAt: true,
        },
      });
      if (order && (!order.userId || (user && (user.id === order.userId || user.role === "ADMIN")))) {
        orderSnippet = `Order ${order.orderNumber} is currently **${order.orderStatus.replace(
          /_/g,
          " "
        )}**${
          order.trackingNumber
            ? ` (${order.courierName || "Courier"} · AWB: ${order.trackingNumber})`
            : ""
        }. You can view full tracking & GST invoice at /orders/${order.orderNumber}.`;
      } else if (order) {
        orderSnippet = `Order ${order.orderNumber} was found. Please sign in to your account to view private tracking & invoice details at /orders/${order.orderNumber}.`;
      } else {
        orderSnippet = `I couldn't find an order numbered ${orderNum}. Please double-check the order number in My Account → Orders.`;
      }
    } else if (user && (lower.includes("my order") || lower.includes("track order") || lower.includes("where is"))) {
      const latest = await prisma.order.findFirst({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        select: { orderNumber: true, orderStatus: true, courierName: true, trackingNumber: true },
      });
      if (latest) {
        orderSnippet = `Your latest order ${latest.orderNumber} is **${latest.orderStatus.replace(
          /_/g,
          " "
        )}**${latest.trackingNumber ? ` (${latest.courierName} · AWB: ${latest.trackingNumber})` : ""}.`;
      }
    }

    // 3. Search live catalog when user asks about products, categories, sizes, or prices
    const sizeMatch = msg.match(/\b(XXS|XS|S|M|L|XL|XXL|3XL|4XL|30|32|34|36)\b/i);
    const maxPriceMatch = lower.match(/(?:under|below|less than|upto|up to)\s*₹?\s*(\d{3,6})/);
    const maxPaise = maxPriceMatch ? Number(maxPriceMatch[1]) * 100 : null;

    const sizeToken = sizeMatch ? sizeMatch[1].toLowerCase() : null;
    const searchKeywords = lower
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter(
        (w) =>
          w.length >= 3 &&
          w !== sizeToken &&
          ![
            "the",
            "and",
            "for",
            "with",
            "show",
            "have",
            "you",
            "any",
            "what",
            "are",
            "under",
            "price",
            "size",
            "sizes",
            "available",
            "please",
            "can",
            "want",
            "looking",
            "need",
            "find",
            "give",
            "tell",
            "about",
            "clothes",
            "products",
          ].includes(w)
      )
      .slice(0, 4);

    const matchingProducts = await prisma.product.findMany({
      where: {
        status: ProductStatus.PUBLISHED,
        ...(maxPaise ? { sellingPricePaise: { lte: maxPaise } } : {}),
        ...(sizeMatch
          ? { variants: { some: { size: { equals: sizeMatch[1].toUpperCase(), mode: "insensitive" }, stock: { gt: 0 }, isActive: true } } }
          : {}),
        ...(searchKeywords.length > 0
          ? {
              OR: searchKeywords.flatMap((kw) => [
                { name: { contains: kw, mode: "insensitive" } },
                { shortDescription: { contains: kw, mode: "insensitive" } },
                { category: { name: { contains: kw, mode: "insensitive" } } },
              ]),
            }
          : {}),
      },
      include: {
        images: { orderBy: { sortOrder: "asc" }, take: 1 },
        variants: { where: { isActive: true, stock: { gt: 0 } } },
      },
      orderBy: { popularityScore: "desc" },
      take: 3,
    });

    const suggestedProducts: SuggestedProduct[] = matchingProducts.map((p) => ({
      name: p.name,
      slug: p.slug,
      priceFormatted: formatINR(p.sellingPricePaise),
      imageUrl: p.images[0]?.url || null,
      sizes: sortSizeStrings(Array.from(new Set(p.variants.map((v) => v.size)))),
    }));

    // 4. Optional Gemini enhancement if GEMINI_API_KEY is configured
    const geminiKey = getServerEnv().GEMINI_API_KEY;
    if (geminiKey) {
      try {
        const groundedContext = {
          storeName: settings?.storeName || "MYTHRIA",
          freeShippingAboveINR: freeShipRupees,
          flatShippingINR: flatShipRupees,
          codEnabled: settings?.codEnabled ?? true,
          returnPolicy: "14-day easy exchange and doorstep pickup on delivered orders.",
          supportEmail,
          supportPhone,
          activeCoupons: activeCoupons.map((c) => ({
            code: c.code,
            title: c.title,
            minOrderINR: Math.round(c.minOrderPaise / 100),
          })),
          deliveryCheck: deliverySnippet,
          orderLookup: orderSnippet,
          matchingProducts: suggestedProducts,
          customKnowledgeBase: customKnowledge,
        };

        const gemRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
            geminiKey
          )}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [
                ...parsed.data.history.map((h) => ({
                  role: h.role === "assistant" ? "model" : "user",
                  parts: [{ text: h.content }],
                })),
                {
                  role: "user",
                  parts: [
                    {
                      text: `You are MYTHRIA Atelier Concierge, a polite, concise fashion & support assistant for an Indian contemporary clothing brand.
Answer ONLY using the grounded store facts below. Keep replies under 80 words, warm, and helpful. Never invent prices, SKUs, or orders.
Store facts: ${JSON.stringify(groundedContext)}
Customer question: ${msg}`,
                    },
                  ],
                },
              ],
            }),
          }
        );

        if (gemRes.ok) {
          const gj = (await gemRes.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const replyText = gj.candidates?.[0]?.content?.parts?.[0]?.text;
          if (replyText) {
            return NextResponse.json({
              reply: replyText,
              products: suggestedProducts,
              provider: "gemini",
            });
          }
        }
      } catch (err) {
        console.warn("Chat Gemini fallback triggered:", err);
      }
    }

    // Check if question matches custom Admin-taught FAQ / knowledge lines
    const knowledgeLines = customKnowledge
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const matchedKnowledgeLine = knowledgeLines.find((line) => {
      const lineLower = line.toLowerCase();
      return searchKeywords.some((kw) => lineLower.includes(kw));
    });

    // 5. Built-in Grounded Concierge Response (works out-of-the-box without API keys)
    let reply = "";
    if (orderSnippet) {
      reply = orderSnippet;
    } else if (deliverySnippet) {
      reply = `${deliverySnippet} Orders above ₹${freeShipRupees} enjoy complimentary express shipping (otherwise ₹${flatShipRupees}).`;
    } else if (matchedKnowledgeLine) {
      reply = matchedKnowledgeLine;
    } else if (
      lower.includes("coupon") ||
      lower.includes("discount") ||
      lower.includes("offer") ||
      lower.includes("promo")
    ) {
      if (activeCoupons.length > 0) {
        reply = `Active offers right now: ${activeCoupons
          .map((c) => `${c.code} (${c.title})`)
          .join(" · ")}. Apply any code inside your Shopping Bag or at Checkout.`;
      } else {
        reply = "Explore our latest seasonal privileges on the Festival & Special Offers page.";
      }
    } else if (
      lower.includes("return") ||
      lower.includes("exchange") ||
      lower.includes("cancel") ||
      lower.includes("refund")
    ) {
      reply =
        "MYTHRIA offers 14-day hassle-free exchanges and returns on delivered items, and instant cancellation before dispatch. Visit My Account → Orders to raise a request.";
    } else if (
      lower.includes("shipping") ||
      lower.includes("delivery") ||
      lower.includes("cod") ||
      lower.includes("cash")
    ) {
      reply = `We offer complimentary express delivery across India on orders above ₹${freeShipRupees} (₹${flatShipRupees} below that). ${
        settings?.codEnabled !== false
          ? "Both Razorpay (UPI/Cards/NetBanking) and Cash on Delivery are available."
          : "Online UPI/Cards/NetBanking via Razorpay is available."
      } Share your 6-digit PIN code if you'd like an exact delivery date!`;
    } else if (
      lower.includes("contact") ||
      lower.includes("support") ||
      lower.includes("help") ||
      lower.includes("human") ||
      lower.includes("whatsapp")
    ) {
      reply = `You can reach our Atelier Concierge directly at ${supportEmail} or WhatsApp/Call ${supportPhone} (Mon–Sat, 10 AM – 7 PM IST).`;
    } else if (suggestedProducts.length > 0) {
      reply = `Here are matching pieces from our current collection${
        sizeMatch ? ` available in size ${sizeMatch[1].toUpperCase()}` : ""
      }:`;
    } else {
      reply = `Welcome to MYTHRIA! I can help you find styles (e.g. "linen kurtas", "size XXL", "dresses under 3500"), check delivery by 6-digit PIN code, share active promo codes, or track your order.`;
    }

    return NextResponse.json({
      reply,
      products: suggestedProducts,
      provider: "builtin",
    });
  } catch (err) {
    console.error("Chat concierge error:", err);
    return jsonError("Concierge is temporarily unavailable.", 500);
  }
}
