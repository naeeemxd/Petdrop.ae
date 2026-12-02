import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  Heart,
  Minus,
  Plus,
  ShieldAlert,
  ShoppingBag,
  Star,
  Truck,
} from 'lucide-react';
import { SafeImage } from '../components/common/SafeImage';
import { ProductCard } from '../components/products/ProductCard';
import { useStore } from '../context/StoreContext';
import { submitProductReview } from '../services/firestoreService';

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

  // Review form state
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    setSelectedVariantIdx(0);
    setSelectedImageIdx(0);
    setQty(1);
  }, [slug]);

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
  const category = categories.find((c) => c.id === product.category_id);
  const activeVariant = product.variants[selectedVariantIdx];
  const displayPrice = activeVariant ? activeVariant.price : product.price;
  const compareAt = activeVariant?.compare_at_price ?? product.compare_at_price;
  const activeStock = activeVariant ? activeVariant.stock : product.stock;
  const activeSku = activeVariant ? activeVariant.sku : product.sku;
  const isWishlisted = wishlist.includes(product.id);

  const productReviews = reviews.filter((r) => r.product_id === product.id && r.approved);
  const related = products
    .filter((p) => p.id !== product.id && p.published && (p.category_id === product.category_id || p.pet_type === product.pet_type))
    .slice(0, 3);

  const restrictedBlocked =
    product.prescription_required && !settings.restricted_medicine_sales_enabled;

  const handleBuyNow = () => {
    if (restrictedBlocked) {
      pushToast('Restricted prescription medicines are currently gated pending UAE licensing confirmation.', 'error');
      return;
    }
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
      <nav aria-label="Breadcrumb" className="text-xs text-[#8A928C] flex items-center gap-2">
        <Link to="/" className="hover:text-[#285943]">Home</Link>
        <span>/</span>
        {category && (
          <>
            <Link to={`/shop?category=${category.id}`} className="hover:text-[#285943]">
              {category.name}
            </Link>
            <span>/</span>
          </>
        )}
        <span className="text-[#303A34] font-medium truncate">{product.name}</span>
      </nav>

      {/* Main Contiguous Product Module */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left Gallery */}
        <div className="lg:col-span-6 space-y-3 lg:sticky lg:top-24">
          <div className="aspect-[4/3] bg-white border border-[#E5E9E3] rounded-2xl overflow-hidden">
            <SafeImage
              src={product.images[selectedImageIdx] || product.images[0]}
              alt={product.name}
              className="w-full h-full object-cover"
            />
          </div>
          {product.images.length > 1 && (
            <div className="flex gap-3">
              {product.images.map((img, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setSelectedImageIdx(i)}
                  className={`w-20 h-16 rounded-lg overflow-hidden border ${
                    selectedImageIdx === i ? 'border-[#285943] ring-2 ring-[#285943]/30' : 'border-[#E5E9E3]'
                  }`}
                >
                  <SafeImage src={img} alt={`${product.name} view ${i + 1}`} />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Purchase Panel */}
        <div className="lg:col-span-6 bg-white border border-[#E5E9E3] rounded-2xl p-6 sm:p-8 space-y-6">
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
              <p className="text-xs font-semibold text-[#8A928C]">Select Package / Size</p>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v, idx) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedVariantIdx(idx)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                      selectedVariantIdx === idx
                        ? 'bg-[#285943] text-white border-[#285943]'
                        : 'bg-[#F6F3E9] text-[#303A34] border-[#E5E9E3] hover:border-[#285943]'
                    }`}
                  >
                    {v.label} · {formatPrice(v.price)}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Prescription / Compliance Notice */}
          {product.prescription_required && (
            <div className="p-4 rounded-xl bg-[#EEF4ED] border border-[#A8C99A] space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-bold text-[#285943]">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                Prescription Veterinary Medicine
              </div>
              <p className="text-xs text-[#303A34]/85 leading-relaxed">
                {restrictedBlocked
                  ? 'Restricted veterinary medicine sales are currently disabled by store administration pending UAE regulatory licensing confirmation (MOCCAE / municipal requirements).'
                  : 'Valid veterinary prescription upload and authorized staff approval are required before dispatch.'}
              </p>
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
                disabled={activeStock <= 0 || restrictedBlocked}
                onClick={() => addToCart(product, activeVariant, qty)}
                className="sm:col-span-6 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#285943] text-white text-sm font-semibold hover:bg-[#1E4433] disabled:opacity-45 transition-colors"
              >
                <ShoppingBag className="w-4 h-4" />
                Add to Cart
              </button>
              <button
                type="button"
                disabled={activeStock <= 0 || restrictedBlocked}
                onClick={handleBuyNow}
                className="sm:col-span-4 px-5 py-3 rounded-lg bg-[#F2B96F] text-[#303A34] text-sm font-bold hover:bg-[#ebb060] disabled:opacity-45 transition-colors"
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
        </div>
      </div>

      {/* Specifications, Ingredients & Medicine Info */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-6 bg-white border border-[#E5E9E3] rounded-2xl p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#303A34]">Ingredients & Composition</h2>
          <p className="text-sm text-[#303A34]/80 leading-relaxed">{product.ingredients}</p>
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
          <h2 className="text-lg font-bold text-[#303A34]">Specifications</h2>
          <dl className="divide-y divide-[#E5E9E3] text-sm">
            {Object.entries(product.specifications || {}).map(([key, val]) => (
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
        <section className="space-y-6">
          <h2 className="text-2xl font-bold text-[#303A34]">Related Essentials</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
