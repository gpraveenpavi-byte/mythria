import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { logAdminAudit, requireAdmin } from "@/lib/auth";
import { ALL_ADMIN_PERMISSIONS, AdminPermission, RBAC_MATRIX } from "@/lib/rbac";
import { getClientIp, jsonError, verifySameOrigin } from "@/lib/security";
import { AdminPermissionRole } from "@prisma/client";

const VALID_PERM_SET = new Set<string>(ALL_ADMIN_PERMISSIONS);

const roleSchema = z.object({
  name: z.string().min(2).max(60),
  description: z.string().max(240).optional().default(""),
  baseRoles: z.array(z.nativeEnum(AdminPermissionRole)).optional().default([]),
  permissions: z.array(z.string()).optional().default([]),
});

function combineRolePermissions(
  baseRoles: AdminPermissionRole[],
  explicitPermissions: string[]
): AdminPermission[] {
  const combined = new Set<AdminPermission>();
  for (const br of baseRoles) {
    for (const p of RBAC_MATRIX[br] || []) {
      combined.add(p);
    }
  }
  for (const p of explicitPermissions) {
    if (VALID_PERM_SET.has(p)) {
      combined.add(p as AdminPermission);
    }
  }
  return Array.from(combined);
}

export async function GET(req: NextRequest) {
  const auth = await requireAdmin("users:manage", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const customRoles = await prisma.adminCustomRole.findMany({
    include: {
      _count: { select: { users: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ customRoles });
}

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireAdmin("users:manage", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  try {
    const body = await req.json();
    const parsed = roleSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || "Invalid custom role payload.", 400);
    }

    const finalPerms = combineRolePermissions(parsed.data.baseRoles, parsed.data.permissions);
    if (finalPerms.length === 0) {
      return jsonError("Select at least one base role or permission.", 400);
    }

    const role = await prisma.adminCustomRole.create({
      data: {
        name: parsed.data.name.trim(),
        description: parsed.data.description?.trim() || null,
        baseRoles: parsed.data.baseRoles,
        permissions: finalPerms,
      },
      include: { _count: { select: { users: true } } },
    });

    await logAdminAudit({
      actorId: auth.user.id,
      action: "CREATE_CUSTOM_ROLE",
      entityType: "AdminCustomRole",
      entityId: role.id,
      metadata: { name: role.name, permissions: finalPerms, baseRoles: parsed.data.baseRoles },
      ipAddress: getClientIp(req),
    });

    return NextResponse.json({ role }, { status: 201 });
  } catch (err) {
    console.error("Create custom role error:", err);
    return jsonError("Could not create role (role name may already exist).", 400);
  }
}

export async function PATCH(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireAdmin("users:manage", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  try {
    const body = await req.json();
    const id = String(body.id || "");
    if (!id) return jsonError("Custom role ID required.", 400);

    const parsed = roleSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || "Invalid custom role update.", 400);
    }

    const finalPerms = combineRolePermissions(parsed.data.baseRoles, parsed.data.permissions);
    if (finalPerms.length === 0) {
      return jsonError("Select at least one base role or permission.", 400);
    }

    const role = await prisma.adminCustomRole.update({
      where: { id },
      data: {
        name: parsed.data.name.trim(),
        description: parsed.data.description?.trim() || null,
        baseRoles: parsed.data.baseRoles,
        permissions: finalPerms,
      },
      include: { _count: { select: { users: true } } },
    });

    await logAdminAudit({
      actorId: auth.user.id,
      action: "UPDATE_CUSTOM_ROLE",
      entityType: "AdminCustomRole",
      entityId: role.id,
      metadata: { name: role.name, permissions: finalPerms },
      ipAddress: getClientIp(req),
    });

    return NextResponse.json({ role });
  } catch (err) {
    console.error("Update custom role error:", err);
    return jsonError("Could not update custom role.", 400);
  }
}

export async function DELETE(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const auth = await requireAdmin("users:manage", req);
  if ("error" in auth) return jsonError(auth.error, auth.status);

  const id = req.nextUrl.searchParams.get("id");
  if (!id) return jsonError("Custom role ID required.", 400);

  const assignedCount = await prisma.user.count({ where: { customRoleId: id } });
  if (assignedCount > 0) {
    return jsonError(
      `This role is currently assigned to ${assignedCount} staff member(s). Reassign them first before deleting.`,
      400
    );
  }

  await prisma.adminCustomRole.delete({ where: { id } });
  return NextResponse.json({ deleted: true });
}
