import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileUp,
  Heart,
  Minus,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShoppingBag,
  Star,
  Truck,
  XCircle,
} from 'lucide-react';
import { motion } from 'motion/react';
import { SafeImage } from '../components/common/SafeImage';
import { ProductCard } from '../components/products/ProductCard';
import { useStore } from '../context/StoreContext';
import {
  dispatchPrescriptionNotification,
  uploadPrescriptionToPrivateStorage,
} from '../services/apiClient';
import {
  createPrescriptionRecord,
  listUserPrescriptions,
  submitProductReview,
} from '../services/firestoreService';
import type { Prescription } from '../types/petdrop';
import { getProductCategoryIds } from '../utils/catalogHelpers';
import { prepareImageForUpload, readFileAsDataUrl } from '../utils/imageUpload';

export function ProductDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const {
    user,
    signInWithGoogle,
    products,
    brands,
    categories,
    reviews,
    settings,
    wishlist,
    toggleWishlist,
    addToCart,
    formatPrice,
    pushToast,
  } = useStore();

  const product = products.find((p) => p.slug === slug);
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [qty, setQty] = useState(1);

  // Veterinary Prescription state
  const [userPrescriptions, setUserPrescriptions] = useState<Prescription[]>([]);
  const [rxLoading, setRxLoading] = useState(false);
  const [rxUploading, setRxUploading] = useState(false);
  const [rxError, setRxError] = useState<string | null>(null);
  const [rxPetName, setRxPetName] = useState('');
  const [rxSpecies, setRxSpecies] = useState<'dog' | 'cat' | 'other'>('dog');
  const [rxClinic, setRxClinic] = useState('');

  // Review form state
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    setSelectedVariantIdx(0);
    const initialVariantImg = product?.variants?.[0]?.image;
    if (initialVariantImg) {
      const combined = Array.from(
        new Set([
          ...(product?.images || []),
          ...(product?.variants || [])
            .map((v) => v.image)
            .filter((img): img is string => Boolean(img && img.trim())),
        ]),
      );
      const matchIdx = combined.indexOf(initialVariantImg);
      setSelectedImageIdx(matchIdx >= 0 ? matchIdx : 0);
    } else {
      setSelectedImageIdx(0);
    }
    setQty(1);
    setRxError(null);
    setRxSpecies(product?.pet_type === 'cat' ? 'cat' : 'dog');
    if (typeof window.scrollTo === 'function') {
      try {
        window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
      } catch {
        window.scrollTo(0, 0);
      }
    }
  }, [slug, product?.id, product?.pet_type]);

  const refreshPrescriptions = useCallback(async () => {
    if (!user?.uid || !product?.prescription_required) {
      setUserPrescriptions([]);
      return;
    }
    setRxLoading(true);
    try {
      const list = await listUserPrescriptions(user.uid);
      setUserPrescriptions(list);
    } catch {
      // Non-blocking if user has no records yet
    } finally {
      setRxLoading(false);
    }
  }, [user?.uid, product?.prescription_required]);

  useEffect(() => {
    void refreshPrescriptions();
  }, [refreshPrescriptions]);

  useEffect(() => {
    if (!user?.uid || !product?.prescription_required) return;
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshPrescriptions();
      }
    };
    const handleFocus = () => {
      void refreshPrescriptions();
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [user?.uid, product?.prescription_required, refreshPrescriptions]);

  if (!product) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="text-2xl font-bold">Product not found</h1>
        <Link to="/shop" className="inline-block px-5 py-2.5 rounded-lg bg-[#285943] text-white text-sm font-semibold">
          Return to Catalog
        </Link>
      </div>
    );
  }

  const brand = brands.find((b) => b.id === product.brand_id);
  const productCategoryIds = getProductCategoryIds(product);
  const productCategories = productCategoryIds
    .map((cid) => categories.find((c) => c.id === cid))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));
  const activeVariant = product.variants[selectedVariantIdx];
  const displayPrice = activeVariant ? activeVariant.price : product.price;
  const compareAt = activeVariant?.compare_at_price ?? product.compare_at_price;
  const activeStock = activeVariant ? activeVariant.stock : product.stock;
  const activeSku = activeVariant ? activeVariant.sku : product.sku;
  const isWishlisted = wishlist.includes(product.id);

  const galleryImages = Array.from(
    new Set([
      ...(product.images || []),
      ...(product.variants || [])
        .map((v) => v.image)
        .filter((img): img is string => Boolean(img && img.trim())),
    ]),
  );
  const activeDisplayImage =
    galleryImages[selectedImageIdx] || activeVariant?.image || product.images[0];
  const hasVariantIngredients = Boolean(activeVariant?.ingredients?.trim());
  const activeIngredients = hasVariantIngredients
    ? activeVariant!.ingredients!.trim()
    : product.ingredients;
  const variantSpecs = activeVariant?.specifications || {};
  const hasVariantSpecifications = Object.keys(variantSpecs).length > 0;
  const activeSpecifications: Record<string, string> = {
    ...(product.specifications || {}),
    ...variantSpecs,
  };

  const handleSelectVariant = (idx: number) => {
    setSelectedVariantIdx(idx);
    const chosen = product.variants[idx];
    if (chosen?.image) {
      const matchIdx = galleryImages.indexOf(chosen.image);
      setSelectedImageIdx(matchIdx >= 0 ? matchIdx : 0);
    } else {
      setSelectedImageIdx(0);
    }
  };

  const productReviews = reviews.filter((r) => r.product_id === product.id && r.approved);
  const related = products
    .filter(
      (p) =>
        p.id !== product.id &&
        p.published &&
        (getProductCategoryIds(p).some((cid) => productCategoryIds.includes(cid)) ||
          p.pet_type === product.pet_type),
    )
    .slice(0, 3);

  const relevantPrescriptions = product.prescription_required
    ? userPrescriptions.filter((rx) => rx.product_id === product.id || !rx.product_id)
    : [];
  const statusPriority: Record<Prescription['status'], number> = {
    Approved: 0,
    'Under Review': 1,
    Uploaded: 2,
    Required: 3,
    Rejected: 4,
    Expired: 5,
  };
  const activeRx = [...relevantPrescriptions].sort(
    (a, b) => (statusPriority[a.status] ?? 9) - (statusPriority[b.status] ?? 9),
  )[0];
  const rxApproved = !product.prescription_required || activeRx?.status === 'Approved';
  const canPurchase = activeStock > 0 && rxApproved;

  const handleRxFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      e.target.value = '';
      return;
    }
    if (!user) {
      e.target.value = '';
      await signInWithGoogle();
      return;
    }
    setRxUploading(true);
    setRxError(null);
    try {
      const isPdf =
        file.type.toLowerCase() === 'application/pdf' ||
        file.name.toLowerCase().endsWith('.pdf');
      const payload = isPdf
        ? {
            file_name: file.name,
            file_mime: 'application/pdf',
            content_base64: await readFileAsDataUrl(file, file.name),
          }
        : await prepareImageForUpload(file, {
            maxDimension: 1400,
            maxOutputBytes: 620 * 1024,
          });

      const effectivePetName =
        rxPetName.trim() ||
        (rxSpecies === 'cat' ? 'My Cat' : rxSpecies === 'dog' ? 'My Dog' : 'My Pet');

      const uploaded = await uploadPrescriptionToPrivateStorage({
        ...payload,
        pet_name: effectivePetName,
        pet_species: rxSpecies,
        clinic_name: rxClinic.trim() || undefined,
        product_name: product.name,
        customer_name: user.displayName || undefined,
        customer_email: user.email || undefined,
        telegram_chat_id: settings.telegram_chat_id,
        telegram_chat_id_2: settings.telegram_chat_id_2,
      });

      await createPrescriptionRecord(uploaded.id, {
        user_id: user.uid,
        product_id: product.id,
        product_name: product.name,
        pet_name: effectivePetName,
        pet_species: rxSpecies,
        clinic_name: rxClinic.trim() || undefined,
        file_name: uploaded.file_name,
        file_mime: uploaded.file_mime,
        file_size_bytes: uploaded.file_size_bytes,
        private_storage_ref: uploaded.private_storage_ref,
        status: 'Uploaded',
      });

      void dispatchPrescriptionNotification({
        prescription_id: uploaded.id,
        pet_name: effectivePetName,
        pet_species: rxSpecies,
        clinic_name: rxClinic.trim() || undefined,
        product_name: product.name,
        file_name: uploaded.file_name,
        file_mime: uploaded.file_mime,
        file_size_bytes: uploaded.file_size_bytes,
        customer_name: user.displayName || undefined,
        customer_email: user.email || undefined,
        telegram_chat_id: settings.telegram_chat_id,
        telegram_chat_id_2: settings.telegram_chat_id_2,
      });

      await refreshPrescriptions();
      pushToast('Prescription uploaded. Add to Cart & Buy Now will enable once approved.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Prescription upload failed.';
      setRxError(msg);
      pushToast(msg, 'error');
    } finally {
      setRxUploading(false);
      e.target.value = '';
    }
  };

  const handleAddToCart = () => {
    if (!canPurchase) return;
    addToCart(product, activeVariant, qty);
  };

  const handleBuyNow = () => {
    if (!canPurchase) return;
    addToCart(product, activeVariant, qty);
    navigate('/checkout');
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      await signInWithGoogle();
      return;
    }
    if (reviewComment.trim().length < 4) {
      pushToast('Please write a brief review comment.', 'error');
      return;
    }
    setSubmittingReview(true);
    try {
      await submitProductReview({
        product_id: product.id,
        user_id: user.uid,
        author_name: user.displayName || 'PetDrop Customer',
        rating: reviewRating,
        title: reviewTitle.trim(),
        comment: reviewComment.trim(),
      });
      setReviewTitle('');
      setReviewComment('');
      pushToast('Review submitted for moderation approval.');
    } catch {
      pushToast('Unable to submit review.', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    sku: activeSku,
    brand: { '@type': 'Brand', name: brand?.name || 'PetDrop' },
    description: product.description,
    offers: {
      '@type': 'Offer',
      priceCurrency: settings.currency_code,
      price: displayPrice,
      availability: activeStock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      url: `https://petdrop.ae/product/${product.slug}`,
    },
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-14">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="text-xs text-[#8A928C] flex flex-wrap items-center gap-2">
        <Link to="/" className="hover:text-[#285943]">Home</Link>
        <span>/</span>
        {productCategories.length > 0 && (
          <>
            {productCategories.map((cat, idx) => (
              <React.Fragment key={cat.id}>
                {idx > 0 && <span aria-hidden="true">·</span>}
                <Link to={`/shop?category=${cat.id}`} className="hover:text-[#285943]">
                  {cat.name}
                </Link>
              </React.Fragment>
            ))}
            <span>/</span>
          </>
        )}
        <span className="text-[#303A34] font-medium truncate">{product.name}</span>
      </nav>

      {/* Main Contiguous Product Module */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left Gallery */}
        <motion.div
          key={`gallery-${product.id}`}
          initial={{ opacity: 0.01, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-6 space-y-3 lg:sticky lg:top-24"
        >
          <div className="aspect-[4/3] bg-white border border-[#E5E9E3] rounded-2xl overflow-hidden">
            <motion.div
              key={`${product.id}-${selectedImageIdx}-${activeDisplayImage || ''}`}
              initial={{ opacity: 0.75, scale: 0.99 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="w-full h-full"
            >
              <SafeImage
                src={activeDisplayImage}
                alt={activeVariant ? `${product.name} — ${activeVariant.label}` : product.name}
                className="w-full h-full object-cover"
              />
            </motion.div>
          </div>
          {galleryImages.length > 1 && (
            <div className="flex flex-wrap gap-3">
              {galleryImages.map((img, i) => (
                <button
                  key={`${img}-${i}`}
                  type="button"
                  onClick={() => setSelectedImageIdx(i)}
                  className={`w-20 h-16 rounded-lg overflow-hidden border transition-all ${
                    selectedImageIdx === i ? 'border-[#285943] ring-2 ring-[#285943]/30' : 'border-[#E5E9E3]'
                  }`}
                >
                  <SafeImage src={img} alt={`${product.name} view ${i + 1}`} />
                </button>
              ))}
            </div>
          )}
        </motion.div>

        {/* Right Purchase Panel */}
        <motion.div
          key={`panel-${product.id}`}
          initial={{ opacity: 0.01, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.36, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-6 bg-white border border-[#E5E9E3] rounded-2xl p-6 sm:p-8 space-y-6"
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-[#8A928C]">
              <span>{brand?.name || 'PetDrop'} · SKU {activeSku}</span>
              <span className="inline-flex items-center gap-1 text-[#303A34] font-semibold tabular-nums">
                <Star className="w-3.5 h-3.5 fill-[#F2B96F] text-[#F2B96F]" />
                {product.rating.toFixed(1)} ({product.review_count} reviews)
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#303A34] text-balance">
              {product.name}
            </h1>
            {productCategories.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {productCategories.map((cat) => (
                  <Link
                    key={cat.id}
                    to={`/shop?category=${cat.id}`}
                    className="px-2.5 py-0.5 rounded-md bg-[#EEF4ED] text-[#285943] text-[11px] font-semibold hover:bg-[#DCEAD9] transition-colors"
                  >
                    {cat.name}
                  </Link>
                ))}
              </div>
            )}
            <div className="flex items-baseline gap-3 pt-1 tabular-nums">
              <span className="text-2xl font-extrabold text-[#285943]">
                {formatPrice(displayPrice)}
              </span>
              {compareAt && compareAt > displayPrice && (
                <span className="text-base text-[#8A928C] line-through">
                  {formatPrice(compareAt)}
                </span>
              )}
              <span className="text-xs text-[#8A928C]">Inclusive of UAE 5% VAT calculation at checkout</span>
            </div>
          </div>

          <p className="text-sm text-[#303A34]/85 leading-relaxed">{product.description}</p>

          {/* Variants */}
          {product.variants.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#8A928C]">Select Pack / Tablet Count / Weight</p>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v, idx) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => handleSelectVariant(idx)}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                      selectedVariantIdx === idx
                        ? 'bg-[#285943] text-white border-[#285943]'
                        : 'bg-[#F6F3E9] text-[#303A34] border-[#E5E9E3] hover:border-[#285943]'
                    }`}
                  >
                    {v.image && (
                      <SafeImage
                        src={v.image}
                        alt={v.label}
                        className="w-5 h-5 rounded object-cover shrink-0 border border-black/10 bg-white"
                      />
                    )}
                    <span>
                      {v.label} · {formatPrice(v.price)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Prescription Upload & Approval Gate */}
          {product.prescription_required && (
            <div
              className={`p-4 rounded-xl border space-y-3 ${
                rxApproved
                  ? 'bg-[#EEF4ED] border-[#285943]/35'
                  : activeRx
                    ? 'bg-red-50/60 border-red-200'
                    : 'bg-[#F6F3E9] border-[#E5E9E3]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div
                  className={`flex items-center gap-2 text-sm font-bold ${
                    rxApproved
                      ? 'text-[#285943]'
                      : activeRx
                        ? 'text-red-700'
                        : 'text-[#285943]'
                  }`}
                >
                  {rxApproved ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-[#285943]" />
                  ) : activeRx?.status === 'Rejected' || activeRx?.status === 'Expired' ? (
                    <XCircle className="w-4 h-4 shrink-0 text-red-600" />
                  ) : activeRx ? (
                    <Clock className="w-4 h-4 shrink-0 text-red-600" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 shrink-0 text-[#285943]" />
                  )}
                  <span>
                    {rxApproved
                      ? 'Prescription Approved'
                      : activeRx?.status === 'Rejected' || activeRx?.status === 'Expired'
                        ? 'Not Approved'
                        : activeRx
                          ? 'Not Approved Yet — Pending Review'
                          : 'Veterinary Prescription Required'}
                  </span>
                </div>
                {user && !rxApproved && (
                  <button
                    type="button"
                    onClick={() => void refreshPrescriptions()}
                    disabled={rxLoading}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#285943] hover:underline disabled:opacity-50 shrink-0"
                  >
                    <RefreshCw className={`w-3 h-3 ${rxLoading ? 'animate-spin' : ''}`} />
                    {rxLoading ? 'Checking...' : 'Refresh Status'}
                  </button>
                )}
              </div>

              {rxApproved && activeRx ? (
                <p className="text-xs text-[#285943] leading-relaxed">
                  Approved for <strong>{activeRx.pet_name}</strong> ({activeRx.file_name}).
                </p>
              ) : !user ? (
                <div className="space-y-2.5">
                  <p className="text-xs text-[#303A34]/85 leading-relaxed">
                    Sign in to upload your veterinary prescription. Add to Cart and Buy Now will unlock once approved.
                  </p>
                  <button
                    type="button"
                    onClick={() => void signInWithGoogle()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#285943] text-white text-xs font-semibold hover:bg-[#1E4433] transition-colors"
                  >
                    <FileUp className="w-4 h-4" />
                    Sign In to Upload Prescription
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {activeRx?.status === 'Rejected' || activeRx?.status === 'Expired' ? (
                    <p className="text-xs text-red-700 leading-relaxed">
                      {activeRx.review_notes || 'Your prescription was not approved. Please re-upload a clear, valid veterinary prescription.'}
                    </p>
                  ) : activeRx ? (
                    <p className="text-xs text-[#303A34]/85 leading-relaxed">
                      Uploaded: <strong>{activeRx.file_name}</strong> ({activeRx.pet_name}). Waiting for staff approval — you can re-upload a clearer document if needed.
                    </p>
                  ) : (
                    <p className="text-xs text-[#303A34]/85 leading-relaxed">
                      Upload a photo or PDF of your veterinary prescription. Add to Cart and Buy Now stay disabled until approved.
                    </p>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={rxPetName}
                      onChange={(e) => setRxPetName(e.target.value)}
                      placeholder="Pet name (e.g. Milo)"
                      aria-label="Pet name"
                      className="px-3 py-2 rounded-lg border border-[#E5E9E3] bg-white text-xs text-[#303A34]"
                    />
                    <select
                      value={rxSpecies}
                      onChange={(e) => setRxSpecies(e.target.value as 'dog' | 'cat' | 'other')}
                      aria-label="Pet species"
                      className="px-3 py-2 rounded-lg border border-[#E5E9E3] bg-white text-xs text-[#303A34]"
                    >
                      <option value="dog">Dog</option>
                      <option value="cat">Cat</option>
                      <option value="other">Other Pet</option>
                    </select>
                    <input
                      type="text"
                      value={rxClinic}
                      onChange={(e) => setRxClinic(e.target.value)}
                      placeholder="Clinic name (optional)"
                      aria-label="Clinic name"
                      className="px-3 py-2 rounded-lg border border-[#E5E9E3] bg-white text-xs text-[#303A34]"
                    />
                  </div>

                  {rxError && (
                    <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                      {rxError}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-3">
                    <label
                      className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#285943] text-white text-xs font-semibold hover:bg-[#1E4433] transition-colors ${
                        rxUploading ? 'opacity-60 pointer-events-none' : 'cursor-pointer'
                      }`}
                    >
                      <FileUp className="w-4 h-4" />
                      {rxUploading
                        ? 'Uploading Prescription...'
                        : activeRx
                          ? 'Re-upload Prescription'
                          : 'Upload Prescription'}
                      <input
                        type="file"
                        accept=".pdf,image/*,.heic,.heif"
                        onChange={(e) => void handleRxFileUpload(e)}
                        disabled={rxUploading}
                        className="sr-only"
                      />
                    </label>
                    <span className="text-[11px] text-[#8A928C]">
                      PDF, JPG, PNG, WebP, or iPhone photo
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Quantity & Actions */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center gap-3">
              <div className="inline-flex items-center border border-[#E5E9E3] rounded-lg">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="p-2.5 hover:bg-[#EEF4ED]"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="px-4 text-sm font-bold tabular-nums">{qty}</span>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(Math.max(1, activeStock), q + 1))}
                  aria-label="Increase quantity"
                  className="p-2.5 hover:bg-[#EEF4ED]"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <span className="text-xs text-[#8A928C]">
                {activeStock > 0 ? `${activeStock} units ready to ship` : 'Currently out of stock'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <button
                type="button"
                disabled={!canPurchase}
                onClick={handleAddToCart}
                className="sm:col-span-6 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#285943] text-white text-sm font-semibold hover:bg-[#1E4433] disabled:bg-[#D4E2D9] disabled:text-[#738C7E] disabled:border disabled:border-[#C2D5C9] disabled:cursor-not-allowed disabled:hover:bg-[#D4E2D9] transition-colors"
              >
                <ShoppingBag className="w-4 h-4" />
                Add to Cart
              </button>
              <button
                type="button"
                disabled={!canPurchase}
                onClick={handleBuyNow}
                className="sm:col-span-4 px-5 py-3 rounded-lg bg-[#F2B96F] text-[#303A34] text-sm font-bold hover:bg-[#ebb060] disabled:bg-[#FAECD6] disabled:text-[#9F917C] disabled:border disabled:border-[#EFE0C5] disabled:cursor-not-allowed disabled:hover:bg-[#FAECD6] transition-colors"
              >
                Buy Now
              </button>
              <button
                type="button"
                onClick={() => toggleWishlist(product.id)}
                aria-label="Toggle wishlist"
                className={`sm:col-span-2 inline-flex items-center justify-center py-3 rounded-lg border transition-colors ${
                  isWishlisted
                    ? 'bg-[#285943] text-white border-[#285943]'
                    : 'border-[#E5E9E3] hover:bg-[#EEF4ED]'
                }`}
              >
                <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
              </button>
            </div>
            {product.prescription_required && !rxApproved && (
              <p className="text-xs text-[#8A928C]">
                Add to Cart and Buy Now remain disabled until your prescription is approved.
              </p>
            )}
          </div>

          <div className="pt-4 border-t border-[#E5E9E3] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#303A34]/80">
            <div className="flex items-start gap-2">
              <Truck className="w-4 h-4 text-[#285943] shrink-0 mt-0.5" />
              <span>Free UAE delivery over {formatPrice(settings.free_shipping_threshold)}. Express & Same-Day Dubai available.</span>
            </div>
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-[#285943] shrink-0 mt-0.5" />
              <span>14-day sealed returns on non-prescription nutrition & accessories.</span>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Specifications, Ingredients & Medicine Info */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-6 bg-white border border-[#E5E9E3] rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-[#303A34]">Ingredients & Composition</h2>
            {hasVariantIngredients && activeVariant && (
              <span className="px-2.5 py-0.5 rounded-md bg-[#EEF4ED] text-[#285943] text-[11px] font-semibold">
                {activeVariant.label}
              </span>
            )}
          </div>
          <p className="text-sm text-[#303A34]/80 leading-relaxed">{activeIngredients}</p>
          {product.medicine_information && (
            <div className="pt-4 border-t border-[#E5E9E3] space-y-2 text-xs text-[#303A34]/85">
              <p className="font-bold text-sm text-[#285943]">Manufacturer & Veterinary Guidance</p>
              <p><strong>Active Ingredients:</strong> {product.medicine_information.active_ingredients}</p>
              <p><strong>Intended Use:</strong> {product.medicine_information.intended_use}</p>
              <p><strong>Manufacturer:</strong> {product.medicine_information.manufacturer}</p>
              <p><strong>Storage:</strong> {product.medicine_information.storage_requirements}</p>
              <p><strong>Safety Warnings:</strong> {product.medicine_information.safety_warnings}</p>
              <p><strong>Usage Information:</strong> {product.medicine_information.usage_guidance}</p>
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-white border border-[#E5E9E3] rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-[#303A34]">Specifications</h2>
            {hasVariantSpecifications && activeVariant && (
              <span className="px-2.5 py-0.5 rounded-md bg-[#EEF4ED] text-[#285943] text-[11px] font-semibold">
                {activeVariant.label}
              </span>
            )}
          </div>
          <dl className="divide-y divide-[#E5E9E3] text-sm">
            {Object.entries(activeSpecifications).map(([key, val]) => (
              <div key={key} className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-[#8A928C]">{key}</dt>
                <dd className="font-medium text-[#303A34] text-right">{val}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {/* Customer Reviews */}
      <section className="bg-white border border-[#E5E9E3] rounded-2xl p-6 sm:p-8 space-y-6">
        <h2 className="text-xl font-bold text-[#303A34]">Customer Reviews</h2>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-4">
            {productReviews.length === 0 ? (
              <p className="text-sm text-[#8A928C]">No approved reviews yet for this item.</p>
            ) : (
              productReviews.map((r) => (
                <div key={r.id} className="pb-4 border-b border-[#E5E9E3] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">{r.author_name}</span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#F2B96F]">
                      <Star className="w-3.5 h-3.5 fill-current" /> {r.rating}/5
                    </span>
                  </div>
                  {r.title && <p className="text-sm font-bold">{r.title}</p>}
                  <p className="text-sm text-[#303A34]/80">{r.comment}</p>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleReviewSubmit} className="lg:col-span-5 bg-[#F6F3E9] rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#303A34]">Write a Review</h3>
            <div>
              <label className="block text-xs text-[#8A928C] mb-1">Rating</label>
              <select
                value={reviewRating}
                onChange={(e) => setReviewRating(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] bg-white text-sm"
              >
                <option value={5}>5 Stars — Excellent</option>
                <option value={4}>4 Stars — Very Good</option>
                <option value={3}>3 Stars — Good</option>
                <option value={2}>2 Stars — Fair</option>
                <option value={1}>1 Star — Poor</option>
              </select>
            </div>
            <input
              type="text"
              value={reviewTitle}
              onChange={(e) => setReviewTitle(e.target.value)}
              placeholder="Review headline"
              className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] bg-white text-sm"
            />
            <textarea
              rows={3}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Share how your pet responded..."
              className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] bg-white text-sm"
            />
            <button
              type="submit"
              disabled={submittingReview}
              className="w-full py-2.5 rounded-lg bg-[#285943] text-white text-sm font-semibold hover:bg-[#1E4433]"
            >
              {user ? (submittingReview ? 'Submitting...' : 'Submit for Moderation') : 'Sign In to Review'}
            </button>
          </form>
        </div>
      </section>

      {/* Related Products */}
      {related.length > 0 && (
        <section className="space-y-4 sm:space-y-6">
          <h2 className="text-xl sm:text-2xl font-bold text-[#303A34]">Related Essentials</h2>
          <div className="flex sm:grid overflow-x-auto sm:overflow-visible snap-x snap-mandatory sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6 pb-2 sm:pb-0 -mx-4 px-4 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {related.map((p) => (
              <div
                key={p.id}
                className="w-[calc((100%-12px)/2)] sm:w-auto shrink-0 snap-start flex"
              >
                <ProductCard product={p} />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
