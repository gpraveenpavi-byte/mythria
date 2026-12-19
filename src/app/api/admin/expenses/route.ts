import { NextRequest, NextResponse } from "next/server";
import { ExpenseCategory } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { logAdminAudit, requireAdmin } from "@/lib/auth";
import { getAdminAnalyticsData, resolveDateRange } from "@/lib/analyticsService";
import { getClientIp, jsonError, verifySameOrigin } from "@/lib/security";

const EXPENSE_CATS = [
  "FABRIC_INVENTORY",
  "MANUFACTURING_TAILORING",
  "PACKAGING_SUPPLIES",
  "SHIPPING_COURIER",
  "MARKETING_ADS",
  "PHOTOSHOOT_CREATIVE",
  "STORE_RENT_UTILITIES",
  "STAFF_PAYROLL",
  "SOFTWARE_GATEWAY_FEES",
  "OTHER",
] as const;

const createExpenseSchema = z.object({
  title: z.string().min(2).max(160),
  category: z.enum(EXPENSE_CATS).default("OTHER"),
  amountRupees: z.number().positive(),
  gstPaidRupees: z.number().min(0).default(0),
  vendorName: z.string().max(120).optional().nullable(),
  invoiceNumber: z.string().max(80).optional().nullable(),
  paymentMethod: z.string().min(2).max(40).default("UPI"),
  storeCity: z.string().max(80).optional().nullable(),
  expenseDate: z.string().optional(),
  notes: z.string().max(400).optional().nullable(),
});

export async function GET(req: NextRequest) {
  const auth = await requireAdmin("analytics:read", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const sp = req.nextUrl.searchParams;
  const preset = sp.get("preset") || "30d";
  const fromStr = sp.get("from");
  const toStr = sp.get("to");
  const month = sp.get("month");
  const year = sp.get("year");
  const category = sp.get("category") || "";
  const city = sp.get("city") || "";
  const q = (sp.get("q") || "").trim();

  const { from, to } = resolveDateRange(preset, fromStr, toStr, { month, year });

  const [analytics, expenses] = await Promise.all([
    getAdminAnalyticsData(preset, fromStr, toStr, { month, year }),
    prisma.businessExpense.findMany({
      where: {
        expenseDate: { gte: from, lte: to },
        ...(category ? { category: category as ExpenseCategory } : {}),
        ...(city ? { storeCity: { equals: city, mode: "insensitive" } } : {}),
        ...(q
          ? {
              OR: [
                { title: { contains: q, mode: "insensitive" } },
                { vendorName: { contains: q, mode: "insensitive" } },
                { invoiceNumber: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
    }),
  ]);

  const filteredTotalPaise = expenses.reduce((s, e) => s + e.amountPaise, 0);
  const filteredGstInputPaise = expenses.reduce((s, e) => s + e.gstPaidPaise, 0);

  return NextResponse.json({
    range: analytics.range,
    seller: analytics.seller,
    accounting: analytics.accounting,
    expensesSummary: analytics.expensesSummary,
    monthlySchedule: analytics.monthlySchedule,
    filteredTotalPaise,
    filteredGstInputPaise,
    expenses,
  });
}

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireAdmin("analytics:read", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  try {
    const body = await req.json();
    const parsed = createExpenseSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || "Invalid expense entry.", 400);
    }
    const d = parsed.data;
    const parsedDate = d.expenseDate ? new Date(d.expenseDate) : new Date();
    const validDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

    const expense = await prisma.businessExpense.create({
      data: {
        title: d.title.trim(),
        category: d.category as ExpenseCategory,
        amountPaise: Math.round(d.amountRupees * 100),
        gstPaidPaise: Math.round(d.gstPaidRupees * 100),
        vendorName: d.vendorName?.trim() || null,
        invoiceNumber: d.invoiceNumber?.trim() || null,
        paymentMethod: d.paymentMethod.trim().toUpperCase(),
        storeCity: d.storeCity?.trim() || null,
        expenseDate: validDate,
        notes: d.notes?.trim() || null,
        createdById: auth.user.id,
        createdByName: auth.user.name || auth.user.email || "Admin",
      },
    });

    await logAdminAudit({
      actorId: auth.user.id,
      action: "CREATE_EXPENSE",
      entityType: "BusinessExpense",
      entityId: expense.id,
      metadata: { title: expense.title, amountPaise: expense.amountPaise, category: expense.category },
      ipAddress: getClientIp(req),
    });

    return NextResponse.json({ expense }, { status: 201 });
  } catch (err) {
    console.error("Create expense error:", err);
    return jsonError("Could not save expense entry.", 500);
  }
}
