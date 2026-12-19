# MYTHRIA Multi-Application Backend Guide

The MYTHRIA backend (`/api/*`) is designed as a **headless commerce API** so you can power:
1. The built-in Next.js storefront (`https://www.mythria.in`)
2. Mobile apps (iOS, Android, React Native, Flutter)
3. Secondary storefronts, pop-up microsites, or in-store POS systems

---

## 1. OpenAPI Specification
Once the server is running, fetch the live OpenAPI 3.0 JSON schema from:
- `GET http://localhost:3000/api/docs` (or `https://api.mythria.in/api/docs`)

Import this URL directly into **Postman**, **Insomnia**, or **Swagger UI**.

---

## 2. Authentication for External Apps

Browser clients use `HttpOnly` cookies automatically. External/mobile apps authenticate via **JWT Bearer tokens**:

### Customer Login (Mobile OTP)
1. Request OTP:
   ```bash
   curl -X POST http://localhost:3000/api/auth/otp/send \
     -H "Content-Type: application/json" \
     -d '{"phone": "+919876543210"}'
   ```
2. Verify OTP and receive `accessToken`:
   ```bash
   curl -X POST http://localhost:3000/api/auth/otp/verify \
     -H "Content-Type: application/json" \
     -d '{"phone": "+919876543210", "otp": "123456"}'
   ```
   Response includes `accessToken` + `expiresAt`.
3. Send `Authorization: Bearer <accessToken>` on authenticated calls (`/api/auth/me`, `/api/orders`, `/api/addresses`, `/api/wishlist`, `/api/cart`).

### Admin / Staff Login
- `POST /api/admin/auth/login` returns `accessToken` for RBAC-guarded endpoints (`/api/admin/*`).

---

## 3. Guest Carts Without Cookies
Mobile apps that do not use cookies can pass `x-guest-cart-token`:
1. Call `GET /api/cart` or `POST /api/cart` and store the returned `guestCartToken`.
2. Pass `-H "x-guest-cart-token: <token>"` on `/api/cart` and `/api/checkout/create-order`.
3. When the customer later logs in via OTP, their cart automatically merges into their user account.

---

## 4. CORS Configuration
Configure allowed external frontend origins in `.env` / production secrets:
```env
ALLOWED_ORIGINS="https://www.mythria.in,https://app.mythria.in,http://localhost:8081"
```
(Defaults to `"*"` in development.)
