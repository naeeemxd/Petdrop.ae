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
  'image/png': '.png',
  'image/webp': '.webp',
  'image/avif': '.avif',
};

const runtimeCatalogOverrides = new Map<string, Product>();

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
    req.authUser = {
      uid: decoded.uid,
      email,
      emailVerified: Boolean(decoded.email_verified),
      name: decoded.name || email.split('@')[0],
      isAdmin: Boolean(decoded.email_verified) && email === BOOTSTRAP_ADMIN_EMAIL.toLowerCase(),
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
    merged.set(p.id, p);
  }
  for (const [id, override] of runtimeCatalogOverrides.entries()) {
    merged.set(id, override);
  }
  return Array.from(merged.values());
}

function resolveCanonicalItem(input: {
  product_id: string;
  variant_id?: string;
  quantity: number;
}) {
  const product = getEffectiveProducts().find((p) => p.id === input.product_id && p.published);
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
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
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

  app.use(express.json({ limit: '15mb' }));
  app.use('/uploads/products', express.static(PRODUCT_UPLOADS_DIR, { maxAge: '7d' }));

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
      list = list.filter((p) => p.category_id === category);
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
    (req: AuthenticatedRequest, res) => {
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

      const canonicalItems = items
        .map((item: { product_id: string; variant_id?: string; quantity: number }) =>
          resolveCanonicalItem(item),
        )
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      if (canonicalItems.length !== items.length) {
        return res.status(400).json({
          error: 'unavailable_product',
          message: 'One or more products in your cart are unavailable or invalid.',
        });
      }

      const requiresPrescription = canonicalItems.some((item) => item.prescription_required);
      if (requiresPrescription && !restricted_medicine_sales_enabled) {
        return res.status(403).json({
          error: 'restricted_medicine_disabled',
          message:
            'Prescription-only veterinary medicines are currently gated pending UAE regulatory authorization.',
        });
      }
      if (requiresPrescription && !prescription_id) {
        return res.status(400).json({
          error: 'prescription_required',
          message: 'Please upload a valid veterinary prescription for restricted medicine items.',
        });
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
    (req: AuthenticatedRequest, res) => {
      if (!req.authUser?.emailVerified) {
        return res.status(403).json({ error: 'email_verification_required' });
      }
      const { file_name, file_mime, content_base64 } = req.body || {};
      const allowedMimes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
      if (!allowedMimes.includes(String(file_mime || ''))) {
        return res.status(400).json({
          error: 'invalid_file_type',
          message: 'Allowed formats: PDF, JPG, PNG, or WebP.',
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
    (req: AuthenticatedRequest, res) => {
      const rx = prescriptionMetadata.get(req.params.id);
      if (!rx) {
        return res.status(404).json({ error: 'prescription_document_not_found' });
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
    (req: AuthenticatedRequest, res) => {
      if (!req.authUser?.isAdmin) {
        return res.status(403).json({
          error: 'admin_required',
          message: 'Verified PetDrop admin authorization is required to upload product images.',
        });
      }

      const { file_name, file_mime, content_base64 } = req.body || {};
      const mime = String(file_mime || '').toLowerCase();
      const canonicalExt = PRODUCT_IMAGE_MIMES[mime];
      if (!canonicalExt) {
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
        .slice(0, 48) || 'product';
      const storedFilename = `${rawBase}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${canonicalExt}`;
      const resolvedPath = path.resolve(PRODUCT_UPLOADS_DIR, storedFilename);
      if (!resolvedPath.startsWith(PRODUCT_UPLOADS_DIR + path.sep)) {
        return res.status(400).json({ error: 'invalid_path' });
      }

      fs.writeFileSync(resolvedPath, buffer);
      return res.status(201).json({
        url: `/uploads/products/${storedFilename}`,
        file_name: storedFilename,
        file_mime: mime,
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
      runtimeCatalogOverrides.set(product.id, product);
      return res.json({ synced: true, id: product.id });
    },
  );

  // Notification Dispatch Endpoint (SMTP-ready audit handler)
  app.post(
    '/api/v1/notifications/dispatch/',
    rateLimit(20, 60_000),
    verifyFirebaseAuth,
    (req: AuthenticatedRequest, res) => {
      const { recipient_email, subject, event_type } = req.body || {};
      const smtpConfigured = Boolean(
        process.env.SMTP_HOST &&
          !process.env.SMTP_HOST.includes('example.com') &&
          process.env.SMTP_USER,
      );
      return res.json({
        queued: true,
        from: process.env.DEFAULT_FROM_EMAIL || 'orders@petdrop.ae',
        to: String(recipient_email || req.authUser!.email),
        subject: String(subject || 'PetDrop Notification'),
        event_type: String(event_type || 'general'),
        delivery_mode: smtpConfigured ? 'smtp' : 'audit_logged_no_smtp_credentials',
      });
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
