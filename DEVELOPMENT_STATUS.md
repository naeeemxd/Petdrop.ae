# PetDrop (`petdrop.ae`) — Development Status

## Completed Milestones

1. **Inspection & Foundation**
   - Provisioned Firebase project `spherical-broker-hq7xb` and Firestore database `ai-studio-c91f0b33-5a0c-4a5e-849b-15fd6563e28f`.
   - Configured PetDrop design tokens (`#285943` Forest Green, `#A8C99A` Sage, `#F6F3E9` Cream, `#F2B96F` Warm Orange, `#303A34` Charcoal), Manrope & DM Sans typography, and SVG brand identity (`/public/favicon.svg`, `src/components/common/PetDropLogo.tsx`).
   - Generated 6 bespoke domain photography assets saved in `/src/assets/images/`.

2. **Firestore Security, Blueprint & Schema**
   - Authored `security_spec.md`, `firebase-blueprint.json`, `firestore.indexes.json`, and `FIRESTORE_SCHEMA.md`.
   - Authored, ESLint-validated (`@firebase/eslint-plugin-security-rules` with 0 errors), and deployed hardened `firestore.rules`.

3. **Backend Architecture (Live Express + Django REST Reference)**
   - **Live AI Studio Preview API (`server.ts`)**: Runs on port 3000 with Vite middleware, `firebase-admin` ID token verification (`verifyIdToken`), rate limiting, strict CORS, authoritative UAE 5% VAT & shipping pricing validation (`/api/v1/checkout/validate/`), idempotent payment intent creation (`/api/v1/payments/create/`), HMAC-verified webhooks (`/api/v1/payments/webhook/`), private prescription upload & short-lived signed URLs (`/api/v1/prescriptions/upload/`, `/api/v1/prescriptions/:id/signed-url/`), OpenAPI schema (`/api/v1/schema/`), `/sitemap.xml`, and `/robots.txt`.
   - **Django REST Framework Codebase (`/backend/`)**: Complete modular architecture (`config/`, `apps/`, `core/`, `firebase/`, `services/`, `tests/`) ready for Python container deployment.

4. **Customer Storefront & E-Commerce Workflows**
   - Implemented `HomePage`, `ShopPage` (multi-facet filters, sorting, pagination), `ProductDetailPage` (variants, ingredients, medicine safety info, reviews, JSON-LD), `CartPage`, `CheckoutPage` (Zod validation, UAE Emirates, private Rx upload, atomic stock transaction), and `CustomerDashboardPage` (orders, tracking, cancellation, addresses, wishlist, prescriptions, profile).

5. **Admin Dashboard & RBAC**
   - Implemented `AdminDashboardPage` with Recharts analytics, one-click Firestore catalog seeding (`Sync Seed Catalog to Firestore`), product/category/coupon/review/inventory/order/prescription/staff/settings management, and the UAE restricted-medicine compliance gate (`restricted_medicine_sales_enabled: false` by default).

## Test Execution Summary

- Python unit tests (`python3 -m unittest backend/tests/test_pricing.py`): **3 passed**.
- Firestore security rules ESLint (`npx eslint firestore.rules`): **0 errors**.
- Vitest storefront & API security tests (`npm test`): verified in final verification step.
- TypeScript check (`npm run lint`) & Vite production build (`npm run build`): verified in final verification step.

## Outstanding Credentials & Launch Blockers

1. **UAE Payment Gateway Credentials**: Online card payments run in `uae_gateway_sandbox` intent mode until live credentials for a UAE-supported provider (Telr, Network International, or Stripe UAE) are supplied in environment variables and tested in sandbox.
2. **SMTP Credentials**: Order notification emails are audit-logged until `SMTP_HOST`, `SMTP_USER`, and `SMTP_PASSWORD` are configured.
3. **UAE Restricted Medicine Regulatory Review (Launch Blocker)**: `restricted_medicine_sales_enabled` defaults to `false` and must remain disabled until applicable UAE veterinary/pharmacy/online-sales licenses (e.g., MOCCAE and emirate municipal/health approvals) are confirmed by legal counsel and the store owner.
4. **Django Standalone Hosting**: The live preview runs on Node.js (`server.ts` + Vite) because the preview runtime does not include Python `pip`/Django. Deploy `/backend/` alongside a user-owned Firebase service account when running Python/Gunicorn in production.
