import { NextRequest, NextResponse } from "next/server";
import { checkPincodeServiceability } from "@/lib/integrations/shipping";
import { jsonError } from "@/lib/security";

export async function GET(req: NextRequest) {
  const pincode = req.nextUrl.searchParams.get("pincode") || "";
  try {
    const result = await checkPincodeServiceability(pincode);
    return NextResponse.json(result);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Invalid PIN code", 400);
  }
}
