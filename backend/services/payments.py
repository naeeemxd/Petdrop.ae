import hashlib
import hmac
import os


def verify_gateway_webhook(raw_body: bytes, provided_signature: str) -> bool:
    secret = os.getenv("PAYMENT_WEBHOOK_SECRET", "").encode()
    if not secret or not provided_signature:
        return False
    expected = hmac.new(secret, raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, provided_signature)
