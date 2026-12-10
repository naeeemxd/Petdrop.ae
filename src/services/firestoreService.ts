import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_STORE_SETTINGS,
  SEED_BANNERS,
  SEED_BRANDS,
  SEED_CATEGORIES,
  SEED_COUPONS,
  SEED_PRODUCTS,
  SEED_REVIEWS,
  SEED_SHOWCASE_CARDS,
  SEED_STARTER_BUNDLES,
} from '../data/seedCatalog';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  OperationType,
  db,
  handleFirestoreError,
} from '../firebase/client';
import { isSafeStorefrontUrl, normalizeCategorySelection } from '../utils/catalogHelpers';
import type {
  AdminMember,
  Banner,
  Brand,
  CartItem,
  Category,
  Coupon,
  CustomerAddress,
  InventoryMovement,
  InventoryRecord,
  Order,
  OrderStatus,
  Prescription,
  PrescriptionStatus,
  Product,
  Review,
  ShowcaseCard,
  StaffRole,
  StarterBundle,
  StoreSettings,
} from '../types/petdrop';

export async function ensureUserDocument(user: {
  uid: string;
  email: string | null;
  displayName: string | null;
}) {
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email: user.email || '',
        display_name: user.displayName || user.email?.split('@')[0] || 'PetDrop Member',
        preferred_emirate: 'Dubai',
        locale: 'en',
        marketing_opt_in: false,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function getStaffRoleForUser(uid: string, email: string | null): Promise<StaffRole | null> {
  if (email && email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL) {
    return 'SUPER_ADMIN';
  }
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    if (snap.exists() && snap.data().active === true) {
      return snap.data().role as StaffRole;
    }
    return null;
  } catch {
    return null;
  }
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
}

const DELETED_SEED_IDS_KEY = 'petdrop_deleted_seed_ids_v1';
const DELETED_CAT_IDS_KEY = 'petdrop_deleted_cat_ids_v1';
const DELETED_BRAND_IDS_KEY = 'petdrop_deleted_brand_ids_v1';
const DELETED_BUNDLE_IDS_KEY = 'petdrop_deleted_bundle_ids_v1';
const DELETED_SHOWCASE_IDS_KEY = 'petdrop_deleted_showcase_ids_v1';
const DELETED_BANNER_IDS_KEY = 'petdrop_deleted_banner_ids_v1';

function readIdSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function addIdToSet(key: string, id: string) {
  try {
    const next = readIdSet(key);
    next.add(id);
    localStorage.setItem(key, JSON.stringify(Array.from(next)));
  } catch {
    // ignore storage failures
  }
}

function getDeletedSeedIds(): Set<string> {
  return readIdSet(DELETED_SEED_IDS_KEY);
}

function markSeedIdDeleted(productId: string) {
  addIdToSet(DELETED_SEED_IDS_KEY, productId);
}

function getDeletedCategoryIds(): Set<string> {
  return readIdSet(DELETED_CAT_IDS_KEY);
}

function markCategoryIdDeleted(categoryId: string) {
  addIdToSet(DELETED_CAT_IDS_KEY, categoryId);
}

function getDeletedBrandIds(): Set<string> {
  return readIdSet(DELETED_BRAND_IDS_KEY);
}

function markBrandIdDeleted(brandId: string) {
  addIdToSet(DELETED_BRAND_IDS_KEY, brandId);
}

function getDeletedBundleIds(): Set<string> {
  return readIdSet(DELETED_BUNDLE_IDS_KEY);
}

function markBundleIdDeleted(bundleId: string) {
  addIdToSet(DELETED_BUNDLE_IDS_KEY, bundleId);
}

function getDeletedShowcaseIds(): Set<string> {
  return readIdSet(DELETED_SHOWCASE_IDS_KEY);
}

function markShowcaseIdDeleted(cardId: string) {
  addIdToSet(DELETED_SHOWCASE_IDS_KEY, cardId);
}

function getDeletedBannerIds(): Set<string> {
  return readIdSet(DELETED_BANNER_IDS_KEY);
}

function markBannerIdDeleted(bannerId: string) {
  addIdToSet(DELETED_BANNER_IDS_KEY, bannerId);
}

function clearDeletedSeedIds() {
  try {
    localStorage.removeItem(DELETED_SEED_IDS_KEY);
    localStorage.removeItem(DELETED_CAT_IDS_KEY);
    localStorage.removeItem(DELETED_BRAND_IDS_KEY);
    localStorage.removeItem(DELETED_BUNDLE_IDS_KEY);
    localStorage.removeItem(DELETED_SHOWCASE_IDS_KEY);
    localStorage.removeItem(DELETED_BANNER_IDS_KEY);
  } catch {
    // ignore storage failures
  }
}

export async function seedCatalogToFirestore(actorUid: string, actorEmail: string) {
  try {
    const batch = writeBatch(db);
    for (const cat of SEED_CATEGORIES) {
      const { id: catId, ...catData } = cat;
      batch.set(doc(db, 'categories', catId), {
        ...stripUndefined(catData),
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    }
    for (const brand of SEED_BRANDS) {
      const { id: brandId, ...brandData } = brand;
      batch.set(doc(db, 'brands', brandId), {
        ...stripUndefined(brandData),
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    }
    for (const product of SEED_PRODUCTS) {
      const { id: prodId, created_at: _c, updated_at: _u, ...prodData } = product;
      batch.set(doc(db, 'products', prodId), {
        ...stripUndefined(prodData),
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
      batch.set(doc(db, 'inventory', prodId), {
        product_id: prodId,
        sku: product.sku,
        quantity_on_hand: product.stock,
        reserved_quantity: 0,
        reorder_threshold: 10,
        supplier_name: 'PetDrop UAE Distribution',
        updated_at: serverTimestamp(),
      });
    }
    for (const banner of SEED_BANNERS) {
      const { id: bannerId, ...bannerData } = banner;
      batch.set(doc(db, 'banners', bannerId), {
        ...stripUndefined(bannerData),
        updated_at: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'banners', 'banner-home-sections-sync'), {
      placement: 'section_marker',
      headline: 'Home sections synced',
      active: true,
      updated_at: serverTimestamp(),
    });
    batch.set(doc(db, 'banners', 'banner-hero-slides-sync'), {
      placement: 'section_marker',
      headline: 'Hero slides synced',
      active: true,
      updated_at: serverTimestamp(),
    });
    for (const coupon of SEED_COUPONS) {
      const { id: couponId, ...couponData } = coupon;
      batch.set(doc(db, 'coupons', couponId), {
        ...stripUndefined(couponData),
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    }
    for (const bundle of SEED_STARTER_BUNDLES) {
      const { id: bundleId, ...bundleData } = bundle;
      batch.set(doc(db, 'bundles', bundleId), {
        ...stripUndefined(bundleData),
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    }
    for (const card of SEED_SHOWCASE_CARDS) {
      const { id: cardId, ...cardData } = card;
      batch.set(doc(db, 'showcase_cards', cardId), {
        ...stripUndefined(cardData),
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'settings', 'store'), {
      ...stripUndefined({ ...DEFAULT_STORE_SETTINGS }),
      updated_at: serverTimestamp(),
    });
    batch.set(doc(db, 'audit_logs', `seed_${Date.now()}`), {
      actor_uid: actorUid,
      actor_email: actorEmail,
      action: 'SEED_INITIAL_CATALOG',
      resource_type: 'catalog',
      resource_id: 'store',
      details: 'Initialized default PetDrop catalog, UAE settings, brands, categories, and banners.',
      created_at: serverTimestamp(),
    });
    await batch.commit();
    clearDeletedSeedIds();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'catalog_seed');
  }
}

export async function fetchStorefrontData(includeUnpublished = false) {
  try {
    const productsQuery = includeUnpublished
      ? query(collection(db, 'products'))
      : query(collection(db, 'products'), where('published', '==', true));
    const categoriesQuery = includeUnpublished
      ? query(collection(db, 'categories'))
      : query(collection(db, 'categories'), where('active', '==', true));
    const brandsQuery = includeUnpublished
      ? query(collection(db, 'brands'))
      : query(collection(db, 'brands'), where('active', '==', true));
    const bundlesQuery = includeUnpublished
      ? query(collection(db, 'bundles'))
      : query(collection(db, 'bundles'), where('active', '==', true));
    const showcaseQuery = includeUnpublished
      ? query(collection(db, 'showcase_cards'))
      : query(collection(db, 'showcase_cards'), where('active', '==', true));
    const bannersQuery = includeUnpublished
      ? query(collection(db, 'banners'))
      : query(collection(db, 'banners'), where('active', '==', true));
    const [prodSnap, catSnap, brandSnap, bundleSnap, showcaseSnap, bannerSnap, settingsSnap, reviewSnap] = await Promise.all([
      getDocs(productsQuery),
      getDocs(categoriesQuery),
      getDocs(brandsQuery),
      getDocs(bundlesQuery),
      getDocs(showcaseQuery),
      getDocs(bannersQuery),
      getDoc(doc(db, 'settings', 'store')),
      getDocs(query(collection(db, 'reviews'), where('approved', '==', true), limit(30))),
    ]);

    const seedProductsById = new Map(SEED_PRODUCTS.map((sp) => [sp.id, sp]));
    const seedCategoriesById = new Map(SEED_CATEGORIES.map((sc) => [sc.id, sc]));
    const legacySharedPaths = new Set([
      '/src/assets/images/cat_dog_food_bowl_1796172768122.jpg',
      '/src/assets/images/pet_wellness_supplements_1796172768467.jpg',
      '/src/assets/images/promo_vet_care_1796172770430.jpg',
      '/src/assets/images/hero_pets_editorial_1796172768394.jpg',
    ]);

    const firestoreProducts = prodSnap.docs.map((d) => {
      const raw = {
        id: d.id,
        ...(d.data() as Omit<Product, 'id'>),
      };
      const seedMatch = seedProductsById.get(raw.id);
      if (seedMatch) {
        const imgs = raw.images || [];
        const hasOnlyLegacyOrPawBalmOld =
          imgs.length === 0 ||
          (raw.id === 'prod-botanica-paw-balm' &&
            imgs.every((u) => u === '/src/assets/images/pet_care_grooming_1796172770162.jpg')) ||
          (imgs.every((u) => legacySharedPaths.has(u)) &&
            !seedMatch.images.every((u) => imgs.includes(u)));
        if (hasOnlyLegacyOrPawBalmOld) {
          return { ...raw, images: seedMatch.images };
        }
      }
      return raw;
    });

    const firestoreCategories = catSnap.docs.map((d) => {
      const raw = { id: d.id, ...(d.data() as Omit<Category, 'id'>) };
      const seedCat = seedCategoriesById.get(raw.id);
      if (seedCat) {
        const nextImage = !raw.image || legacySharedPaths.has(raw.image) ? seedCat.image : raw.image;
        const needsCardDefaults =
          raw.card_theme === undefined &&
          raw.card_subtitle === undefined &&
          raw.card_cta_label === undefined;
        return {
          ...raw,
          image: nextImage,
          ...(needsCardDefaults
            ? {
                card_theme: seedCat.card_theme,
                card_subtitle: seedCat.card_subtitle,
                card_cta_label: seedCat.card_cta_label,
              }
            : {}),
        };
      }
      return raw;
    });

    const hasSeededCatalog = !catSnap.empty && settingsSnap.exists();
    const deletedSeedIds = getDeletedSeedIds();
    const deletedCategoryIds = getDeletedCategoryIds();

    let products: Product[];
    if (!hasSeededCatalog) {
      const mergedMap = new Map<string, Product>();
      for (const sp of SEED_PRODUCTS) {
        if (!deletedSeedIds.has(sp.id)) {
          mergedMap.set(sp.id, sp);
        }
      }
      for (const fp of firestoreProducts) {
        mergedMap.set(fp.id, fp);
      }
      const combined = Array.from(mergedMap.values());
      products = includeUnpublished ? combined : combined.filter((p) => p.published);
    } else {
      products = firestoreProducts;
    }

    let categories: Category[];
    if (!hasSeededCatalog) {
      const mergedCatMap = new Map<string, Category>();
      for (const sc of SEED_CATEGORIES) {
        if (!deletedCategoryIds.has(sc.id)) {
          mergedCatMap.set(sc.id, sc);
        }
      }
      for (const fc of firestoreCategories) {
        mergedCatMap.set(fc.id, fc);
      }
      const combinedCats = Array.from(mergedCatMap.values());
      categories = (includeUnpublished ? combinedCats : combinedCats.filter((c) => c.active)).sort(
        (a, b) => a.display_order - b.display_order || a.name.localeCompare(b.name),
      );
    } else {
      categories = firestoreCategories.sort(
        (a, b) => a.display_order - b.display_order || a.name.localeCompare(b.name),
      );
    }

    const deletedBrandIds = getDeletedBrandIds();
    const firestoreBrands = brandSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Brand, 'id'>),
    }));
    let brands: Brand[];
    if (!hasSeededCatalog) {
      const mergedBrandMap = new Map<string, Brand>();
      for (const sb of SEED_BRANDS) {
        if (!deletedBrandIds.has(sb.id)) {
          mergedBrandMap.set(sb.id, sb);
        }
      }
      for (const fb of firestoreBrands) {
        mergedBrandMap.set(fb.id, fb);
      }
      const combinedBrands = Array.from(mergedBrandMap.values());
      brands = includeUnpublished
        ? combinedBrands
        : combinedBrands.filter((b) => b.active !== false);
    } else {
      brands = firestoreBrands;
    }

    const deletedBundleIds = getDeletedBundleIds();
    const firestoreBundles = bundleSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<StarterBundle, 'id'>),
    }));
    let starterBundles: StarterBundle[];
    if (!hasSeededCatalog) {
      const mergedBundleMap = new Map<string, StarterBundle>();
      for (const sb of SEED_STARTER_BUNDLES) {
        if (!deletedBundleIds.has(sb.id)) {
          mergedBundleMap.set(sb.id, sb);
        }
      }
      for (const fb of firestoreBundles) {
        mergedBundleMap.set(fb.id, fb);
      }
      const combinedBundles = Array.from(mergedBundleMap.values());
      starterBundles = (includeUnpublished
        ? combinedBundles
        : combinedBundles.filter((b) => b.active !== false)
      ).sort((a, b) => a.display_order - b.display_order || a.title.localeCompare(b.title));
    } else {
      starterBundles = firestoreBundles.sort(
        (a, b) => a.display_order - b.display_order || a.title.localeCompare(b.title),
      );
    }

    const deletedShowcaseIds = getDeletedShowcaseIds();
    const firestoreShowcaseCards = showcaseSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ShowcaseCard, 'id'>),
    }));
    let showcaseCards: ShowcaseCard[];
    if (!hasSeededCatalog || showcaseSnap.empty) {
      const mergedShowcaseMap = new Map<string, ShowcaseCard>();
      for (const sc of SEED_SHOWCASE_CARDS) {
        if (!deletedShowcaseIds.has(sc.id)) {
          mergedShowcaseMap.set(sc.id, sc);
        }
      }
      for (const fc of firestoreShowcaseCards) {
        mergedShowcaseMap.set(fc.id, fc);
      }
      const combinedShowcase = Array.from(mergedShowcaseMap.values());
      showcaseCards = (includeUnpublished
        ? combinedShowcase
        : combinedShowcase.filter((c) => c.active !== false)
      ).sort((a, b) => a.display_order - b.display_order || a.title.localeCompare(b.title));
    } else {
      showcaseCards = firestoreShowcaseCards.sort(
        (a, b) => a.display_order - b.display_order || a.title.localeCompare(b.title),
      );
    }

    const deletedBannerIds = getDeletedBannerIds();
    const rawFirestoreBanners = bannerSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Banner, 'id'>),
    }));
    const homeSectionsSynced =
      rawFirestoreBanners.some((b) => b.id === 'banner-home-sections-sync') ||
      rawFirestoreBanners.some(
        (b) =>
          b.placement === 'weekly_deals' ||
          b.placement === 'subscribe_save' ||
          b.placement === 'pet_care_tip',
      );
    const heroSlidesSynced =
      rawFirestoreBanners.some((b) => b.id === 'banner-hero-slides-sync') ||
      rawFirestoreBanners.some((b) => b.placement === 'hero_slide');
    const firestoreBanners = rawFirestoreBanners.filter(
      (b) => b.placement !== 'section_marker',
    );

    let banners: Banner[];
    if (!hasSeededCatalog || !homeSectionsSynced) {
      const mergedBannerMap = new Map<string, Banner>();
      for (const sb of SEED_BANNERS) {
        if (!deletedBannerIds.has(sb.id)) {
          mergedBannerMap.set(sb.id, sb);
        }
      }
      for (const fb of firestoreBanners) {
        mergedBannerMap.set(fb.id, fb);
      }
      const combinedBanners = Array.from(mergedBannerMap.values());
      banners = (includeUnpublished
        ? combinedBanners
        : combinedBanners.filter((b) => b.active !== false)
      ).sort(
        (a, b) =>
          (a.display_order ?? 99) - (b.display_order ?? 99) ||
          a.headline.localeCompare(b.headline),
      );
    } else if (!heroSlidesSynced) {
      const mergedBannerMap = new Map<string, Banner>();
      for (const sb of SEED_BANNERS) {
        if (sb.placement === 'hero_slide' && !deletedBannerIds.has(sb.id)) {
          mergedBannerMap.set(sb.id, sb);
        }
      }
      for (const fb of firestoreBanners) {
        mergedBannerMap.set(fb.id, fb);
      }
      const combinedBanners = Array.from(mergedBannerMap.values());
      banners = (includeUnpublished
        ? combinedBanners
        : combinedBanners.filter((b) => b.active !== false)
      ).sort(
        (a, b) =>
          (a.display_order ?? 99) - (b.display_order ?? 99) ||
          a.headline.localeCompare(b.headline),
      );
    } else {
      banners = firestoreBanners.sort(
        (a, b) =>
          (a.display_order ?? 99) - (b.display_order ?? 99) ||
          a.headline.localeCompare(b.headline),
      );
    }

    const rawSettings = settingsSnap.exists()
      ? (settingsSnap.data() as StoreSettings)
      : DEFAULT_STORE_SETTINGS;
    const settings: StoreSettings = {
      ...DEFAULT_STORE_SETTINGS,
      ...rawSettings,
      support_phone:
        !rawSettings.support_phone || rawSettings.support_phone === '+971 4 555 0190'
          ? DEFAULT_STORE_SETTINGS.support_phone
          : rawSettings.support_phone,
    };

    const reviews = reviewSnap.empty
      ? SEED_REVIEWS
      : reviewSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Review, 'id'>) }));

    return {
      products,
      categories,
      brands,
      starterBundles,
      showcaseCards,
      banners,
      settings,
      reviews,
      isFirestoreSeeded: hasSeededCatalog,
    };
  } catch (err) {
    console.warn('Falling back to default storefront catalog while Firestore initializes:', err);
    return {
      products: SEED_PRODUCTS,
      categories: SEED_CATEGORIES,
      brands: SEED_BRANDS,
      starterBundles: SEED_STARTER_BUNDLES,
      showcaseCards: SEED_SHOWCASE_CARDS,
      banners: SEED_BANNERS,
      settings: DEFAULT_STORE_SETTINGS,
      reviews: SEED_REVIEWS,
      isFirestoreSeeded: false,
    };
  }
}

export async function saveUserCart(userId: string, items: CartItem[], couponCode?: string) {
  const ref = doc(db, 'carts', userId);
  const cleanItems = items.map((item) => stripUndefined({ ...item }));
  try {
    await setDoc(
      ref,
      stripUndefined({
        user_id: userId,
        items: cleanItems,
        ...(couponCode ? { coupon_code: couponCode } : {}),
        updated_at: serverTimestamp(),
      }),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `carts/${userId}`);
  }
}

export async function loadUserCart(userId: string): Promise<{ items: CartItem[]; coupon_code?: string } | null> {
  try {
    const snap = await getDoc(doc(db, 'carts', userId));
    if (!snap.exists()) return null;
    const data = snap.data();
    return { items: (data.items || []) as CartItem[], coupon_code: data.coupon_code };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `carts/${userId}`);
  }
}

export async function saveUserWishlist(userId: string, productIds: string[]) {
  const ref = doc(db, 'wishlists', userId);
  try {
    await setDoc(ref, {
      user_id: userId,
      product_ids: productIds,
      updated_at: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `wishlists/${userId}`);
  }
}

export async function loadUserWishlist(userId: string): Promise<string[]> {
  try {
    const snap = await getDoc(doc(db, 'wishlists', userId));
    if (!snap.exists()) return [];
    return (snap.data().product_ids || []) as string[];
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `wishlists/${userId}`);
  }
}

export async function listUserAddresses(userId: string): Promise<CustomerAddress[]> {
  try {
    const snap = await getDocs(query(collection(db, 'addresses'), where('user_id', '==', userId)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CustomerAddress, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'addresses');
  }
}

export async function saveAddress(
  userId: string,
  payload: Omit<CustomerAddress, 'id' | 'user_id'>,
  existingId?: string,
) {
  const id = existingId || `addr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const ref = doc(db, 'addresses', id);
  const cleanPayload = stripUndefined({ ...payload });
  try {
    if (existingId) {
      await updateDoc(ref, {
        ...cleanPayload,
        user_id: userId,
        updated_at: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...cleanPayload,
        user_id: userId,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `addresses/${id}`);
  }
}

export async function deleteAddress(addressId: string) {
  try {
    await deleteDoc(doc(db, 'addresses', addressId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `addresses/${addressId}`);
  }
}

export async function placeTransactionalOrder(params: {
  userId: string;
  orderNumber: string;
  idempotencyKey: string;
  items: CartItem[];
  customerSnapshot: { name: string; email: string; phone: string };
  shippingAddressSnapshot: Omit<CustomerAddress, 'id' | 'user_id' | 'is_default'>;
  deliveryMethod: 'standard' | 'express' | 'same_day';
  paymentMethod: 'cod' | 'card_gateway';
  paymentStatus?: Order['payment_status'];
  orderStatus?: OrderStatus;
  subtotal: number;
  discount: number;
  couponCode?: string;
  shippingFee: number;
  tax: number;
  total: number;
  currency: string;
  requiresPrescription: boolean;
  prescriptionId?: string;
  serverSignature: string;
  intentId?: string;
  gatewayProvider?: string;
}): Promise<string> {
  const orderId = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const paymentId = `pay_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const normalizedOrderNumber = params.orderNumber.trim().toUpperCase();
  const orderRef = doc(db, 'orders', orderId);
  const paymentRef = doc(db, 'payments', paymentId);
  const trackingRef = doc(db, 'order_tracking', normalizedOrderNumber);

  try {
    await runTransaction(db, async (transaction) => {
      // Read and validate product stock inside Firestore transaction
      const productSnaps = await Promise.all(
        params.items.map((item) => transaction.get(doc(db, 'products', item.product_id))),
      );

      productSnaps.forEach((snap, idx) => {
        const item = params.items[idx];
        if (snap.exists()) {
          const currentStock = Number(snap.data().stock ?? 0);
          if (currentStock < item.quantity) {
            throw new Error(`Insufficient stock for ${item.name}. Available: ${currentStock}`);
          }
          transaction.update(snap.ref, {
            stock: currentStock - item.quantity,
            updated_at: serverTimestamp(),
          });
        }
      });

      const cleanItems = params.items.map((item) => stripUndefined({ ...item }));
      const cleanCustomer = stripUndefined({ ...params.customerSnapshot });
      const cleanShippingAddress = stripUndefined({ ...params.shippingAddressSnapshot });

      const initialPaymentStatus: Order['payment_status'] =
        params.paymentStatus ?? (params.paymentMethod === 'cod' ? 'Pending' : 'Awaiting Payment');

      const initialOrderStatus: OrderStatus =
        params.orderStatus ??
        (params.paymentMethod === 'cod'
          ? 'Pending'
          : initialPaymentStatus === 'Paid'
            ? 'Confirmed'
            : 'Awaiting Payment');

      transaction.set(orderRef, {
        order_number: normalizedOrderNumber,
        user_id: params.userId,
        idempotency_key: params.idempotencyKey,
        items: cleanItems,
        customer_snapshot: cleanCustomer,
        shipping_address_snapshot: cleanShippingAddress,
        delivery_method: params.deliveryMethod,
        payment_method: params.paymentMethod,
        subtotal: params.subtotal,
        discount: params.discount,
        ...(params.couponCode ? { coupon_code: params.couponCode } : {}),
        shipping_fee: params.shippingFee,
        tax: params.tax,
        total: params.total,
        currency: params.currency,
        payment_status: initialPaymentStatus,
        order_status: initialOrderStatus,
        prescription_status: params.requiresPrescription ? 'Under Review' : 'Not Required',
        ...(params.prescriptionId ? { prescription_id: params.prescriptionId } : {}),
        server_signature: params.serverSignature,
        timeline: [
          {
            status: initialOrderStatus,
            note:
              params.paymentMethod === 'cod'
                ? 'Order placed with Cash on Delivery. Waiting for despatch.'
                : initialPaymentStatus === 'Paid'
                  ? 'Online payment confirmed via N-Genius. Waiting for despatch.'
                  : 'Order created; awaiting payment gateway confirmation.',
            timestamp: new Date().toISOString(),
            actor: params.customerSnapshot.email,
          },
        ],
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });

      transaction.set(trackingRef, {
        order_number: normalizedOrderNumber,
        order_id: orderId,
        user_id: params.userId,
        order_status: initialOrderStatus,
        dispatched: false,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });

      const resolvedProvider =
        params.paymentMethod === 'cod'
          ? 'cod'
          : params.gatewayProvider === 'network_international' ||
              params.gatewayProvider === 'telr' ||
              params.gatewayProvider === 'stripe_uae'
            ? params.gatewayProvider
            : 'network_international';

      const cleanIntentId =
        typeof params.intentId === 'string' && params.intentId.trim()
          ? params.intentId.trim().slice(0, 128)
          : undefined;

      transaction.set(
        paymentRef,
        stripUndefined({
          order_id: orderId,
          user_id: params.userId,
          provider: resolvedProvider,
          amount: params.total,
          currency: params.currency,
          status: initialPaymentStatus,
          ...(cleanIntentId ? { intent_id: cleanIntentId } : {}),
          idempotency_key: params.idempotencyKey,
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
        }),
      );

      if (params.prescriptionId) {
        transaction.update(doc(db, 'prescriptions', params.prescriptionId), {
          order_id: orderId,
          updated_at: serverTimestamp(),
        });
      }
    });

    // Clear persistent cart & record movement/notification asynchronously
    await setDoc(doc(db, 'carts', params.userId), {
      user_id: params.userId,
      items: [],
      updated_at: serverTimestamp(),
    });

    await addDoc(collection(db, 'notifications'), {
      user_id: params.userId,
      audience: 'customer',
      title: `Order ${normalizedOrderNumber} Received`,
      message: `Thank you for ordering from PetDrop. Total: ${params.currency} ${params.total.toFixed(2)}.`,
      channel: 'in_app',
      status: 'sent',
      created_at: serverTimestamp(),
    });

    return orderId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `orders/${orderId}`);
  }
}

export async function listUserOrders(userId: string): Promise<Order[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'orders'),
        where('user_id', '==', userId),
        orderBy('created_at', 'desc'),
        limit(50),
      ),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'orders');
  }
}

export function subscribeUserOrders(
  userId: string,
  onOrders: (orders: Order[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  const q = query(
    collection(db, 'orders'),
    where('user_id', '==', userId),
    orderBy('created_at', 'desc'),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      const orders = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }));
      onOrders(orders);
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        try {
          handleFirestoreError(err, OperationType.LIST, 'orders');
        } catch (wrapped) {
          console.error('Order listener error:', wrapped);
        }
      }
    },
  );
}

export async function cancelCustomerOrder(order: Order) {
  const ref = doc(db, 'orders', order.id);
  const normalizedOrderNumber = order.order_number?.trim().toUpperCase() || '';
  const trackingRef = normalizedOrderNumber ? doc(db, 'order_tracking', normalizedOrderNumber) : null;
  try {
    await runTransaction(db, async (transaction) => {
      const snap = await transaction.get(ref);
      if (!snap.exists()) throw new Error('Order not found.');
      const current = snap.data() as Order;
      if (!['Pending', 'Awaiting Payment'].includes(current.order_status)) {
        throw new Error('Only pending orders may be cancelled.');
      }

      const [trackingSnap, ...productSnaps] = await Promise.all([
        trackingRef ? transaction.get(trackingRef) : Promise.resolve(null),
        ...current.items.map((item) => transaction.get(doc(db, 'products', item.product_id))),
      ]);

      productSnaps.forEach((prodSnap, idx) => {
        if (prodSnap.exists()) {
          const qty = current.items[idx]?.quantity || 0;
          transaction.update(prodSnap.ref, {
            stock: Number(prodSnap.data().stock ?? 0) + qty,
            updated_at: serverTimestamp(),
          });
        }
      });

      transaction.update(ref, {
        order_status: 'Cancelled',
        timeline: [
          ...(current.timeline || []),
          {
            status: 'Cancelled',
            note: 'Cancelled by customer.',
            timestamp: new Date().toISOString(),
          },
        ],
        updated_at: serverTimestamp(),
      });

      if (trackingRef && trackingSnap?.exists()) {
        transaction.update(trackingRef, {
          order_status: 'Cancelled',
          updated_at: serverTimestamp(),
        });
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function createPrescriptionRecord(
  rxId: string,
  payload: Omit<Prescription, 'id' | 'created_at' | 'updated_at'>,
) {
  try {
    const cleanPayload = stripUndefined({
      ...payload,
      status: 'Uploaded',
    });
    await setDoc(doc(db, 'prescriptions', rxId), {
      ...cleanPayload,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `prescriptions/${rxId}`);
  }
}

export async function listUserPrescriptions(userId: string): Promise<Prescription[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'prescriptions'),
        where('user_id', '==', userId),
        orderBy('created_at', 'desc'),
      ),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Prescription, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'prescriptions');
  }
}

export async function submitProductReview(payload: {
  product_id: string;
  user_id: string;
  author_name: string;
  rating: number;
  title: string;
  comment: string;
}) {
  const id = `rev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  try {
    await setDoc(doc(db, 'reviews', id), {
      ...payload,
      verified_purchase: false,
      approved: false,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reviews/${id}`);
  }
}

export async function subscribeNewsletter(email: string, source = 'footer') {
  const clean = email.trim().toLowerCase();
  const id = `sub_${clean.replace(/[^a-z0-9]/g, '_').slice(0, 80)}_${Date.now()}`;
  try {
    await setDoc(doc(db, 'newsletter_subscribers', id), {
      email: clean,
      source,
      subscribed_at: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `newsletter_subscribers/${id}`);
  }
}

// --- Admin Firestore Operations ---
export async function adminFetchAllOperationalData() {
  try {
    const [
      ordersSnap,
      rxSnap,
      usersSnap,
      reviewsSnap,
      couponsSnap,
      invSnap,
      movementsSnap,
      adminsSnap,
    ] = await Promise.all([
      getDocs(query(collection(db, 'orders'), orderBy('created_at', 'desc'), limit(100))),
      getDocs(query(collection(db, 'prescriptions'), orderBy('created_at', 'desc'), limit(100))),
      getDocs(query(collection(db, 'users'), limit(100))),
      getDocs(query(collection(db, 'reviews'), limit(100))),
      getDocs(query(collection(db, 'coupons'), limit(50))),
      getDocs(query(collection(db, 'inventory'), limit(100))),
      getDocs(query(collection(db, 'inventory_movements'), orderBy('created_at', 'desc'), limit(50))),
      getDocs(query(collection(db, 'admins'), limit(50))),
    ]);

    return {
      orders: ordersSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) })),
      prescriptions: rxSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Prescription, 'id'>) })),
      customers: usersSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as {
        id: string;
        uid: string;
        email: string;
        display_name: string;
        preferred_emirate?: string;
      }[],
      reviews: reviewsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Review, 'id'>) })),
      coupons: couponsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Coupon, 'id'>) })),
      inventory: invSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<InventoryRecord, 'id'>) })),
      movements: movementsSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<InventoryMovement, 'id'>),
      })),
      staff: adminsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminMember, 'id'>) })),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admin_dashboard');
  }
}

export async function adminUpsertProduct(product: Product, isNew: boolean) {
  const ref = doc(db, 'products', product.id);
  const { created_at: _c, updated_at: _u, id: _id, ...rawRest } = product;
  const cleanVariants = (rawRest.variants || []).map((v) => stripUndefined({ ...v }));
  const { category_id, category_ids } = normalizeCategorySelection(
    rawRest.category_id,
    rawRest.category_ids,
  );
  const cleanRest = stripUndefined({
    ...rawRest,
    category_id: category_id.slice(0, 128),
    category_ids: category_ids.map((cid) => cid.slice(0, 128)),
    variants: cleanVariants,
  });
  try {
    if (isNew) {
      await setDoc(ref, {
        ...cleanRest,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    } else {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          ...cleanRest,
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          ...cleanRest,
          ...(rawRest.compare_at_price === undefined ? { compare_at_price: deleteField() } : {}),
          updated_at: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `products/${product.id}`);
  }
}

export async function adminDeleteProduct(productId: string) {
  try {
    await deleteDoc(doc(db, 'products', productId));
    markSeedIdDeleted(productId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `products/${productId}`);
  }
}

export async function adminUpdateOrderStatus(
  order: Order,
  newStatus: OrderStatus,
  paymentStatus: Order['payment_status'],
  actorEmail: string,
) {
  try {
    await updateDoc(doc(db, 'orders', order.id), {
      order_status: newStatus,
      payment_status: paymentStatus,
      timeline: [
        ...(order.timeline || []).slice(-29),
        {
          status: newStatus,
          note: `Updated to ${newStatus} (Payment: ${paymentStatus}) by staff.`,
          timestamp: new Date().toISOString(),
          actor: actorEmail,
        },
      ],
      updated_at: serverTimestamp(),
    });

    const normalizedOrderNumber = order.order_number?.trim().toUpperCase();
    if (normalizedOrderNumber) {
      const trackingRef = doc(db, 'order_tracking', normalizedOrderNumber);
      const trackingSnap = await getDoc(trackingRef);
      if (trackingSnap.exists()) {
        await updateDoc(trackingRef, {
          order_status: newStatus,
          updated_at: serverTimestamp(),
        });
      } else {
        await setDoc(
          trackingRef,
          stripUndefined({
            order_number: normalizedOrderNumber,
            order_id: order.id,
            user_id: order.user_id,
            order_status: newStatus,
            dispatched: Boolean(order.tracking_number),
            ...(order.tracking_number
              ? {
                  tracking_number: order.tracking_number,
                  courier_name: order.courier_name || 'Max Express UAE',
                }
              : {}),
            created_at: serverTimestamp(),
            updated_at: serverTimestamp(),
          }),
        );
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function adminUpdateOrderTracking(
  order: Order,
  trackingNumber: string,
  courierName = 'Max Express UAE',
  actorEmail = 'staff',
) {
  const cleanTracking = trackingNumber.trim();
  const cleanCourier = (courierName.trim() || 'Max Express UAE').slice(0, 80);
  if (cleanTracking && !/^[A-Za-z0-9_-]{3,40}$/.test(cleanTracking)) {
    throw new Error(
      'Tracking ID must be 3–40 letters, numbers, hyphens, or underscores.',
    );
  }

  const normalizedOrderNumber = order.order_number?.trim().toUpperCase();
  const orderRef = doc(db, 'orders', order.id);

  try {
    const latestSnap = await getDoc(orderRef);
    const latestData = latestSnap.exists() ? (latestSnap.data() as Partial<Order>) : undefined;
    const currentStatus: OrderStatus =
      (latestData?.order_status as OrderStatus | undefined) || order.order_status;
    const currentTimeline = Array.isArray(latestData?.timeline)
      ? latestData.timeline
      : order.timeline || [];

    if (!cleanTracking) {
      const clearedStatus: OrderStatus =
        currentStatus === 'Shipped' ? 'Confirmed' : currentStatus;
      await updateDoc(orderRef, {
        order_status: clearedStatus,
        tracking_number: deleteField(),
        courier_name: deleteField(),
        timeline: [
          ...currentTimeline.slice(-29),
          {
            status: clearedStatus,
            note: 'Courier tracking ID cleared by staff. Waiting for despatch.',
            timestamp: new Date().toISOString(),
            actor: actorEmail,
          },
        ],
        updated_at: serverTimestamp(),
      });

      if (normalizedOrderNumber) {
        const trackingRef = doc(db, 'order_tracking', normalizedOrderNumber);
        const trackingSnap = await getDoc(trackingRef);
        if (trackingSnap.exists()) {
          await updateDoc(trackingRef, {
            dispatched: false,
            tracking_number: deleteField(),
            courier_name: deleteField(),
            order_status: clearedStatus,
            updated_at: serverTimestamp(),
          });
        } else {
          await setDoc(trackingRef, {
            order_number: normalizedOrderNumber,
            order_id: order.id,
            user_id: latestData?.user_id || order.user_id,
            order_status: clearedStatus,
            dispatched: false,
            created_at: serverTimestamp(),
            updated_at: serverTimestamp(),
          });
        }
      }
      return;
    }

    const shouldAdvanceToShipped = [
      'Pending',
      'Awaiting Payment',
      'Confirmed',
      'Processing',
      'Packed',
    ].includes(currentStatus);
    const nextOrderStatus: OrderStatus = shouldAdvanceToShipped ? 'Shipped' : currentStatus;

    await updateDoc(orderRef, {
      order_status: nextOrderStatus,
      tracking_number: cleanTracking,
      courier_name: cleanCourier,
      timeline: [
        ...currentTimeline.slice(-29),
        {
          status: nextOrderStatus,
          note: `Dispatched via ${cleanCourier}. Live delivery tracking is now active for Order ${normalizedOrderNumber || order.order_number}.`,
          timestamp: new Date().toISOString(),
          actor: actorEmail,
        },
      ],
      updated_at: serverTimestamp(),
    });

    if (normalizedOrderNumber) {
      const trackingRef = doc(db, 'order_tracking', normalizedOrderNumber);
      const trackingSnap = await getDoc(trackingRef);
      if (trackingSnap.exists()) {
        await updateDoc(trackingRef, {
          dispatched: true,
          tracking_number: cleanTracking,
          courier_name: cleanCourier,
          order_status: nextOrderStatus,
          updated_at: serverTimestamp(),
        });
      } else {
        await setDoc(trackingRef, {
          order_number: normalizedOrderNumber,
          order_id: order.id,
          user_id: latestData?.user_id || order.user_id,
          order_status: nextOrderStatus,
          dispatched: true,
          tracking_number: cleanTracking,
          courier_name: cleanCourier,
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function adminReviewPrescription(
  rxId: string,
  status: Exclude<PrescriptionStatus, 'Not Required'>,
  reviewNotes: string,
  reviewerUid: string,
) {
  try {
    await updateDoc(doc(db, 'prescriptions', rxId), {
      status,
      review_notes: reviewNotes,
      reviewed_by: reviewerUid,
      updated_at: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `prescriptions/${rxId}`);
  }
}

export async function adminAdjustStock(
  productId: string,
  sku: string,
  newStock: number,
  delta: number,
  reason: InventoryMovement['reason'],
  actorUid: string,
  note: string,
  options?: {
    reorderThreshold?: number;
    reservedQuantity?: number;
    supplierName?: string;
  },
) {
  const safeStock = Math.max(0, Math.round(Number(newStock) || 0));
  const safeThreshold = Math.max(0, Math.round(Number(options?.reorderThreshold ?? 10) || 0));
  const safeReserved = Math.max(0, Math.round(Number(options?.reservedQuantity ?? 0) || 0));
  const safeSupplier = (options?.supplierName || 'PetDrop UAE Distribution').trim().slice(0, 120) || 'PetDrop UAE Distribution';
  const safeNote = (note || 'Inventory update').trim().slice(0, 300);
  const movementId = `mov_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'products', productId), {
      stock: safeStock,
      updated_at: serverTimestamp(),
    });
    batch.set(
      doc(db, 'inventory', productId),
      {
        product_id: productId,
        sku: sku.slice(0, 64),
        quantity_on_hand: safeStock,
        reserved_quantity: safeReserved,
        reorder_threshold: safeThreshold,
        supplier_name: safeSupplier,
        updated_at: serverTimestamp(),
      },
      { merge: true },
    );
    batch.set(doc(db, 'inventory_movements', movementId), {
      product_id: productId,
      sku: sku.slice(0, 64),
      delta: Math.round(Number(delta) || 0),
      reason,
      actor_uid: actorUid,
      note: safeNote,
      created_at: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `inventory/${productId}`);
  }
}

export async function adminBulkRestock(
  updates: Array<{
    productId: string;
    sku: string;
    currentStock: number;
    addUnits: number;
    reorderThreshold?: number;
    reservedQuantity?: number;
    supplierName?: string;
  }>,
  actorUid: string,
  note = 'Bulk low-stock replenishment',
) {
  if (updates.length === 0) return;
  try {
    const batch = writeBatch(db);
    const stamp = Date.now();
    updates.slice(0, 50).forEach((entry, idx) => {
      const add = Math.max(1, Math.round(Number(entry.addUnits) || 0));
      const nextStock = Math.max(0, Math.round(Number(entry.currentStock) || 0) + add);
      const threshold = Math.max(0, Math.round(Number(entry.reorderThreshold ?? 10) || 0));
      const reserved = Math.max(0, Math.round(Number(entry.reservedQuantity ?? 0) || 0));
      const supplier =
        (entry.supplierName || 'PetDrop UAE Distribution').trim().slice(0, 120) ||
        'PetDrop UAE Distribution';

      batch.update(doc(db, 'products', entry.productId), {
        stock: nextStock,
        updated_at: serverTimestamp(),
      });
      batch.set(
        doc(db, 'inventory', entry.productId),
        {
          product_id: entry.productId,
          sku: entry.sku.slice(0, 64),
          quantity_on_hand: nextStock,
          reserved_quantity: reserved,
          reorder_threshold: threshold,
          supplier_name: supplier,
          updated_at: serverTimestamp(),
        },
        { merge: true },
      );
      batch.set(doc(db, 'inventory_movements', `mov_${stamp}_${idx}_${entry.productId.slice(0, 12)}`), {
        product_id: entry.productId,
        sku: entry.sku.slice(0, 64),
        delta: add,
        reason: 'restock',
        actor_uid: actorUid,
        note: note.slice(0, 300),
        created_at: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'inventory/bulk_restock');
  }
}

export async function adminSaveStoreSettings(settings: StoreSettings) {
  const safeNum = (value: unknown, fallback: number, max = 1_000_000) => {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) return fallback;
    return Math.min(max, Math.round(n * 100) / 100);
  };
  const clampedScrollSec = Number.isFinite(Number(settings.hero_scroll_seconds))
    ? Math.max(1, Math.min(30, Math.round(Number(settings.hero_scroll_seconds))))
    : 3;

  const payload = stripUndefined({
    brand_name:
      (settings.brand_name || DEFAULT_STORE_SETTINGS.brand_name).trim().slice(0, 80) ||
      DEFAULT_STORE_SETTINGS.brand_name,
    domain:
      (settings.domain || DEFAULT_STORE_SETTINGS.domain).trim().slice(0, 120) ||
      DEFAULT_STORE_SETTINGS.domain,
    tagline: (settings.tagline || DEFAULT_STORE_SETTINGS.tagline).trim().slice(0, 180),
    currency_code:
      (settings.currency_code || DEFAULT_STORE_SETTINGS.currency_code).trim().slice(0, 8) ||
      DEFAULT_STORE_SETTINGS.currency_code,
    vat_rate_percent: Math.min(
      30,
      safeNum(settings.vat_rate_percent, DEFAULT_STORE_SETTINGS.vat_rate_percent, 30),
    ),
    free_shipping_threshold: safeNum(
      settings.free_shipping_threshold,
      DEFAULT_STORE_SETTINGS.free_shipping_threshold,
    ),
    standard_shipping_fee: safeNum(
      settings.standard_shipping_fee,
      DEFAULT_STORE_SETTINGS.standard_shipping_fee,
    ),
    express_shipping_fee: safeNum(
      settings.express_shipping_fee,
      DEFAULT_STORE_SETTINGS.express_shipping_fee,
    ),
    same_day_shipping_fee: safeNum(
      settings.same_day_shipping_fee,
      DEFAULT_STORE_SETTINGS.same_day_shipping_fee ?? 45,
    ),
    cod_enabled: Boolean(settings.cod_enabled),
    online_gateway_enabled: settings.online_gateway_enabled ?? true,
    restricted_medicine_sales_enabled: Boolean(settings.restricted_medicine_sales_enabled),
    support_email: (settings.support_email || '').trim().slice(0, 120),
    support_phone: (settings.support_phone || '').trim().slice(0, 40),
    default_country: (settings.default_country || DEFAULT_STORE_SETTINGS.default_country)
      .trim()
      .slice(0, 64),
    emirates: Array.isArray(settings.emirates)
      ? settings.emirates
          .map((e) => String(e).trim().slice(0, 64))
          .filter(Boolean)
          .slice(0, 20)
      : DEFAULT_STORE_SETTINGS.emirates,
    hero_scroll_seconds: clampedScrollSec,
    telegram_chat_id:
      typeof settings.telegram_chat_id === 'string'
        ? settings.telegram_chat_id.trim().slice(0, 200)
        : '',
    telegram_chat_id_2:
      typeof settings.telegram_chat_id_2 === 'string'
        ? settings.telegram_chat_id_2.trim().slice(0, 200)
        : '',
  });

  try {
    await setDoc(doc(db, 'settings', 'store'), {
      ...payload,
      updated_at: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/store');
  }
}

export async function adminModerateReview(reviewId: string, approved: boolean) {
  try {
    await updateDoc(doc(db, 'reviews', reviewId), {
      approved,
      updated_at: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reviews/${reviewId}`);
  }
}

export async function adminUpsertCoupon(coupon: Coupon, isNew: boolean) {
  const ref = doc(db, 'coupons', coupon.id);
  const { id: _id, ...rawRest } = coupon;
  const cleanRest = stripUndefined(rawRest);
  try {
    if (isNew) {
      await setDoc(ref, {
        ...cleanRest,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...cleanRest,
        updated_at: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `coupons/${coupon.id}`);
  }
}

export async function adminUpsertCategory(cat: Category, isNew: boolean) {
  const ref = doc(db, 'categories', cat.id);
  const { id: _id, created_at: _c, updated_at: _u, ...rawRest } = cat as Category & {
    created_at?: unknown;
    updated_at?: unknown;
  };
  const allowedThemes: NonNullable<Category['card_theme']>[] = ['amber', 'forest', 'sage', 'sand'];
  const sanitized = {
    ...rawRest,
    name: rawRest.name.trim().slice(0, 100),
    slug: rawRest.slug.trim().toLowerCase().slice(0, 100),
    description: rawRest.description?.trim() ? rawRest.description.trim().slice(0, 600) : undefined,
    image: rawRest.image?.trim() ? rawRest.image.trim().slice(0, 500) : undefined,
    parent_id: rawRest.parent_id?.trim() ? rawRest.parent_id.trim().slice(0, 128) : undefined,
    display_order: Number.isFinite(Number(rawRest.display_order)) ? Number(rawRest.display_order) : 1,
    active: Boolean(rawRest.active),
    card_subtitle: rawRest.card_subtitle?.trim() ? rawRest.card_subtitle.trim().slice(0, 80) : undefined,
    card_cta_label: rawRest.card_cta_label?.trim() ? rawRest.card_cta_label.trim().slice(0, 32) : undefined,
    card_theme:
      rawRest.card_theme && allowedThemes.includes(rawRest.card_theme)
        ? rawRest.card_theme
        : undefined,
  };
  const cleanRest = stripUndefined(sanitized);
  try {
    if (isNew) {
      await setDoc(ref, {
        ...cleanRest,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    } else {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          ...cleanRest,
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          ...cleanRest,
          ...(sanitized.description === undefined ? { description: deleteField() } : {}),
          ...(sanitized.image === undefined ? { image: deleteField() } : {}),
          ...(sanitized.parent_id === undefined ? { parent_id: deleteField() } : {}),
          ...(sanitized.card_subtitle === undefined ? { card_subtitle: deleteField() } : {}),
          ...(sanitized.card_cta_label === undefined ? { card_cta_label: deleteField() } : {}),
          ...(sanitized.card_theme === undefined ? { card_theme: deleteField() } : {}),
          updated_at: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `categories/${cat.id}`);
  }
}

export async function adminDeleteCategory(categoryId: string) {
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
    markCategoryIdDeleted(categoryId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `categories/${categoryId}`);
  }
}

export async function adminUpsertBrand(brand: Brand, isNew: boolean) {
  const ref = doc(db, 'brands', brand.id);
  const { id: _id, created_at: _c, updated_at: _u, ...rawRest } = brand as Brand & {
    created_at?: unknown;
    updated_at?: unknown;
  };
  const sanitized = {
    ...rawRest,
    name: rawRest.name.trim().slice(0, 120),
    slug: rawRest.slug.trim().toLowerCase().slice(0, 120),
    logo: rawRest.logo?.trim() ? rawRest.logo.trim().slice(0, 500) : undefined,
    description: rawRest.description?.trim() ? rawRest.description.trim().slice(0, 800) : undefined,
    website: rawRest.website?.trim() ? rawRest.website.trim().slice(0, 300) : undefined,
    active: Boolean(rawRest.active),
  };
  const cleanRest = stripUndefined(sanitized);
  try {
    if (isNew) {
      await setDoc(ref, {
        ...cleanRest,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    } else {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          ...cleanRest,
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          ...cleanRest,
          ...(sanitized.logo === undefined ? { logo: deleteField() } : {}),
          ...(sanitized.description === undefined ? { description: deleteField() } : {}),
          ...(sanitized.website === undefined ? { website: deleteField() } : {}),
          updated_at: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `brands/${brand.id}`);
  }
}

export async function adminDeleteBrand(brandId: string) {
  try {
    await deleteDoc(doc(db, 'brands', brandId));
    markBrandIdDeleted(brandId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `brands/${brandId}`);
  }
}

export async function adminUpsertStarterBundle(bundle: StarterBundle, isNew: boolean) {
  const ref = doc(db, 'bundles', bundle.id);
  const { id: _id, created_at: _c, updated_at: _u, ...rawRest } = bundle as StarterBundle & {
    created_at?: unknown;
    updated_at?: unknown;
  };
  const productIds = Array.from(
    new Set((rawRest.product_ids || []).map((pid) => pid.trim()).filter(Boolean)),
  ).slice(0, 10);
  const sanitized = {
    ...rawRest,
    title: rawRest.title.trim().slice(0, 120),
    slug: rawRest.slug.trim().toLowerCase().slice(0, 140),
    product_ids: productIds,
    bundle_price: Math.max(0, Number(rawRest.bundle_price) || 0),
    compare_at_price: Math.max(0, Number(rawRest.compare_at_price) || 0),
    description: rawRest.description?.trim() ? rawRest.description.trim().slice(0, 500) : undefined,
    image: rawRest.image?.trim() ? rawRest.image.trim().slice(0, 500) : undefined,
    display_order: Number.isFinite(Number(rawRest.display_order)) ? Number(rawRest.display_order) : 1,
    active: Boolean(rawRest.active),
  };
  const cleanRest = stripUndefined(sanitized);
  try {
    if (isNew) {
      await setDoc(ref, {
        ...cleanRest,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    } else {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          ...cleanRest,
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          ...cleanRest,
          ...(sanitized.description === undefined ? { description: deleteField() } : {}),
          ...(sanitized.image === undefined ? { image: deleteField() } : {}),
          updated_at: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `bundles/${bundle.id}`);
  }
}

export async function adminDeleteStarterBundle(bundleId: string) {
  try {
    await deleteDoc(doc(db, 'bundles', bundleId));
    markBundleIdDeleted(bundleId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `bundles/${bundleId}`);
  }
}

export async function adminUpsertShowcaseCard(card: ShowcaseCard, isNew: boolean) {
  const safeUrl = card.destination_url.trim();
  if (!isSafeStorefrontUrl(safeUrl, 300)) {
    throw new Error('Destination URL must start with /, https://, or http://.');
  }
  const cleanImages = (card.images || [])
    .map((u) => u.trim().slice(0, 500))
    .filter((u) => isSafeStorefrontUrl(u, 500))
    .slice(0, 3);
  if (cleanImages.length === 0) {
    throw new Error('Please choose or upload at least 1 valid showcase image.');
  }

  const ref = doc(db, 'showcase_cards', card.id);
  const { id: _id, created_at: _c, updated_at: _u, ...rawRest } = card as ShowcaseCard & {
    created_at?: unknown;
    updated_at?: unknown;
  };
  const sanitized = {
    title: rawRest.title.trim().slice(0, 80),
    subtitle: rawRest.subtitle?.trim() ? rawRest.subtitle.trim().slice(0, 100) : undefined,
    cta_label: rawRest.cta_label.trim().slice(0, 40),
    destination_url: safeUrl.slice(0, 300),
    theme: rawRest.theme === 'forest' ? 'forest' : 'amber',
    dome_side: rawRest.dome_side === 'right' ? 'right' : 'left',
    images: cleanImages,
    display_order: Number.isFinite(Number(rawRest.display_order)) ? Number(rawRest.display_order) : 1,
    active: Boolean(rawRest.active),
  };
  const cleanRest = stripUndefined(sanitized);
  try {
    if (isNew) {
      await setDoc(ref, {
        ...cleanRest,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    } else {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          ...cleanRest,
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          ...cleanRest,
          ...(sanitized.subtitle === undefined ? { subtitle: deleteField() } : {}),
          updated_at: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `showcase_cards/${card.id}`);
  }
}

export async function adminDeleteShowcaseCard(cardId: string) {
  try {
    await deleteDoc(doc(db, 'showcase_cards', cardId));
    markShowcaseIdDeleted(cardId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `showcase_cards/${cardId}`);
  }
}

async function ensureHomeSectionsMarkerAndDefaults(skipBannerId: string) {
  const homeMarkerRef = doc(db, 'banners', 'banner-home-sections-sync');
  const heroMarkerRef = doc(db, 'banners', 'banner-hero-slides-sync');
  const [homeMarkerSnap, heroMarkerSnap] = await Promise.all([
    getDoc(homeMarkerRef),
    getDoc(heroMarkerRef),
  ]);
  if (homeMarkerSnap.exists() && heroMarkerSnap.exists()) return;

  const existingSnap = await getDocs(collection(db, 'banners'));
  const existingIds = new Set(existingSnap.docs.map((d) => d.id));
  const deletedBannerIds = getDeletedBannerIds();

  const batch = writeBatch(db);
  for (const sb of SEED_BANNERS) {
    const shouldCheck = !homeMarkerSnap.exists() || sb.placement === 'hero_slide';
    if (
      shouldCheck &&
      sb.id !== skipBannerId &&
      !existingIds.has(sb.id) &&
      !deletedBannerIds.has(sb.id)
    ) {
      const { id: sbId, ...sbData } = sb;
      batch.set(doc(db, 'banners', sbId), {
        ...stripUndefined(sbData),
        updated_at: serverTimestamp(),
      });
    }
  }
  if (!homeMarkerSnap.exists()) {
    batch.set(homeMarkerRef, {
      placement: 'section_marker',
      headline: 'Home sections synced',
      active: true,
      updated_at: serverTimestamp(),
    });
  }
  if (!heroMarkerSnap.exists()) {
    batch.set(heroMarkerRef, {
      placement: 'section_marker',
      headline: 'Hero slides synced',
      active: true,
      updated_at: serverTimestamp(),
    });
  }
  await batch.commit();
}

export async function adminUpsertBanner(banner: Banner, isNew: boolean) {
  const trimmedHeadline = banner.headline.trim().slice(0, 160);
  if (trimmedHeadline.length < 2) {
    throw new Error('Headline must be at least 2 characters.');
  }
  if (banner.destination_url?.trim() && !isSafeStorefrontUrl(banner.destination_url, 300)) {
    throw new Error('Destination URL must start with /, https://, or http://.');
  }
  if (banner.image?.trim() && !isSafeStorefrontUrl(banner.image, 500)) {
    throw new Error('Image URL must start with /, https://, or http://.');
  }
  const allowedPlacements: Banner['placement'][] = [
    'hero_slide',
    'announcement',
    'weekly_deals',
    'subscribe_save',
    'homepage_promo',
    'pet_care_tip',
  ];
  const safePlacement = allowedPlacements.includes(banner.placement)
    ? banner.placement
    : 'homepage_promo';

  const sanitized = {
    placement: safePlacement,
    headline: trimmedHeadline,
    description: banner.description?.trim() ? banner.description.trim().slice(0, 400) : undefined,
    cta_label: banner.cta_label?.trim() ? banner.cta_label.trim().slice(0, 60) : undefined,
    destination_url: banner.destination_url?.trim()
      ? banner.destination_url.trim().slice(0, 300)
      : undefined,
    image: banner.image?.trim() ? banner.image.trim().slice(0, 500) : undefined,
    display_order: Number.isFinite(Number(banner.display_order))
      ? Math.max(0, Math.min(999, Math.floor(Number(banner.display_order))))
      : 1,
    secondary_cta_enabled:
      typeof banner.secondary_cta_enabled === 'boolean' ? banner.secondary_cta_enabled : undefined,
    active: Boolean(banner.active),
  };
  const cleanRest = stripUndefined(sanitized);
  const ref = doc(db, 'banners', banner.id);
  try {
    await ensureHomeSectionsMarkerAndDefaults(banner.id);
    if (isNew) {
      await setDoc(ref, {
        ...cleanRest,
        updated_at: serverTimestamp(),
      });
    } else {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          ...cleanRest,
          updated_at: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          ...cleanRest,
          ...(sanitized.description === undefined ? { description: deleteField() } : {}),
          ...(sanitized.cta_label === undefined ? { cta_label: deleteField() } : {}),
          ...(sanitized.destination_url === undefined ? { destination_url: deleteField() } : {}),
          ...(sanitized.image === undefined ? { image: deleteField() } : {}),
          ...(sanitized.secondary_cta_enabled === undefined
            ? { secondary_cta_enabled: deleteField() }
            : {}),
          updated_at: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `banners/${banner.id}`);
  }
}

export async function adminDeleteBanner(bannerId: string) {
  try {
    await ensureHomeSectionsMarkerAndDefaults(bannerId);
    await deleteDoc(doc(db, 'banners', bannerId));
    markBannerIdDeleted(bannerId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `banners/${bannerId}`);
  }
}

export async function adminUpsertStaffMember(member: AdminMember) {
  try {
    await setDoc(doc(db, 'admins', member.uid), {
      uid: member.uid,
      email: member.email,
      role: member.role,
      active: member.active,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `admins/${member.uid}`);
  }
}
