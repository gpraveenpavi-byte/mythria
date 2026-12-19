import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentUser, hasAdminPermission, logAdminAudit } from "@/lib/auth";
import { getClientIp, jsonError, verifySameOrigin } from "@/lib/security";

const createStoreSchema = z.object({
  city: z.string().min(2).max(80),
  name: z.string().min(2).max(120).optional(),
  state: z.string().min(2).max(80).optional(),
  address: z.string().max(300).optional(),
  phone: z.string().max(24).optional(),
});

async function requireStoreActor(
  req: NextRequest
): Promise<
  | { error: string; status: number }
  | { user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>> }
> {
  const user = await getCurrentUser(req);
  if (!user) return { error: "Authentication required", status: 401 };
  if (
    user.role !== UserRole.ADMIN ||
    (!hasAdminPermission(user, "products:write") &&
      !hasAdminPermission(user, "orders:write"))
  ) {
    return { error: "Insufficient permissions", status: 403 };
  }
  return { user };
}

export async function GET(req: NextRequest) {
  const auth = await requireStoreActor(req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  let stores = await prisma.storeLocation.findMany({
    where: { isActive: true },
    orderBy: [{ isDefault: "desc" }, { city: "asc" }, { name: "asc" }],
  });

  if (stores.length === 0) {
    const settings = await prisma.siteSetting.findUnique({ where: { id: "default" } });
    const defaultStore = await prisma.storeLocation.create({
      data: {
        city: "Chennai",
        name: "MYTHRIA Flagship Studio",
        state: settings?.sellerState || "Tamil Nadu",
        address: settings?.sellerAddress || null,
        phone: settings?.supportPhone || null,
        isDefault: true,
        isActive: true,
      },
    });
    stores = [defaultStore];
  }

  return NextResponse.json({ stores });
}

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireStoreActor(req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  try {
    const body = await req.json();
    const parsed = createStoreSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || "Invalid city or store fields.", 400);
    }

    const city = parsed.data.city.trim();
    const name = (parsed.data.name || `${city} Store`).trim();
    const state = (parsed.data.state || "Tamil Nadu").trim();

    const existing = await prisma.storeLocation.findFirst({
      where: {
        city: { equals: city, mode: "insensitive" },
        name: { equals: name, mode: "insensitive" },
      },
    });
    if (existing) {
      const updated = existing.isActive
        ? existing
        : await prisma.storeLocation.update({
            where: { id: existing.id },
            data: { isActive: true },
          });
      return NextResponse.json({ store: updated, alreadyExisted: true });
    }

    const store = await prisma.storeLocation.create({
      data: {
        city,
        name,
        state,
        address: parsed.data.address?.trim() || null,
        phone: parsed.data.phone?.trim() || null,
        isDefault: false,
        isActive: true,
      },
    });

    await logAdminAudit({
      actorId: auth.user.id,
      action: "CREATE_STORE_LOCATION",
      entityType: "StoreLocation",
      entityId: store.id,
      metadata: { city: store.city, name: store.name },
      ipAddress: getClientIp(req),
    });

    return NextResponse.json({ store }, { status: 201 });
  } catch (err) {
    console.error("Create store location error:", err);
    return jsonError("Could not add city/store location.", 400);
  }
}

const updateStoreSchema = z.object({
  id: z.string().min(1),
  city: z.string().min(2).max(80).optional(),
  name: z.string().min(2).max(120).optional(),
  state: z.string().min(2).max(80).optional(),
  address: z.string().max(300).optional().nullable(),
  phone: z.string().max(24).optional().nullable(),
  isDefault: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireStoreActor(req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  try {
    const body = await req.json();
    const parsed = updateStoreSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || "Invalid store update fields.", 400);
    }

    const d = parsed.data;
    const existing = await prisma.storeLocation.findUnique({ where: { id: d.id } });
    if (!existing) return jsonError("Store location not found.", 404);

    const updated = await prisma.$transaction(async (tx) => {
      if (d.isDefault) {
        await tx.storeLocation.updateMany({
          where: { id: { not: d.id } },
          data: { isDefault: false },
        });
      }
      return tx.storeLocation.update({
        where: { id: d.id },
        data: {
          ...(d.city !== undefined ? { city: d.city.trim() } : {}),
          ...(d.name !== undefined ? { name: d.name.trim() } : {}),
          ...(d.state !== undefined ? { state: d.state.trim() } : {}),
          ...(d.address !== undefined ? { address: d.address?.trim() || null } : {}),
          ...(d.phone !== undefined ? { phone: d.phone?.trim() || null } : {}),
          ...(d.isDefault !== undefined ? { isDefault: d.isDefault } : {}),
          ...(d.isActive !== undefined ? { isActive: d.isActive } : {}),
        },
      });
    });

    await logAdminAudit({
      actorId: auth.user.id,
      action: "UPDATE_STORE_LOCATION",
      entityType: "StoreLocation",
      entityId: updated.id,
      metadata: { city: updated.city, name: updated.name, state: updated.state },
      ipAddress: getClientIp(req),
    });

    return NextResponse.json({ store: updated });
  } catch (err) {
    console.error("Update store location error:", err);
    return jsonError("Could not update store details.", 400);
  }
}

export async function DELETE(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireStoreActor(req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const id = req.nextUrl.searchParams.get("id") || "";
  if (!id) return jsonError("Store ID required.", 400);

  const existing = await prisma.storeLocation.findUnique({ where: { id } });
  if (!existing) return jsonError("Store not found.", 404);
  if (existing.isDefault) {
    return jsonError("Cannot archive the default flagship store. Set another default first.", 400);
  }

  await prisma.storeLocation.update({
    where: { id },
    data: { isActive: false },
  });

  return NextResponse.json({ success: true });
}
