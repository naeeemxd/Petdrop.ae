from decimal import Decimal, ROUND_HALF_UP
from typing import Iterable


def round_aed(amount: Decimal) -> Decimal:
    return amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def calculate_uae_order_totals(
    line_items: Iterable[dict],
    delivery_method: str = "standard",
    coupon: dict | None = None,
    vat_rate_percent: Decimal = Decimal("5.0"),
    free_shipping_threshold: Decimal = Decimal("150.00"),
    standard_shipping_fee: Decimal = Decimal("18.00"),
    express_shipping_fee: Decimal = Decimal("35.00"),
) -> dict:
    subtotal = sum(
        (Decimal(str(item["unit_price"])) * int(item["quantity"]) for item in line_items),
        Decimal("0.00"),
    )
    subtotal = round_aed(subtotal)

    discount = Decimal("0.00")
    if coupon and coupon.get("active"):
        min_amount = Decimal(str(coupon.get("min_order_amount", 0)))
        if subtotal >= min_amount:
            if coupon.get("type") == "percentage":
                discount = round_aed(subtotal * Decimal(str(coupon["value"])) / Decimal("100"))
            else:
                discount = round_aed(min(subtotal, Decimal(str(coupon["value"]))))

    discounted_subtotal = max(Decimal("0.00"), round_aed(subtotal - discount))

    if delivery_method == "express":
        shipping_fee = round_aed(express_shipping_fee)
    elif delivery_method == "same_day":
        shipping_fee = Decimal("45.00")
    else:
        shipping_fee = (
            Decimal("0.00")
            if discounted_subtotal >= free_shipping_threshold
            else round_aed(standard_shipping_fee)
        )

    taxable = round_aed(discounted_subtotal + shipping_fee)
    tax = round_aed(taxable * vat_rate_percent / Decimal("100"))
    total = round_aed(taxable + tax)

    return {
        "subtotal": float(subtotal),
        "discount": float(discount),
        "shipping_fee": float(shipping_fee),
        "tax": float(tax),
        "total": float(total),
        "currency": "AED",
    }
