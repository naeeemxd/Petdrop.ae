import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  User as FirebaseUser,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DEFAULT_STORE_SETTINGS,
  SEED_BANNERS,
  SEED_BRANDS,
  SEED_CATEGORIES,
  SEED_PRODUCTS,
  SEED_REVIEWS,
  SEED_SHOWCASE_CARDS,
  SEED_STARTER_BUNDLES,
} from '../data/seedCatalog';
import { auth, googleProvider } from '../firebase/client';
import {
  ensureUserDocument,
  fetchStorefrontData,
  getStaffRoleForUser,
  loadUserCart,
  loadUserWishlist,
  saveUserCart,
  saveUserWishlist,
} from '../services/firestoreService';
import type {
  Banner,
  Brand,
  CartItem,
  Category,
  Product,
  ProductVariant,
  Review,
  ShowcaseCard,
  StaffRole,
  StarterBundle,
  StoreSettings,
} from '../types/petdrop';

const GUEST_CART_KEY = 'petdrop_guest_cart_v1';
const GUEST_WISHLIST_KEY = 'petdrop_guest_wishlist_v1';

interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'error' | 'info';
}

interface StoreContextValue {
  user: FirebaseUser | null;
  authReady: boolean;
  staffRole: StaffRole | null;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  products: Product[];
  categories: Category[];
  brands: Brand[];
  starterBundles: StarterBundle[];
  showcaseCards: ShowcaseCard[];
  banners: Banner[];
  reviews: Review[];
  settings: StoreSettings;
  isFirestoreSeeded: boolean;
  catalogLoading: boolean;
  refetchCatalog: () => void;
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  addToCart: (product: Product, variant?: ProductVariant, quantity?: number) => void;
  updateCartQty: (productId: string, variantId: string | undefined, qty: number) => void;
  removeFromCart: (productId: string, variantId?: string) => void;
  clearCart: () => void;
  wishlist: string[];
  toggleWishlist: (productId: string) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  recentSearches: string[];
  recordSearch: (term: string) => void;
  formatPrice: (amount: number) => string;
  rtlMode: boolean;
  setRtlMode: (rtl: boolean) => void;
  toasts: ToastMessage[];
  pushToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [staffRole, setStaffRole] = useState<StaffRole | null>(null);
  const [cart, setCart] = useState<CartItem[]>(() => readLocalJson(GUEST_CART_KEY, []));
  const [wishlist, setWishlist] = useState<string[]>(() => readLocalJson(GUEST_WISHLIST_KEY, []));
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(() =>
    readLocalJson('petdrop_recent_searches', ['Salmon dog food', 'Omega-3', 'Oatmeal shampoo']),
  );
  const [rtlMode, setRtlMode] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const pushToast = (text: string, tone: ToastMessage['tone'] = 'success') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, tone === 'error' ? 5500 : 4200);
  };

  useEffect(() => {
    document.documentElement.dir = rtlMode ? 'rtl' : 'ltr';
  }, [rtlMode]);

  const {
    data: catalogData,
    isLoading: catalogLoading,
    refetch: refetchCatalog,
  } = useQuery({
    queryKey: ['storefront-catalog', Boolean(staffRole)],
    queryFn: () => fetchStorefrontData(Boolean(staffRole)),
    staleTime: 60_000,
    placeholderData: {
      products: SEED_PRODUCTS,
      categories: SEED_CATEGORIES,
      brands: SEED_BRANDS,
      starterBundles: SEED_STARTER_BUNDLES,
      showcaseCards: SEED_SHOWCASE_CARDS,
      banners: SEED_BANNERS,
      settings: DEFAULT_STORE_SETTINGS,
      reviews: SEED_REVIEWS,
      isFirestoreSeeded: false,
    },
  });

  // Firebase Auth listener + guest-to-user cart & wishlist sync
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      if (fbUser) {
        try {
          await ensureUserDocument(fbUser);
          const role = await getStaffRoleForUser(fbUser.uid, fbUser.email);
          setStaffRole(role);

          const guestCart = readLocalJson<CartItem[]>(GUEST_CART_KEY, []);
          const cloudCart = await loadUserCart(fbUser.uid);
          const mergedMap = new Map<string, CartItem>();
          for (const item of cloudCart?.items || []) {
            mergedMap.set(`${item.product_id}:${item.variant_id || ''}`, item);
          }
          for (const item of guestCart) {
            const key = `${item.product_id}:${item.variant_id || ''}`;
            const existing = mergedMap.get(key);
            mergedMap.set(key, existing ? { ...existing, quantity: existing.quantity + item.quantity } : item);
          }
          const mergedCart = Array.from(mergedMap.values());
          setCart(mergedCart);
          if (guestCart.length > 0) {
            await saveUserCart(fbUser.uid, mergedCart);
            localStorage.removeItem(GUEST_CART_KEY);
          }

          const guestWish = readLocalJson<string[]>(GUEST_WISHLIST_KEY, []);
          const cloudWish = await loadUserWishlist(fbUser.uid);
          const mergedWish = Array.from(new Set([...cloudWish, ...guestWish]));
          setWishlist(mergedWish);
          if (guestWish.length > 0) {
            await saveUserWishlist(fbUser.uid, mergedWish);
            localStorage.removeItem(GUEST_WISHLIST_KEY);
          }
        } catch (err) {
          console.error('Auth sync error:', err);
        }
      } else {
        setStaffRole(null);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const signInWithGoogle = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      pushToast('Signed in to PetDrop successfully.');
      void queryClient.invalidateQueries({ queryKey: ['storefront-catalog'] });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Sign-in cancelled or blocked.', 'error');
    }
  };

  const logout = async () => {
    await signOut(auth);
    setCart([]);
    setWishlist([]);
    setStaffRole(null);
    pushToast('Signed out.', 'info');
  };

  const persistCart = (next: CartItem[]) => {
    setCart(next);
    if (user) {
      void saveUserCart(user.uid, next);
    } else {
      localStorage.setItem(GUEST_CART_KEY, JSON.stringify(next));
    }
  };

  const addToCart = (product: Product, variant?: ProductVariant, quantity = 1) => {
    const activeVariant = variant || product.variants[0];
    const unitPrice = activeVariant ? activeVariant.price : product.price;
    const sku = activeVariant ? activeVariant.sku : product.sku;
    const maxStock = activeVariant ? activeVariant.stock : product.stock;

    if (maxStock <= 0) {
      pushToast(`${product.name} is currently out of stock.`, 'error');
      return;
    }

    const itemImage = activeVariant?.image || product.images[0] || '';
    const existingIdx = cart.findIndex(
      (i) => i.product_id === product.id && i.variant_id === activeVariant?.id,
    );
    const next = [...cart];
    if (existingIdx >= 0) {
      const targetQty = Math.min(maxStock, next[existingIdx].quantity + quantity);
      next[existingIdx] = {
        ...next[existingIdx],
        quantity: targetQty,
        unit_price: unitPrice,
        image: itemImage,
      };
    } else {
      next.push({
        product_id: product.id,
        ...(activeVariant?.id ? { variant_id: activeVariant.id } : {}),
        ...(activeVariant?.label ? { variant_label: activeVariant.label } : {}),
        sku,
        name: product.name,
        image: itemImage,
        unit_price: unitPrice,
        quantity: Math.min(maxStock, quantity),
        prescription_required: product.prescription_required,
      });
    }
    persistCart(next);
    setCartDrawerOpen(true);
    pushToast(`Added ${product.name} to cart.`);
  };

  const updateCartQty = (productId: string, variantId: string | undefined, qty: number) => {
    if (qty <= 0) {
      removeFromCart(productId, variantId);
      return;
    }
    const next = cart.map((item) =>
      item.product_id === productId && item.variant_id === variantId
        ? { ...item, quantity: Math.min(25, qty) }
        : item,
    );
    persistCart(next);
  };

  const removeFromCart = (productId: string, variantId?: string) => {
    persistCart(cart.filter((i) => !(i.product_id === productId && i.variant_id === variantId)));
  };

  const clearCart = () => {
    persistCart([]);
  };

  const toggleWishlist = (productId: string) => {
    const exists = wishlist.includes(productId);
    const next = exists ? wishlist.filter((id) => id !== productId) : [...wishlist, productId];
    setWishlist(next);
    if (user) {
      void saveUserWishlist(user.uid, next);
    } else {
      localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(next));
    }
    pushToast(exists ? 'Removed from wishlist.' : 'Saved to wishlist.', 'info');
  };

  const recordSearch = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    const next = [clean, ...recentSearches.filter((s) => s.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
    setRecentSearches(next);
    localStorage.setItem('petdrop_recent_searches', JSON.stringify(next));
  };

  const settings = catalogData?.settings || DEFAULT_STORE_SETTINGS;
  const formatPrice = (amount: number) =>
    `${settings.currency_code} ${Number(amount || 0).toFixed(2)}`;

  const value = useMemo<StoreContextValue>(
    () => ({
      user,
      authReady,
      staffRole,
      signInWithGoogle,
      logout,
      products: catalogData?.products || SEED_PRODUCTS,
      categories: catalogData?.categories || SEED_CATEGORIES,
      brands: catalogData?.brands || SEED_BRANDS,
      starterBundles: catalogData?.starterBundles || SEED_STARTER_BUNDLES,
      showcaseCards: catalogData?.showcaseCards || SEED_SHOWCASE_CARDS,
      banners: catalogData?.banners || SEED_BANNERS,
      reviews: catalogData?.reviews || SEED_REVIEWS,
      settings,
      isFirestoreSeeded: Boolean(catalogData?.isFirestoreSeeded),
      catalogLoading,
      refetchCatalog: () => {
        void queryClient.invalidateQueries({ queryKey: ['storefront-catalog'] });
        void refetchCatalog();
      },
      cart,
      cartCount: cart.reduce((sum, i) => sum + i.quantity, 0),
      cartSubtotal: cart.reduce((sum, i) => sum + i.unit_price * i.quantity, 0),
      cartDrawerOpen,
      setCartDrawerOpen,
      addToCart,
      updateCartQty,
      removeFromCart,
      clearCart,
      wishlist,
      toggleWishlist,
      searchOpen,
      setSearchOpen,
      recentSearches,
      recordSearch,
      formatPrice,
      rtlMode,
      setRtlMode,
      toasts,
      pushToast,
      dismissToast,
    }),
    [
      user,
      authReady,
      staffRole,
      catalogData,
      catalogLoading,
      cart,
      cartDrawerOpen,
      wishlist,
      searchOpen,
      recentSearches,
      rtlMode,
      toasts,
      settings,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
