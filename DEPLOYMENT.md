# PetDrop (`petdrop.ae`) — Production Deployment & Operations Guide

## 1. Domain, DNS & HTTPS (`petdrop.ae`)

1. Point root `A` / `ALIAS` records for `petdrop.ae` and `CNAME` for `www.petdrop.ae` to your Cloud Run / reverse-proxy load balancer.
2. Provision managed TLS certificates enforcing HTTPS (`HSTS`, TLS 1.2+).
3. Configure environment variables:
   - `SITE_URL=https://petdrop.ae`
   - `ALLOWED_HOSTS=petdrop.ae,www.petdrop.ae`
   - `CORS_ALLOWED_ORIGINS=https://petdrop.ae,https://www.petdrop.ae`
   - `CSRF_TRUSTED_ORIGINS=https://petdrop.ae,https://www.petdrop.ae`

## 2. Firebase & Firestore Production Setup

1. Deploy security rules and composite indexes:
   ```bash
   firebase deploy --only firestore:rules,firestore:indexes
   ```
2. Add `petdrop.ae` and `www.petdrop.ae` to **Firebase Console → Authentication → Settings → Authorized domains**.
3. Sign in once as `naeemkk10000@gmail.com` and visit `/admin` to run **Sync Seed Catalog to Firestore** (or run a production seed script with a user-owned GCP service account).

## 3. UAE Payment Gateway Integration

Candidate UAE-supported payment providers:
- **Network International (N-Genius)** — UAE-native acquiring & Apple Pay.
- **Telr** — UAE AED settlement, recurring & hosted checkout.
- **Stripe UAE** — AED support, PaymentIntents, and signed webhooks.

Before enabling live card capture:
1. Obtain merchant onboarding approval and sandbox keys from your chosen provider.
2. Implement the provider adapter behind `/api/v1/payments/create/` and `/api/v1/payments/webhook/`.
3. Configure `PAYMENT_WEBHOOK_SECRET` and verify sandbox webhooks end-to-end before switching `PAYMENT_GATEWAY_PROVIDER` to production.

## 4. UAE Veterinary Medicine Compliance (Launch Blocker)

- `settings/store.restricted_medicine_sales_enabled` is **`false` by default**.
- Do **not** enable restricted medicine checkout until your legal and regulatory team confirms all required UAE federal (e.g., MOCCAE) and emirate-level municipal/health licensing for online veterinary pharmacy dispensing.
- Keep prescription uploads strictly inside private storage (`/private_uploads/prescriptions/` or private Firebase Storage bucket) served only through authenticated, short-lived signed URLs.

## 5. Build, Backup & Monitoring

- **Frontend Build**: `npm ci && npm run build`
- **Production Runtime**: `NODE_ENV=production npm start` (or Django Gunicorn `gunicorn config.wsgi:application` when deploying `/backend/`)
- **Backups**: Enable daily scheduled Firestore exports (`gcloud firestore export gs://<backup-bucket>`) and encrypted off-site backups for private prescription documents.
- **Monitoring**: Alert on HTTP 5xx spikes, Firestore rule denials, failed payment webhooks, and low-stock inventory alerts.
