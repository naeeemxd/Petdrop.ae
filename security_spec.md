# PetDrop (petdrop.ae) — Security Specification & Payload-First TDD

## 1. Data Invariants

1. **Identity & Privilege Invariant**: A customer cannot self-assign `role`, `isAdmin`, or `staffPermissions` in `/users/{userId}` or write to `/admins/{uid}`. Admin privileges derive exclusively from verified email (`naeemkk10000@gmail.com` with `email_verified == true`) or an existing `/admins/{uid}` document.
2. **PII Isolation Invariant**: User profiles, saved addresses (`/addresses/{addressId}`), carts (`/carts/{userId}`), wishlists (`/wishlists/{userId}`), orders (`/orders/{orderId}`), payments (`/payments/{paymentId}`), and prescriptions (`/prescriptions/{prescriptionId}`) are strictly unreadable and unwritable by non-owners (except authorized staff).
3. **Price & Order Integrity Invariant**: Orders cannot be modified by customers to change `total`, `subtotal`, `tax`, `shipping_fee`, `payment_status`, or `items` after creation; customers may only transition a `Pending` or `Awaiting Payment` order to `Cancelled`.
4. **Prescription Safety Invariant**: Prescriptions start with `status == 'Uploaded'` (or `'Required'`); customers cannot self-approve (`Approved`), reject, or overwrite `review_notes` or `reviewed_by`. Private prescription metadata and storage paths are never exposed in public `list` queries.
5. **Catalog & Settings Governance Invariant**: Only verified admins (`isAdmin()`) may create, update, or delete `/products`, `/categories`, `/brands`, `/bundles`, `/banners`, `/coupons`, `/inventory`, `/inventory_movements`, `/settings`, or approve `/reviews`.
6. **Temporal & Structural Integrity Invariant**: All document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), all strings enforce explicit upper `.size()` bounds, all arrays enforce `.size()` bounds, `createdAt == request.time` on creation, `updatedAt == request.time` on updates, and `createdAt` + ownership UID fields are immutable after creation.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Target Collection | Attack Vector | Expected Result |
|---|-------------------|---------------|-----------------|
| 1 | `/users/{uid}` | **Privilege Escalation**: Customer creates profile with `"role": "SUPER_ADMIN"` or shadow field `"isAdmin": true` | `PERMISSION_DENIED` (blocked by `hasOnly` allowlist & role check) |
| 2 | `/admins/{uid}` | **Self-Admin Promotion**: Signed-in non-admin writes `/admins/{ownUid}` with `role: "SUPER_ADMIN"` | `PERMISSION_DENIED` (only `SUPER_ADMIN` can manage `/admins`) |
| 3 | `/products/{id}` | **Unauthenticated Catalog Tamper**: Anonymous or customer user sets `price: 0.01` on a product | `PERMISSION_DENIED` (requires `isAdmin()`) |
| 4 | `/orders/{id}` | **Total Manipulation / Ghost Field**: Customer creates order with `user_id: "otherUser"` or shadow field `"adminBypass": true` | `PERMISSION_DENIED` (requires `user_id == request.auth.uid` & strict keys) |
| 5 | `/orders/{id}` | **Post-Checkout State Skipping**: Customer updates own `Pending` order directly to `Delivered` or `payment_status: "Paid"` | `PERMISSION_DENIED` (customer update only allows `Cancelled` transition) |
| 6 | `/prescriptions/{id}` | **Self-Approval Attack**: Customer creates or updates a prescription with `status: "Approved"` | `PERMISSION_DENIED` (customers restricted to `Uploaded` status on create, no approval updates) |
| 7 | `/prescriptions/{id}` | **Cross-Tenant PHI Read**: User B attempts `get` or `list` on User A's prescription | `PERMISSION_DENIED` (`resource.data.user_id == request.auth.uid` enforced) |
| 8 | `/addresses/{id}` | **ID Poisoning / Resource Exhaustion**: User creates address with 2KB document ID or 50KB `street` string | `PERMISSION_DENIED` (`isValidId` + string `.size()` bounds) |
| 9 | `/reviews/{id}` | **Auto-Verified Review Spoof**: Customer submits review with `approved: true` | `PERMISSION_DENIED` (customers must submit `approved: false`) |
| 10 | `/settings/store` | **Unverified Email Admin Spoof**: Token claims admin email with `email_verified: false` | `PERMISSION_DENIED` (`email_verified == true` enforced) |
| 11 | `/coupons/{id}` | **Coupon Tampering**: Customer creates a `100%` discount coupon in `/coupons` | `PERMISSION_DENIED` (admin-only write) |
| 12 | `/audit_logs/{id}` | **Audit Log Erasure / Forgery**: Non-admin reads or deletes audit logs | `PERMISSION_DENIED` (admin-only read, immutable append) |
