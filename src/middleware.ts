import { NextRequest, NextResponse } from "next/server";

function resolveAllowedOrigin(origin: string | null): string {
  const configured = (process.env.ALLOWED_ORIGINS || "*")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (!origin) return configured.includes("*") ? "*" : configured[0] || "*";
  if (configured.includes("*")) return origin;
  return configured.includes(origin) ? origin : "";
}

export function middleware(req: NextRequest) {
  if (!req.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  const origin = req.headers.get("origin");
  const allowOrigin = resolveAllowedOrigin(origin);

  if (req.method === "OPTIONS") {
    const preflight = new NextResponse(null, { status: 204 });
    if (allowOrigin) {
      preflight.headers.set("Access-Control-Allow-Origin", allowOrigin);
      preflight.headers.set("Access-Control-Allow-Credentials", "true");
      preflight.headers.set(
        "Access-Control-Allow-Methods",
        "GET,POST,PATCH,PUT,DELETE,OPTIONS"
      );
      preflight.headers.set(
        "Access-Control-Allow-Headers",
        "Content-Type, Authorization, x-guest-cart-token, x-api-key"
      );
    }
    return preflight;
  }

  const res = NextResponse.next();
  if (allowOrigin) {
    res.headers.set("Access-Control-Allow-Origin", allowOrigin);
    res.headers.set("Access-Control-Allow-Credentials", "true");
    res.headers.set(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, x-guest-cart-token, x-api-key"
    );
  }
  return res;
}

export const config = {
  matcher: "/api/:path*",
};
