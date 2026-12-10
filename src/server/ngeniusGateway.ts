export type PetDropPaymentStatus =
  | 'Pending'
  | 'Awaiting Payment'
  | 'Paid'
  | 'Failed'
  | 'Refunded';

export type NGeniusAction = 'SALE' | 'PURCHASE' | 'AUTH';

export interface NGeniusConfig {
  apiBase: string;
  apiKey: string;
  outletRef: string;
  realmName: string;
  action: NGeniusAction;
  currencyOverride?: string;
  hasApiKey: boolean;
  hasOutletRef: boolean;
  isConfigured: boolean;
  sandboxMode: boolean;
  apiKeyFormatWarning?: string;
  outletRefFormatWarning?: string;
  unusedEnvVars?: string[];
}

export interface CreateNGeniusOrderInput {
  orderNumber: string;
  amount: number;
  currency: string;
  customerEmail?: string;
  redirectUrl: string;
  cancelUrl?: string;
  billingAddress?: {
    firstName?: string;
    lastName?: string;
    address1?: string;
    city?: string;
    countryCode?: string;
  };
}

export interface NGeniusOrderResult {
  orderReference: string;
  paymentReference?: string;
  paymentUrl: string;
  state: string;
  mappedStatus: PetDropPaymentStatus;
  amountMinor: number;
  currency: string;
  cardScheme?: string;
  cardPan?: string;
  resultMessage?: string;
}

const DEFAULT_NGENIUS_LIVE_BASE = 'https://api-gateway.ngenius-payments.com';
const KSA_NGENIUS_LIVE_BASE = 'https://api-gateway.ksa.ngenius-payments.com';
const DEFAULT_NGENIUS_SANDBOX_BASE = 'https://api-gateway.sandbox.ngenius-payments.com';
const KSA_NGENIUS_SANDBOX_BASE = 'https://api-gateway.sandbox.ksa.ngenius-payments.com';

const ALLOWED_NGENIUS_HOST_PATTERN =
  /^api-gateway\.(?:[a-z0-9-]+\.)*ngenius-payments\.com$/i;

export function sanitizeNGeniusApiBase(rawBase?: string, envMode?: string): string {
  const isSandboxRequested = (envMode || '').trim().toLowerCase() === 'sandbox';
  const fallbackBase = isSandboxRequested
    ? DEFAULT_NGENIUS_SANDBOX_BASE
    : DEFAULT_NGENIUS_LIVE_BASE;
  const candidate = (rawBase || fallbackBase).trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(candidate);
    if (
      parsed.protocol === 'https:' &&
      ALLOWED_NGENIUS_HOST_PATTERN.test(parsed.hostname)
    ) {
      return `${parsed.protocol}//${parsed.host}`;
    }
  } catch {
    // Fall back to default N-Genius host below
  }
  return fallbackBase;
}

function isPlaceholderSecret(val: string): boolean {
  if (!val) return true;
  const upper = val.toUpperCase();
  return (
    upper.startsWith('YOUR_') ||
    upper.startsWith('MY_') ||
    upper.includes('PLACEHOLDER') ||
    upper === 'CHANGEME'
  );
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeNGeniusApiKey(raw?: string, rawOutletRef?: string): {
  apiKey: string;
  warning?: string;
  isInvalidType?: boolean;
} {
  let cleaned = (raw || '').trim().replace(/^['"]|['"]$/g, '');
  cleaned = cleaned
    .replace(/^(reference|ref|outlet|outlet_ref):\s*/i, '')
    .replace(/^(bearer|apikey|api_key|token|key):\s*/i, '')
    .replace(/^Basic\s+/i, '')
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .replace(/\s+/g, '');
  if (!cleaned || isPlaceholderSecret(cleaned)) {
    return { apiKey: cleaned };
  }

  // If raw clientId:clientSecret was pasted instead of Base64, encode it cleanly
  if (cleaned.includes(':')) {
    cleaned = Buffer.from(cleaned, 'utf8').toString('base64');
  }

  const cleanOutlet = (rawOutletRef || '')
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .replace(/\s+/g, '');

  let warning: string | undefined;
  let isInvalidType = false;
  if (cleanOutlet && cleaned.toLowerCase() === cleanOutlet.toLowerCase()) {
    warning =
      'NGENIUS_API_KEY is identical to your NGENIUS_OUTLET_REF. The Outlet Reference is NOT the API key. In your Live N-Genius Portal, go to Settings -> Integration -> Service Accounts -> Add to create your API Key.';
    isInvalidType = true;
  } else if (UUID_PATTERN.test(cleaned)) {
    warning =
      'NGENIUS_API_KEY is set to a UUID (Outlet Reference) instead of the Base64 Service Account API Key from N-Genius Portal -> Settings -> Integration -> Service Accounts.';
    isInvalidType = true;
  } else if (cleaned.length < 30) {
    warning =
      'NGENIUS_API_KEY looks shorter than a standard N-Genius Base64 Service Account API Key.';
  }

  return { apiKey: cleaned, warning, isInvalidType };
}

export function getNGeniusConfig(): NGeniusConfig {
  const apiBase = DEFAULT_NGENIUS_LIVE_BASE;
  const outletRef = (process.env.NGENIUS_OUTLET_REF || '')
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .replace(/\s+/g, '');
  const { apiKey, warning, isInvalidType } = normalizeNGeniusApiKey(
    process.env.NGENIUS_API_KEY,
    outletRef,
  );
  const sandboxMode = false;
  const realmName = 'networkinternational';
  const action: NGeniusAction = 'SALE';

  const hasApiKey =
    !isPlaceholderSecret(apiKey) && !isInvalidType && apiKey.length >= 10;
  const hasOutletRef =
    !isPlaceholderSecret(outletRef) && /^[a-zA-Z0-9_-]{4,128}$/.test(outletRef);
  const isConfigured = hasApiKey && hasOutletRef;
  const outletRefFormatWarning =
    hasOutletRef && /^\d{4,20}$/.test(outletRef)
      ? 'NGENIUS_OUTLET_REF looks like a numeric Merchant ID (MID) instead of the UUID Outlet Reference from N-Genius Portal -> Outlets / Developer.'
      : undefined;

  const legacyKeys = [
    'NGENIUS_ENV',
    'NGENIUS_API_BASE',
    'NGENIUS_REALM_NAME',
    'NGENIUS_ACTION',
    'NGENIUS_CURRENCY',
    'NGENIUS_WEBHOOK_SECRET',
    'PAYMENT_GATEWAY_PROVIDER',
    'PAYMENT_GATEWAY_SECRET_KEY',
  ];
  const unusedEnvVars = legacyKeys.filter((key) => Boolean((process.env[key] || '').trim()));

  return {
    apiBase,
    apiKey,
    outletRef,
    realmName,
    action,
    hasApiKey,
    hasOutletRef,
    isConfigured,
    sandboxMode,
    ...(warning ? { apiKeyFormatWarning: warning } : {}),
    ...(outletRefFormatWarning ? { outletRefFormatWarning } : {}),
    ...(unusedEnvVars.length > 0 ? { unusedEnvVars } : {}),
  };
}

export function toMinorUnits(amount: number, currency = 'AED'): number {
  const upper = currency.trim().toUpperCase();
  // Zero-decimal currencies if ever used
  const zeroDecimal = new Set(['JPY', 'KRW', 'VND']);
  // Three-decimal GCC currencies (KWD, BHD, OMR, JOD)
  const threeDecimal = new Set(['KWD', 'BHD', 'OMR', 'JOD']);
  const factor = zeroDecimal.has(upper) ? 1 : threeDecimal.has(upper) ? 1000 : 100;
  return Math.max(0, Math.round(Number(amount) * factor));
}

export function fromMinorUnits(minor: number, currency = 'AED'): number {
  const upper = currency.trim().toUpperCase();
  const zeroDecimal = new Set(['JPY', 'KRW', 'VND']);
  const threeDecimal = new Set(['KWD', 'BHD', 'OMR', 'JOD']);
  const factor = zeroDecimal.has(upper) ? 1 : threeDecimal.has(upper) ? 1000 : 100;
  return Number((Number(minor) / factor).toFixed(factor === 1000 ? 3 : factor === 1 ? 0 : 2));
}

const AED_FX_RATES: Record<string, number> = {
  AED: 1,
  USD: 1 / 3.6725,
  SAR: 1.0211,
  EUR: 0.251,
  GBP: 0.214,
  OMR: 0.1048,
  BHD: 0.1026,
  KWD: 0.0837,
  QAR: 0.991,
  EGP: 13.4,
  JOD: 0.193,
  ZAR: 4.9,
  NGN: 420,
};

export function convertSandboxAmount(
  amount: number,
  fromCurrency: string,
  toCurrency: string,
): number {
  const from = (fromCurrency || 'AED').trim().toUpperCase();
  const to = (toCurrency || 'AED').trim().toUpperCase();
  if (from === to) return Number(amount);
  const fromRate = AED_FX_RATES[from] || 1;
  const toRate = AED_FX_RATES[to] || 1;
  const amountInAed = Number(amount) / fromRate;
  const converted = amountInAed * toRate;
  return Number(Math.max(0.5, converted).toFixed(2));
}

export function mapNGeniusStateToPetDropStatus(rawState?: string): PetDropPaymentStatus {
  const state = (rawState || '').trim().toUpperCase();
  if (state === 'PURCHASED' || state === 'CAPTURED' || state === 'AUTHORISED') {
    return 'Paid';
  }
  if (
    state === 'FAILED' ||
    state === 'DECLINED' ||
    state === 'REJECTED' ||
    state === 'CANCELLED' ||
    state === 'EXPIRED'
  ) {
    return 'Failed';
  }
  if (state === 'REVERSED' || state === 'REFUNDED' || state === 'PARTIALLY_REFUNDED') {
    return 'Refunded';
  }
  return 'Awaiting Payment';
}

export function isValidNGeniusOrderRef(orderRef: string): boolean {
  return /^[a-zA-Z0-9_-]{4,128}$/.test(orderRef.trim());
}

function formatNGeniusErrorDetails(rawText: string): string {
  const trimmed = rawText.trim();
  if (!trimmed) return '';
  try {
    const parsed = JSON.parse(trimmed) as {
      message?: string;
      errors?: Array<{ errorCode?: string; message?: string; localizedMessage?: string }>;
    };
    const firstErr = Array.isArray(parsed.errors) ? parsed.errors[0] : undefined;
    const code = firstErr?.errorCode ? `[${firstErr.errorCode}] ` : '';
    const msg =
      firstErr?.message ||
      firstErr?.localizedMessage ||
      parsed.message ||
      trimmed.replace(/\s+/g, ' ').slice(0, 180);
    return `${code}${msg}`.trim();
  } catch {
    return trimmed.replace(/\s+/g, ' ').slice(0, 180);
  }
}

export async function fetchNGeniusSession(
  config: NGeniusConfig,
): Promise<{ accessToken: string; apiBase: string; realmUsed: string }> {
  if (!config.isConfigured) {
    const errorMsg =
      config.apiKeyFormatWarning ||
      config.outletRefFormatWarning ||
      'N-Genius Live API credentials are not configured on the server.';
    throw new Error(errorMsg);
  }

  const requestToken = async (base: string, payload: Record<string, string>) =>
    fetch(`${base}/identity/auth/access-token`, {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.ni-identity.v1+json',
        'Content-Type': 'application/vnd.ni-identity.v1+json',
        Authorization: `Basic ${config.apiKey}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(12000),
    });

  const isSandboxHost = config.sandboxMode || config.apiBase.includes('.sandbox.');

  const defaultRealms = isSandboxHost
    ? [config.realmName || 'ni', 'networkinternational', '']
    : [config.realmName || 'networkinternational', 'ni', 'NetworkInternational', ''];
  const uniqueRealms = Array.from(new Set(defaultRealms.filter(Boolean)));
  // Always include empty realm {} attempt as final fallback
  uniqueRealms.push('');

  const attempts: Array<{ base: string; realm: string }> = uniqueRealms.map((realm) => ({
    base: config.apiBase,
    realm,
  }));

  if (config.apiBase === DEFAULT_NGENIUS_LIVE_BASE) {
    attempts.push({
      base: KSA_NGENIUS_LIVE_BASE,
      realm: config.realmName || 'networkinternational',
    });
  } else if (config.apiBase === DEFAULT_NGENIUS_SANDBOX_BASE) {
    attempts.push({ base: KSA_NGENIUS_SANDBOX_BASE, realm: config.realmName || 'ni' });
  }

  let primaryStatus = 0;
  let primaryErrText = '';

  for (const attempt of attempts) {
    const payload: Record<string, string> = attempt.realm
      ? { realmName: attempt.realm }
      : {};
    const res = await requestToken(attempt.base, payload);
    if (res.ok) {
      const json = (await res.json()) as { access_token?: string };
      if (!json?.access_token) {
        throw new Error('N-Genius identity service returned no access_token.');
      }
      return {
        accessToken: json.access_token,
        apiBase: attempt.base,
        realmUsed: attempt.realm || '(default)',
      };
    }

    const errText = await res.text().catch(() => '');
    if (primaryStatus === 0) {
      primaryStatus = res.status;
      primaryErrText = errText;
    }
    if (res.status !== 400 && res.status !== 404) {
      break;
    }
  }

  // Diagnostic: if Live auth failed with 400/404, check if the configured key is actually a Sandbox key
  if (!isSandboxHost && (primaryStatus === 400 || primaryStatus === 404)) {
    try {
      const sandboxProbe = await requestToken(DEFAULT_NGENIUS_SANDBOX_BASE, { realmName: 'ni' });
      if (sandboxProbe.ok) {
        throw new Error(
          'N-Genius Live authentication failed (HTTP 400): your NGENIUS_API_KEY in AI Studio Secrets is still a SANDBOX key (it authenticated on N-Genius Sandbox instead of Live). Replace NGENIUS_API_KEY and NGENIUS_OUTLET_REF in AI Studio Settings -> Secrets with your LIVE Portal credentials.',
        );
      }
    } catch (probeErr) {
      if (
        probeErr instanceof Error &&
        probeErr.message.includes('still a SANDBOX key')
      ) {
        throw probeErr;
      }
    }
  }

  const details = formatNGeniusErrorDetails(primaryErrText);
  const formatHint = config.apiKeyFormatWarning ? ` ${config.apiKeyFormatWarning}` : '';
  const extraHint =
    !formatHint && (primaryStatus === 400 || primaryStatus === 404)
      ? ` Ensure NGENIUS_API_KEY is your Base64 Service Account API Key (not the Outlet Reference or Secret) from your ${isSandboxHost ? 'N-Genius Sandbox' : 'Live N-Genius'} Portal.`
      : '';
  throw new Error(
    `N-Genius identity auth failed (HTTP ${primaryStatus})${details ? `: ${details}` : ''}.${formatHint}${extraHint}`,
  );
}

export async function fetchNGeniusAccessToken(config: NGeniusConfig): Promise<string> {
  const session = await fetchNGeniusSession(config);
  return session.accessToken;
}

interface RawNGeniusOrderResponse {
  reference?: string;
  state?: string;
  amount?: { currencyCode?: string; value?: number };
  _links?: {
    payment?: { href?: string };
    'cnp:payment-link'?: { href?: string };
    self?: { href?: string };
  };
  _embedded?: {
    payment?: Array<{
      reference?: string;
      state?: string;
      paymentMethod?: {
        name?: string;
        pan?: string;
        cardholderName?: string;
      };
      authResponse?: {
        resultMessage?: string;
        authorizationCode?: string;
        success?: boolean;
      };
    }>;
  };
}

function parseNGeniusOrderResponse(
  data: RawNGeniusOrderResponse,
  fallbackCurrency: string,
  fallbackMinor: number,
): NGeniusOrderResult {
  const paymentObj = data._embedded?.payment?.[0];
  const state = (paymentObj?.state || data.state || 'STARTED').trim().toUpperCase();
  const orderReference = (data.reference || '').trim();
  const paymentUrl = (
    data._links?.payment?.href ||
    data._links?.['cnp:payment-link']?.href ||
    ''
  ).trim();

  return {
    orderReference,
    paymentReference: paymentObj?.reference,
    paymentUrl,
    state,
    mappedStatus: mapNGeniusStateToPetDropStatus(state),
    amountMinor:
      typeof data.amount?.value === 'number' ? data.amount.value : fallbackMinor,
    currency: (data.amount?.currencyCode || fallbackCurrency || 'AED').toUpperCase(),
    cardScheme: paymentObj?.paymentMethod?.name,
    cardPan: paymentObj?.paymentMethod?.pan,
    resultMessage: paymentObj?.authResponse?.resultMessage,
  };
}

export async function createNGeniusOrder(
  input: CreateNGeniusOrderInput,
  configOverride?: NGeniusConfig,
): Promise<NGeniusOrderResult> {
  const config = configOverride || getNGeniusConfig();
  if (!config.isConfigured) {
    throw new Error('N-Genius Live API credentials (NGENIUS_API_KEY & NGENIUS_OUTLET_REF) are missing.');
  }

  const requestedCurrency = (input.currency || 'AED').trim().toUpperCase().slice(0, 3);
  const primaryCurrency = config.currencyOverride || requestedCurrency;
  const primaryAmount = convertSandboxAmount(input.amount, requestedCurrency, primaryCurrency);
  const primaryMinor = toMinorUnits(primaryAmount, primaryCurrency);
  if (primaryMinor <= 0) {
    throw new Error('Order amount must be greater than zero for N-Genius payment.');
  }

  const redirectUrlParsed = new URL(input.redirectUrl);
  if (redirectUrlParsed.protocol !== 'http:' && redirectUrlParsed.protocol !== 'https:') {
    throw new Error('Invalid redirectUrl protocol.');
  }

  const { accessToken, apiBase } = await fetchNGeniusSession(config);

  const merchantAttributes: Record<string, unknown> = {
    redirectUrl: redirectUrlParsed.toString(),
    skipConfirmationPage: false,
  };
  if (input.cancelUrl) {
    const cancelParsed = new URL(input.cancelUrl);
    if (cancelParsed.protocol === 'http:' || cancelParsed.protocol === 'https:') {
      merchantAttributes.cancelUrl = cancelParsed.toString();
    }
  }

  const basePayload: Record<string, unknown> = {
    language: 'en',
    merchantOrderReference: input.orderNumber.slice(0, 128),
    merchantAttributes,
  };

  if (input.customerEmail && input.customerEmail.includes('@')) {
    basePayload.emailAddress = input.customerEmail.trim().slice(0, 254);
  }
  if (input.billingAddress && (input.billingAddress.address1 || input.billingAddress.city)) {
    basePayload.billingAddress = {
      ...(input.billingAddress.firstName ? { firstName: input.billingAddress.firstName.slice(0, 45) } : {}),
      ...(input.billingAddress.lastName ? { lastName: input.billingAddress.lastName.slice(0, 45) } : {}),
      ...(input.billingAddress.address1 ? { address1: input.billingAddress.address1.slice(0, 100) } : {}),
      ...(input.billingAddress.city ? { city: input.billingAddress.city.slice(0, 50) } : {}),
      countryCode: (input.billingAddress.countryCode || 'ARE').slice(0, 3).toUpperCase(),
    };
  }

  const isSandboxHost = config.sandboxMode || apiBase.includes('.sandbox.');
  const attempts: Array<{ currency: string; action: NGeniusAction }> = [
    { currency: primaryCurrency, action: config.action },
  ];

  if (isSandboxHost) {
    const altAction: NGeniusAction = config.action === 'SALE' ? 'PURCHASE' : 'SALE';
    attempts.push({ currency: primaryCurrency, action: altAction });
    if (!config.currencyOverride) {
      const fallbackCurrencies = apiBase.includes('.ksa.')
        ? ['SAR', 'USD', 'EUR', 'GBP', 'AED', 'KWD', 'BHD', 'OMR', 'QAR', 'EGP', 'JOD']
        : ['USD', 'SAR', 'EUR', 'GBP', 'KWD', 'BHD', 'OMR', 'QAR', 'EGP', 'JOD'];
      for (const cur of fallbackCurrencies) {
        if (cur !== primaryCurrency) {
          attempts.push({ currency: cur, action: config.action });
        }
      }
      if (primaryCurrency !== 'USD') attempts.push({ currency: 'USD', action: altAction });
      if (primaryCurrency !== 'SAR') attempts.push({ currency: 'SAR', action: altAction });
      attempts.push({ currency: primaryCurrency, action: 'AUTH' });
    }
  } else {
    const liveActions: NGeniusAction[] = ['SALE', 'AUTH', 'PURCHASE'];
    for (const act of liveActions) {
      if (act !== config.action) {
        attempts.push({ currency: primaryCurrency, action: act });
      }
    }
  }

  let primaryStatus = 0;
  let primaryErrText = '';

  const postOrder = async (payload: Record<string, unknown>, currency: string, minor: number) => {
    const res = await fetch(
      `${apiBase}/transactions/outlets/${encodeURIComponent(config.outletRef)}/orders`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/vnd.ni-payment.v2+json',
          'Content-Type': 'application/vnd.ni-payment.v2+json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15000),
      },
    );

    if (res.ok) {
      const json = (await res.json()) as RawNGeniusOrderResponse;
      const parsed = parseNGeniusOrderResponse(json, currency, minor);
      if (!parsed.orderReference || !parsed.paymentUrl) {
        throw new Error('N-Genius response missing order reference or hosted payment link.');
      }
      return { ok: true as const, parsed };
    }

    const errText = await res.text().catch(() => '');
    return { ok: false as const, status: res.status, errText };
  };

  for (const attempt of attempts) {
    const attemptAmount = convertSandboxAmount(input.amount, requestedCurrency, attempt.currency);
    const attemptMinor = toMinorUnits(attemptAmount, attempt.currency);
    const payload = {
      ...basePayload,
      action: attempt.action,
      amount: {
        currencyCode: attempt.currency,
        value: attemptMinor,
      },
    };

    const result = await postOrder(payload, attempt.currency, attemptMinor);
    if (result.ok) {
      return result.parsed;
    }

    if (primaryStatus === 0) {
      primaryStatus = result.status;
      primaryErrText = result.errText;
    }

    const shouldRetry = isSandboxHost
      ? (result.status === 422 || result.status === 400) &&
        (result.errText.includes('noPaymentMethodsAvailableForCurrency') ||
          result.errText.includes('invalidAction') ||
          result.errText.includes('actionNotAllowed'))
      : result.status === 400 || result.status === 403 || result.status === 422;

    if (!shouldRetry) {
      break;
    }
  }

  // Live fallback with minimal order payload (matches direct API call without redirect/billing fields)
  if (!isSandboxHost && (primaryStatus === 400 || primaryStatus === 422)) {
    for (const act of ['AUTH', 'SALE'] as NGeniusAction[]) {
      const minimalPayload: Record<string, unknown> = {
        action: act,
        amount: {
          currencyCode: primaryCurrency,
          value: primaryMinor,
        },
        language: 'en',
        merchantOrderReference: input.orderNumber.slice(0, 128),
      };
      const fallbackRes = await postOrder(minimalPayload, primaryCurrency, primaryMinor);
      if (fallbackRes.ok) {
        return fallbackRes.parsed;
      }
    }
  }

  const details = formatNGeniusErrorDetails(primaryErrText);
  const outletHint = config.outletRefFormatWarning ? ` ${config.outletRefFormatWarning}` : '';
  const currencyHint =
    !outletHint && primaryErrText.includes('noPaymentMethodsAvailableForCurrency')
      ? ' Confirm that your N-Genius Outlet Reference UUID is linked to an active Ecommerce AED payment channel in your N-Genius Portal.'
      : '';
  throw new Error(
    `N-Genius create order failed (HTTP ${primaryStatus})${details ? `: ${details}` : ''}.${outletHint}${currencyHint}`,
  );
}

export const createNGeniusSandboxOrder = createNGeniusOrder;

export async function getNGeniusOrderStatus(
  orderReference: string,
  configOverride?: NGeniusConfig,
): Promise<NGeniusOrderResult> {
  const config = configOverride || getNGeniusConfig();
  if (!config.isConfigured) {
    throw new Error('N-Genius credentials are not configured on the server.');
  }
  const cleanRef = orderReference.trim();
  if (!isValidNGeniusOrderRef(cleanRef)) {
    throw new Error('Invalid N-Genius order reference format.');
  }

  const { accessToken, apiBase } = await fetchNGeniusSession(config);
  const res = await fetch(
    `${apiBase}/transactions/outlets/${encodeURIComponent(config.outletRef)}/orders/${encodeURIComponent(cleanRef)}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/vnd.ni-payment.v2+json',
        'Content-Type': 'application/vnd.ni-payment.v2+json',
      },
      signal: AbortSignal.timeout(12000),
    },
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const details = formatNGeniusErrorDetails(errText);
    throw new Error(
      `N-Genius order lookup failed (HTTP ${res.status})${details ? `: ${details}` : ''}`,
    );
  }

  const json = (await res.json()) as RawNGeniusOrderResponse;
  return parseNGeniusOrderResponse(json, 'AED', 0);
}

export const getNGeniusSandboxOrderStatus = getNGeniusOrderStatus;
