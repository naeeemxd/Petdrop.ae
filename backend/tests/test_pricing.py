import sys
from pathlib import Path
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from services.pricing import calculate_uae_order_totals
from services.prescriptions import validate_prescription_upload


class PetDropPricingTests(unittest.TestCase):
    def test_uae_vat_and_free_shipping(self):
        result = calculate_uae_order_totals(
            [{"unit_price": 185, "quantity": 1}],
            delivery_method="standard",
        )
        self.assertEqual(result["subtotal"], 185.0)
        self.assertEqual(result["shipping_fee"], 0.0)
        self.assertEqual(result["tax"], 9.25)
        self.assertEqual(result["total"], 194.25)

    def test_percentage_coupon_and_standard_shipping(self):
        result = calculate_uae_order_totals(
            [{"unit_price": 120, "quantity": 1}],
            delivery_method="standard",
            coupon={"type": "percentage", "value": 10, "min_order_amount": 100, "active": True},
        )
        self.assertEqual(result["discount"], 12.0)
        self.assertEqual(result["shipping_fee"], 18.0)
        self.assertEqual(result["tax"], 6.3)
        self.assertEqual(result["total"], 132.3)

    def test_prescription_file_validation(self):
        validate_prescription_upload("application/pdf", 2048)
        with self.assertRaises(ValueError):
            validate_prescription_upload("application/x-msdownload", 1024)
        with self.assertRaises(ValueError):
            validate_prescription_upload("image/png", 15 * 1024 * 1024)


if __name__ == "__main__":
    unittest.main()
