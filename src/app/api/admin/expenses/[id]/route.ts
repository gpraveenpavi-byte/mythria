import { NextRequest, NextResponse } from "next/server";
import { ExpenseCategory } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { logAdminAudit, requireAdmin } from "@/lib/auth";
import { getClientIp, jsonError, verifySameOrigin } from "@/lib/security";

const patchExpenseSchema = z.object({
  title: z.string().min(2).max(160).optional(),
  category: z
    .enum([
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
    ])
    .optional(),
  amountRupees: z.number().positive().optional(),
  gstPaidRupees: z.number().min(0).optional(),
  vendorName: z.string().max(120).nullable().optional(),
  invoiceNumber: z.string().max(80).nullable().optional(),
  paymentMethod: z.string().min(2).max(40).optional(),
  storeCity: z.string().max(80).nullable().optional(),
  expenseDate: z.string().optional(),
  notes: z.string().max(400).nullable().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireAdmin("analytics:read", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const { id } = await context.params;
  try {
    const body = await req.json();
    const parsed = patchExpenseSchema.safeParse(body);
    if (!parsed.success) return jsonError("Invalid expense update payload.", 400);
    const d = parsed.data;

    const expense = await prisma.businessExpense.update({
      where: { id },
      data: {
        ...(d.title !== undefined ? { title: d.title.trim() } : {}),
        ...(d.category !== undefined ? { category: d.category as ExpenseCategory } : {}),
        ...(d.amountRupees !== undefined ? { amountPaise: Math.round(d.amountRupees * 100) } : {}),
        ...(d.gstPaidRupees !== undefined ? { gstPaidPaise: Math.round(d.gstPaidRupees * 100) } : {}),
        ...(d.vendorName !== undefined ? { vendorName: d.vendorName?.trim() || null } : {}),
        ...(d.invoiceNumber !== undefined ? { invoiceNumber: d.invoiceNumber?.trim() || null } : {}),
        ...(d.paymentMethod !== undefined ? { paymentMethod: d.paymentMethod.trim().toUpperCase() } : {}),
        ...(d.storeCity !== undefined ? { storeCity: d.storeCity?.trim() || null } : {}),
        ...(d.expenseDate ? { expenseDate: new Date(d.expenseDate) } : {}),
        ...(d.notes !== undefined ? { notes: d.notes?.trim() || null } : {}),
      },
    });

    await logAdminAudit({
      actorId: auth.user.id,
      action: "UPDATE_EXPENSE",
      entityType: "BusinessExpense",
      entityId: id,
      ipAddress: getClientIp(req),
    });

    return NextResponse.json({ expense });
  } catch {
    return jsonError("Expense entry not found or could not be updated.", 404);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireAdmin("analytics:read", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const { id } = await context.params;
  try {
    await prisma.businessExpense.delete({ where: { id } });
    await logAdminAudit({
      actorId: auth.user.id,
      action: "DELETE_EXPENSE",
      entityType: "BusinessExpense",
      entityId: id,
      ipAddress: getClientIp(req),
    });
    return NextResponse.json({ deleted: true });
  } catch {
    return jsonError("Expense entry not found.", 404);
  }
}
