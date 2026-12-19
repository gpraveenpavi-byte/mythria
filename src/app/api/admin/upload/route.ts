import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, hasAdminPermission } from "@/lib/auth";
import { uploadMediaBuffer } from "@/lib/integrations/storage";
import { jsonError, verifySameOrigin } from "@/lib/security";

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) return jsonError("Invalid origin", 403);
  const user = await getCurrentUser(req);
  if (
    !user ||
    user.role !== "ADMIN" ||
    (!hasAdminPermission(user, "products:write") &&
      !hasAdminPermission(user, "banners:write") &&
      !hasAdminPermission(user, "categories:write") &&
      !hasAdminPermission(user, "settings:write"))
  ) {
    return jsonError("Insufficient permissions", 403);
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const folder = String(formData.get("folder") || "catalog");
    const purpose = formData.get("purpose") ? String(formData.get("purpose")) : null;

    if (!(file instanceof File)) {
      return jsonError("No file provided.", 400);
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await uploadMediaBuffer({
      buffer,
      mimeType: file.type,
      folder,
      purpose,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Upload failed.", 400);
  }
}
