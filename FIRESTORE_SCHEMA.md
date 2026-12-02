# PetDrop (`petdrop.ae`) — Firestore Database Schema & Transaction Architecture

Primary Database: Google Cloud Firestore (`ai-studio-c91f0b33-5a0c-4a5e-849b-15fd6563e28f`)

## Collections Overview

| Collection | Access Pattern | Purpose |
|---|---|---|
| `users/{userId}` | Owner read/write, Admin read | Customer profile, preferred Emirate, locale, marketing opt-in |
| `admins/{adminId}` | Self read, SUPER_ADMIN write | Staff RBAC roles (`SUPER_ADMIN`, `STORE_MANAGER`, `INVENTORY_MANAGER`, `ORDER_MANAGER`) |
| `products/{productId}` | Public read (published), Admin write | Full product catalog with variants, ingredients, medicine metadata |
| `categories/{categoryId}` | Public read (active), Admin write | Hierarchical product categories & display order |
| `brands/{brandId}` | Public read (active), Admin write | Partner veterinary & nutrition brands |
| `carts/{userId}` | Owner read/write | Persistent authenticated shopping cart |
| `wishlists/{userId}` | Owner read/write | Saved favorite product IDs |
| `addresses/{addressId}` | Owner read/write, Admin read | UAE / international customer delivery addresses |
| `orders/{orderId}` | Owner create/read/cancel, Admin manage | Immutable item/address snapshots, server-verified totals, tracking timeline |
| `payments/{paymentId}` | Owner read, Admin/Backend manage | Payment intents, provider metadata, refund & webhook state |
| `coupons/{couponId}` | Signed-in get, Admin write/list | Discount codes, min spend, max redemption limits |
| `reviews/{reviewId}` | Public read (`approved == true`), Owner create (`approved == false`), Admin moderate | Verified customer reviews |
| `inventory/{productId}` | Admin read/write, atomic transaction on order | Stock on hand, reserved count, reorder thresholds |
| `inventory_movements/{movementId}` | Admin read/append | Immutable stock ledger (`restock`, `order_reservation`, `cancellation_release`, `manual_adjustment`) |
| `prescriptions/{prescriptionId}` | Owner read/upload, Staff review/approve | Private pet prescription metadata & storage path (never public) |
| `banners/{bannerId}` | Public read (active), Admin write | Announcement bar & homepage promotional banners |
| `settings/{settingId}` | Public read (`store`), SUPER_ADMIN write | Brand name, domain, currency (AED), VAT (5%), UAE emirates, restricted medicine gate |
| `newsletter_subscribers/{subscriberId}` | Public create (validated email), Admin read | Storefront newsletter opt-ins |
| `audit_logs/{logId}` | Admin read/append | Security, RBAC, prescription, and order state audit logs |
| `notifications/{notificationId}` | Owner read, Admin read/create | Order & prescription email/in-app notification ledger |

## Atomic Transactions & Consistency

1. **Order Creation + Inventory Deduction (`runTransaction`)**:
   - Reads current `products/{productId}` and `inventory/{productId}` documents atomically inside a Firestore transaction.
   - Verifies `stock >= requestedQuantity` for every line item before writing.
   - Deducts `products/{productId}.stock` and increments `inventory/{productId}.reserved_quantity`.
   - Creates `orders/{orderId}` with `idempotency_key` check and server-verified pricing signature from `/api/v1/checkout/validate/`.
   - Appends `inventory_movements/{movementId}` (`order_reservation`).
   - If any item lacks stock or a coupon reached `max_uses`, the entire transaction rolls back cleanly with zero partial orders.

2. **Cancellation & Stock Release (`runTransaction`)**:
   - Only orders in `Pending` or `Awaiting Payment` may be cancelled by customers (or `Confirmed`/`Processing` by authorized staff).
   - Restores `products/{productId}.stock` atomically and logs `cancellation_release` in `inventory_movements`.

3. **Prescription Gating**:
   - Products with `prescription_required: true` are blocked at checkout unless `settings/store.restricted_medicine_sales_enabled == true` AND an uploaded prescription exists (`status: "Uploaded"` or `"Approved"` depending on workflow; restricted fulfillment remains locked in `"Under Review"` until authorized staff marks `"Approved"`).
