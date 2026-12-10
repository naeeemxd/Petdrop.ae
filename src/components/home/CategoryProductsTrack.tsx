import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Category, Product } from '../../types/petdrop';
import { ProductCard } from '../products/ProductCard';

interface CategoryProductsTrackProps {
  category: Category;
  products: Product[];
  accentVariant?: 'forest' | 'orange';
  autoScrollSeconds?: number;
}

export function CategoryProductsTrack({
  category,
  products,
  accentVariant = 'forest',
  autoScrollSeconds = 3,
}: CategoryProductsTrackProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [isPaused, setIsPaused] = useState(false);
  const pauseTimeoutRef = useRef<number | null>(null);

  const hasProducts = products.length > 0;
  const isOrange = accentVariant === 'orange';

  // Pause on manual action, resume automatically after a brief delay
  const pauseTemporarily = (durationMs = 4000) => {
    setIsPaused(true);
    if (pauseTimeoutRef.current) {
      window.clearTimeout(pauseTimeoutRef.current);
    }
    pauseTimeoutRef.current = window.setTimeout(() => {
      setIsPaused(false);
    }, durationMs);
  };

  useEffect(() => {
    return () => {
      if (pauseTimeoutRef.current) {
        window.clearTimeout(pauseTimeoutRef.current);
      }
    };
  }, []);

  const handleScroll = (direction: 'left' | 'right') => {
    pauseTemporarily(5000);
    if (!scrollRef.current) return;
    const scrollAmount = Math.max(260, Math.floor((scrollRef.current.clientWidth || 320) * 0.75));
    const delta = direction === 'left' ? -scrollAmount : scrollAmount;
    if (typeof scrollRef.current.scrollBy === 'function') {
      scrollRef.current.scrollBy({
        left: delta,
        behavior: 'smooth',
      });
    } else {
      scrollRef.current.scrollLeft += delta;
    }
  };

  // 3-second auto-scroll interval
  useEffect(() => {
    if (!hasProducts || products.length <= 1 || isPaused) return undefined;

    const intervalMs = Math.max(1, autoScrollSeconds) * 1000;
    const timer = window.setInterval(() => {
      const el = scrollRef.current;
      if (!el) return;

      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      if (maxScroll <= 10) return;

      // Wrap back to start if at or near the end
      if (el.scrollLeft >= maxScroll - 16) {
        if (typeof el.scrollTo === 'function') {
          el.scrollTo({ left: 0, behavior: 'smooth' });
        } else {
          el.scrollLeft = 0;
        }
      } else {
        const stepAmount = Math.max(220, Math.floor((el.clientWidth || 320) * 0.65));
        const nextLeft = Math.min(maxScroll, el.scrollLeft + stepAmount);
        if (typeof el.scrollTo === 'function') {
          el.scrollTo({ left: nextLeft, behavior: 'smooth' });
        } else if (typeof el.scrollBy === 'function') {
          el.scrollBy({ left: stepAmount, behavior: 'smooth' });
        } else {
          el.scrollLeft = nextLeft;
        }
      }
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [hasProducts, products.length, isPaused, autoScrollSeconds]);

  return (
    <div
      data-testid={`category-products-container-${category.id}`}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      onTouchStart={() => pauseTemporarily(6000)}
      onTouchEnd={() => pauseTemporarily(4000)}
      className="rounded-2xl border border-[#E5E9E3] bg-[#FCFBF8] p-3 sm:p-5 shadow-2xs space-y-3"
    >
      <div className="flex items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isOrange ? 'bg-[#E87A24]' : 'bg-[#285943]'
            }`}
            aria-hidden="true"
          />
          <h4 className="text-xs sm:text-sm font-bold text-[#1F4A38] truncate">
            {category.name} Essentials
          </h4>
          <span className="hidden xs:inline-flex px-2 py-0.5 rounded-full bg-[#EEF4ED] text-[#285943] text-[10px] sm:text-[11px] font-semibold whitespace-nowrap">
            {products.length} {products.length === 1 ? 'item' : 'items'}
          </span>
          {hasProducts && products.length > 1 && (
            <span className="hidden md:inline-flex items-center gap-1 text-[10px] text-[#8A928C]">
              · Auto-scrolls every {autoScrollSeconds}s
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            to={`/shop?category=${category.id}`}
            aria-label="See all products in this category"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#285943] hover:text-[#E87A24] transition-colors whitespace-nowrap"
          >
            <span>See all ({products.length})</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
          {products.length > 2 && (
            <div className="hidden sm:flex items-center gap-1 ml-1">
              <button
                type="button"
                onClick={() => handleScroll('left')}
                aria-label={`Scroll ${category.name} products left`}
                className="p-1.5 rounded-lg border border-[#DCE3DA] hover:border-[#285943] hover:bg-[#EEF4ED] text-[#303A34] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleScroll('right')}
                aria-label={`Scroll ${category.name} products right`}
                className="p-1.5 rounded-lg border border-[#DCE3DA] hover:border-[#285943] hover:bg-[#EEF4ED] text-[#303A34] transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {hasProducts ? (
        <div
          ref={scrollRef}
          data-testid={`category-products-track-${category.id}`}
          className="flex overflow-x-auto snap-x snap-mandatory gap-3 sm:gap-4 pb-2 pt-1 -mx-3 px-3 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden scroll-smooth"
        >
          {products.map((product) => (
            <div
              key={product.id}
              className="w-[calc((100%-12px)/2)] sm:w-[220px] md:w-[245px] shrink-0 snap-start flex"
            >
              <ProductCard
                product={product}
                ctaLabel="Add to Cart"
                accentVariant={accentVariant}
                showSubscribeNote
              />
            </div>
          ))}

          <Link
            to={`/shop?category=${category.id}`}
            aria-label="View more items in this category"
            className="w-[140px] sm:w-[170px] shrink-0 snap-start rounded-xl border border-dashed border-[#A8C99A] bg-[#EEF4ED]/50 hover:bg-[#EEF4ED] hover:border-[#285943] flex flex-col items-center justify-center text-center p-4 transition-colors group"
          >
            <div className="w-9 h-9 rounded-full bg-[#285943]/10 text-[#285943] flex items-center justify-center group-hover:scale-110 transition-transform">
              <ArrowRight className="w-4 h-4" />
            </div>
            <span className="mt-2.5 text-xs font-bold text-[#1F4A38] leading-tight">
              Explore All
            </span>
            <span className="text-[10px] text-[#8A928C] mt-1">
              Browse collection &rarr;
            </span>
          </Link>
        </div>
      ) : (
        <div className="py-5 px-4 text-center rounded-xl bg-[#F6F3E9] text-xs text-[#8A928C]">
          Fresh supplies arriving soon for this category.{' '}
          <Link to="/shop" className="font-semibold text-[#285943] hover:underline">
            Browse full catalog &rarr;
          </Link>
        </div>
      )}
    </div>
  );
}
