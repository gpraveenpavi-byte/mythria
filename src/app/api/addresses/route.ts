import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { jsonError, normalizeIndianPhone, verifySameOrigin } from "@/lib/security";

const addressSchema = z.object({
  label: z.string().min(1).max(30).default("Home"),
  fullName: z.string().min(2).max(80),
  phone: z.string().min(10).max(20),
  line1: z.string().min(4).max(160),
  line2: z.string().max(160).optional().default(""),
  city: z.string().min(2).max(60),
  state: z.string().min(2).max(60),
  pincode: z.string().regex(/^[1-9][0-9]{5}$/),
  isDefaultShipping: z.boolean().optional().default(false),
  isDefaultBilling: z.boolean().optional().default(false),
});

export async function GET(req: NextRequest) {
  const user = await getCurrentUser(req);
  if (!user) return jsonError("Unauthorized", 401);

  const addresses = await prisma.address.findMany({
    where: { userId: user.id },
    orderBy: [{ isDefaultShipping: "desc" }, { createdAt: "desc" }],
  });
  return NextResponse.json({ addresses });
}

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const user = await getCurrentUser(req);
  if (!user) return jsonError("Unauthorized", 401);

  try {
    const body = await req.json();
    const parsed = addressSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError("Please enter valid address fields and a 6-digit PIN code.", 400);
    }

    const phone = normalizeIndianPhone(parsed.data.phone);
    if (!phone) return jsonError("Invalid phone number.", 400);

    if (parsed.data.isDefaultShipping) {
      await prisma.address.updateMany({
        where: { userId: user.id },
        data: { isDefaultShipping: false },
      });
    }

    const address = await prisma.address.create({
      data: {
        userId: user.id,
        label: parsed.data.label,
        fullName: parsed.data.fullName,
        phone,
        line1: parsed.data.line1,
        line2: parsed.data.line2 || null,
        city: parsed.data.city,
        state: parsed.data.state,
        pincode: parsed.data.pincode,
        isDefaultShipping: parsed.data.isDefaultShipping,
        isDefaultBilling: parsed.data.isDefaultBilling,
      },
    });

    return NextResponse.json({ address }, { status: 201 });
  } catch (err) {
    console.error("Create address error:", err);
    return jsonError("Failed to save address.", 500);
  }
}

export async function DELETE(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const user = await getCurrentUser(req);
  if (!user) return jsonError("Unauthorized", 401);

  const id = req.nextUrl.searchParams.get("id");
  if (!id) return jsonError("Address ID required", 400);

  await prisma.address.deleteMany({
    where: { id, userId: user.id },
  });

  return NextResponse.json({ success: true });
}
