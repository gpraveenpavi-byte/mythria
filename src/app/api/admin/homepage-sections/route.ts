import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { HomepageSectionType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { jsonError, slugify, verifySameOrigin } from "@/lib/security";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin("banners:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const sections = await prisma.homepageSection.findMany({
    orderBy: { sortOrder: "asc" },
  });
  return NextResponse.json({ sections });
}

const sectionSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(2).max(120),
  subtitle: z.string().max(260).nullable().optional(),
  type: z.nativeEnum(HomepageSectionType),
  config: z.record(z.unknown()).optional().default({}),
  sortOrder: z.number().int().default(0),
  isEnabled: z.boolean().default(true),
});

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireAdmin("banners:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const body = await req.json();
  const parsed = sectionSchema.safeParse(body);
  if (!parsed.success) return jsonError("Invalid homepage section payload.", 400);

  const key = `${slugify(parsed.data.title)}-${Date.now().toString().slice(-4)}`;
  const section = await prisma.homepageSection.create({
    data: {
      key,
      title: parsed.data.title,
      subtitle: parsed.data.subtitle || null,
      type: parsed.data.type,
      config: parsed.data.config as object,
      sortOrder: parsed.data.sortOrder,
      isEnabled: parsed.data.isEnabled,
    },
  });

  return NextResponse.json({ section }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireAdmin("banners:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const body = await req.json();

  // Support bulk reorder or single section edit
  if (Array.isArray(body.sections)) {
    const updates = body.sections as Array<{
      id: string;
      sortOrder: number;
      isEnabled?: boolean;
      title?: string;
      subtitle?: string | null;
    }>;
    await prisma.$transaction(
      updates.map((s) =>
        prisma.homepageSection.update({
          where: { id: s.id },
          data: {
            sortOrder: s.sortOrder,
            ...(s.isEnabled !== undefined ? { isEnabled: s.isEnabled } : {}),
            ...(s.title !== undefined ? { title: s.title } : {}),
            ...(s.subtitle !== undefined ? { subtitle: s.subtitle } : {}),
          },
        })
      )
    );
    const sections = await prisma.homepageSection.findMany({ orderBy: { sortOrder: "asc" } });
    return NextResponse.json({ sections });
  }

  const parsed = sectionSchema.partial().extend({ id: z.string().min(1) }).safeParse(body);
  if (!parsed.success) return jsonError("Invalid section update.", 400);

  const { id, config, ...rest } = parsed.data;
  const section = await prisma.homepageSection.update({
    where: { id },
    data: {
      ...rest,
      ...(config ? { config: config as object } : {}),
    },
  });

  return NextResponse.json({ section });
}

export async function DELETE(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireAdmin("banners:write", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const id = req.nextUrl.searchParams.get("id");
  if (!id) return jsonError("Section ID required", 400);
  await prisma.homepageSection.delete({ where: { id } });
  return NextResponse.json({ deleted: true });
}
