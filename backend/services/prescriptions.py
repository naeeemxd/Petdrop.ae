ALLOWED_MIME_TYPES = {"application/pdf", "image/jpeg", "image/png", "image/webp"}
MAX_PRESCRIPTION_BYTES = 10 * 1024 * 1024


def validate_prescription_upload(mime_type: str, size_bytes: int) -> None:
    if mime_type not in ALLOWED_MIME_TYPES:
        raise ValueError("Unsupported prescription file format.")
    if size_bytes <= 0 or size_bytes > MAX_PRESCRIPTION_BYTES:
        raise ValueError("Prescription file size exceeds 10 MB limit.")
