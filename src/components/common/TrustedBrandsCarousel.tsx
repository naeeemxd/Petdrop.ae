import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Brand } from '../../types/petdrop';
import { BrandLogoMark } from './BrandLogoMark';

const AUTO_SLIDE_INTERVAL_MS = 3200;

function getVisibleBrandCount(): number {
  if (typeof window === 'undefined') return 4;
  if (window.innerWidth >= 1024) return 4;
  if (window.innerWidth >= 640) return 3;
  return 2;
}

function getPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface TrustedBrandsCarouselProps {
  brands: Brand[];
}

export function TrustedBrandsCarousel({ brands }: TrustedBrandsCarouselProps) {
  const activeBrands = useMemo(
    () => brands.filter((brand) => brand.active !== false),
    [brands],
  );
  const [visibleCount, setVisibleCount] = useState<number>(getVisibleBrandCount);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMouseHovered, setIsMouseHovered] = useState(false);
  const [isKeyboardFocused, setIsKeyboardFocused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(
    getPrefersReducedMotion,
  );
  const lastInteractionWasTouchRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => setVisibleCount(getVisibleBrandCount());
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = () => setPrefersReducedMotion(mediaQuery.matches);
    handleChange();
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }
    return undefined;
  }, []);

  const maxIndex = Math.max(0, activeBrands.length - visibleCount);

  useEffect(() => {
    setActiveIndex((prev) => (prev > maxIndex ? maxIndex : prev));
  }, [maxIndex]);

  const isPaused = isMouseHovered || isKeyboardFocused;

  useEffect(() => {
    if (maxIndex === 0 || isPaused) return undefined;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev >= maxIndex ? 0 : prev + 1));
    }, AUTO_SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [maxIndex, isPaused]);

  if (activeBrands.length === 0) {
    return null;
  }

  const handlePrev = () => {
    if (maxIndex === 0) return;
    setActiveIndex((prev) => (prev <= 0 ? maxIndex : prev - 1));
  };

  const handleNext = () => {
    if (maxIndex === 0) return;
    setActiveIndex((prev) => (prev >= maxIndex ? 0 : prev + 1));
  };

  const slideStepPercent = 100 / visibleCount;
  const totalPositions = maxIndex + 1;

  return (
    <div
      className="space-y-5"
      onTouchStart={() => {
        lastInteractionWasTouchRef.current = true;
        setIsMouseHovered(false);
        setIsKeyboardFocused(false);
      }}
      onPointerDown={(event) => {
        lastInteractionWasTouchRef.current = event.pointerType !== 'mouse';
        if (event.pointerType !== 'mouse') {
          setIsMouseHovered(false);
          setIsKeyboardFocused(false);
        }
      }}
      onPointerEnter={(event) => {
        // Only desktop mouse hover should pause; iOS Safari fires synthetic hover on touch and never leaves.
        if (event.pointerType === 'mouse') {
          setIsMouseHovered(true);
        }
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse') {
          setIsMouseHovered(false);
        }
      }}
      onKeyDown={() => {
        lastInteractionWasTouchRef.current = false;
      }}
      onFocusCapture={() => {
        if (!lastInteractionWasTouchRef.current) {
          setIsKeyboardFocused(true);
        }
      }}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setIsKeyboardFocused(false);
        }
      }}
      aria-roledescription="carousel"
      aria-label="Trusted Partner Brands"
    >
      <div className="overflow-hidden touch-pan-y">
        <div className="-mx-2">
          <div
            data-testid="brands-carousel-track"
            data-active-index={activeIndex}
            className={`flex will-change-transform ${
              prefersReducedMotion
                ? 'transition-none'
                : 'transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]'
            }`}
            style={{
              transform: `translate3d(-${activeIndex * slideStepPercent}%, 0, 0)`,
            }}
          >
            {activeBrands.map((brand) => (
              <div
                key={brand.id}
                className="flex-none shrink-0 w-1/2 sm:w-1/3 lg:w-1/4 px-2"
              >
                <Link
                  to={`/shop?brand=${brand.id}`}
                  className="group h-full rounded-xl border border-[#E5E9E3] bg-[#F6F3E9]/45 p-4 flex flex-col items-center text-center gap-3 hover:bg-white hover:border-[#285943] hover:-translate-y-0.5 hover:shadow-sm transition-[transform,background-color,border-color,box-shadow] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285943] focus-visible:ring-offset-2"
                >
                  <div className="w-full h-20 rounded-lg bg-white border border-[#E5E9E3]/80 px-4 py-2.5 flex items-center justify-center overflow-hidden">
                    <BrandLogoMark
                      name={brand.name}
                      logo={brand.logo}
                      className="transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105"
                    />
                  </div>
                  <div className="min-w-0 w-full space-y-0.5">
                    <p className="text-sm font-bold text-[#303A34] group-hover:text-[#285943] transition-colors truncate">
                      {brand.name}
                    </p>
                    {brand.description && (
                      <p className="text-xs text-[#8A928C] line-clamp-1">
                        {brand.description}
                      </p>
                    )}
                  </div>
                </Link>
              </div>
            ))}
          </div>
        </div>
      </div>

      {maxIndex > 0 && (
        <div className="flex items-center justify-between gap-4 pt-1">
          <div className="flex items-center gap-2" role="tablist" aria-label="Partner brand slides">
            {Array.from({ length: totalPositions }).map((_, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={`brand-slide-${idx}`}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`Show partner brands slide ${idx + 1} of ${totalPositions}`}
                  onClick={() => setActiveIndex(idx)}
                  className={`h-1.5 rounded-full transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285943] focus-visible:ring-offset-2 ${
                    isActive
                      ? 'w-7 bg-[#285943]'
                      : 'w-2.5 bg-[#D5DDD6] hover:bg-[#8A928C]'
                  }`}
                />
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous partner brands"
              className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#E5E9E3] bg-white text-[#303A34] hover:border-[#285943] hover:text-[#285943] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285943]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Next partner brands"
              className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#E5E9E3] bg-white text-[#303A34] hover:border-[#285943] hover:text-[#285943] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#285943]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
