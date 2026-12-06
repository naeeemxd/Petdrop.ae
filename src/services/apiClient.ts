import { auth } from '../firebase/client';

async function getAuthHeaders(forceRefresh = false): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const authWithReady = auth as typeof auth & { authStateReady?: () => Promise<void> };
  if (typeof authWithReady.authStateReady === 'function') {
    await authWithReady.authStateReady();
  }
  if (auth.currentUser) {
    const token = await auth.currentUser.getIdToken(forceRefresh);
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function safeParseJson(res: Response): Promise<Record<string, unknown> | null> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return {
      error: `http_${res.status}`,
      message:
        res.status === 413
          ? 'Uploaded file payload was too large for the server.'
          : `Server returned an unexpected response (HTTP ${res.status}).`,
    };
  }
}

async function fetchJsonWithAuth<T>(
  url: string,
  init: Omit<RequestInit, 'headers'>,
  fallbackError: string,
  requireAuth = true,
): Promise<T> {
  let headers = await getAuthHeaders(false);
  if (requireAuth && !headers.Authorization) {
    throw new Error('Please sign in again before uploading or submitting this action.');
  }

  let res = await fetch(url, { ...init, headers });
  if (res.status === 401 && auth.currentUser) {
    headers = await getAuthHeaders(true);
    res = await fetch(url, { ...init, headers });
  }

  const data = await safeParseJson(res);
  if (!res.ok) {
    const msg =
      (typeof data?.message === 'string' && data.message) ||
      (typeof data?.error === 'string' && data.error) ||
      `${fallbackError} (HTTP ${res.status})`;
    throw new Error(msg);
  }
  return (data ?? {}) as T;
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
  return fetchJsonWithAuth<CheckoutValidationResponse>(
    '/api/v1/checkout/validate/',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    'Checkout validation failed.',
  );
}

export async function createPaymentIntentOnServer(payload: {
  order_id: string;
  amount: number;
  currency: string;
  provider: 'cod' | 'uae_gateway_sandbox';
  idempotency_key: string;
}) {
  return fetchJsonWithAuth<{
    intent_id: string;
    order_id: string;
    provider: string;
    amount: number;
    currency: string;
    status: string;
    sandbox_mode: boolean;
  }>(
    '/api/v1/payments/create/',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    'Failed to create payment intent.',
  );
}

export async function uploadPrescriptionToPrivateStorage(payload: {
  file_name: string;
  file_mime: string;
  content_base64: string;
}) {
  return fetchJsonWithAuth<{
    id: string;
    file_name: string;
    file_mime: string;
    file_size_bytes: number;
    private_storage_ref: string;
  }>(
    '/api/v1/prescriptions/upload/',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    'Prescription upload failed.',
  );
}

export async function getPrescriptionSignedUrl(rxId: string): Promise<string> {
  const data = await fetchJsonWithAuth<{ signed_url: string }>(
    `/api/v1/prescriptions/${encodeURIComponent(rxId)}/signed-url/`,
    {
      method: 'GET',
    },
    'Could not retrieve signed document URL.',
  );
  return data.signed_url;
}

export async function uploadProductImage(payload: {
  file_name: string;
  file_mime: string;
  content_base64: string;
}) {
  return fetchJsonWithAuth<{
    url: string;
    file_name: string;
    file_mime: string;
    file_size_bytes: number;
  }>(
    '/api/v1/admin/products/upload-image/',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    'Product image upload failed.',
  );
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

export async function deleteAdminProductOnServer(productId: string) {
  try {
    const headers = await getAuthHeaders();
    await fetch('/api/v1/admin/catalog/delete/', {
      method: 'POST',
      headers,
      body: JSON.stringify({ product_id: productId }),
    });
  } catch {
    // Best-effort sync for deleted products in the current server process
  }
}

export interface NotificationOrderSummary {
  order_number: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  delivery_method: string;
  payment_method: string;
  payment_status: string;
  shipping_address: {
    emirate?: string;
    city?: string;
    area?: string;
    street?: string;
    building?: string;
    apartment?: string;
    delivery_instructions?: string;
  };
  items: {
    name: string;
    variant_label?: string;
    sku?: string;
    quantity: number;
    unit_price: number;
    line_total: number;
  }[];
  subtotal: number;
  discount: number;
  coupon_code?: string;
  shipping_fee: number;
  tax: number;
  total: number;
  currency: string;
  requires_prescription?: boolean;
  prescription_id?: string;
}

export async function dispatchNotificationEmail(payload: {
  recipient_email?: string;
  subject: string;
  event_type: string;
  order?: NotificationOrderSummary;
  telegram_chat_id?: string;
  telegram_chat_id_2?: string;
  telegram_chat_ids?: string[];
}) {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch('/api/v1/notifications/dispatch/', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    return safeParseJson(res);
  } catch {
    return null;
  }
}

export interface ReverseGeocodedAddress {
  found: boolean;
  resolved_by: 'google_geocoding' | 'coordinates_fallback';
  place_id?: string;
  country: string;
  emirate: string;
  city: string;
  area: string;
  street: string;
  building: string;
  postal_code: string;
  formatted_address: string;
  lat: number;
  lng: number;
}

export async function reverseGeocodeCoordinates(
  lat: number,
  lng: number,
): Promise<ReverseGeocodedAddress> {
  let headers = await getAuthHeaders(false);
  if (!headers.Authorization) {
    throw new Error('Please sign in again before resolving your location.');
  }

  let res = await fetch('/api/v1/maps/reverse-geocode/', {
    method: 'POST',
    headers,
    body: JSON.stringify({ lat, lng }),
  });

  if (res.status === 401 && auth.currentUser) {
    headers = await getAuthHeaders(true);
    res = await fetch('/api/v1/maps/reverse-geocode/', {
      method: 'POST',
      headers,
      body: JSON.stringify({ lat, lng }),
    });
  }

  const data = await safeParseJson(res);
  if (res.status === 429 || data?.error === 'RESOURCE_EXHAUSTED' || data?.quotaExceeded === true) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    throw new Error('Location lookup quota reached. Please enter your street details manually.');
  }

  if (!res.ok) {
    const msg =
      (typeof data?.message === 'string' && data.message) ||
      (typeof data?.error === 'string' && data.error) ||
      `Could not resolve address from coordinates (HTTP ${res.status}).`;
    throw new Error(msg);
  }

  return data as unknown as ReverseGeocodedAddress;
}

export interface MaxExTrackingStep {
  label: string;
  status: 'complete' | 'active' | 'pending';
}

export interface MaxExTrackingHistoryEntry {
  date: string;
  time: string;
  location: string;
  activity: string;
}

export interface MaxExTrackingSummary {
  fromLocation: string;
  fromCountry: string;
  toLocation: string;
  toCountry: string;
  currentStatus: string;
  currentActivity: string;
}

export interface MaxExTrackingResult {
  found: boolean;
  courier: string;
  courierUrl: string;
  trackingNumber: string;
  message?: string;
  steps: MaxExTrackingStep[];
  summary?: MaxExTrackingSummary;
  history: MaxExTrackingHistoryEntry[];
  fetchedAt: string;
}

export async function trackMaxExDelivery(
  trackingNumber: string,
): Promise<MaxExTrackingResult> {
  const cleaned = trackingNumber.trim();
  const res = await fetch('/api/v1/tracking/maxex/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tracking_number: cleaned }),
  });
  const data = await safeParseJson(res);
  if (!res.ok) {
    const msg =
      (typeof data?.message === 'string' && data.message) ||
      (typeof data?.error === 'string' && data.error) ||
      `Could not look up Max Express tracking (HTTP ${res.status}).`;
    throw new Error(msg);
  }
  return data as unknown as MaxExTrackingResult;
}
