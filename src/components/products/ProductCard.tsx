import { useEffect, useState } from 'react';
import { Check, FileUp, Heart, ShoppingBag, Star } from 'lucide-react';
import { motion } from 'motion/react';
import { Link } from 'react-router-dom';
import { useStore } from '../../context/StoreContext';
import type { Product } from '../../types/petdrop';
import { SafeImage } from '../common/SafeImage';

interface ProductCardProps {
  product: Product;
  ctaLabel?: string;
  accentVariant?: 'forest' | 'orange';
  showSubscribeNote?: boolean;
}

export function ProductCard({
  product,
  ctaLabel = 'Add',
  accentVariant = 'forest',
  showSubscribeNote = false,
}: ProductCardProps) {
  const { brands, wishlist, toggleWishlist, addToCart, formatPrice } = useStore();
  const [justAdded, setJustAdded] = useState(false);

  const brand = brands.find((b) => b.id === product.brand_id);
  const isWishlisted = wishlist.includes(product.id);
  const secondaryImage = product.images.length > 1 ? product.images[1] : undefined;

  const hasDiscount =
    typeof product.compare_at_price === 'number' && product.compare_at_price > product.price;
  const discountPct = hasDiscount
    ? Math.round(
        ((product.compare_at_price! - product.price) / product.compare_at_price!) * 100,
      )
    : 0;
  const eligibleSubscribe =
    showSubscribeNote && !product.prescription_required && (product.product_type === 'food' || product.product_type === 'supplement');

  useEffect(() => {
    if (!justAdded) return;
    const timer = window.setTimeout(() => setJustAdded(false), 950);
    return () => window.clearTimeout(timer);
  }, [justAdded]);

  const handleAdd = () => {
    addToCart(product);
    setJustAdded(true);
  };

  return (
    <article className="group w-full h-full bg-white border border-[#E5E9E3] rounded-xl overflow-hidden flex flex-col transition-[transform,box-shadow,border-color] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-1 hover:border-[#A8C99A] hover:shadow-[0_12px_28px_-14px_rgba(40,89,67,0.22)]">
      <div className="relative aspect-[4/3] bg-[#EEF4ED] overflow-hidden">
        <Link to={`/product/${product.slug}`} className="block w-full h-full relative">
          <SafeImage
            src={product.images[0]}
            alt={product.name}
            className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]"
          />
          {secondaryImage && (
            <SafeImage
              src={secondaryImage}
              alt={`${product.name} alternate view`}
              className="absolute inset-0 w-full h-full object-cover opacity-0 transition-opacity duration-300 group-hover:opacity-100"
            />
          )}
        </Link>

        {eligibleSubscribe && (
          <span className="absolute top-2 left-2 sm:top-3 sm:left-3 px-1.5 py-0.5 sm:px-2 sm:py-1 rounded sm:rounded-md bg-[#FDE9CE] text-[#9A4B0E] text-[9px] sm:text-[10px] font-bold leading-tight shadow-xs pointer-events-none">
            Subscribe &amp; Save 10%
          </span>
        )}

        <motion.button
          type="button"
          whileTap={{ scale: 0.86 }}
          onClick={() => toggleWishlist(product.id)}
          aria-label={isWishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          className={`absolute top-2 right-2 sm:top-3 sm:right-3 p-1.5 sm:p-2 rounded-md sm:rounded-lg border backdrop-blur-xs transition-colors duration-150 ${
            isWishlisted
              ? 'bg-[#285943] text-white border-[#285943]'
              : 'bg-white/90 text-[#303A34] border-[#E5E9E3] hover:text-[#285943] hover:bg-white'
          }`}
        >
          <motion.span
            key={isWishlisted ? 'saved' : 'unsaved'}
            initial={{ scale: 0.8 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 20 }}
            className="block"
          >
            <Heart className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${isWishlisted ? 'fill-current' : ''}`} />
          </motion.span>
        </motion.button>
      </div>

      <div className="p-2.5 sm:p-4 flex-1 flex flex-col justify-between gap-2 sm:gap-3">
        <div className="space-y-1 sm:space-y-1.5">
          {/* Clean unboxed metadata (Zero-Pill discipline) */}
          <div className="flex items-center justify-between gap-1.5 sm:gap-2 text-[10px] sm:text-xs text-[#8A928C]">
            <span className="truncate">
              {brand?.name || 'PetDrop'} · {product.pet_type === 'both' ? 'Dogs & Cats' : product.pet_type === 'dog' ? 'Dogs' : product.pet_type === 'small_pet' ? 'Small Pets' : 'Cats'}
            </span>
            <span className="inline-flex items-center gap-0.5 sm:gap-1 text-[#303A34] font-medium tabular-nums shrink-0">
              <Star className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-[#F2B96F] text-[#F2B96F]" />
              {product.rating.toFixed(1)}
              {product.review_count ? (
                <span className="hidden sm:inline text-[#8A928C] font-normal">({product.review_count})</span>
              ) : null}
            </span>
          </div>

          <Link
            to={`/product/${product.slug}`}
            className="block text-xs sm:text-[15px] font-semibold text-[#303A34] leading-snug line-clamp-2 hover:text-[#285943] transition-colors duration-150"
          >
            {product.name}
          </Link>

          <p className="text-[10px] sm:text-xs text-[#8A928C] line-clamp-1">
            {product.stock > 0 ? `In stock (${product.stock})` : 'Out of stock'}
            {product.variants.length > 1 ? ` · ${product.variants.length} options` : ''}
            {product.prescription_required ? ' · Rx Required' : ''}
            {hasDiscount ? ` · Save ${discountPct}%` : ''}
          </p>
        </div>

        <div className="pt-1.5 sm:pt-2 border-t border-[#E5E9E3] flex flex-col items-stretch sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2">
          <div className="flex items-baseline gap-1.5 sm:gap-2 tabular-nums">
            <span className="text-xs sm:text-base font-bold text-[#285943]">
              {formatPrice(product.price)}
            </span>
            {hasDiscount && (
              <span className="text-[10px] sm:text-xs text-[#8A928C] line-through">
                {formatPrice(product.compare_at_price!)}
              </span>
            )}
          </div>

          {product.prescription_required ? (
            <Link
              to={`/product/${product.slug}`}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-lg text-[11px] sm:text-xs font-semibold border border-[#285943]/30 bg-[#EEF4ED] text-[#285943] hover:bg-[#DFEBE0] transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              <FileUp className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              Upload Rx
            </Link>
          ) : (
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              disabled={product.stock <= 0}
              onClick={handleAdd}
              className={`w-full sm:w-auto inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors duration-150 disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer ${
                justAdded
                  ? 'bg-[#1E4433] text-[#F2B96F]'
                  : accentVariant === 'orange'
                    ? 'bg-[#E87A24] text-white hover:bg-[#d56c1b]'
                    : 'bg-[#285943] text-white hover:bg-[#1E4433]'
              }`}
            >
              {justAdded ? (
                <>
                  <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                  Added
                </>
              ) : (
                <>
                  <ShoppingBag className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                  {ctaLabel}
                </>
              )}
            </motion.button>
          )}
        </div>
      </div>
    </article>
  );
}
