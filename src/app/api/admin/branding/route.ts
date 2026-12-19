import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  BroadcastChannel,
  BroadcastSegment,
  BroadcastStatus,
} from "@prisma/client";
import { prisma } from "@/lib/db";
import { logAdminAudit, requireAdmin } from "@/lib/auth";
import { getServerEnv } from "@/lib/env";
import { appendUtmParams, resolveBroadcastAudience } from "@/lib/branding";
import { buildCampaignEmailHtml, sendTransactionalEmail } from "@/lib/integrations/email";
import { sendPushNotificationToDevice } from "@/lib/integrations/push";
import { sendPromotionalSms } from "@/lib/integrations/sms";
import { sendWhatsAppBroadcast } from "@/lib/integrations/whatsapp";
import { getClientIp, jsonError, normalizeIndianPhone, verifySameOrigin } from "@/lib/security";

const broadcastSchema = z.object({
  title: z.string().min(2).max(140),
  channels: z.array(z.enum(["SMS", "EMAIL", "WHATSAPP", "PUSH"])).min(1),
  segment: z.enum([
    "ALL_CUSTOMERS",
    "REPEAT_BUYERS",
    "HIGH_VALUE_VIP",
    "ABANDONED_CART",
    "RECENT_30D_BUYERS",
    "NEWSLETTER_ONLY",
    "CUSTOM_LIST",
  ]),
  customList: z.string().max(4000).optional(),
  couponCode: z.string().max(40).optional(),
  smsText: z.string().max(480).optional(),
  dltTemplateId: z.string().max(64).optional(),
  whatsappTemplate: z.string().max(80).optional(),
  whatsappMessage: z.string().max(1024).optional(),
  emailSubject: z.string().max(180).optional(),
  emailBody: z.string().max(5000).optional(),
  pushTitle: z.string().max(100).optional(),
  pushBody: z.string().max(240).optional(),
  creativeImageUrl: z.string().max(500).optional(),
  ctaLabel: z.string().max(40).optional(),
  ctaUrl: z.string().max(400).optional(),
  utmCampaign: z.string().max(80).optional(),
  testMode: z.boolean().optional(),
  testPhone: z.string().max(20).optional(),
  testEmail: z.string().email().optional().or(z.literal("")),
});

async function runInChunks<T, R>(
  items: T[],
  chunkSize: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    const chunk = items.slice(i, i + chunkSize);
    const chunkOut = await Promise.all(chunk.map(worker));
    results.push(...chunkOut);
  }
  return results;
}

export async function GET(req: NextRequest) {
  const auth = await requireAdmin("campaigns:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const sp = req.nextUrl.searchParams;
  const rawSegment = (sp.get("segment") || "ALL_CUSTOMERS").toUpperCase();
  const segment = Object.values(BroadcastSegment).includes(rawSegment as BroadcastSegment)
    ? (rawSegment as BroadcastSegment)
    : BroadcastSegment.ALL_CUSTOMERS;
  const customList = sp.get("customList") || "";

  const env = getServerEnv();
  const now = new Date();

  const [
    audience,
    coupons,
    campaigns,
    broadcasts,
    settings,
    newsletterSubs,
    customerUsers,
    activeCartUsers,
    pushDeviceCount,
  ] = await Promise.all([
    resolveBroadcastAudience(segment, customList),
    prisma.coupon.findMany({
      where: { isActive: true, endsAt: { gte: now } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        code: true,
        title: true,
        discountType: true,
        discountValue: true,
        minOrderPaise: true,
        endsAt: true,
      },
    }),
    prisma.campaign.findMany({
      where: { isActive: true },
      orderBy: { startsAt: "desc" },
      select: {
        id: true,
        name: true,
        festivalType: true,
        badgeText: true,
        endsAt: true,
      },
    }),
    prisma.marketingBroadcast.findMany({
      orderBy: { sentAt: "desc" },
      take: 40,
    }),
    prisma.siteSetting.findUnique({
      where: { id: "default" },
      select: { storeName: true, logoUrl: true },
    }),
    prisma.newsletterSubscriber.findMany({
      orderBy: { createdAt: "desc" },
      take: 300,
    }),
    prisma.user.findMany({
      where: { role: "CUSTOMER", isActive: true },
      orderBy: { createdAt: "desc" },
      take: 300,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        createdAt: true,
        addresses: {
          orderBy: { isDefaultShipping: "desc" },
          take: 1,
          select: { city: true },
        },
        orders: {
          where: { orderStatus: { not: "CANCELLED" } },
          select: { totalPaise: true, shippingAddress: true },
        },
      },
    }),
    prisma.cart.count({
      where: { items: { some: {} }, userId: { not: null } },
    }),
    prisma.pushDeviceToken.count({ where: { isActive: true } }),
  ]);

  // Build unified Subscribers & Customers list
  const subscriberMap = new Map<
    string,
    {
      id: string;
      name: string;
      email: string | null;
      phone: string | null;
      city: string;
      source: "Newsletter" | "Customer" | "Newsletter + Customer";
      isSubscribed: boolean;
      orderCount: number;
      totalSpentPaise: number;
      joinedAt: string;
    }
  >();

  for (const u of customerUsers) {
    const emailKey = u.email?.trim().toLowerCase() || "";
    const key = emailKey || u.phone || u.id;
    const orderCity =
      u.addresses[0]?.city ||
      (u.orders[0]?.shippingAddress as { city?: string } | undefined)?.city ||
      "India";
    const spent = u.orders.reduce((s, o) => s + o.totalPaise, 0);
    subscriberMap.set(key, {
      id: u.id,
      name: u.name || "MYTHRIA Patron",
      email: u.email,
      phone: u.phone,
      city: orderCity,
      source: "Customer",
      isSubscribed: true,
      orderCount: u.orders.length,
      totalSpentPaise: spent,
      joinedAt: u.createdAt.toISOString(),
    });
  }

  for (const sub of newsletterSubs) {
    const key = sub.email.trim().toLowerCase();
    const existing = subscriberMap.get(key);
    if (existing) {
      existing.source = "Newsletter + Customer";
      existing.isSubscribed = sub.isActive;
    } else {
      subscriberMap.set(key, {
        id: sub.id,
        name: "Newsletter Subscriber",
        email: sub.email,
        phone: null,
        city: "Online Subscriber",
        source: "Newsletter",
        isSubscribed: sub.isActive,
        orderCount: 0,
        totalSpentPaise: 0,
        joinedAt: sub.createdAt.toISOString(),
      });
    }
  }

  const subscribers = Array.from(subscriberMap.values()).sort(
    (a, b) => new Date(b.joinedAt).getTime() - new Date(a.joinedAt).getTime()
  );

  // Real Analytics for Charts
  let totalTargeted = 0;
  let totalDelivered = 0;
  for (const b of broadcasts) {
    totalTargeted += b.targetCount;
    totalDelivered += b.sentCount;
  }
  const deliveryRatePct =
    totalTargeted > 0 ? Math.round((totalDelivered / totalTargeted) * 1000) / 10 : 100;

  const repeatBuyers = subscribers.filter((s) => s.orderCount >= 2).length;
  const singleOrderBuyers = subscribers.filter((s) => s.orderCount === 1).length;
  const newsletterLeads = subscribers.filter((s) => s.orderCount === 0).length;

  const cityMap = new Map<string, number>();
  for (const s of subscribers) {
    const c = s.city || "Other";
    cityMap.set(c, (cityMap.get(c) || 0) + 1);
  }
  const topCitiesRaw = Array.from(cityMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  const cityPalette = ["#1d4ed8", "#0d9488", "#d97706", "#7c3aed", "#64748b"];
  const locationBreakdown = topCitiesRaw.map(([city, count], idx) => ({
    label: city,
    count,
    color: cityPalette[idx % cityPalette.length],
  }));

  const segmentBreakdown = [
    { label: "Newsletter Leads", count: newsletterLeads, color: "#2563eb" },
    { label: "Single-Order Customers", count: singleOrderBuyers, color: "#15803d" },
    { label: "Repeat & VIP Patrons", count: repeatBuyers, color: "#b45309" },
    { label: "Abandoned Carts", count: activeCartUsers, color: "#9ca3af" },
  ].filter((x) => x.count > 0);

  const performanceSeries = broadcasts
    .slice(0, 8)
    .reverse()
    .map((b) => ({
      label: new Date(b.sentAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }),
      title: b.title,
      targeted: b.targetCount,
      delivered: b.sentCount,
    }));

  return NextResponse.json({
    providerStatus: {
      sms: env.SMS_PROVIDER === "msg91" && env.MSG91_AUTH_KEY ? "msg91" : "sandbox",
      whatsapp:
        env.WHATSAPP_PROVIDER === "meta_cloud" &&
        env.WHATSAPP_PHONE_NUMBER_ID &&
        env.WHATSAPP_ACCESS_TOKEN
          ? "meta_cloud"
          : "sandbox",
      email: env.EMAIL_PROVIDER === "resend" && env.RESEND_API_KEY ? "resend" : "sandbox",
      push:
        env.PUSH_PROVIDER === "fcm" && env.FCM_SERVER_KEY
          ? "fcm"
          : env.PUSH_PROVIDER === "expo"
          ? "expo"
          : "in_app_and_sandbox",
    },
    audiencePreview: {
      segment,
      uniqueContactCount: audience.uniqueContactCount,
      phoneCount: audience.phones.length,
      emailCount: audience.emails.length,
      pushDeviceCount: audience.pushDevices.length,
    },
    coupons,
    campaigns,
    broadcasts,
    subscribers,
    analytics: {
      kpis: {
        totalContacts: subscribers.length,
        activeNewsletterCount: newsletterSubs.filter((s) => s.isActive).length,
        registeredCustomerCount: customerUsers.length,
        totalBroadcasts: broadcasts.length,
        totalDelivered,
        deliveryRatePct,
        repeatBuyers,
        abandonedCartUsers: activeCartUsers,
        pushDeviceCount,
      },
      performanceSeries,
      segmentBreakdown,
      locationBreakdown,
    },
    brand: settings || { storeName: "MYTHRIA", logoUrl: null },
  });
}

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireAdmin("campaigns:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  try {
    const body = await req.json();
    const parsed = broadcastSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || "Invalid campaign payload.", 400);
    }

    const d = parsed.data;
    const settings = await prisma.siteSetting.findUnique({
      where: { id: "default" },
      select: { storeName: true },
    });
    const storeName = settings?.storeName || "MYTHRIA";
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const baseCta = d.ctaUrl?.trim() || "/shop";

    // Channel-specific validation
    if (d.channels.includes("SMS") && !d.smsText?.trim()) {
      return jsonError("SMS message text is required when Bulk SMS is selected.", 400);
    }
    if (d.channels.includes("WHATSAPP") && !d.whatsappMessage?.trim()) {
      return jsonError("WhatsApp message is required when Bulk WhatsApp is selected.", 400);
    }
    if (d.channels.includes("EMAIL") && (!d.emailSubject?.trim() || !d.emailBody?.trim())) {
      return jsonError("Email subject and body are required when Bulk Email is selected.", 400);
    }
    if (d.channels.includes("PUSH") && (!d.pushTitle?.trim() || !d.pushBody?.trim())) {
      return jsonError("Push title and message are required when App Push is selected.", 400);
    }

    if (d.testMode) {
      const testPhone = d.testPhone ? normalizeIndianPhone(d.testPhone) : null;
      const testEmail = d.testEmail?.trim() || "";
      const testSummary: Record<string, { sent: number; failed: number }> = {};

      if (d.channels.includes("SMS")) {
        if (!testPhone) return jsonError("Enter a valid 10-digit test phone for SMS test.", 400);
        const r = await sendPromotionalSms({
          toPhone: testPhone,
          message: d.smsText!,
          dltTemplateId: d.dltTemplateId,
        });
        testSummary.SMS = { sent: r.delivered ? 1 : 0, failed: r.delivered ? 0 : 1 };
      }
      if (d.channels.includes("WHATSAPP")) {
        if (!testPhone) return jsonError("Enter a valid 10-digit test phone for WhatsApp test.", 400);
        const cta = appendUtmParams(baseCta, "whatsapp", d.utmCampaign || d.title);
        const r = await sendWhatsAppBroadcast({
          toPhone: testPhone,
          templateName: d.whatsappTemplate,
          message: d.whatsappMessage!,
          couponCode: d.couponCode,
          ctaUrl: cta.startsWith("http") ? cta : `${appUrl}${cta}`,
        });
        testSummary.WHATSAPP = { sent: r.delivered ? 1 : 0, failed: r.delivered ? 0 : 1 };
      }
      if (d.channels.includes("EMAIL")) {
        if (!testEmail) return jsonError("Enter a valid test email for Email test.", 400);
        const cta = appendUtmParams(baseCta, "email", d.utmCampaign || d.title);
        const r = await sendTransactionalEmail({
          to: testEmail,
          subject: `[TEST] ${d.emailSubject!}`,
          html: buildCampaignEmailHtml({
            subject: d.emailSubject!,
            headline: d.title,
            bodyText: d.emailBody!,
            creativeImageUrl: d.creativeImageUrl,
            couponCode: d.couponCode,
            ctaLabel: d.ctaLabel || "Shop Collection",
            ctaUrl: cta.startsWith("http") ? cta : `${appUrl}${cta}`,
            storeName,
          }),
        });
        testSummary.EMAIL = { sent: r.sent ? 1 : 0, failed: r.sent ? 0 : 1 };
      }
      if (d.channels.includes("PUSH")) {
        testSummary.PUSH = { sent: 1, failed: 0 };
      }

      return NextResponse.json({
        success: true,
        testMode: true,
        channelBreakdown: testSummary,
      });
    }

    const audience = await resolveBroadcastAudience(
      d.segment as BroadcastSegment,
      d.customList
    );

    const channelBreakdown: Record<
      string,
      { target: number; sent: number; failed: number; provider?: string }
    > = {};
    let totalTargets = 0;
    let totalSent = 0;
    let totalFailed = 0;

    if (d.channels.includes("SMS")) {
      const res = await runInChunks(audience.phones, 15, (p) =>
        sendPromotionalSms({
          toPhone: p.phone,
          message: d.smsText!,
          dltTemplateId: d.dltTemplateId,
        })
      );
      const sent = res.filter((r) => r.delivered).length;
      const failed = res.length - sent;
      channelBreakdown.SMS = {
        target: res.length,
        sent,
        failed,
        provider: res[0]?.provider || "console",
      };
      totalTargets += res.length;
      totalSent += sent;
      totalFailed += failed;
    }

    if (d.channels.includes("WHATSAPP")) {
      const cta = appendUtmParams(baseCta, "whatsapp", d.utmCampaign || d.title);
      const fullCta = cta.startsWith("http") ? cta : `${appUrl}${cta}`;
      const res = await runInChunks(audience.phones, 10, (p) =>
        sendWhatsAppBroadcast({
          toPhone: p.phone,
          templateName: d.whatsappTemplate,
          message: d.whatsappMessage!,
          couponCode: d.couponCode,
          ctaUrl: fullCta,
        })
      );
      const sent = res.filter((r) => r.delivered).length;
      const failed = res.length - sent;
      channelBreakdown.WHATSAPP = {
        target: res.length,
        sent,
        failed,
        provider: res[0]?.provider || "console",
      };
      totalTargets += res.length;
      totalSent += sent;
      totalFailed += failed;
    }

    if (d.channels.includes("EMAIL")) {
      const cta = appendUtmParams(baseCta, "email", d.utmCampaign || d.title);
      const fullCta = cta.startsWith("http") ? cta : `${appUrl}${cta}`;
      const html = buildCampaignEmailHtml({
        subject: d.emailSubject!,
        headline: d.title,
        bodyText: d.emailBody!,
        creativeImageUrl: d.creativeImageUrl,
        couponCode: d.couponCode,
        ctaLabel: d.ctaLabel || "Shop Collection",
        ctaUrl: fullCta,
        storeName,
      });

      const res = await runInChunks(audience.emails, 10, (e) =>
        sendTransactionalEmail({
          to: e.email,
          subject: d.emailSubject!,
          html,
        })
      );
      const sent = res.filter((r) => r.sent).length;
      const failed = res.length - sent;
      channelBreakdown.EMAIL = {
        target: res.length,
        sent,
        failed,
        provider: res[0]?.provider || "console",
      };
      totalTargets += res.length;
      totalSent += sent;
      totalFailed += failed;
    }

    const broadcastRecord = await prisma.marketingBroadcast.create({
      data: {
        title: d.title.trim(),
        channels: d.channels as BroadcastChannel[],
        segment: d.segment as BroadcastSegment,
        couponCode: d.couponCode?.trim() || null,
        smsText: d.smsText?.trim() || null,
        dltTemplateId: d.dltTemplateId?.trim() || null,
        whatsappTemplate: d.whatsappTemplate?.trim() || null,
        whatsappMessage: d.whatsappMessage?.trim() || null,
        emailSubject: d.emailSubject?.trim() || null,
        emailBody: d.emailBody?.trim() || null,
        pushTitle: d.pushTitle?.trim() || null,
        pushBody: d.pushBody?.trim() || null,
        creativeImageUrl: d.creativeImageUrl?.trim() || null,
        ctaLabel: d.ctaLabel?.trim() || "Shop Now",
        ctaUrl: baseCta,
        utmCampaign: d.utmCampaign?.trim() || null,
        targetCount: 0,
        sentCount: 0,
        failedCount: 0,
        status: BroadcastStatus.SENT,
        actorId: auth.user.id,
        actorName: auth.user.name || auth.user.email || "Admin",
      },
    });

    if (d.channels.includes("PUSH")) {
      const pushCta = appendUtmParams(baseCta, "app_push", d.utmCampaign || d.title);
      const deviceRes = await runInChunks(audience.pushDevices, 20, (dev) =>
        sendPushNotificationToDevice({
          token: dev.token,
          platform: dev.platform,
          title: d.pushTitle!,
          body: d.pushBody!,
          imageUrl: d.creativeImageUrl,
          ctaUrl: pushCta,
        })
      );

      // Write live In-App / Storefront Notification inbox records alongside device pushes
      let inAppCreated = 0;
      if (d.segment === "ALL_CUSTOMERS") {
        await prisma.customerNotification.create({
          data: {
            userId: null,
            broadcastId: broadcastRecord.id,
            title: d.pushTitle!.trim(),
            body: d.pushBody!.trim(),
            imageUrl: d.creativeImageUrl?.trim() || null,
            couponCode: d.couponCode?.trim() || null,
            ctaUrl: pushCta,
          },
        });
        inAppCreated = Math.max(1, audience.uniqueContactCount);
      } else if (audience.userIds.length > 0) {
        await prisma.customerNotification.createMany({
          data: audience.userIds.map((uid) => ({
            userId: uid,
            broadcastId: broadcastRecord.id,
            title: d.pushTitle!.trim(),
            body: d.pushBody!.trim(),
            imageUrl: d.creativeImageUrl?.trim() || null,
            couponCode: d.couponCode?.trim() || null,
            ctaUrl: pushCta,
          })),
        });
        inAppCreated = audience.userIds.length;
      }

      const deviceSent = deviceRes.filter((r) => r.delivered).length;
      const deviceFailed = deviceRes.length - deviceSent;
      const sent = Math.max(deviceSent, inAppCreated);
      channelBreakdown.PUSH = {
        target: Math.max(deviceRes.length, inAppCreated),
        sent,
        failed: deviceFailed,
        provider: deviceRes[0]?.provider || "in_app",
      };
      totalTargets += Math.max(deviceRes.length, inAppCreated);
      totalSent += sent;
      totalFailed += deviceFailed;
    }

    const finalStatus =
      totalSent === 0 && totalFailed > 0
        ? BroadcastStatus.FAILED
        : totalFailed > 0
        ? BroadcastStatus.PARTIAL
        : BroadcastStatus.SENT;

    const updatedBroadcast = await prisma.marketingBroadcast.update({
      where: { id: broadcastRecord.id },
      data: {
        targetCount: totalTargets,
        sentCount: totalSent,
        failedCount: totalFailed,
        channelBreakdown,
        status: finalStatus,
      },
    });

    await logAdminAudit({
      actorId: auth.user.id,
      action: "SEND_MARKETING_BROADCAST",
      entityType: "MarketingBroadcast",
      entityId: updatedBroadcast.id,
      metadata: {
        title: d.title,
        channels: d.channels,
        segment: d.segment,
        sentCount: totalSent,
        failedCount: totalFailed,
      },
      ipAddress: getClientIp(req),
    });

    return NextResponse.json({
      success: true,
      broadcast: updatedBroadcast,
    });
  } catch (err) {
    console.error("Marketing broadcast error:", err);
    return jsonError(err instanceof Error ? err.message : "Could not dispatch campaign.", 400);
  }
}
