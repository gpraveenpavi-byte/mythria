import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { logAdminAudit, requireAdmin } from "@/lib/auth";
import { getClientIp, jsonError, slugify, verifySameOrigin } from "@/lib/security";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin("categories:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const categories = await prisma.category.findMany({
    include: {
      parent: { select: { id: true, name: true } },
      _count: { select: { products: true, children: true } },
    },
    orderBy: [{ parentId: "asc" }, { displayOrder: "asc" }, { name: "asc" }],
  });

  return NextResponse.json({ categories });
}

const createCategorySchema = z.object({
  name: z.string().min(2).max(80),
  slug: z.string().optional(),
  description: z.string().max(400).optional(),
  imageUrl: z.string().optional().nullable(),
  bannerUrl: z.string().optional().nullable(),
  parentId: z.string().optional().nullable(),
  displayOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
  showInNav: z.boolean().default(true),
});

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireAdmin("categories:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  try {
    const body = await req.json();
    const parsed = createCategorySchema.safeParse(body);
    if (!parsed.success) return jsonError("Invalid category fields.", 400);

    const d = parsed.data;
    const baseSlug = slugify(d.slug || d.name);
    const exists = await prisma.category.findUnique({ where: { slug: baseSlug } });
    const finalSlug = exists ? `${baseSlug}-${Date.now().toString().slice(-3)}` : baseSlug;

    const category = await prisma.category.create({
      data: {
        name: d.name.trim(),
        slug: finalSlug,
        description: d.description || null,
        imageUrl: d.imageUrl || null,
        bannerUrl: d.bannerUrl || null,
        parentId: d.parentId || null,
        displayOrder: d.displayOrder,
        isActive: d.isActive,
        showInNav: d.showInNav,
      },
    });

    await logAdminAudit({
      actorId: auth.user.id,
      action: "CREATE_CATEGORY",
      entityType: "Category",
      entityId: category.id,
      metadata: { name: category.name },
      ipAddress: getClientIp(req),
    });

    return NextResponse.json({ category }, { status: 201 });
  } catch (err) {
    console.error("Create category error:", err);
    return jsonError("Failed to create category.", 400);
  }
}
