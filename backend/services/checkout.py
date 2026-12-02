import hashlib
import hmac
import json
import os
import uuid
from firebase_admin import firestore as fb_firestore
from firebase.client import get_firestore_client
from services.pricing import calculate_uae_order_totals


def create_atomic_order(
    user_id: str,
    customer_snapshot: dict,
    shipping_address_snapshot: dict,
    cart_items: list[dict],
    delivery_method: str,
    payment_method: str,
    idempotency_key: str,
    coupon_code: str | None = None,
    prescription_id: str | None = None,
) -> dict:
    db = get_firestore_client()

    existing_orders = (
        db.collection("orders")
        .where("user_id", "==", user_id)
        .where("idempotency_key", "==", idempotency_key)
        .limit(1)
        .get()
    )
    if existing_orders:
        return existing_orders[0].to_dict()

    settings_snap = db.collection("settings").document("store").get()
    settings = settings_snap.to_dict() if settings_snap.exists else {}
    restricted_enabled = bool(settings.get("restricted_medicine_sales_enabled", False))

    coupon = None
    if coupon_code:
        coupon_snap = (
            db.collection("coupons")
            .where("code", "==", coupon_code.strip().upper())
            .where("active", "==", True)
            .limit(1)
            .get()
        )
        if not coupon_snap:
            raise ValueError("Invalid or inactive coupon code.")
        coupon = coupon_snap[0].to_dict()

    @fb_firestore.transactional
    def _run_txn(transaction):
        resolved_items = []
        requires_rx = False
        for entry in cart_items:
            prod_ref = db.collection("products").document(entry["product_id"])
            prod_snap = prod_ref.get(transaction=transaction)
            if not prod_snap.exists or not prod_snap.to_dict().get("published"):
                raise ValueError(f"Product {entry['product_id']} is unavailable.")
            prod = prod_snap.to_dict()
            qty = int(entry["quantity"])
            if qty <= 0 or prod.get("stock", 0) < qty:
                raise ValueError(f"Insufficient stock for {prod['name']}.")
            if prod.get("prescription_required"):
                requires_rx = True
                if not restricted_enabled:
                    raise PermissionError(
                        "Restricted veterinary medicines are gated pending UAE regulatory authorization."
                    )
                if not prescription_id:
                    raise ValueError("Prescription document required before checkout.")

            transaction.update(
                prod_ref,
                {"stock": prod["stock"] - qty, "updated_at": fb_firestore.SERVER_TIMESTAMP},
            )
            resolved_items.append(
                {
                    "product_id": prod_snap.id,
                    "sku": prod["sku"],
                    "name": prod["name"],
                    "unit_price": prod["price"],
                    "quantity": qty,
                    "prescription_required": prod.get("prescription_required", False),
                }
            )

        totals = calculate_uae_order_totals(resolved_items, delivery_method, coupon)
        order_id = f"ord_{uuid.uuid4().hex[:12]}"
        secret = os.getenv("DJANGO_SECRET_KEY", "petdrop-dev-signing-key").encode()
        signature = hmac.new(
            secret, json.dumps({"order_id": order_id, **totals}, sort_keys=True).encode(), hashlib.sha256
        ).hexdigest()

        order_payload = {
            "order_number": f"PD-{uuid.uuid4().hex[:6].upper()}",
            "user_id": user_id,
            "idempotency_key": idempotency_key,
            "items": resolved_items,
            "customer_snapshot": customer_snapshot,
            "shipping_address_snapshot": shipping_address_snapshot,
            "delivery_method": delivery_method,
            "payment_method": payment_method,
            **totals,
            "payment_status": "Pending" if payment_method == "cod" else "Awaiting Payment",
            "order_status": "Pending" if payment_method == "cod" else "Awaiting Payment",
            "prescription_status": "Under Review" if requires_rx else "Not Required",
            "prescription_id": prescription_id,
            "server_signature": signature,
            "created_at": fb_firestore.SERVER_TIMESTAMP,
            "updated_at": fb_firestore.SERVER_TIMESTAMP,
        }
        transaction.set(db.collection("orders").document(order_id), order_payload)
        return {"id": order_id, **order_payload}

    return _run_txn(db.transaction())
