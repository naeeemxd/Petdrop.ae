import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { createServer as createViteServer } from 'vite';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import {
  DEFAULT_STORE_SETTINGS,
  SEED_COUPONS,
  SEED_PRODUCTS,
} from './src/data/seedCatalog.ts';
import type { Product } from './src/types/petdrop.ts';
import {
  getProductCategoryIds,
  normalizeCategorySelection,
} from './src/utils/catalogHelpers.ts';
import {
  dispatchOrderNotifications,
  type OrderNotificationPayload,
  sendTelegramPrescriptionAlert,
  type PrescriptionNotificationPayload,
} from './src/server/orderNotifications.ts';
import {
  isValidOrderId,
  isValidTrackingNumber,
  lookupMaxExTracking,
  normalizeOrderId,
} from './src/server/maxexTracking.ts';
import {
  createNGeniusSandboxOrder,
  fetchNGeniusSession,
  fromMinorUnits,
  getNGeniusConfig,
  getNGeniusSandboxOrderStatus,
  isValidNGeniusOrderRef,
  mapNGeniusStateToPetDropStatus,
} from './src/server/ngeniusGateway.ts';

dotenv.config();

const PORT = 3000;
const BOOTSTRAP_ADMIN_EMAIL = 'naeemkk10000@gmail.com';
const SIGNING_SECRET =
  process.env.PETDROP_SIGNING_SECRET && process.env.PETDROP_SIGNING_SECRET.length >= 16
    ? process.env.PETDROP_SIGNING_SECRET
    : crypto.randomBytes(32).toString('hex');
const WEBHOOK_SECRET =
  process.env.PAYMENT_WEBHOOK_SECRET && process.env.PAYMENT_WEBHOOK_SECRET.length >= 12
    ? process.env.PAYMENT_WEBHOOK_SECRET
    : crypto.randomBytes(32).toString('hex');

// Initialize Firebase Admin strictly with projectId for ID token verification (works on Starter Tier without IAM)
const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

const PRIVATE_RX_DIR = path.resolve(process.cwd(), 'private_uploads', 'prescriptions');
fs.mkdirSync(PRIVATE_RX_DIR, { recursive: true });

const PRODUCT_UPLOADS_DIR = path.resolve(process.cwd(), 'public_uploads', 'products');
fs.mkdirSync(PRODUCT_UPLOADS_DIR, { recursive: true });

const PRODUCT_IMAGE_MIMES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/pjpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/avif': '.avif',
};

const CANONICAL_MIME: Record<string, string> = {
  'image/jpeg': 'image/jpeg',
  'image/jpg': 'image/jpeg',
  'image/pjpeg': 'image/jpeg',
  'image/png': 'image/png',
  'image/webp': 'image/webp',
  'image/avif': 'image/avif',
};

const EXT_TO_CONTENT_TYPE: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
};

function getFirestoreRestBase(): string {
  return `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents`;
}

async function getStoreTelegramChatIds(): Promise<{ primary?: string; secondary?: string }> {
  try {
    const res = await fetch(`${getFirestoreRestBase()}/settings/store`);
    if (!res.ok) return {};
    const json = (await res.json()) as {
      fields?: {
        telegram_chat_id?: { stringValue?: string };
        telegram_chat_id_2?: { stringValue?: string };
      };
    };
    return {
      primary: json.fields?.telegram_chat_id?.stringValue?.trim() || undefined,
      secondary: json.fields?.telegram_chat_id_2?.stringValue?.trim() || undefined,
    };
  } catch {
    return {};
  }
}

const sentRxTelegramAlerts = new Set<string>();
function shouldSendRxTelegramAlert(rxId: string): boolean {
  if (sentRxTelegramAlerts.has(rxId)) return false;
  sentRxTelegramAlerts.add(rxId);
  setTimeout(() => sentRxTelegramAlerts.delete(rxId), 5 * 60_000);
  return true;
}

async function checkStaffAdminViaFirestore(uid: string, idToken: string): Promise<boolean> {
  try {
    const res = await fetch(`${getFirestoreRestBase()}/admins/${encodeURIComponent(uid)}`, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!res.ok) return false;
    const json = (await res.json()) as {
      fields?: {
        active?: { booleanValue?: boolean };
        role?: { stringValue?: string };
      };
    };
    const active = json.fields?.active?.booleanValue === true;
    const role = json.fields?.role?.stringValue || '';
    return (
      active &&
      ['SUPER_ADMIN', 'STORE_MANAGER', 'INVENTORY_MANAGER', 'ORDER_MANAGER'].includes(role)
    );
  } catch {
    return false;
  }
}

async function persistMediaToFirestore(
  idToken: string,
  mediaId: string,
  payload: {
    file_name: string;
    file_mime: string;
    content_base64: string;
    uploaded_by: string;
    size_bytes: number;
  },
): Promise<boolean> {
  if (!idToken || payload.content_base64.length > 950_000 || payload.size_bytes > 715_000) {
    return false;
  }
  try {
    const res = await fetch(`${getFirestoreRestBase()}/media/${encodeURIComponent(mediaId)}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        fields: {
          id: { stringValue: mediaId },
          file_name: { stringValue: payload.file_name },
          file_mime: { stringValue: payload.file_mime },
          content_base64: { stringValue: payload.content_base64 },
          uploaded_by: { stringValue: payload.uploaded_by },
          size_bytes: { integerValue: String(payload.size_bytes) },
          created_at: { timestampValue: new Date().toISOString() },
        },
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function fetchMediaFromFirestore(mediaId: string): Promise<{
  file_mime: string;
  buffer: Buffer;
} | null> {
  try {
    const res = await fetch(`${getFirestoreRestBase()}/media/${encodeURIComponent(mediaId)}`);
    if (!res.ok) return null;
    const json = (await res.json()) as {
      fields?: {
        file_mime?: { stringValue?: string };
        content_base64?: { stringValue?: string };
      };
    };
    const mime = json.fields?.file_mime?.stringValue || '';
    const base64 = json.fields?.content_base64?.stringValue || '';
    if (!mime || !base64) return null;
    return {
      file_mime: mime,
      buffer: Buffer.from(base64, 'base64'),
    };
  } catch {
    return null;
  }
}

async function fetchPrescriptionFromFirestore(
  rxId: string,
  idToken: string,
): Promise<{ user_id: string; status: string; file_name?: string; file_mime?: string } | null> {
  if (!rxId || !idToken) return null;
  try {
    const res = await fetch(
      `${getFirestoreRestBase()}/prescriptions/${encodeURIComponent(rxId)}`,
      {
        headers: { Authorization: `Bearer ${idToken}` },
      },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      fields?: {
        user_id?: { stringValue?: string };
        status?: { stringValue?: string };
        file_name?: { stringValue?: string };
        file_mime?: { stringValue?: string };
      };
    };
    const userId = json.fields?.user_id?.stringValue || '';
    const status = json.fields?.status?.stringValue || '';
    if (!userId || !status) return null;
    return {
      user_id: userId,
      status,
      file_name: json.fields?.file_name?.stringValue,
      file_mime: json.fields?.file_mime?.stringValue,
    };
  } catch {
    return null;
  }
}

async function persistPrescriptionFileToFirestore(
  idToken: string,
  rxId: string,
  payload: {
    user_id: string;
    file_name: string;
    file_mime: string;
    content_base64: string;
    size_bytes: number;
  },
): Promise<boolean> {
  if (!idToken || payload.content_base64.length > 950_000 || payload.size_bytes > 715_000) {
    return false;
  }
  try {
    const res = await fetch(
      `${getFirestoreRestBase()}/prescription_files/${encodeURIComponent(rxId)}`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fields: {
            id: { stringValue: rxId },
            user_id: { stringValue: payload.user_id },
            file_name: { stringValue: payload.file_name },
            file_mime: { stringValue: payload.file_mime },
            content_base64: { stringValue: payload.content_base64 },
            size_bytes: { integerValue: String(payload.size_bytes) },
            created_at: { timestampValue: new Date().toISOString() },
          },
        }),
      },
    );
    return res.ok;
  } catch {
    return false;
  }
}

async function fetchPrescriptionFileFromFirestore(
  rxId: string,
  idToken: string,
): Promise<{
  user_id: string;
  file_name: string;
  file_mime: string;
  buffer: Buffer;
} | null> {
  if (!rxId || !idToken) return null;
  try {
    const res = await fetch(
      `${getFirestoreRestBase()}/prescription_files/${encodeURIComponent(rxId)}`,
      {
        headers: { Authorization: `Bearer ${idToken}` },
      },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      fields?: {
        user_id?: { stringValue?: string };
        file_name?: { stringValue?: string };
        file_mime?: { stringValue?: string };
        content_base64?: { stringValue?: string };
      };
    };
    const userId = json.fields?.user_id?.stringValue || '';
    const fileMime = json.fields?.file_mime?.stringValue || '';
    const base64 = json.fields?.content_base64?.stringValue || '';
    if (!userId || !fileMime || !base64) return null;
    return {
      user_id: userId,
      file_name: json.fields?.file_name?.stringValue || `${rxId}.jpg`,
      file_mime: fileMime,
      buffer: Buffer.from(base64, 'base64'),
    };
  } catch {
    return null;
  }
}

const runtimeCatalogOverrides = new Map<string, Product>();
const deletedProductIds = new Set<string>();

// In-memory runtime registries for idempotency, payment intents, and rate limiting
const idempotencyRegistry = new Map<string, { status: number; payload: unknown; createdAt: number }>();
const paymentIntents = new Map<
  string,
  {
    intent_id: string;
    order_id: string;
    user_id: string;
    provider: string;
    amount: number;
    currency: string;
    status: string;
    sandbox_mode?: boolean;
    ngenius_configured?: boolean;
    gateway_reference?: string;
    payment_url?: string;
    gateway_state?: string;
    card_scheme?: string;
    card_pan?: string;
    result_message?: string;
    created_at: string;
  }
>();
const prescriptionMetadata = new Map<
  string,
  {
    id: string;
    user_id: string;
    file_name: string;
    file_mime: string;
    storage_path: string;
  }
>();
const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();

interface AuthenticatedRequest extends Request {
  authUser?: {
    uid: string;
    email: string;
    emailVerified: boolean;
    name?: string;
    isAdmin: boolean;
    token: string;
  };
}

function getAllowedOrigins(): string[] {
  const configured = (process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const defaults = [
    'https://petdrop.ae',
    'https://www.petdrop.ae',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ];
  if (process.env.APP_URL) {
    defaults.push(process.env.APP_URL.replace(/\/$/, ''));
  }
  return Array.from(new Set([...defaults, ...configured]));
}

function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'unknown'}:${req.path}`;
    const now = Date.now();
    const bucket = rateLimitBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      rateLimitBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (bucket.count >= maxRequests) {
      return res.status(429).json({
        error: 'rate_limit_exceeded',
        message: 'Too many requests. Please wait a moment before retrying.',
      });
    }
    bucket.count += 1;
    return next();
  };
}

async function verifyFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      error: 'authentication_required',
      message: 'Missing Bearer Firebase ID token.',
    });
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({
      error: 'invalid_token',
      message: 'Empty authentication token.',
    });
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email || '').toLowerCase();
    const emailVerified = Boolean(decoded.email_verified);
    let isAdmin = emailVerified && email === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
    if (!isAdmin && emailVerified) {
      isAdmin = await checkStaffAdminViaFirestore(decoded.uid, token);
    }
    req.authUser = {
      uid: decoded.uid,
      email,
      emailVerified,
      name: decoded.name || email.split('@')[0],
      isAdmin,
      token,
    };
    return next();
  } catch (err) {
    return res.status(401).json({
      error: 'invalid_token',
      message: err instanceof Error ? err.message : 'Firebase token verification failed.',
    });
  }
}

function signPayload(data: unknown): string {
  return crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(JSON.stringify(data))
    .digest('hex');
}

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function getEffectiveProducts(): Product[] {
  const merged = new Map<string, Product>();
  for (const p of SEED_PRODUCTS) {
    if (!deletedProductIds.has(p.id)) {
      merged.set(p.id, p);
    }
  }
  for (const [id, override] of runtimeCatalogOverrides.entries()) {
    if (!deletedProductIds.has(id)) {
      merged.set(id, override);
    }
  }
  return Array.from(merged.values());
}

type FirestoreValue = {
  stringValue?: string;
  booleanValue?: boolean;
  integerValue?: string;
  doubleValue?: number;
  arrayValue?: { values?: FirestoreValue[] };
  mapValue?: { fields?: Record<string, FirestoreValue> };
};

function readFirestoreNumber(val?: FirestoreValue): number {
  if (!val) return 0;
  if (typeof val.doubleValue === 'number') return val.doubleValue;
  if (val.integerValue !== undefined) return Number(val.integerValue) || 0;
  return 0;
}

async function fetchProductFromFirestore(
  productId: string,
  idToken?: string,
): Promise<Product | null> {
  if (!productId || !/^[a-zA-Z0-9_-]{1,128}$/.test(productId)) return null;
  try {
    const res = await fetch(
      `${getFirestoreRestBase()}/products/${encodeURIComponent(productId)}`,
      idToken ? { headers: { Authorization: `Bearer ${idToken}` } } : undefined,
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { fields?: Record<string, FirestoreValue> };
    const f = json.fields;
    if (!f) return null;

    const readSpecMap = (val?: FirestoreValue): Record<string, string> => {
      const fields = val?.mapValue?.fields;
      if (!fields) return {};
      const out: Record<string, string> = {};
      for (const [k, fv] of Object.entries(fields)) {
        const text =
          fv.stringValue ??
          (fv.doubleValue !== undefined
            ? String(fv.doubleValue)
            : fv.integerValue !== undefined
              ? fv.integerValue
              : fv.booleanValue !== undefined
                ? String(fv.booleanValue)
                : '');
        if (k.trim() && text.trim()) {
          out[k.trim()] = text.trim();
        }
      }
      return out;
    };

    const images = (f.images?.arrayValue?.values || [])
      .map((v) => v.stringValue || '')
      .filter(Boolean);
    const variants = (f.variants?.arrayValue?.values || [])
      .map((v) => {
        const vf = v.mapValue?.fields;
        if (!vf) return null;
        const variantImage = vf.image?.stringValue?.trim();
        const variantIngredients = vf.ingredients?.stringValue?.trim();
        const variantSpecs = readSpecMap(vf.specifications);
        return {
          id: vf.id?.stringValue || '',
          label: vf.label?.stringValue || '',
          sku: vf.sku?.stringValue || '',
          price: readFirestoreNumber(vf.price),
          stock: readFirestoreNumber(vf.stock),
          ...(variantImage ? { image: variantImage } : {}),
          ...(variantIngredients ? { ingredients: variantIngredients } : {}),
          ...(Object.keys(variantSpecs).length > 0 ? { specifications: variantSpecs } : {}),
        };
      })
      .filter((v): v is NonNullable<typeof v> => Boolean(v && v.id));

    const categoryIds = (f.category_ids?.arrayValue?.values || [])
      .map((v) => v.stringValue || '')
      .filter(Boolean);
    const primaryCat = f.category_id?.stringValue || categoryIds[0] || '';
    const normalizedCats = normalizeCategorySelection(primaryCat, categoryIds);

    return {
      id: productId,
      name: f.name?.stringValue || 'PetDrop Product',
      slug: f.slug?.stringValue || productId,
      sku: f.sku?.stringValue || productId,
      brand_id: f.brand_id?.stringValue || '',
      category_id: normalizedCats.category_id,
      ...(normalizedCats.category_ids.length > 0 ? { category_ids: normalizedCats.category_ids } : {}),
      pet_type: (f.pet_type?.stringValue as Product['pet_type']) || 'both',
      product_type: (f.product_type?.stringValue as Product['product_type']) || 'food',
      description: f.description?.stringValue || '',
      images,
      price: readFirestoreNumber(f.price),
      variants,
      stock: readFirestoreNumber(f.stock),
      specifications: readSpecMap(f.specifications),
      ingredients: f.ingredients?.stringValue || '',
      prescription_required: Boolean(f.prescription_required?.booleanValue),
      featured: Boolean(f.featured?.booleanValue),
      best_seller: Boolean(f.best_seller?.booleanValue),
      published: f.published?.booleanValue !== false,
      rating: readFirestoreNumber(f.rating),
      review_count: readFirestoreNumber(f.review_count),
    };
  } catch {
    return null;
  }
}

async function resolveCanonicalItem(
  input: {
    product_id: string;
    variant_id?: string;
    quantity: number;
  },
  idToken?: string,
) {
  let product = getEffectiveProducts().find((p) => p.id === input.product_id && p.published);
  if (!product && !deletedProductIds.has(input.product_id)) {
    const fetched = await fetchProductFromFirestore(input.product_id, idToken);
    if (fetched && fetched.published) {
      product = fetched;
      runtimeCatalogOverrides.set(fetched.id, fetched);
    }
  }
  if (!product) {
    return null;
  }
  const quantity = Math.max(1, Math.min(25, Math.floor(Number(input.quantity) || 1)));
  const variant = input.variant_id
    ? product.variants.find((v) => v.id === input.variant_id)
    : product.variants[0];
  const unitPrice = variant ? variant.price : product.price;
  const sku = variant ? variant.sku : product.sku;
  const variantLabel = variant ? variant.label : undefined;

  return {
    product_id: product.id,
    variant_id: variant?.id,
    variant_label: variantLabel,
    sku,
    name: product.name,
    image: variant?.image || product.images[0] || '',
    unit_price: unitPrice,
    quantity,
    line_total: roundCurrency(unitPrice * quantity),
    prescription_required: product.prescription_required,
  };
}

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
    next();
  });

  // Strict CORS
  const allowedOrigins = getAllowedOrigins();
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && (allowedOrigins.includes(origin) || origin.endsWith('.run.app'))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Idempotency-Key');
    }
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    return next();
  });

  app.use(express.json({ limit: '20mb' }));
  app.use('/uploads/products', express.static(PRODUCT_UPLOADS_DIR, { maxAge: '7d' }));

  app.get('/api/v1/media/:id', async (req, res) => {
    const mediaId = String(req.params.id || '').trim();
    if (!/^[a-zA-Z0-9_-]{4,128}$/.test(mediaId)) {
      return res.status(400).json({ error: 'invalid_media_id' });
    }

    for (const [ext, contentType] of Object.entries(EXT_TO_CONTENT_TYPE)) {
      const candidatePath = path.resolve(PRODUCT_UPLOADS_DIR, `${mediaId}${ext}`);
      if (candidatePath.startsWith(PRODUCT_UPLOADS_DIR + path.sep) && fs.existsSync(candidatePath)) {
        res.setHeader('Content-Type', contentType);
        res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
        return res.sendFile(candidatePath);
      }
    }

    const mediaDoc = await fetchMediaFromFirestore(mediaId);
    if (!mediaDoc || mediaDoc.buffer.length === 0) {
      return res.status(404).json({ error: 'media_not_found' });
    }

    const ext = PRODUCT_IMAGE_MIMES[mediaDoc.file_mime.toLowerCase()] || '.jpg';
    const cachePath = path.resolve(PRODUCT_UPLOADS_DIR, `${mediaId}${ext}`);
    if (cachePath.startsWith(PRODUCT_UPLOADS_DIR + path.sep)) {
      try {
        fs.writeFileSync(cachePath, mediaDoc.buffer);
      } catch {
        // Non-fatal disk cache write failure
      }
    }

    res.setHeader('Content-Type', mediaDoc.file_mime);
    res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    return res.send(mediaDoc.buffer);
  });

  // Health & Readiness
  app.get('/api/v1/health/', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'petdrop-api',
      domain: 'petdrop.ae',
      currency: DEFAULT_STORE_SETTINGS.currency_code,
      vat_rate_percent: DEFAULT_STORE_SETTINGS.vat_rate_percent,
      restricted_medicine_sales_enabled: DEFAULT_STORE_SETTINGS.restricted_medicine_sales_enabled,
      timestamp: new Date().toISOString(),
    });
  });

  // Auth identity verification
  app.get('/api/v1/auth/me/', verifyFirebaseAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.authUser });
  });

  // Server-authoritative catalog read endpoints
  app.get('/api/v1/products/', (req, res) => {
    const pet = String(req.query.pet || '');
    const category = String(req.query.category || '');
    const type = String(req.query.type || '');
    const q = String(req.query.q || '').trim().toLowerCase();
    const sort = String(req.query.sort || 'featured');
    let list = getEffectiveProducts().filter((p) => p.published);

    if (pet && pet !== 'all') {
      list = list.filter((p) => p.pet_type === pet || p.pet_type === 'both');
    }
    if (category && category !== 'all') {
      list = list.filter((p) => getProductCategoryIds(p).includes(category));
    }
    if (type && type !== 'all') {
      list = list.filter((p) => p.product_type === type);
    }
    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q),
      );
    }

    if (sort === 'price_asc') list = [...list].sort((a, b) => a.price - b.price);
    else if (sort === 'price_desc') list = [...list].sort((a, b) => b.price - a.price);
    else if (sort === 'rating') list = [...list].sort((a, b) => b.rating - a.rating);
    else if (sort === 'best_selling') {
      list = [...list].sort((a, b) => Number(b.best_seller) - Number(a.best_seller));
    }

    res.json({ count: list.length, results: list });
  });

  // Authoritative Checkout Validation & Server Signature
  app.post(
    '/api/v1/checkout/validate/',
    rateLimit(40, 60_000),
    verifyFirebaseAuth,
    async (req: AuthenticatedRequest, res) => {
      if (!req.authUser?.emailVerified) {
        return res.status(403).json({
          error: 'email_verification_required',
          message: 'Please verify your email address before checking out.',
        });
      }

      const {
        items,
        delivery_method = 'standard',
        coupon_code,
        idempotency_key,
        restricted_medicine_sales_enabled = DEFAULT_STORE_SETTINGS.restricted_medicine_sales_enabled,
        vat_rate_percent = DEFAULT_STORE_SETTINGS.vat_rate_percent,
        free_shipping_threshold = DEFAULT_STORE_SETTINGS.free_shipping_threshold,
        standard_shipping_fee = DEFAULT_STORE_SETTINGS.standard_shipping_fee,
        express_shipping_fee = DEFAULT_STORE_SETTINGS.express_shipping_fee,
        same_day_shipping_fee = DEFAULT_STORE_SETTINGS.same_day_shipping_fee ?? 45,
        prescription_id,
      } = req.body || {};

      if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
        return res.status(400).json({
          error: 'invalid_cart',
          message: 'Cart must contain between 1 and 50 valid items.',
        });
      }

      const idempKey = String(idempotency_key || req.headers['idempotency-key'] || '').trim();
      if (idempKey.length < 8) {
        return res.status(400).json({
          error: 'missing_idempotency_key',
          message: 'Checkout validation requires an idempotency key.',
        });
      }

      const bearerToken = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
      const resolvedItems = await Promise.all(
        items.map((item: { product_id: string; variant_id?: string; quantity: number }) =>
          resolveCanonicalItem(item, bearerToken),
        ),
      );
      const canonicalItems = resolvedItems.filter(
        (x): x is NonNullable<typeof x> => Boolean(x),
      );

      if (canonicalItems.length !== items.length) {
        return res.status(400).json({
          error: 'unavailable_product',
          message: 'One or more products in your cart are unavailable or invalid.',
        });
      }

      const requiresPrescription = canonicalItems.some((item) => item.prescription_required);
      if (requiresPrescription) {
        if (!prescription_id) {
          return res.status(400).json({
            error: 'prescription_required',
            message: 'Please upload a valid veterinary prescription for prescription medicine items.',
          });
        }
        const bearerToken = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
        const rxRecord = await fetchPrescriptionFromFirestore(String(prescription_id), bearerToken);
        const hasApprovedRx =
          Boolean(rxRecord) &&
          rxRecord!.user_id === req.authUser.uid &&
          rxRecord!.status === 'Approved';

        if (!hasApprovedRx && !restricted_medicine_sales_enabled) {
          return res.status(403).json({
            error: 'prescription_approval_required',
            message:
              'Your veterinary prescription must be approved by PetDrop staff before completing checkout.',
          });
        }
      }

      const subtotal = roundCurrency(
        canonicalItems.reduce((sum, item) => sum + item.line_total, 0),
      );

      let discount = 0;
      let appliedCoupon: string | undefined;
      if (coupon_code && typeof coupon_code === 'string') {
        const normalized = coupon_code.trim().toUpperCase();
        const coupon = SEED_COUPONS.find((c) => c.code === normalized && c.active);
        if (!coupon) {
          return res.status(400).json({
            error: 'invalid_coupon',
            message: `Coupon "${normalized}" is invalid or inactive.`,
          });
        }
        if (subtotal < coupon.min_order_amount) {
          return res.status(400).json({
            error: 'coupon_minimum_not_met',
            message: `Minimum order of AED ${coupon.min_order_amount} required for ${coupon.code}.`,
          });
        }
        if (coupon.uses_count >= coupon.max_uses) {
          return res.status(400).json({
            error: 'coupon_limit_reached',
            message: 'This promotional coupon has reached its redemption limit.',
          });
        }
        discount =
          coupon.type === 'percentage'
            ? roundCurrency((subtotal * coupon.value) / 100)
            : roundCurrency(Math.min(subtotal, coupon.value));
        appliedCoupon = coupon.code;
      }

      const parseNonNegativeSetting = (val: unknown, fallback: number) => {
        if (val === undefined || val === null || val === '') return fallback;
        const parsed = Number(val);
        return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
      };

      const safeThreshold = parseNonNegativeSetting(
        free_shipping_threshold,
        DEFAULT_STORE_SETTINGS.free_shipping_threshold,
      );
      const safeStandardFee = parseNonNegativeSetting(
        standard_shipping_fee,
        DEFAULT_STORE_SETTINGS.standard_shipping_fee,
      );
      const safeExpressFee = parseNonNegativeSetting(
        express_shipping_fee,
        DEFAULT_STORE_SETTINGS.express_shipping_fee,
      );
      const safeSameDayFee = parseNonNegativeSetting(
        same_day_shipping_fee,
        DEFAULT_STORE_SETTINGS.same_day_shipping_fee ?? 45,
      );

      const discountedSubtotal = Math.max(0, roundCurrency(subtotal - discount));
      let shippingFee = 0;
      if (delivery_method === 'express') {
        shippingFee = safeExpressFee;
      } else if (delivery_method === 'same_day') {
        shippingFee = safeSameDayFee;
      } else {
        shippingFee = discountedSubtotal >= safeThreshold ? 0 : safeStandardFee;
      }
      shippingFee = roundCurrency(shippingFee);

      const safeVatRate = Math.max(
        0,
        Math.min(30, parseNonNegativeSetting(vat_rate_percent, DEFAULT_STORE_SETTINGS.vat_rate_percent)),
      );
      const taxableBase = roundCurrency(discountedSubtotal + shippingFee);
      const tax = roundCurrency((taxableBase * safeVatRate) / 100);
      const total = roundCurrency(taxableBase + tax);

      const signaturePayload = {
        uid: req.authUser.uid,
        idempotency_key: idempKey,
        items: canonicalItems.map((i) => ({
          product_id: i.product_id,
          sku: i.sku,
          quantity: i.quantity,
          unit_price: i.unit_price,
        })),
        subtotal,
        discount,
        shipping_fee: shippingFee,
        tax,
        total,
        currency: DEFAULT_STORE_SETTINGS.currency_code,
      };
      const server_signature = signPayload(signaturePayload);

      return res.json({
        valid: true,
        requires_prescription: requiresPrescription,
        items: canonicalItems,
        subtotal,
        discount,
        coupon_code: appliedCoupon,
        shipping_fee: shippingFee,
        vat_rate_percent: safeVatRate,
        tax,
        total,
        currency: DEFAULT_STORE_SETTINGS.currency_code,
        server_signature,
      });
    },
  );

  function resolveSafeReturnUrl(
    candidate: unknown,
    req: Request,
    fallbackPath: string,
  ): string {
    const reqOrigin = `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
    const allowedOrigins = new Set([...getAllowedOrigins(), reqOrigin]);
    if (typeof candidate === 'string' && candidate.trim()) {
      try {
        const parsed = new URL(candidate.trim());
        if (
          (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
          allowedOrigins.has(parsed.origin)
        ) {
          return parsed.toString();
        }
      } catch {
        // Ignore invalid URL and use fallback
      }
    }
    return new URL(fallbackPath, reqOrigin).toString();
  }

  // Payment Gateway Configuration Status (never exposes secret keys)
  app.get(
    '/api/v1/payments/config/',
    rateLimit(30, 60_000),
    verifyFirebaseAuth,
    (_req: AuthenticatedRequest, res) => {
      const ngeniusCfg = getNGeniusConfig();
      return res.json({
        provider: 'network_international',
        sandbox_mode: ngeniusCfg.sandboxMode,
        ngenius_configured: ngeniusCfg.isConfigured,
        has_api_key: ngeniusCfg.hasApiKey,
        has_outlet_ref: ngeniusCfg.hasOutletRef,
        api_base: ngeniusCfg.apiBase,
        action: ngeniusCfg.action,
        environment: ngeniusCfg.sandboxMode ? 'sandbox' : 'live',
        currency_override: ngeniusCfg.currencyOverride || null,
        api_key_format_warning: ngeniusCfg.apiKeyFormatWarning || null,
        outlet_ref_format_warning: ngeniusCfg.outletRefFormatWarning || null,
        unused_env_vars: ngeniusCfg.unusedEnvVars || [],
      });
    },
  );

  // Admin-only N-Genius Connection Test (verifies live identity token; only probes order on Sandbox)
  app.post(
    '/api/v1/payments/test-connection/',
    rateLimit(15, 60_000),
    verifyFirebaseAuth,
    async (req: AuthenticatedRequest, res) => {
      if (!req.authUser?.isAdmin) {
        return res.status(403).json({
          error: 'forbidden',
          message: 'Admin privileges required to test payment gateway connectivity.',
        });
      }
      const ngeniusCfg = getNGeniusConfig();
      if (!ngeniusCfg.isConfigured) {
        return res.json({
          connected: false,
          api_base: ngeniusCfg.apiBase,
          sandbox_mode: ngeniusCfg.sandboxMode,
          realm_name: ngeniusCfg.realmName,
          api_key_format_warning: ngeniusCfg.apiKeyFormatWarning || null,
          outlet_ref_format_warning: ngeniusCfg.outletRefFormatWarning || null,
          error:
            ngeniusCfg.apiKeyFormatWarning ||
            ngeniusCfg.outletRefFormatWarning ||
            'NGENIUS_API_KEY and NGENIUS_OUTLET_REF must both be set in AI Studio Secrets.',
        });
      }
      try {
        const session = await fetchNGeniusSession(ngeniusCfg);
        let detectedCurrency: string | undefined;
        let outletVerified = false;

        if (session.apiBase.includes('.sandbox.')) {
          const probeOrder = await createNGeniusSandboxOrder(
            {
              orderNumber: `PROBE-${Date.now().toString().slice(-6)}`,
              amount: 10,
              currency: 'AED',
              redirectUrl: resolveSafeReturnUrl(undefined, req, '/admin'),
            },
            { ...ngeniusCfg, apiBase: session.apiBase },
          );
          detectedCurrency = probeOrder.currency;
          outletVerified = true;
        }

        return res.json({
          connected: true,
          api_base: session.apiBase,
          sandbox_mode: session.apiBase.includes('.sandbox.'),
          realm_name: session.realmUsed || ngeniusCfg.realmName,
          outlet_verified: outletVerified,
          ...(detectedCurrency ? { detected_currency: detectedCurrency } : {}),
          api_key_format_warning: ngeniusCfg.apiKeyFormatWarning || null,
          outlet_ref_format_warning: ngeniusCfg.outletRefFormatWarning || null,
        });
      } catch (err) {
        return res.json({
          connected: false,
          api_base: ngeniusCfg.apiBase,
          sandbox_mode: ngeniusCfg.sandboxMode,
          realm_name: ngeniusCfg.realmName,
          outlet_verified: false,
          api_key_format_warning: ngeniusCfg.apiKeyFormatWarning || null,
          outlet_ref_format_warning: ngeniusCfg.outletRefFormatWarning || null,
          error:
            err instanceof Error
              ? err.message
              : 'N-Genius identity token verification failed.',
        });
      }
    },
  );

  // Payment Intent & Idempotency Layer (COD + Network International N-Genius Sandbox)
  app.post(
    '/api/v1/payments/create/',
    rateLimit(25, 60_000),
    verifyFirebaseAuth,
    async (req: AuthenticatedRequest, res) => {
      const {
        order_id,
        amount,
        currency = 'AED',
        provider = 'cod',
        idempotency_key,
        customer_email,
        redirect_url,
        cancel_url,
        billing_address,
      } = req.body || {};

      if (!order_id || !idempotency_key || typeof amount !== 'number' || amount < 0) {
        return res.status(400).json({
          error: 'invalid_payment_request',
          message: 'order_id, idempotency_key, and non-negative amount are required.',
        });
      }

      const cacheKey = `${req.authUser!.uid}:pay:${idempotency_key}`;
      const existing = idempotencyRegistry.get(cacheKey);
      if (existing) {
        return res.status(existing.status).json(existing.payload);
      }

      const cleanOrderId = String(order_id).trim().slice(0, 64);
      const cleanCurrency = String(currency || 'AED').trim().toUpperCase().slice(0, 8);
      const cleanAmount = roundCurrency(amount);
      const intent_id = `pi_petdrop_${crypto.randomBytes(10).toString('hex')}`;

      if (provider === 'cod') {
        const intentRecord = {
          intent_id,
          order_id: cleanOrderId,
          user_id: req.authUser!.uid,
          provider: 'cod',
          amount: cleanAmount,
          currency: cleanCurrency,
          status: 'Pending',
          sandbox_mode: false,
          ngenius_configured: false,
          created_at: new Date().toISOString(),
        };
        paymentIntents.set(intent_id, intentRecord);
        idempotencyRegistry.set(cacheKey, {
          status: 201,
          payload: intentRecord,
          createdAt: Date.now(),
        });
        return res.status(201).json(intentRecord);
      }

      const ngeniusCfg = getNGeniusConfig();
      const configuredProvider = 'network_international';

      const forceSimulation = Boolean(req.body?.force_simulation);

      if (ngeniusCfg.isConfigured && !forceSimulation) {
        try {
          const rawSafeRedirectUrl = resolveSafeReturnUrl(
            redirect_url,
            req,
            `/checkout?payment_return=ngenius&order_number=${encodeURIComponent(cleanOrderId)}&intent_id=${encodeURIComponent(intent_id)}`,
          );
          const safeRedirectUrlObj = new URL(rawSafeRedirectUrl);
          if (!safeRedirectUrlObj.searchParams.has('intent_id')) {
            safeRedirectUrlObj.searchParams.set('intent_id', intent_id);
          }
          const safeRedirectUrl = safeRedirectUrlObj.toString();
          const safeCancelUrl = resolveSafeReturnUrl(
            cancel_url,
            req,
            `/checkout?payment_return=cancelled&order_number=${encodeURIComponent(cleanOrderId)}`,
          );

          const ngeniusOrder = await createNGeniusSandboxOrder(
            {
              orderNumber: cleanOrderId,
              amount: cleanAmount,
              currency: cleanCurrency,
              customerEmail:
                typeof customer_email === 'string' && customer_email.includes('@')
                  ? customer_email
                  : req.authUser!.email,
              redirectUrl: safeRedirectUrl,
              cancelUrl: safeCancelUrl,
              billingAddress:
                billing_address && typeof billing_address === 'object'
                  ? (billing_address as {
                      firstName?: string;
                      lastName?: string;
                      address1?: string;
                      city?: string;
                      countryCode?: string;
                    })
                  : undefined,
            },
            ngeniusCfg,
          );

          const intentRecord = {
            intent_id,
            order_id: cleanOrderId,
            user_id: req.authUser!.uid,
            provider: 'network_international',
            amount: cleanAmount,
            currency: cleanCurrency,
            gateway_currency: ngeniusOrder.currency,
            gateway_amount: fromMinorUnits(ngeniusOrder.amountMinor, ngeniusOrder.currency),
            status: ngeniusOrder.mappedStatus,
            sandbox_mode: ngeniusCfg.sandboxMode,
            ngenius_configured: true,
            gateway_reference: ngeniusOrder.orderReference,
            payment_url: ngeniusOrder.paymentUrl,
            gateway_state: ngeniusOrder.state,
            created_at: new Date().toISOString(),
          };
          paymentIntents.set(intent_id, intentRecord);
          idempotencyRegistry.set(cacheKey, {
            status: 201,
            payload: intentRecord,
            createdAt: Date.now(),
          });
          return res.status(201).json(intentRecord);
        } catch (err) {
          console.warn(
            'N-Genius order creation failed:',
            err instanceof Error ? err.message : 'gateway error',
          );
          return res.status(502).json({
            error: 'ngenius_gateway_error',
            message:
              err instanceof Error
                ? err.message
                : 'Failed to create N-Genius payment link.',
            can_fallback_to_simulation: true,
            can_switch_to_cod: true,
          });
        }
      }

      // Fallback local Test Simulation when NGENIUS_API_KEY / NGENIUS_OUTLET_REF are not yet set
      const simRef = `ng_sim_${crypto.randomBytes(6).toString('hex')}`;
      const intentRecord = {
        intent_id,
        order_id: cleanOrderId,
        user_id: req.authUser!.uid,
        provider: configuredProvider,
        amount: cleanAmount,
        currency: cleanCurrency,
        status: 'Awaiting Payment',
        sandbox_mode: ngeniusCfg.sandboxMode,
        ngenius_configured: false,
        gateway_reference: simRef,
        gateway_state: 'TEST_SIMULATION_READY',
        created_at: new Date().toISOString(),
      };
      paymentIntents.set(intent_id, intentRecord);
      idempotencyRegistry.set(cacheKey, {
        status: 201,
        payload: intentRecord,
        createdAt: Date.now(),
      });

      return res.status(201).json(intentRecord);
    },
  );

  app.post(
    '/api/v1/payments/verify/',
    rateLimit(30, 60_000),
    verifyFirebaseAuth,
    async (req: AuthenticatedRequest, res) => {
      const { intent_id, gateway_reference, simulated_outcome } = req.body || {};
      let intent = intent_id ? paymentIntents.get(String(intent_id)) : undefined;

      if (!intent && typeof gateway_reference === 'string' && gateway_reference.trim()) {
        const refNeedle = gateway_reference.trim();
        for (const candidate of paymentIntents.values()) {
          if (candidate.gateway_reference === refNeedle) {
            intent = candidate;
            break;
          }
        }
      }

      if (!intent || (intent.user_id !== req.authUser!.uid && !req.authUser!.isAdmin)) {
        return res.status(404).json({
          error: 'intent_not_found',
          message: 'Payment intent not found for this account.',
        });
      }

      const ngeniusCfg = getNGeniusConfig();

      // Live N-Genius Sandbox status check when credentials are configured
      if (
        intent.provider !== 'cod' &&
        ngeniusCfg.isConfigured &&
        (typeof gateway_reference === 'string' || intent.gateway_reference)
      ) {
        const lookupRef = String(gateway_reference || intent.gateway_reference || '').trim();
        if (isValidNGeniusOrderRef(lookupRef)) {
          try {
            const ngStatus = await getNGeniusSandboxOrderStatus(lookupRef, ngeniusCfg);
            intent.gateway_reference = ngStatus.orderReference || lookupRef;
            intent.gateway_state = ngStatus.state;
            intent.status = ngStatus.mappedStatus;
            intent.card_scheme = ngStatus.cardScheme;
            intent.card_pan = ngStatus.cardPan;
            intent.result_message = ngStatus.resultMessage;

            return res.json({
              verified: true,
              intent_id: intent.intent_id,
              order_id: intent.order_id,
              status: intent.status,
              provider: intent.provider,
              sandbox_mode: ngeniusCfg.sandboxMode,
              ngenius_configured: true,
              gateway_reference: intent.gateway_reference,
              gateway_state: intent.gateway_state,
              card_scheme: intent.card_scheme,
              card_pan: intent.card_pan,
              result_message: intent.result_message,
              note: `Verified status from N-Genius Online (${ngStatus.state}).`,
            });
          } catch (err) {
            return res.status(502).json({
              error: 'ngenius_verify_error',
              message:
                err instanceof Error ? err.message : 'Unable to verify N-Genius order status.',
            });
          }
        }
      }

      // Local test simulation when NGENIUS_API_KEY is not yet configured
      if (
        intent.provider !== 'cod' &&
        !ngeniusCfg.isConfigured &&
        (simulated_outcome === 'approve' || simulated_outcome === 'decline')
      ) {
        intent.status = simulated_outcome === 'approve' ? 'Paid' : 'Failed';
        intent.gateway_state =
          simulated_outcome === 'approve'
            ? 'SANDBOX_SIMULATED_PURCHASED'
            : 'SANDBOX_SIMULATED_DECLINED';
        intent.result_message =
          simulated_outcome === 'approve'
            ? 'Approved in local N-Genius test simulator.'
            : 'Declined in local N-Genius test simulator.';
      }

      return res.json({
        verified: true,
        intent_id: intent.intent_id,
        order_id: intent.order_id,
        status: intent.status,
        provider: intent.provider,
        sandbox_mode: Boolean(intent.sandbox_mode),
        ngenius_configured: Boolean(intent.ngenius_configured),
        gateway_reference: intent.gateway_reference,
        gateway_state: intent.gateway_state,
        card_scheme: intent.card_scheme,
        card_pan: intent.card_pan,
        result_message: intent.result_message,
        note:
          intent.provider === 'cod'
            ? 'Cash on Delivery confirmed.'
            : intent.ngenius_configured
              ? `N-Genius Online status: ${intent.gateway_state || intent.status}.`
              : 'Add Live NGENIUS_API_KEY & NGENIUS_OUTLET_REF on server for real N-Genius Hosted Payment Links.',
      });
    },
  );

  // Verified Payment Webhook Endpoint (HMAC-SHA256 + N-Genius Webhook Secret verification)
  app.post('/api/v1/payments/webhook/', rateLimit(60, 60_000), (req, res) => {
    const petdropSig = String(req.headers['x-petdrop-signature'] || '');
    const ngeniusHeaderSecret = String(req.headers['x-ngenius-webhook-secret'] || '');
    const configuredNgeniusWebhookSecret = (process.env.PAYMENT_WEBHOOK_SECRET || '').trim();

    let authorized = false;

    if (
      configuredNgeniusWebhookSecret &&
      ngeniusHeaderSecret &&
      ngeniusHeaderSecret.length === configuredNgeniusWebhookSecret.length &&
      crypto.timingSafeEqual(
        Buffer.from(ngeniusHeaderSecret),
        Buffer.from(configuredNgeniusWebhookSecret),
      )
    ) {
      authorized = true;
    } else if (petdropSig) {
      const expected = crypto
        .createHmac('sha256', WEBHOOK_SECRET)
        .update(JSON.stringify(req.body || {}))
        .digest('hex');

      const sigBuf = Buffer.from(petdropSig);
      const expBuf = Buffer.from(expected);
      if (sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf)) {
        authorized = true;
      } else {
        return res.status(403).json({ error: 'invalid_webhook_signature' });
      }
    }

    if (!authorized) {
      return res.status(401).json({ error: 'missing_signature' });
    }

    const { intent_id, event_type, eventName, order } = req.body || {};
    const orderRef = typeof order?.reference === 'string' ? order.reference.trim() : '';

    let intent = intent_id ? paymentIntents.get(String(intent_id)) : undefined;
    if (!intent && orderRef) {
      for (const candidate of paymentIntents.values()) {
        if (candidate.gateway_reference === orderRef) {
          intent = candidate;
          break;
        }
      }
    }

    if (intent) {
      if (event_type === 'payment.succeeded') {
        intent.status = 'Paid';
      } else if (event_type === 'payment.failed') {
        intent.status = 'Failed';
      } else if (typeof eventName === 'string' && eventName.trim()) {
        const cleanEvent = eventName.trim().toUpperCase();
        intent.gateway_state = cleanEvent;
        intent.status = mapNGeniusStateToPetDropStatus(cleanEvent);
      }
    }
    return res.json({ received: true });
  });

  // Private Prescription Upload & Signed Download URL Issuance
  app.post(
    '/api/v1/prescriptions/upload/',
    rateLimit(15, 60_000),
    verifyFirebaseAuth,
    async (req: AuthenticatedRequest, res) => {
      if (!req.authUser?.emailVerified) {
        return res.status(403).json({ error: 'email_verification_required' });
      }
      const {
        file_name,
        file_mime,
        content_base64,
        pet_name,
        pet_species,
        clinic_name,
        product_name,
        order_number,
        customer_name,
        customer_phone,
        telegram_chat_id,
        telegram_chat_id_2,
        telegram_chat_ids,
      } = req.body || {};
      const allowedMimes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/avif'];
      if (!allowedMimes.includes(String(file_mime || ''))) {
        return res.status(400).json({
          error: 'invalid_file_type',
          message: 'Allowed formats: PDF, JPG, PNG, WebP, or AVIF.',
        });
      }
      if (typeof content_base64 !== 'string' || content_base64.length < 16) {
        return res.status(400).json({ error: 'invalid_file_payload' });
      }

      const rawBase64 = content_base64.includes(',')
        ? content_base64.split(',')[1]
        : content_base64;
      const buffer = Buffer.from(rawBase64, 'base64');
      if (buffer.length === 0 || buffer.length > 10 * 1024 * 1024) {
        return res.status(400).json({
          error: 'file_size_exceeded',
          message: 'Prescription documents must be between 1 byte and 10 MB.',
        });
      }

      const rxId = `rx_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
      const safeOriginal = path.basename(String(file_name || 'prescription.pdf')).replace(/[^a-zA-Z0-9._-]/g, '_');
      const storedFilename = `${rxId}_${safeOriginal}`;
      const resolvedPath = path.resolve(PRIVATE_RX_DIR, storedFilename);
      if (!resolvedPath.startsWith(PRIVATE_RX_DIR + path.sep)) {
        return res.status(400).json({ error: 'invalid_path' });
      }

      fs.writeFileSync(resolvedPath, buffer);
      prescriptionMetadata.set(rxId, {
        id: rxId,
        user_id: req.authUser.uid,
        file_name: safeOriginal,
        file_mime: String(file_mime),
        storage_path: resolvedPath,
      });

      const bearerToken = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
      await persistPrescriptionFileToFirestore(bearerToken, rxId, {
        user_id: req.authUser.uid,
        file_name: safeOriginal,
        file_mime: String(file_mime),
        content_base64: rawBase64,
        size_bytes: buffer.length,
      });

      let telegramSent = false;
      let telegramChatIds: string[] = [];
      if (shouldSendRxTelegramAlert(rxId)) {
        try {
          const storeChatIds = await getStoreTelegramChatIds();
          const targetChatIds =
            Array.isArray(telegram_chat_ids) || typeof telegram_chat_ids === 'string'
              ? telegram_chat_ids
              : typeof telegram_chat_id === 'string'
                ? telegram_chat_id
                : storeChatIds.primary;
          const targetChatId2 =
            typeof telegram_chat_id_2 === 'string' ? telegram_chat_id_2 : storeChatIds.secondary;

          const tgRes = await sendTelegramPrescriptionAlert(
            {
              prescription_id: rxId,
              pet_name: typeof pet_name === 'string' ? pet_name : undefined,
              pet_species: typeof pet_species === 'string' ? pet_species : undefined,
              clinic_name: typeof clinic_name === 'string' ? clinic_name : undefined,
              product_name: typeof product_name === 'string' ? product_name : undefined,
              order_number: typeof order_number === 'string' ? order_number : undefined,
              file_name: safeOriginal,
              file_mime: String(file_mime),
              file_size_bytes: buffer.length,
              customer_name:
                typeof customer_name === 'string' && customer_name.trim()
                  ? customer_name.trim()
                  : req.authUser.name || 'PetDrop Customer',
              customer_email: req.authUser.email,
              customer_phone: typeof customer_phone === 'string' ? customer_phone : undefined,
              user_id: req.authUser.uid,
            },
            {
              chatIds: targetChatIds,
              additionalChatId: targetChatId2,
            },
          );
          telegramSent = tgRes.sent;
          telegramChatIds = tgRes.chat_ids;
        } catch (err) {
          console.warn('Prescription upload Telegram alert error:', err);
        }
      }

      return res.status(201).json({
        id: rxId,
        file_name: safeOriginal,
        file_mime: String(file_mime),
        file_size_bytes: buffer.length,
        private_storage_ref: `private://prescriptions/${storedFilename}`,
        telegram_sent: telegramSent,
        telegram_chat_ids: telegramChatIds,
      });
    },
  );

  // Prescription Upload Notification Endpoint (Telegram Alert to configured chat IDs)
  app.post(
    '/api/v1/notifications/prescription/',
    rateLimit(25, 60_000),
    verifyFirebaseAuth,
    async (req: AuthenticatedRequest, res) => {
      if (!req.authUser?.emailVerified) {
        return res.status(403).json({
          error: 'email_verification_required',
          message: 'Please verify your email before dispatching notifications.',
        });
      }
      const {
        prescription_id,
        pet_name,
        pet_species,
        clinic_name,
        product_name,
        order_number,
        file_name,
        file_mime,
        file_size_bytes,
        customer_name,
        customer_phone,
        telegram_chat_id,
        telegram_chat_id_2,
        telegram_chat_ids,
      } = req.body || {};

      const cleanRxId = String(prescription_id || '').trim();
      if (!cleanRxId) {
        return res.status(400).json({ error: 'missing_prescription_id' });
      }

      if (!shouldSendRxTelegramAlert(cleanRxId)) {
        return res.json({
          mode: 'telegram_bot',
          sent: true,
          sent_count: 1,
          total_recipients: 1,
          chat_ids: [],
          deduplicated: true,
        });
      }

      const storeChatIds = await getStoreTelegramChatIds();
      const targetChatIds =
        Array.isArray(telegram_chat_ids) || typeof telegram_chat_ids === 'string'
          ? telegram_chat_ids
          : typeof telegram_chat_id === 'string'
            ? telegram_chat_id
            : storeChatIds.primary;
      const targetChatId2 =
        typeof telegram_chat_id_2 === 'string' ? telegram_chat_id_2 : storeChatIds.secondary;

      const result = await sendTelegramPrescriptionAlert(
        {
          prescription_id: cleanRxId,
          pet_name: typeof pet_name === 'string' ? pet_name : undefined,
          pet_species: typeof pet_species === 'string' ? pet_species : undefined,
          clinic_name: typeof clinic_name === 'string' ? clinic_name : undefined,
          product_name: typeof product_name === 'string' ? product_name : undefined,
          order_number: typeof order_number === 'string' ? order_number : undefined,
          file_name: typeof file_name === 'string' ? file_name : undefined,
          file_mime: typeof file_mime === 'string' ? file_mime : undefined,
          file_size_bytes: Number(file_size_bytes) || undefined,
          customer_name:
            typeof customer_name === 'string' && customer_name.trim()
              ? customer_name.trim()
              : req.authUser.name || 'PetDrop Customer',
          customer_email: req.authUser.email,
          customer_phone: typeof customer_phone === 'string' ? customer_phone : undefined,
          user_id: req.authUser.uid,
        },
        {
          chatIds: targetChatIds,
          additionalChatId: targetChatId2,
        },
      );

      return res.json(result);
    },
  );

  app.get(
    '/api/v1/prescriptions/:id/signed-url/',
    verifyFirebaseAuth,
    async (req: AuthenticatedRequest, res) => {
      const rxId = String(req.params.id || '').trim();
      let rx = prescriptionMetadata.get(rxId);
      const bearerToken = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();

      if (!rx) {
        const rxRecord = await fetchPrescriptionFromFirestore(rxId, bearerToken);
        const prefix = `${rxId}_`;
        const diskMatch = fs
          .readdirSync(PRIVATE_RX_DIR)
          .find((entry) => entry.startsWith(prefix));
        if (diskMatch && (rxRecord || req.authUser!.isAdmin)) {
          const storagePath = path.resolve(PRIVATE_RX_DIR, diskMatch);
          if (storagePath.startsWith(PRIVATE_RX_DIR + path.sep)) {
            const diskExt = path.extname(diskMatch).toLowerCase();
            const inferredMime =
              diskExt === '.pdf'
                ? 'application/pdf'
                : EXT_TO_CONTENT_TYPE[diskExt] || 'image/jpeg';
            rx = {
              id: rxId,
              user_id: rxRecord?.user_id || req.authUser!.uid,
              file_name: rxRecord?.file_name || diskMatch.slice(prefix.length),
              file_mime: rxRecord?.file_mime || inferredMime,
              storage_path: storagePath,
            };
            prescriptionMetadata.set(rxId, rx);
          }
        }
      }

      if (!rx) {
        const firestoreFile = await fetchPrescriptionFileFromFirestore(rxId, bearerToken);
        if (firestoreFile && firestoreFile.buffer.length > 0) {
          const safeOriginal = path
            .basename(firestoreFile.file_name || `${rxId}.jpg`)
            .replace(/[^a-zA-Z0-9._-]/g, '_');
          const storagePath = path.resolve(PRIVATE_RX_DIR, `${rxId}_${safeOriginal}`);
          if (storagePath.startsWith(PRIVATE_RX_DIR + path.sep)) {
            try {
              fs.writeFileSync(storagePath, firestoreFile.buffer);
            } catch {
              // ignore disk cache error
            }
            rx = {
              id: rxId,
              user_id: firestoreFile.user_id,
              file_name: safeOriginal,
              file_mime: firestoreFile.file_mime,
              storage_path: storagePath,
            };
            prescriptionMetadata.set(rxId, rx);
          }
        }
      }

      if (!rx) {
        return res.status(404).json({
          error: 'prescription_document_not_found',
          message: 'Prescription file could not be found on server storage.',
        });
      }
      if (rx.user_id !== req.authUser!.uid && !req.authUser!.isAdmin) {
        return res.status(403).json({ error: 'forbidden' });
      }
      const exp = Date.now() + 5 * 60 * 1000;
      const sig = signPayload({ id: rx.id, uid: req.authUser!.uid, exp });
      return res.json({
        signed_url: `/api/v1/prescriptions/${rx.id}/file/?exp=${exp}&uid=${encodeURIComponent(req.authUser!.uid)}&sig=${sig}`,
        expires_at: new Date(exp).toISOString(),
      });
    },
  );

  app.get('/api/v1/prescriptions/:id/file/', (req, res) => {
    const rx = prescriptionMetadata.get(req.params.id);
    const exp = Number(req.query.exp || 0);
    const uid = String(req.query.uid || '');
    const sig = String(req.query.sig || '');
    if (!rx || Date.now() > exp) {
      return res.status(403).json({ error: 'expired_or_missing_document' });
    }
    const expected = signPayload({ id: rx.id, uid, exp });
    if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
      return res.status(403).json({ error: 'invalid_signed_url' });
    }
    if (!rx.storage_path.startsWith(PRIVATE_RX_DIR + path.sep) || !fs.existsSync(rx.storage_path)) {
      return res.status(404).json({ error: 'file_missing' });
    }
    res.setHeader('Content-Type', rx.file_mime);
    res.setHeader('Content-Disposition', `inline; filename="${rx.file_name}"`);
    return res.sendFile(rx.storage_path);
  });

  // Admin Product Image Upload & Catalog Pricing Sync
  app.post(
    '/api/v1/admin/products/upload-image/',
    rateLimit(30, 60_000),
    verifyFirebaseAuth,
    async (req: AuthenticatedRequest, res) => {
      if (!req.authUser?.emailVerified) {
        return res.status(403).json({
          error: 'email_verification_required',
          message: 'Verify your account email before uploading product or category images.',
        });
      }
      if (!req.authUser?.isAdmin) {
        return res.status(403).json({
          error: 'admin_required',
          message: 'Verified PetDrop admin authorization is required to upload product images.',
        });
      }

      const { file_name, file_mime, content_base64 } = req.body || {};
      const rawMime = String(file_mime || '').trim().toLowerCase();
      const canonicalExt = PRODUCT_IMAGE_MIMES[rawMime];
      const canonicalMime = CANONICAL_MIME[rawMime];
      if (!canonicalExt || !canonicalMime) {
        return res.status(400).json({
          error: 'invalid_image_type',
          message: 'Allowed image formats: JPG, PNG, WebP, or AVIF.',
        });
      }

      if (typeof content_base64 !== 'string' || content_base64.length < 16) {
        return res.status(400).json({
          error: 'invalid_image_payload',
          message: 'Missing base64 image payload.',
        });
      }

      const rawBase64 = content_base64.includes(',')
        ? content_base64.split(',')[1]
        : content_base64;
      const buffer = Buffer.from(rawBase64, 'base64');
      if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
        return res.status(400).json({
          error: 'image_size_exceeded',
          message: 'Product images must be between 1 byte and 5 MB.',
        });
      }

      const rawBase = path
        .basename(String(file_name || 'product'), path.extname(String(file_name || 'product')))
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 40) || 'product';
      const mediaId = `med_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
      const diskFilename = `${mediaId}${canonicalExt}`;
      const resolvedPath = path.resolve(PRODUCT_UPLOADS_DIR, diskFilename);
      if (!resolvedPath.startsWith(PRODUCT_UPLOADS_DIR + path.sep)) {
        return res.status(400).json({ error: 'invalid_path' });
      }

      fs.writeFileSync(resolvedPath, buffer);
      const safeName = `${rawBase}${canonicalExt}`;
      const persistedToFirestore = await persistMediaToFirestore(req.authUser.token, mediaId, {
        file_name: safeName,
        file_mime: canonicalMime,
        content_base64: rawBase64,
        uploaded_by: req.authUser.uid,
        size_bytes: buffer.length,
      });

      return res.status(201).json({
        url: persistedToFirestore ? `/api/v1/media/${mediaId}` : `/uploads/products/${diskFilename}`,
        file_name: safeName,
        file_mime: canonicalMime,
        file_size_bytes: buffer.length,
      });
    },
  );

  app.post(
    '/api/v1/admin/catalog/sync/',
    rateLimit(60, 60_000),
    verifyFirebaseAuth,
    (req: AuthenticatedRequest, res) => {
      if (!req.authUser?.isAdmin) {
        return res.status(403).json({ error: 'admin_required' });
      }
      const product = req.body?.product as Product | undefined;
      if (!product || typeof product.id !== 'string' || typeof product.price !== 'number') {
        return res.status(400).json({ error: 'invalid_product_payload' });
      }
      deletedProductIds.delete(product.id);
      const normalizedCats = normalizeCategorySelection(product.category_id, product.category_ids);
      runtimeCatalogOverrides.set(product.id, {
        ...product,
        category_id: normalizedCats.category_id,
        category_ids: normalizedCats.category_ids,
      });
      return res.json({ synced: true, id: product.id });
    },
  );

  app.post(
    '/api/v1/admin/catalog/delete/',
    rateLimit(60, 60_000),
    verifyFirebaseAuth,
    (req: AuthenticatedRequest, res) => {
      if (!req.authUser?.isAdmin) {
        return res.status(403).json({ error: 'admin_required' });
      }
      const productId = typeof req.body?.product_id === 'string' ? req.body.product_id.trim() : '';
      if (!productId) {
        return res.status(400).json({ error: 'invalid_product_id' });
      }
      runtimeCatalogOverrides.delete(productId);
      deletedProductIds.add(productId);
      return res.json({ deleted: true, id: productId });
    },
  );

  // Notification Dispatch Endpoint (SMTP/Resend Email + Telegram Bot Order Alerts)
  app.post(
    '/api/v1/notifications/dispatch/',
    rateLimit(20, 60_000),
    verifyFirebaseAuth,
    async (req: AuthenticatedRequest, res) => {
      if (!req.authUser?.emailVerified) {
        return res.status(403).json({
          error: 'email_verification_required',
          message: 'Please verify your email before dispatching order notifications.',
        });
      }
      const {
        recipient_email,
        subject,
        event_type,
        order,
        telegram_chat_id,
        telegram_chat_id_2,
        telegram_chat_ids,
      } = req.body || {};
      const result = await dispatchOrderNotifications({
        authenticatedEmail: req.authUser.email,
        isAdmin: req.authUser.isAdmin,
        requestedRecipientEmail:
          typeof recipient_email === 'string' ? recipient_email : undefined,
        subject: typeof subject === 'string' ? subject : undefined,
        eventType: typeof event_type === 'string' ? event_type : undefined,
        order:
          order && typeof order === 'object'
            ? (order as OrderNotificationPayload)
            : undefined,
        defaultAdminEmail: BOOTSTRAP_ADMIN_EMAIL,
        telegramChatIds:
          Array.isArray(telegram_chat_ids) || typeof telegram_chat_ids === 'string'
            ? telegram_chat_ids
            : typeof telegram_chat_id === 'string'
              ? telegram_chat_id
              : undefined,
        telegramChatId2:
          typeof telegram_chat_id_2 === 'string' ? telegram_chat_id_2 : undefined,
      });
      return res.json(result);
    },
  );

  // Reverse Geocoding Proxy for Checkout Location Picker (Current GPS / Google Map Pin)
  app.post(
    '/api/v1/maps/reverse-geocode/',
    rateLimit(30, 60_000),
    verifyFirebaseAuth,
    async (req: AuthenticatedRequest, res) => {
      const lat = Number(req.body?.lat);
      const lng = Number(req.body?.lng);
      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
      ) {
        return res.status(400).json({
          error: 'invalid_coordinates',
          message: 'Valid latitude (-90 to 90) and longitude (-180 to 180) are required.',
        });
      }

      const mapsApiKey = (
        process.env.VITE_GOOGLE_MAPS_API_KEY ||
        process.env.GOOGLE_MAPS_API_KEY ||
        ''
      ).trim();

      const normalizeUaeEmirate = (raw: string): string => {
        const val = raw.toLowerCase();
        if (val.includes('dubai')) return 'Dubai';
        if (val.includes('abu dhabi') || val.includes('abudhabi')) return 'Abu Dhabi';
        if (val.includes('sharjah')) return 'Sharjah';
        if (val.includes('ajman')) return 'Ajman';
        if (val.includes('umm al quwain') || val.includes('umm al-quwain') || val.includes('quwain')) {
          return 'Umm Al Quwain';
        }
        if (val.includes('ras al khaimah') || val.includes('ras al-khaimah') || val.includes('khaimah')) {
          return 'Ras Al Khaimah';
        }
        if (val.includes('fujairah')) return 'Fujairah';
        return '';
      };

      const estimateUaeFallback = (latitude: number, longitude: number) => {
        const isInUae = latitude >= 22.4 && latitude <= 26.5 && longitude >= 51.4 && longitude <= 56.6;
        if (!isInUae) {
          return {
            found: true,
            resolved_by: 'coordinates_fallback' as const,
            country: 'United Arab Emirates',
            emirate: 'Dubai',
            city: '',
            area: '',
            street: '',
            building: '',
            postal_code: '',
            formatted_address: `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`,
            lat: latitude,
            lng: longitude,
          };
        }
        const hubs: Array<{ emirate: string; city: string; lat: number; lng: number }> = [
          { emirate: 'Dubai', city: 'Dubai', lat: 25.2048, lng: 55.2708 },
          { emirate: 'Abu Dhabi', city: 'Abu Dhabi', lat: 24.4539, lng: 54.3773 },
          { emirate: 'Sharjah', city: 'Sharjah', lat: 25.3463, lng: 55.4209 },
          { emirate: 'Ajman', city: 'Ajman', lat: 25.4052, lng: 55.5136 },
          { emirate: 'Umm Al Quwain', city: 'Umm Al Quwain', lat: 25.5647, lng: 55.5552 },
          { emirate: 'Ras Al Khaimah', city: 'Ras Al Khaimah', lat: 25.7895, lng: 55.9432 },
          { emirate: 'Fujairah', city: 'Fujairah', lat: 25.1288, lng: 56.3265 },
        ];
        let nearest = hubs[0];
        let bestDist = Infinity;
        for (const hub of hubs) {
          const d = (hub.lat - latitude) ** 2 + (hub.lng - longitude) ** 2;
          if (d < bestDist) {
            bestDist = d;
            nearest = hub;
          }
        }
        return {
          found: true,
          resolved_by: 'coordinates_fallback' as const,
          country: 'United Arab Emirates',
          emirate: nearest.emirate,
          city: nearest.city,
          area: '',
          street: '',
          building: '',
          postal_code: '',
          formatted_address: `${nearest.city}, ${nearest.emirate}, United Arab Emirates (${latitude.toFixed(5)}, ${longitude.toFixed(5)})`,
          lat: latitude,
          lng: longitude,
        };
      };

      interface RawComponent {
        longText?: string;
        shortText?: string;
        long_name?: string;
        short_name?: string;
        types?: string[];
      }

      const mapComponents = (
        components: RawComponent[],
        formattedAddress: string,
        placeId?: string,
      ) => {
        const findByTypes = (wanted: string[]): string => {
          for (const type of wanted) {
            const match = components.find((c) => Array.isArray(c.types) && c.types.includes(type));
            if (match) {
              return (match.longText || match.long_name || match.shortText || match.short_name || '').trim();
            }
          }
          return '';
        };

        const streetNumber = findByTypes(['street_number']);
        const route = findByTypes(['route']);
        const premise = findByTypes(['premise', 'subpremise']);
        const area = findByTypes([
          'sublocality_level_1',
          'sublocality',
          'neighborhood',
          'administrative_area_level_3',
        ]);
        const city = findByTypes(['locality', 'postal_town', 'administrative_area_level_2']);
        const admin1 = findByTypes(['administrative_area_level_1']);
        const country = findByTypes(['country']) || 'United Arab Emirates';
        const postalCode = findByTypes(['postal_code']);

        const normalizedEmirate =
          normalizeUaeEmirate(admin1) ||
          normalizeUaeEmirate(city) ||
          normalizeUaeEmirate(formattedAddress) ||
          admin1;

        const streetParts = [streetNumber, route].filter(Boolean);
        const street =
          streetParts.join(' ').trim() ||
          findByTypes(['intersection', 'point_of_interest', 'establishment']) ||
          formattedAddress.split(',')[0]?.trim() ||
          '';

        return {
          found: true,
          resolved_by: 'google_geocoding' as const,
          place_id: placeId || '',
          country,
          emirate: normalizedEmirate || 'Dubai',
          city: city || normalizedEmirate || 'Dubai',
          area,
          street,
          building: premise,
          postal_code: postalCode,
          formatted_address: formattedAddress,
          lat,
          lng,
        };
      };

      if (!mapsApiKey) {
        return res.json(estimateUaeFallback(lat, lng));
      }

      try {
        // Primary: Modern Google Maps Platform Geocoding API v4
        const v4Url = new URL('https://geocode.googleapis.com/v4/geocode/location');
        v4Url.searchParams.set('location.latitude', String(lat));
        v4Url.searchParams.set('location.longitude', String(lng));
        v4Url.searchParams.set('languageCode', 'en');
        v4Url.searchParams.set('regionCode', 'AE');

        const v4Res = await fetch(v4Url.toString(), {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': mapsApiKey,
            'X-Goog-FieldMask': 'results.placeId,results.formattedAddress,results.addressComponents',
            'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
          },
        });

        const v4Json = (await v4Res.json().catch(() => ({}))) as {
          error?: { status?: string; message?: string };
          results?: Array<{
            placeId?: string;
            formattedAddress?: string;
            addressComponents?: RawComponent[];
          }>;
        };

        if (v4Res.status === 429 || v4Json.error?.status === 'RESOURCE_EXHAUSTED') {
          return res.status(429).json({
            error: 'RESOURCE_EXHAUSTED',
            quotaExceeded: true,
            message: 'Google Maps Platform geocoding quota reached.',
          });
        }

        if (v4Res.ok && Array.isArray(v4Json.results) && v4Json.results.length > 0) {
          const top = v4Json.results[0];
          return res.json(
            mapComponents(
              top.addressComponents || [],
              top.formattedAddress || '',
              top.placeId,
            ),
          );
        }

        // Secondary: Geocoding JSON endpoint if v4 isn't active on the key
        const restUrl = new URL('https://maps.googleapis.com/maps/api/geocode/json');
        restUrl.searchParams.set('latlng', `${lat},${lng}`);
        restUrl.searchParams.set('language', 'en');
        restUrl.searchParams.set('key', mapsApiKey);

        const restRes = await fetch(restUrl.toString());
        const restJson = (await restRes.json().catch(() => ({}))) as {
          status?: string;
          results?: Array<{
            place_id?: string;
            formatted_address?: string;
            address_components?: RawComponent[];
          }>;
        };

        if (restRes.status === 429 || restJson.status === 'OVER_QUERY_LIMIT') {
          return res.status(429).json({
            error: 'RESOURCE_EXHAUSTED',
            quotaExceeded: true,
            message: 'Google Maps Platform geocoding quota reached.',
          });
        }

        if (restJson.status === 'OK' && Array.isArray(restJson.results) && restJson.results.length > 0) {
          const top = restJson.results[0];
          return res.json(
            mapComponents(
              top.address_components || [],
              top.formatted_address || '',
              top.place_id,
            ),
          );
        }

        if (restJson.status === 'ZERO_RESULTS') {
          return res.json({
            found: false,
            resolved_by: 'google_geocoding' as const,
            country: 'United Arab Emirates',
            emirate: '',
            city: '',
            area: '',
            street: '',
            building: '',
            postal_code: '',
            formatted_address: '',
            lat,
            lng,
          });
        }

        return res.json(estimateUaeFallback(lat, lng));
      } catch {
        return res.json(estimateUaeFallback(lat, lng));
      }
    },
  );

  async function fetchOrderTrackingRecord(orderNumber: string): Promise<{
    order_number: string;
    order_status: string;
    dispatched: boolean;
    tracking_number?: string;
    courier_name?: string;
  } | null> {
    if (!isValidOrderId(orderNumber)) return null;
    try {
      const res = await fetch(
        `${getFirestoreRestBase()}/order_tracking/${encodeURIComponent(orderNumber)}`,
      );
      if (!res.ok) return null;
      const json = (await res.json()) as { fields?: Record<string, FirestoreValue> };
      const f = json.fields;
      if (!f) return null;
      return {
        order_number: f.order_number?.stringValue || orderNumber,
        order_status: f.order_status?.stringValue || 'Pending',
        dispatched: Boolean(f.dispatched?.booleanValue),
        tracking_number: f.tracking_number?.stringValue,
        courier_name: f.courier_name?.stringValue,
      };
    } catch {
      return null;
    }
  }

  async function fetchLegacyUserOrderTracking(
    orderNumber: string,
    uid: string,
    idToken: string,
  ): Promise<{
    order_number: string;
    order_status: string;
    dispatched: boolean;
    tracking_number?: string;
    courier_name?: string;
  } | null> {
    if (!isValidOrderId(orderNumber) || !uid || !idToken) return null;
    try {
      const res = await fetch(`${getFirestoreRestBase()}:runQuery`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'orders' }],
            where: {
              compositeFilter: {
                op: 'AND',
                filters: [
                  {
                    fieldFilter: {
                      field: { fieldPath: 'user_id' },
                      op: 'EQUAL',
                      value: { stringValue: uid },
                    },
                  },
                  {
                    fieldFilter: {
                      field: { fieldPath: 'order_number' },
                      op: 'EQUAL',
                      value: { stringValue: orderNumber },
                    },
                  },
                ],
              },
            },
            limit: 1,
          },
        }),
      });
      if (!res.ok) return null;
      const rows = (await res.json()) as Array<{
        document?: { fields?: Record<string, FirestoreValue> };
      }>;
      const f = rows?.[0]?.document?.fields;
      if (!f) return null;
      const trackingNum = f.tracking_number?.stringValue?.trim();
      return {
        order_number: f.order_number?.stringValue || orderNumber,
        order_status: f.order_status?.stringValue || 'Pending',
        dispatched: Boolean(trackingNum),
        tracking_number: trackingNum || undefined,
        courier_name: f.courier_name?.stringValue,
      };
    } catch {
      return null;
    }
  }

  // Customer Order-ID-Only Tracking (Customers search strictly by Order ID; resolves linked courier Track ID on server)
  app.post('/api/v1/tracking/order/', rateLimit(30, 60_000), async (req, res) => {
    const rawOrderId =
      typeof req.body?.order_id === 'string'
        ? req.body.order_id
        : typeof req.body?.orderId === 'string'
          ? req.body.orderId
          : typeof req.body?.order_number === 'string'
            ? req.body.order_number
            : '';
    const orderNumber = normalizeOrderId(rawOrderId);
    const fetchedAt = new Date().toISOString();

    if (!isValidOrderId(orderNumber)) {
      return res.status(404).json({
        error: 'incorrect_order_id',
        found: false,
        status: 'invalid',
        orderNumber: rawOrderId.trim(),
        message: 'Incorrect Order ID. Please enter a valid PetDrop Order ID (e.g. PD-123456).',
        steps: [],
        history: [],
        fetchedAt,
      });
    }

    let record = await fetchOrderTrackingRecord(orderNumber);
    if (!record) {
      const authHeader = String(req.headers.authorization || '');
      if (authHeader.startsWith('Bearer ')) {
        const token = authHeader.slice(7).trim();
        if (token) {
          try {
            const decoded = await adminAuth.verifyIdToken(token);
            record = await fetchLegacyUserOrderTracking(orderNumber, decoded.uid, token);
          } catch {
            // ignore optional token verification failure
          }
        }
      }
    }

    if (!record) {
      return res.status(404).json({
        error: 'incorrect_order_id',
        found: false,
        status: 'invalid',
        orderNumber,
        message: 'Incorrect Order ID. No order matches that Order ID.',
        steps: [],
        history: [],
        fetchedAt,
      });
    }

    if (record.order_status === 'Cancelled' || record.order_status === 'Refunded') {
      return res.json({
        found: true,
        status: 'cancelled',
        orderNumber,
        orderStatus: record.order_status,
        message: `Order ${orderNumber} has been ${record.order_status.toLowerCase()}.`,
        steps: [],
        history: [],
        fetchedAt,
      });
    }

    const linkedTrackId = (record.tracking_number || '').trim();
    if (!linkedTrackId) {
      return res.json({
        found: true,
        status: 'waiting_for_dispatch',
        orderNumber,
        orderStatus: record.order_status,
        courier: 'Max Express UAE (Manual Despatch)',
        message:
          'Waiting for despatch — your order is confirmed and courier tracking will appear once our team manually registers it with the courier.',
        steps: [
          { label: 'Order Placed', status: 'complete' },
          { label: 'Waiting for Despatch', status: 'active' },
          { label: 'In Transit', status: 'pending' },
          { label: 'Delivered', status: 'pending' },
        ],
        history: [],
        fetchedAt,
      });
    }

    try {
      const courierResult = await lookupMaxExTracking(linkedTrackId);
      if (!courierResult.found) {
        return res.json({
          found: true,
          status: 'dispatched',
          orderNumber,
          orderStatus: record.order_status,
          courier: record.courier_name || courierResult.courier,
          courierUrl: courierResult.courierUrl,
          message:
            'Your order has been dispatched to the courier. Live scan updates will appear shortly.',
          steps: [
            { label: 'Order Placed', status: 'complete' },
            { label: 'Dispatched', status: 'complete' },
            { label: 'Awaiting Courier Scan', status: 'active' },
            { label: 'Delivered', status: 'pending' },
          ],
          history: [],
          fetchedAt: courierResult.fetchedAt,
        });
      }

      return res.json({
        found: true,
        status: 'dispatched',
        orderNumber,
        orderStatus: record.order_status,
        courier: courierResult.courier || record.courier_name || 'Max Express UAE',
        courierUrl: courierResult.courierUrl,
        steps: courierResult.steps,
        summary: courierResult.summary,
        history: courierResult.history,
        fetchedAt: courierResult.fetchedAt,
      });
    } catch (err) {
      return res.status(502).json({
        error: 'courier_lookup_failed',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to reach courier tracking service right now.',
      });
    }
  });

  // Admin-Only Max Express UAE Courier Preview Proxy (Strict Input Validation + Clean JSON Extraction)
  app.post(
    '/api/v1/tracking/maxex/',
    rateLimit(25, 60_000),
    verifyFirebaseAuth,
    async (req: AuthenticatedRequest, res) => {
      if (!req.authUser?.isAdmin) {
        return res.status(403).json({
          error: 'admin_required',
          message: 'Customers track deliveries using Order IDs only.',
        });
      }
      const rawTrackingNumber =
        typeof req.body?.tracking_number === 'string'
          ? req.body.tracking_number
          : typeof req.body?.trackingNumber === 'string'
            ? req.body.trackingNumber
            : '';
      const trackingNumber = rawTrackingNumber.trim();
      if (!isValidTrackingNumber(trackingNumber)) {
        return res.status(400).json({
          error: 'invalid_tracking_number',
          message:
            'Enter a valid Max Express tracking number (3–40 letters, numbers, hyphens, or underscores).',
        });
      }

      try {
        const result = await lookupMaxExTracking(trackingNumber);
        return res.json(result);
      } catch (err) {
        return res.status(502).json({
          error: 'courier_lookup_failed',
          message:
            err instanceof Error
              ? err.message
              : 'Unable to reach Max Express tracking service right now.',
        });
      }
    },
  );

  // OpenAPI / Swagger Schema
  app.get('/api/v1/schema/', (_req, res) => {
    res.json({
      openapi: '3.0.3',
      info: {
        title: 'PetDrop UAE E-Commerce API',
        version: '1.0.0',
        description:
          'Authoritative API for catalog queries, server-side checkout pricing/VAT calculation, UAE payment intents, webhook verification, and private veterinary prescriptions.',
      },
      servers: [{ url: 'https://petdrop.ae' }, { url: 'http://localhost:3000' }],
      paths: {
        '/api/v1/health/': { get: { summary: 'API & compliance flag health check' } },
        '/api/v1/auth/me/': { get: { summary: 'Verify Firebase ID token & return user claims' } },
        '/api/v1/products/': { get: { summary: 'Filter, search, and sort published catalog' } },
        '/api/v1/checkout/validate/': {
          post: { summary: 'Calculate server-authoritative totals, 5% UAE VAT, shipping, and signature' },
        },
        '/api/v1/payments/config/': { get: { summary: 'Get active UAE payment gateway & N-Genius Live/Sandbox status' } },
        '/api/v1/payments/test-connection/': { post: { summary: 'Admin-only connectivity test for N-Genius credentials' } },
        '/api/v1/payments/create/': { post: { summary: 'Create idempotent payment intent or N-Genius payment link order' } },
        '/api/v1/payments/verify/': { post: { summary: 'Verify payment intent status against N-Genius Online' } },
        '/api/v1/payments/webhook/': { post: { summary: 'HMAC-SHA256 & N-Genius verified payment webhook' } },
        '/api/v1/prescriptions/upload/': {
          post: { summary: 'Upload private prescription document outside public webroot' },
        },
        '/api/v1/prescriptions/{id}/signed-url/': {
          get: { summary: 'Generate short-lived signed download URL for authorized owner/staff' },
        },
        '/api/v1/admin/products/upload-image/': {
          post: { summary: 'Upload validated product image (JPG/PNG/WebP/AVIF, max 5 MB) for catalog items' },
        },
        '/api/v1/maps/reverse-geocode/': {
          post: { summary: 'Reverse geocode coordinates to a structured UAE delivery address' },
        },
        '/api/v1/tracking/maxex/': {
          post: { summary: 'Look up live Max Express UAE shipment summary and milestone history' },
        },
      },
    });
  });

  app.get('/api/docs/', (_req, res) => {
    res.type('html').send(`<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>PetDrop API Docs</title>
<style>body{font-family:system-ui,sans-serif;max-width:840px;margin:40px auto;padding:0 20px;background:#F6F3E9;color:#303A34}h1{color:#285943}pre{background:#fff;padding:16px;border:1px solid #E5E9E3;border-radius:8px;overflow:auto}</style>
</head><body><h1>PetDrop API v1 Reference</h1><p>OpenAPI JSON schema available at <a href="/api/v1/schema/">/api/v1/schema/</a>.</p><div id="spec">Loading schema...</div>
<script>fetch('/api/v1/schema/').then(r=>r.json()).then(d=>{document.getElementById('spec').innerHTML='<pre>'+JSON.stringify(d,null,2)+'</pre>';});</script></body></html>`);
  });

  // SEO robots.txt & sitemap.xml
  app.get('/robots.txt', (_req, res) => {
    res.type('text/plain').send(
      `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /account\nDisallow: /checkout\nSitemap: https://petdrop.ae/sitemap.xml\n`,
    );
  });

  app.get('/sitemap.xml', (_req, res) => {
    const staticRoutes = ['/', '/shop', '/care', '/privacy', '/terms'];
    const productRoutes = SEED_PRODUCTS.filter((p) => p.published).map(
      (p) => `/product/${p.slug}`,
    );
    const urls = [...staticRoutes, ...productRoutes]
      .map(
        (u) =>
          `  <url><loc>https://petdrop.ae${u}</loc><changefreq>weekly</changefreq></url>`,
      )
      .join('\n');
    res.type('application/xml').send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`,
    );
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status =
      typeof err === 'object' && err !== null && 'status' in err
        ? Number((err as { status?: number }).status) || 500
        : 500;
    const type =
      typeof err === 'object' && err !== null && 'type' in err
        ? String((err as { type?: string }).type || '')
        : '';
    if (status === 413 || type === 'entity.too.large') {
      return res.status(413).json({
        error: 'payload_too_large',
        message: 'Uploaded payload exceeds the 20 MB server limit. Try a smaller image.',
      });
    }
    return res.status(status).json({
      error: 'server_error',
      message: err instanceof Error ? err.message : 'Unexpected server error.',
    });
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PetDrop server running on http://0.0.0.0:${PORT}`);
  });
}

if (process.env.VITEST !== 'true') {
  startServer();
}
