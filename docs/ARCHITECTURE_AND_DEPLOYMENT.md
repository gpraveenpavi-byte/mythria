# MYTHRIA — Architecture, Security & Deployment Guide

## 1. Platform Overview

MYTHRIA is built as a full-stack, hosting-independent **Next.js 15 (App Router) + TypeScript + Tailwind CSS + PostgreSQL + Prisma** platform designed for high-traffic Indian fashion e-commerce.

### Key Directories
- `prisma/schema.prisma` — PostgreSQL schema (Users, RBAC, OTP challenges, Dynamic Categories, Products/Variants/SKUs, Campaigns/Coupons, Banners, Homepage Sections, Carts, Orders, GST breakdowns, Return Requests, Audit Logs).
- `prisma/seed.ts` — Initialises categories, sample apparel products, festival campaigns, homepage sections, and the Super Admin account.
- `src/lib/` — Server-only database client, environment validation, GST slab calculation, auth/RBAC, server-side pricing engine, and provider adapters (`razorpay.ts`, `shipping.ts`, `storage.ts`, `whatsapp.ts`, `email.ts`).
- `src/app/(store)/` — Customer Storefront (Homepage, `/shop` PLP, `/product/[slug]` PDP, `/cart`, `/checkout`, `/account`, `/orders/[orderNumber]`).
- `src/app/admin/` — Role-Based Admin Portal (`/admin`, `/admin/products`, `/admin/categories`, `/admin/homepage`, `/admin/promotions`, `/admin/orders`, `/admin/team`).

---

## 2. Security & Scalability Architecture

1. **Secrets Isolation**: All private keys (`DATABASE_URL`, `AUTH_JWT_SECRET`, `OTP_HMAC_SECRET`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `SHIPROCKET_PASSWORD`, `WHATSAPP_ACCESS_TOKEN`, `RESEND_API_KEY`) are strictly server-side (`src/lib/env.ts`) and never exposed with `NEXT_PUBLIC_`.
2. **Authentication & RBAC**:
   - Customer login uses rate-limited 6-digit Mobile OTP (hashed with HMAC-SHA256 + timing-safe comparison, max 5 attempts) or Google Sign-In (`POST /api/auth/google`).
   - Sessions are stored in PostgreSQL (`Session` table) and signed into `HttpOnly`, `Secure`, `SameSite=Lax` JWT cookies (`jose`).
   - Admin portal enforces `AdminPermissionRole` (`SUPER_ADMIN`, `MANAGER`, `CATALOG_EDITOR`, `ORDER_OPERATOR`, `MARKETING`) on every route and writes an `AuditLog`.
3. **Checkout & Payment Integrity**:
   - Orders require a client-generated `idempotencyKey` (`@unique` in PostgreSQL) to prevent duplicate order creation on retries or double clicks.
   - All prices, coupon eligibility, shipping fees, and Indian GST (5% apparel ≤ ₹1,000, 12% > ₹1,000; CGST+SGST intra-state vs IGST inter-state) are recomputed server-side.
   - Razorpay payments are verified via HMAC-SHA256 checkout signature (`/api/checkout/verify-payment`) and asynchronous webhook (`/api/webhooks/razorpay`).
4. **HTTP Security Headers**: Configured in `next.config.ts` (`HSTS`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`).

---

## 3. Local Development Setup

### Prerequisites
- Node.js 20 LTS or 22 LTS (`https://nodejs.org` or `brew install node`)
- PostgreSQL 15+ (local Postgres, Docker, or a free cloud Neon/Supabase instance)

### Steps
```bash
# 1. Copy environment template
cp .env.development.example .env.local

# 2. Install dependencies
npm install

# 3. Generate Prisma client and push schema to PostgreSQL
npx prisma generate
npx prisma db push

# 4. Seed initial MYTHRIA catalogue, categories, banners, and admin account
npm run db:seed

# 5. Start development server
npm run dev
```

Default seeded Admin credentials (change immediately in production):
- **URL**: `http://localhost:3000/admin`
- **Email**: `admin@mythria.in`
- **Password**: `MythriaAdmin@2026!` (or `SEED_ADMIN_PASSWORD` in `.env`)

---

## 4. Recommended Production Hosting & GoDaddy Domain Connection

Because the application is standard Next.js + PostgreSQL, you have **zero vendor lock-in**. Recommended India-optimized stacks:

### Option A (Fastest to Launch & Auto-Scaling): **Vercel + Neon PostgreSQL (Mumbai / Singapore) + Cloudinary**
1. Create a PostgreSQL database on **Neon** (`ap-south-1` / Mumbai or Singapore) or **Supabase** (Mumbai).
2. Push this repository to GitHub (private repo).
3. Import into **Vercel** (`vercel.com`), add environment variables from `.env.production.example` for Production and `.env.staging.example` for Preview/Staging.
4. Connect your **GoDaddy Domain**:
   - In Vercel Project → **Settings → Domains**, add `mythria.in` and `www.mythria.in` (and `staging.mythria.in` on your staging branch).
   - Log in to **GoDaddy DNS Management** for your domain and set the exact records Vercel displays:
     - `A` record: Host `@` → Value `76.76.21.21`
     - `CNAME` record: Host `www` → Value `cname.vercel-dns.com`
     - (Optional Staging) `CNAME` record: Host `staging` → Value `cname.vercel-dns.com`
   - SSL certificates are provisioned automatically.

### Option B (All-in-One Container Hosting): **Railway / Render / AWS ECS + RDS**
- Run `npm run build` followed by `npx prisma migrate deploy && npm run start`.
- Point your GoDaddy `A` / `CNAME` records to the Railway/Load Balancer endpoint.

---

## 5. Replacing Placeholder Assets Without Touching Code

1. Sign in to `/admin`.
2. **Logo & Store Details**: Go to **Team & Settings** → upload or paste your logo URL and GSTIN.
3. **Hero & Promotional Banners**: Go to **Banners & Homepage** → upload desktop and mobile banner images, set target links, and reorder or toggle homepage sections.
4. **Products & Categories**: Go to **Products & Stock** or **Categories** → upload your studio product photos directly (stored in Cloudinary/S3 once configured).
