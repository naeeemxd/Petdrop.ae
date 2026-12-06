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
} from './src/server/orderNotifications.ts';
import {
  isValidTrackingNumber,
  lookupMaxExTracking,
} from './src/server/maxexTracking.ts';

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

    const images = (f.images?.arrayValue?.values || [])
      .map((v) => v.stringValue || '')
      .filter(Boolean);
    const variants = (f.variants?.arrayValue?.values || [])
      .map((v) => {
        const vf = v.mapValue?.fields;
        if (!vf) return null;
        return {
          id: vf.id?.stringValue || '',
          label: vf.label?.stringValue || '',
          sku: vf.sku?.stringValue || '',
          price: readFirestoreNumber(vf.price),
          stock: readFirestoreNumber(vf.stock),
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
      specifications: {},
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
    image: product.images[0] || '',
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

      const discountedSubtotal = Math.max(0, roundCurrency(subtotal - discount));
      let shippingFee = 0;
      if (delivery_method === 'express') {
        shippingFee = Number(express_shipping_fee) || 35;
      } else if (delivery_method === 'same_day') {
        shippingFee = 45;
      } else {
        shippingFee =
          discountedSubtotal >= (Number(free_shipping_threshold) || 150)
            ? 0
            : Number(standard_shipping_fee) || 18;
      }
      shippingFee = roundCurrency(shippingFee);

      const safeVatRate = Math.max(0, Math.min(30, Number(vat_rate_percent) || 5));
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

  // Payment Intent & Idempotency Layer
  app.post(
    '/api/v1/payments/create/',
    rateLimit(25, 60_000),
    verifyFirebaseAuth,
    (req: AuthenticatedRequest, res) => {
      const { order_id, amount, currency = 'AED', provider = 'cod', idempotency_key } =
        req.body || {};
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

      const configuredProvider = process.env.PAYMENT_GATEWAY_PROVIDER || 'uae_gateway_sandbox';
      const hasLiveCredentials = Boolean(
        process.env.PAYMENT_GATEWAY_SECRET_KEY &&
          !process.env.PAYMENT_GATEWAY_SECRET_KEY.includes('YOUR_'),
      );

      const intent_id = `pi_petdrop_${crypto.randomBytes(10).toString('hex')}`;
      const intentRecord = {
        intent_id,
        order_id: String(order_id),
        user_id: req.authUser!.uid,
        provider: provider === 'cod' ? 'cod' : configuredProvider,
        amount: roundCurrency(amount),
        currency: String(currency),
        status: provider === 'cod' ? 'Pending' : 'Awaiting Payment',
        sandbox_mode: provider !== 'cod' && !hasLiveCredentials,
        created_at: new Date().toISOString(),
      };
      paymentIntents.set(intent_id, intentRecord);
      idempotencyRegistry.set(cacheKey, { status: 201, payload: intentRecord, createdAt: Date.now() });

      return res.status(201).json(intentRecord);
    },
  );

  app.post(
    '/api/v1/payments/verify/',
    rateLimit(30, 60_000),
    verifyFirebaseAuth,
    (req: AuthenticatedRequest, res) => {
      const { intent_id } = req.body || {};
      const intent = paymentIntents.get(String(intent_id || ''));
      if (!intent || intent.user_id !== req.authUser!.uid) {
        return res.status(404).json({
          error: 'intent_not_found',
          message: 'Payment intent not found for this account.',
        });
      }
      return res.json({
        verified: true,
        intent_id: intent.intent_id,
        status: intent.status,
        provider: intent.provider,
        note:
          intent.provider === 'cod'
            ? 'Cash on Delivery confirmed.'
            : 'Sandbox intent verified; live capture requires production gateway credentials.',
      });
    },
  );

  // Verified Payment Webhook Endpoint (HMAC-SHA256 signature verification)
  app.post('/api/v1/payments/webhook/', rateLimit(60, 60_000), (req, res) => {
    const signature = String(req.headers['x-petdrop-signature'] || '');
    if (!signature) {
      return res.status(401).json({ error: 'missing_signature' });
    }
    const expected = crypto
      .createHmac('sha256', WEBHOOK_SECRET)
      .update(JSON.stringify(req.body || {}))
      .digest('hex');

    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return res.status(403).json({ error: 'invalid_webhook_signature' });
    }

    const { intent_id, event_type } = req.body || {};
    const intent = paymentIntents.get(String(intent_id || ''));
    if (intent && event_type === 'payment.succeeded') {
      intent.status = 'Paid';
    } else if (intent && event_type === 'payment.failed') {
      intent.status = 'Failed';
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
      const { file_name, file_mime, content_base64 } = req.body || {};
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

      return res.status(201).json({
        id: rxId,
        file_name: safeOriginal,
        file_mime: String(file_mime),
        file_size_bytes: buffer.length,
        private_storage_ref: `private://prescriptions/${storedFilename}`,
      });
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

  // Live Max Express UAE Delivery Tracking Proxy (Strict Input Validation + Clean JSON Extraction)
  app.post('/api/v1/tracking/maxex/', rateLimit(25, 60_000), async (req, res) => {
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
  });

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
        '/api/v1/payments/create/': { post: { summary: 'Create idempotent payment intent' } },
        '/api/v1/payments/verify/': { post: { summary: 'Verify payment intent status' } },
        '/api/v1/payments/webhook/': { post: { summary: 'HMAC-SHA256 verified payment webhook' } },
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
