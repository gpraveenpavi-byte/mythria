import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { logAdminAudit, requireAdmin } from "@/lib/auth";
import { getClientIp, jsonError, slugify, verifySameOrigin } from "@/lib/security";

const patchCategorySchema = z.object({
  name: z.string().min(2).max(80).optional(),
  slug: z.string().min(2).max(80).optional(),
  description: z.string().max(400).nullable().optional(),
  imageUrl: z.string().nullable().optional(),
  bannerUrl: z.string().nullable().optional(),
  parentId: z.string().nullable().optional(),
  displayOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
  showInNav: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireAdmin("categories:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const { id } = await context.params;
  try {
    const body = await req.json();
    const parsed = patchCategorySchema.safeParse(body);
    if (!parsed.success) return jsonError("Invalid category update.", 400);

    if (parsed.data.parentId === id) {
      return jsonError("A category cannot be its own parent.", 400);
    }

    const { slug, parentId, ...rest } = parsed.data;

    const updated = await prisma.$transaction(async (tx) => {
      // If a Main Category with subcategories is moved under another parent,
      // promote/re-parent its existing subcategories to the new parent so the 2-level hierarchy stays clean.
      if (parentId !== undefined && parentId !== null) {
        await tx.category.updateMany({
          where: { parentId: id },
          data: { parentId },
        });
      }

      return tx.category.update({
        where: { id },
        data: {
          ...rest,
          ...(parentId !== undefined ? { parentId } : {}),
          ...(slug ? { slug: slugify(slug) } : {}),
        },
      });
    });

    await logAdminAudit({
      actorId: auth.user.id,
      action: "UPDATE_CATEGORY",
      entityType: "Category",
      entityId: id,
      ipAddress: getClientIp(req),
    });

    return NextResponse.json({ category: updated });
  } catch (err) {
    console.error("Update category error:", err);
    return jsonError("Failed to update category.", 400);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireAdmin("categories:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const { id } = await context.params;
  const [productCount, childCount] = await Promise.all([
    prisma.product.count({ where: { categoryId: id } }),
    prisma.category.count({ where: { parentId: id } }),
  ]);

  if (productCount > 0 || childCount > 0) {
    return jsonError(
      `Cannot delete category while it has ${productCount} product(s) and ${childCount} subcategory(ies). Reassign or deactivate it instead.`,
      400
    );
  }

  await prisma.category.delete({ where: { id } });
  await logAdminAudit({
    actorId: auth.user.id,
    action: "DELETE_CATEGORY",
    entityType: "Category",
    entityId: id,
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ deleted: true });
}
