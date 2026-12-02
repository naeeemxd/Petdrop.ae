import { auth } from '../firebase/client';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (auth.currentUser) {
    const token = await auth.currentUser.getIdToken();
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export interface CheckoutValidationRequest {
  items: { product_id: string; variant_id?: string; quantity: number }[];
  delivery_method: 'standard' | 'express' | 'same_day';
  coupon_code?: string;
  idempotency_key: string;
  restricted_medicine_sales_enabled?: boolean;
  vat_rate_percent?: number;
  free_shipping_threshold?: number;
  standard_shipping_fee?: number;
  express_shipping_fee?: number;
  prescription_id?: string;
}

export interface CheckoutValidationResponse {
  valid: boolean;
  requires_prescription: boolean;
  items: {
    product_id: string;
    variant_id?: string;
    variant_label?: string;
    sku: string;
    name: string;
    image: string;
    unit_price: number;
    quantity: number;
    line_total: number;
    prescription_required: boolean;
  }[];
  subtotal: number;
  discount: number;
  coupon_code?: string;
  shipping_fee: number;
  vat_rate_percent: number;
  tax: number;
  total: number;
  currency: string;
  server_signature: string;
}

export async function validateCheckoutOnServer(
  payload: CheckoutValidationRequest,
): Promise<CheckoutValidationResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/v1/checkout/validate/', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || data.error || 'Checkout validation failed.');
  }
  return data;
}

export async function createPaymentIntentOnServer(payload: {
  order_id: string;
  amount: number;
  currency: string;
  provider: 'cod' | 'uae_gateway_sandbox';
  idempotency_key: string;
}) {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/v1/payments/create/', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || data.error || 'Failed to create payment intent.');
  }
  return data as {
    intent_id: string;
    order_id: string;
    provider: string;
    amount: number;
    currency: string;
    status: string;
    sandbox_mode: boolean;
  };
}

export async function uploadPrescriptionToPrivateStorage(payload: {
  file_name: string;
  file_mime: string;
  content_base64: string;
}) {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/v1/prescriptions/upload/', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || data.error || 'Prescription upload failed.');
  }
  return data as {
    id: string;
    file_name: string;
    file_mime: string;
    file_size_bytes: number;
    private_storage_ref: string;
  };
}

export async function getPrescriptionSignedUrl(rxId: string): Promise<string> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/v1/prescriptions/${encodeURIComponent(rxId)}/signed-url/`, {
    method: 'GET',
    headers,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || data.error || 'Could not retrieve signed document URL.');
  }
  return data.signed_url;
}

export async function uploadProductImage(payload: {
  file_name: string;
  file_mime: string;
  content_base64: string;
}) {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/v1/admin/products/upload-image/', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || data.error || 'Product image upload failed.');
  }
  return data as {
    url: string;
    file_name: string;
    file_mime: string;
    file_size_bytes: number;
  };
}

export async function syncAdminProductToServer(product: unknown) {
  try {
    const headers = await getAuthHeaders();
    await fetch('/api/v1/admin/catalog/sync/', {
      method: 'POST',
      headers,
      body: JSON.stringify({ product }),
    });
  } catch {
    // Best-effort sync for newly created products in the current server process
  }
}

export async function dispatchNotificationEmail(payload: {
  recipient_email?: string;
  subject: string;
  event_type: string;
}) {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/v1/notifications/dispatch/', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  if (!res.ok) return null;
  return res.json();
}
