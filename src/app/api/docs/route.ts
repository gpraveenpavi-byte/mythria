import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const baseUrl = `${req.nextUrl.protocol}//${req.nextUrl.host}`;

  const spec = {
    openapi: "3.0.3",
    info: {
      title: "MYTHRIA Headless Commerce API",
      version: "1.0.0",
      description:
        "Multi-application REST API powering the MYTHRIA web storefront, admin portal, and external mobile/POS/partner clients. Supports both HTTP-only session cookies and Authorization: Bearer <accessToken>.",
    },
    servers: [{ url: baseUrl }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
        },
      },
    },
    paths: {
      "/api/health": { get: { summary: "Service & PostgreSQL health check", tags: ["System"] } },
      "/api/storefront/home": {
        get: { summary: "Fetch dynamic categories, banners, homepage sections & active campaigns", tags: ["Storefront"] },
      },
      "/api/products": {
        get: {
          summary: "List/search/filter/sort products",
          tags: ["Catalog"],
          parameters: [
            { name: "q", in: "query", schema: { type: "string" } },
            { name: "category", in: "query", schema: { type: "string" } },
            { name: "size", in: "query", schema: { type: "string" } },
            { name: "color", in: "query", schema: { type: "string" } },
            { name: "minPrice", in: "query", schema: { type: "number" } },
            { name: "maxPrice", in: "query", schema: { type: "number" } },
            { name: "discount", in: "query", schema: { type: "number" } },
            { name: "sort", in: "query", schema: { type: "string", enum: ["newest", "price_asc", "price_desc", "popularity", "discount"] } },
          ],
        },
      },
      "/api/products/{slug}": { get: { summary: "Product details, variants, reviews & related products", tags: ["Catalog"] } },
      "/api/shipping/serviceability": { get: { summary: "Check PIN code delivery ETA & COD availability", tags: ["Shipping"] } },
      "/api/auth/otp/send": { post: { summary: "Send 6-digit login/recovery OTP", tags: ["Auth"] } },
      "/api/auth/otp/verify": { post: { summary: "Verify OTP & receive JWT accessToken + session cookie", tags: ["Auth"] } },
      "/api/auth/google": { post: { summary: "Verify Google ID token & issue JWT accessToken", tags: ["Auth"] } },
      "/api/auth/me": { get: { summary: "Get current authenticated user", security: [{ bearerAuth: [] }], tags: ["Auth"] } },
      "/api/cart": {
        get: { summary: "Get bag (send x-guest-cart-token or Bearer JWT)", tags: ["Cart"] },
        post: { summary: "Add variant to bag", tags: ["Cart"] },
        patch: { summary: "Update item quantity or apply coupon", tags: ["Cart"] },
        delete: { summary: "Remove item or clear bag", tags: ["Cart"] },
      },
      "/api/checkout/create-order": { post: { summary: "Idempotent order creation & Razorpay order init", tags: ["Checkout"] } },
      "/api/checkout/verify-payment": { post: { summary: "Verify Razorpay HMAC signature & confirm order", tags: ["Checkout"] } },
      "/api/orders": { get: { summary: "Customer order history", security: [{ bearerAuth: [] }], tags: ["Orders"] } },
      "/api/orders/{orderNumber}": {
        get: { summary: "Order tracking timeline & GST invoice data", tags: ["Orders"] },
        post: { summary: "Request cancellation or return/exchange", tags: ["Orders"] },
      },
      "/api/admin/auth/login": { post: { summary: "Admin login returning RBAC JWT accessToken", tags: ["Admin"] } },
      "/api/admin/analytics": { get: { summary: "Real-time DB analytics with date filters", security: [{ bearerAuth: [] }], tags: ["Admin"] } },
      "/api/admin/products": {
        get: { summary: "List all admin products", security: [{ bearerAuth: [] }], tags: ["Admin"] },
        post: { summary: "Create product & variants", security: [{ bearerAuth: [] }], tags: ["Admin"] },
      },
      "/api/admin/categories": {
        get: { summary: "List category hierarchy", security: [{ bearerAuth: [] }], tags: ["Admin"] },
        post: { summary: "Create category or subcategory", security: [{ bearerAuth: [] }], tags: ["Admin"] },
      },
      "/api/admin/orders": { get: { summary: "Search & filter orders", security: [{ bearerAuth: [] }], tags: ["Admin"] } },
      "/api/admin/inventory": {
        get: { summary: "Unified online + offline stock levels, KPIs & movement ledger", security: [{ bearerAuth: [] }], tags: ["Admin", "Inventory"] },
        post: { summary: "Record offline sales, warehouse restocks, damage loss, or stock counts", security: [{ bearerAuth: [] }], tags: ["Admin", "Inventory"] },
        patch: { summary: "Update low-stock threshold or active status by variantId or SKU", security: [{ bearerAuth: [] }], tags: ["Admin", "Inventory"] },
      },
      "/api/admin/inventory/bulk": {
        get: { summary: "Download live stock audit template (.xlsx or .csv)", security: [{ bearerAuth: [] }], tags: ["Admin", "Inventory"] },
        post: { summary: "Upload stock count reconciliation spreadsheet", security: [{ bearerAuth: [] }], tags: ["Admin", "Inventory"] },
      },
      "/api/admin/inventory/lookup": {
        get: { summary: "Identify product/variant by scanned QR code or barcode SKU", security: [{ bearerAuth: [] }], tags: ["Admin", "Inventory"] },
      },
      "/api/admin/users": {
        get: { summary: "List admin staff accounts (Super Admin)", security: [{ bearerAuth: [] }], tags: ["Admin", "Team"] },
        post: { summary: "Create staff account (Super Admin)", security: [{ bearerAuth: [] }], tags: ["Admin", "Team"] },
        patch: { summary: "Update staff role, active status, or reset password (Super Admin)", security: [{ bearerAuth: [] }], tags: ["Admin", "Team"] },
      },
      "/api/admin/billing": {
        post: { summary: "Generate Offline Store POS or Direct Bill & sync stock ledger", security: [{ bearerAuth: [] }], tags: ["Admin", "Billing"] },
      },
      "/api/admin/stores": {
        get: { summary: "List offline store city locations", security: [{ bearerAuth: [] }], tags: ["Admin", "Stores"] },
        post: { summary: "Add a new offline city/store location", security: [{ bearerAuth: [] }], tags: ["Admin", "Stores"] },
        patch: { summary: "Edit store city, branch name, address & phone", security: [{ bearerAuth: [] }], tags: ["Admin", "Stores"] },
      },
      "/api/feedback": {
        get: { summary: "Get customer submitted feedback & admin replies", tags: ["Customer", "Feedback"] },
        post: { summary: "Submit customer feedback & star rating", tags: ["Customer", "Feedback"] },
      },
      "/api/admin/feedback": {
        get: { summary: "List all customer feedback submissions", security: [{ bearerAuth: [] }], tags: ["Admin", "Feedback"] },
        patch: { summary: "Reply to customer feedback (emails & notifies user)", security: [{ bearerAuth: [] }], tags: ["Admin", "Feedback"] },
      },
      "/api/admin/branding": {
        get: { summary: "Audience segment counts, coupons, provider status & broadcast history", security: [{ bearerAuth: [] }], tags: ["Admin", "Branding"] },
        post: { summary: "Dispatch bulk SMS, WhatsApp, Email & App Push campaigns", security: [{ bearerAuth: [] }], tags: ["Admin", "Branding"] },
      },
      "/api/push/register": {
        post: { summary: "Register Expo/FCM/APNs/Web push device token", tags: ["Mobile", "Push"] },
        delete: { summary: "Deactivate push device token", tags: ["Mobile", "Push"] },
      },
      "/api/notifications": {
        get: { summary: "Customer & mobile app promotional notification inbox", security: [{ bearerAuth: [] }], tags: ["Mobile", "Notifications"] },
        patch: { summary: "Mark notifications as read", security: [{ bearerAuth: [] }], tags: ["Mobile", "Notifications"] },
      },
    },
  };

  return NextResponse.json(spec);
}
