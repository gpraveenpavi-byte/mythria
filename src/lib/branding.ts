import { BroadcastSegment, UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import { normalizeIndianPhone } from "@/lib/security";

export interface AudienceContact {
  userId: string | null;
  name: string;
  phone: string | null;
  email: string | null;
}

export interface AudienceSnapshot {
  segment: BroadcastSegment;
  phones: Array<{ userId: string | null; phone: string; name: string }>;
  emails: Array<{ userId: string | null; email: string; name: string }>;
  pushDevices: Array<{ id: string; userId: string | null; token: string; platform: string }>;
  userIds: string[];
  uniqueContactCount: number;
}

export function appendUtmParams(
  rawUrl: string,
  source: string,
  utmCampaign?: string | null
): string {
  const base = rawUrl.trim() || "/shop";
  const hasOrigin = base.startsWith("http://") || base.startsWith("https://");
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  try {
    const url = new URL(hasOrigin ? base : `${appUrl}${base.startsWith("/") ? "" : "/"}${base}`);
    if (utmCampaign?.trim()) {
      url.searchParams.set("utm_source", source.toLowerCase());
      url.searchParams.set("utm_medium", "broadcast");
      url.searchParams.set("utm_campaign", utmCampaign.trim());
    }
    return hasOrigin ? url.toString() : `${url.pathname}${url.search}`;
  } catch {
    return base;
  }
}

export async function resolveBroadcastAudience(
  segment: BroadcastSegment,
  customListRaw?: string | null
): Promise<AudienceSnapshot> {
  const contactMap = new Map<string, AudienceContact>();
  const addContact = (c: AudienceContact) => {
    const normalizedPhone = c.phone ? normalizeIndianPhone(c.phone) : null;
    const normalizedEmail = c.email?.trim().toLowerCase() || null;
    if (!normalizedPhone && !normalizedEmail) return;
    const key = c.userId || normalizedPhone || normalizedEmail!;
    const existing = contactMap.get(key);
    if (existing) {
      existing.phone = existing.phone || normalizedPhone;
      existing.email = existing.email || normalizedEmail;
    } else {
      contactMap.set(key, {
        userId: c.userId,
        name: c.name || "Patron",
        phone: normalizedPhone,
        email: normalizedEmail,
      });
    }
  };

  if (segment === "CUSTOM_LIST") {
    const tokens = (customListRaw || "")
      .split(/[\n,;]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    for (const token of tokens) {
      if (token.includes("@")) {
        addContact({ userId: null, name: "VIP Recipient", phone: null, email: token });
      } else {
        const phone = normalizeIndianPhone(token);
        if (phone) addContact({ userId: null, name: "VIP Recipient", phone, email: null });
      }
    }
  } else if (segment === "NEWSLETTER_ONLY") {
    const subs = await prisma.newsletterSubscriber.findMany({ where: { isActive: true } });
    for (const sub of subs) {
      addContact({ userId: null, name: "Subscriber", phone: null, email: sub.email });
    }
  } else if (segment === "ABANDONED_CART") {
    const carts = await prisma.cart.findMany({
      where: {
        items: { some: {} },
        userId: { not: null },
      },
      include: {
        user: { select: { id: true, name: true, phone: true, email: true, isActive: true } },
      },
    });
    for (const cart of carts) {
      if (cart.user && cart.user.isActive) {
        addContact({
          userId: cart.user.id,
          name: cart.user.name || "Shopper",
          phone: cart.user.phone,
          email: cart.user.email,
        });
      }
    }
  } else if (
    segment === "REPEAT_BUYERS" ||
    segment === "HIGH_VALUE_VIP" ||
    segment === "RECENT_30D_BUYERS"
  ) {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const orders = await prisma.order.findMany({
      where: {
        orderStatus: { not: "CANCELLED" },
        ...(segment === "RECENT_30D_BUYERS" ? { createdAt: { gte: thirtyDaysAgo } } : {}),
      },
      select: {
        userId: true,
        customerName: true,
        guestPhone: true,
        guestEmail: true,
        totalPaise: true,
      },
    });

    const grouped = new Map<
      string,
      { userId: string | null; name: string; phone: string | null; email: string | null; count: number; spentPaise: number }
    >();
    for (const o of orders) {
      const key = o.userId || o.guestPhone || o.guestEmail || "";
      if (!key) continue;
      const cur = grouped.get(key) || {
        userId: o.userId,
        name: o.customerName,
        phone: o.guestPhone,
        email: o.guestEmail,
        count: 0,
        spentPaise: 0,
      };
      cur.count += 1;
      cur.spentPaise += o.totalPaise;
      grouped.set(key, cur);
    }

    for (const g of grouped.values()) {
      if (segment === "REPEAT_BUYERS" && g.count < 2) continue;
      if (segment === "HIGH_VALUE_VIP" && g.spentPaise < 500000) continue; // ₹5,000+
      addContact({ userId: g.userId, name: g.name, phone: g.phone, email: g.email });
    }
  } else {
    // ALL_CUSTOMERS: registered active customers + guest order contacts + newsletter subscribers
    const [customers, subs] = await Promise.all([
      prisma.user.findMany({
        where: { role: UserRole.CUSTOMER, isActive: true },
        select: { id: true, name: true, phone: true, email: true },
      }),
      prisma.newsletterSubscriber.findMany({ where: { isActive: true } }),
    ]);
    for (const u of customers) {
      addContact({ userId: u.id, name: u.name || "Patron", phone: u.phone, email: u.email });
    }
    for (const s of subs) {
      addContact({ userId: null, name: "Subscriber", phone: null, email: s.email });
    }
  }

  const contacts = Array.from(contactMap.values());
  const seenPhones = new Set<string>();
  const phones: Array<{ userId: string | null; phone: string; name: string }> = [];
  const seenEmails = new Set<string>();
  const emails: Array<{ userId: string | null; email: string; name: string }> = [];
  const userIdsSet = new Set<string>();

  for (const c of contacts) {
    if (c.userId) userIdsSet.add(c.userId);
    if (c.phone && !seenPhones.has(c.phone)) {
      seenPhones.add(c.phone);
      phones.push({ userId: c.userId, phone: c.phone, name: c.name });
    }
    if (c.email && !seenEmails.has(c.email)) {
      seenEmails.add(c.email);
      emails.push({ userId: c.userId, email: c.email, name: c.name });
    }
  }

  const userIds = Array.from(userIdsSet);
  const pushDevices =
    segment === "CUSTOM_LIST"
      ? []
      : await prisma.pushDeviceToken.findMany({
          where: {
            isActive: true,
            ...(segment === "ALL_CUSTOMERS"
              ? {}
              : userIds.length > 0
              ? { userId: { in: userIds } }
              : { userId: "__none__" }),
          },
          select: { id: true, userId: true, token: true, platform: true },
        });

  return {
    segment,
    phones,
    emails,
    pushDevices,
    userIds,
    uniqueContactCount: contacts.length,
  };
}
