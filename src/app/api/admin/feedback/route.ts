import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { FeedbackStatus, UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentUser, hasAdminPermission, logAdminAudit } from "@/lib/auth";
import { sendTransactionalEmail } from "@/lib/integrations/email";
import { getClientIp, jsonError, verifySameOrigin } from "@/lib/security";

const replySchema = z.object({
  id: z.string().min(1),
  status: z.enum(["NEW", "IN_REVIEW", "REPLIED", "RESOLVED"]).optional(),
  adminReply: z.string().max(4000).optional(),
});

async function requireFeedbackActor(req: NextRequest): Promise<
  | { error: string; status: number }
  | { user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>> }
> {
  const user = await getCurrentUser(req);
  if (!user) return { error: "Authentication required", status: 401 };
  if (
    user.role !== UserRole.ADMIN ||
    (!hasAdminPermission(user, "orders:write") &&
      !hasAdminPermission(user, "campaigns:write"))
  ) {
    return { error: "Insufficient permissions", status: 403 };
  }
  return { user };
}

export async function GET(req: NextRequest) {
  const auth = await requireFeedbackActor(req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const sp = req.nextUrl.searchParams;
  const status = (sp.get("status") || "").toUpperCase();
  const q = (sp.get("q") || "").trim();

  const [feedbacks, allStats] = await Promise.all([
    prisma.customerFeedback.findMany({
      where: {
        ...(status && Object.values(FeedbackStatus).includes(status as FeedbackStatus)
          ? { status: status as FeedbackStatus }
          : {}),
        ...(q
          ? {
              OR: [
                { customerName: { contains: q, mode: "insensitive" } },
                { email: { contains: q, mode: "insensitive" } },
                { subject: { contains: q, mode: "insensitive" } },
                { message: { contains: q, mode: "insensitive" } },
                { orderNumber: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 150,
    }),
    prisma.customerFeedback.findMany({
      select: { status: true, rating: true },
    }),
  ]);

  const total = allStats.length;
  const newCount = allStats.filter((f) => f.status === "NEW").length;
  const repliedCount = allStats.filter(
    (f) => f.status === "REPLIED" || f.status === "RESOLVED"
  ).length;
  const avgRating =
    total > 0
      ? Number((allStats.reduce((s, f) => s + f.rating, 0) / total).toFixed(1))
      : 5;

  return NextResponse.json({
    summary: { total, newCount, repliedCount, avgRating },
    feedbacks,
  });
}

export async function PATCH(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireFeedbackActor(req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  try {
    const body = await req.json();
    const parsed = replySchema.safeParse(body);
    if (!parsed.success) return jsonError("Invalid feedback reply fields.", 400);

    const d = parsed.data;
    const existing = await prisma.customerFeedback.findUnique({ where: { id: d.id } });
    if (!existing) return jsonError("Feedback entry not found.", 404);

    const trimmedReply = d.adminReply?.trim();
    const nextStatus: FeedbackStatus =
      (d.status as FeedbackStatus | undefined) ||
      (trimmedReply ? FeedbackStatus.REPLIED : existing.status);

    const updated = await prisma.customerFeedback.update({
      where: { id: d.id },
      data: {
        status: nextStatus,
        ...(trimmedReply !== undefined
          ? {
              adminReply: trimmedReply || null,
              repliedById: auth.user.id,
              repliedByName: auth.user.name || auth.user.email || "MYTHRIA Concierge",
              repliedAt: new Date(),
            }
          : {}),
      },
    });

    if (trimmedReply) {
      if (existing.userId) {
        await prisma.customerNotification.create({
          data: {
            userId: existing.userId,
            title: `Atelier Reply: ${existing.subject}`,
            body: trimmedReply.slice(0, 240),
            ctaUrl: "/feedback",
          },
        });
      }

      if (existing.email) {
        await sendTransactionalEmail({
          to: existing.email,
          subject: `Re: ${existing.subject} — MYTHRIA Client Concierge`,
          html: `
            <div style="font-family: Georgia, serif; background: #FAF8F5; padding: 28px; color: #141413;">
              <div style="max-width: 560px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E5DDD0; padding: 28px;">
                <p style="letter-spacing: 5px; font-size: 12px; color: #B8863B; margin: 0 0 12px;">MYTHRIA CLIENT CONCIERGE</p>
                <h2 style="font-weight: 400; margin: 0 0 14px;">Hello ${existing.customerName},</h2>
                <p style="font-family: sans-serif; font-size: 14px; line-height: 1.6; color: #4A4640;">
                  Thank you for sharing your feedback regarding <strong>${existing.subject}</strong>. Here is our response:
                </p>
                <div style="margin: 18px 0; background: #FAF8F5; border-left: 3px solid #B8863B; padding: 14px 16px; font-family: sans-serif; font-size: 14px; line-height: 1.6;">
                  ${trimmedReply.replace(/\n/g, "<br/>")}
                </div>
                <p style="font-family: sans-serif; font-size: 12px; color: #6F6A63; margin-top: 20px;">
                  Warm regards,<br/>${updated.repliedByName || "MYTHRIA Concierge"}
                </p>
              </div>
            </div>
          `,
        }).catch(() => null);
      }
    }

    await logAdminAudit({
      actorId: auth.user.id,
      action: "REPLY_CUSTOMER_FEEDBACK",
      entityType: "CustomerFeedback",
      entityId: updated.id,
      metadata: { status: updated.status, hasReply: Boolean(trimmedReply) },
      ipAddress: getClientIp(req),
    });

    return NextResponse.json({ feedback: updated });
  } catch (err) {
    console.error("Update feedback error:", err);
    return jsonError("Could not update feedback.", 400);
  }
}
