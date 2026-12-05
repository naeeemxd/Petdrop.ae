import { useEffect, useMemo, useRef, useState } from 'react';
import { HERO_MEDIA } from '../../data/seedCatalog';
import { SafeImage } from '../common/SafeImage';

export interface HeroSlideItem {
  id: string;
  image: string;
  alt: string;
}

interface HeroImageTrainSliderProps {
  slides: HeroSlideItem[];
  intervalMs?: number;
  transitionMs?: number;
}

export function HeroImageTrainSlider({
  slides,
  intervalMs = 3000,
  transitionMs = 680,
}: HeroImageTrainSliderProps) {
  const normalizedSlides = useMemo<HeroSlideItem[]>(() => {
    const valid = slides.filter((s) => Boolean(s.image?.trim()));
    if (valid.length > 0) return valid;
    return [
      {
        id: 'hero-fallback',
        image: HERO_MEDIA.heroMain,
        alt: 'Golden Retriever dog and British Shorthair cat resting calmly in sunlit UAE home',
      },
    ];
  }, [slides]);

  const slidesSignature = normalizedSlides.map((s) => `${s.id}:${s.image}`).join('|');
  const slideCount = normalizedSlides.length;

  const [trackIndex, setTrackIndex] = useState(0);
  const [disableTransition, setDisableTransition] = useState(false);
  const prevSignatureRef = useRef<string>(slidesSignature);

  // Only reset cleanly when admin changes the slides list after initial mount
  useEffect(() => {
    if (prevSignatureRef.current === slidesSignature) return;
    prevSignatureRef.current = slidesSignature;
    setDisableTransition(true);
    setTrackIndex(0);
  }, [slidesSignature]);

  // Re-arm CSS transform transition cleanly a moment after a zero-duration wrap reset,
  // preventing iOS Safari's same-frame transition-none -> transition-transform skip bug.
  useEffect(() => {
    if (!disableTransition) return undefined;

    let rafId = 0;
    const timer = window.setTimeout(() => {
      if (typeof window.requestAnimationFrame === 'function') {
        rafId = window.requestAnimationFrame(() => {
          setDisableTransition(false);
        });
      } else {
        setDisableTransition(false);
      }
    }, 35);

    return () => {
      window.clearTimeout(timer);
      if (rafId && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [disableTransition]);

  // Continuous right-to-left horizontal train tick
  useEffect(() => {
    if (slideCount <= 1) return undefined;

    const timer = window.setInterval(() => {
      setDisableTransition(false);
      setTrackIndex((prev) => (prev >= slideCount ? slideCount : prev + 1));
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [slideCount, intervalMs, slidesSignature]);

  // Fallback silent wrap back from the cloned first carriage to index 0
  useEffect(() => {
    if (slideCount <= 1 || trackIndex < slideCount) return undefined;

    const resetTimer = window.setTimeout(() => {
      setDisableTransition(true);
      setTrackIndex(0);
    }, transitionMs + 40);

    return () => window.clearTimeout(resetTimer);
  }, [trackIndex, slideCount, transitionMs]);

  const renderedSlides = useMemo(() => {
    if (slideCount <= 1) return normalizedSlides;
    return [
      ...normalizedSlides,
      {
        ...normalizedSlides[0],
        id: `${normalizedSlides[0].id}__train-clone`,
      },
    ];
  }, [normalizedSlides, slideCount]);

  const activeSlideIndex = slideCount > 0 ? trackIndex % slideCount : 0;

  const handleTrackTransitionEnd = (e: React.TransitionEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (slideCount > 1 && trackIndex >= slideCount) {
      setDisableTransition(true);
      setTrackIndex(0);
    }
  };

  const translateValue = `translate3d(-${trackIndex * 100}%, 0, 0)`;

  return (
    <div
      data-testid="hero-image-train"
      data-active-index={activeSlideIndex}
      data-slide-count={slideCount}
      className="absolute inset-0 overflow-hidden select-none touch-pan-y"
    >
      <div
        data-testid="hero-image-train-track"
        data-train-animated="true"
        onTransitionEnd={handleTrackTransitionEnd}
        style={{
          transform: translateValue,
          WebkitTransform: translateValue,
          transitionProperty: disableTransition ? 'none' : 'transform',
          WebkitTransitionProperty: disableTransition ? 'none' : '-webkit-transform, transform',
          transitionDuration: disableTransition ? '0ms' : `${transitionMs}ms`,
          WebkitTransitionDuration: disableTransition ? '0ms' : `${transitionMs}ms`,
          transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
          WebkitTransitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
          willChange: 'transform',
          backfaceVisibility: 'hidden',
          WebkitBackfaceVisibility: 'hidden',
        }}
        className="flex w-full h-full"
      >
        {renderedSlides.map((slide, idx) => (
          <div
            key={slide.id}
            className="relative w-full min-w-full basis-full h-full shrink-0 [transform:translate3d(0,0,0)]"
          >
            <SafeImage
              src={slide.image}
              alt={slide.alt}
              loading="eager"
              decoding="sync"
              fetchPriority={idx <= 1 ? 'high' : 'auto'}
              className="w-full h-full object-cover object-[72%_center] sm:object-[center_60%]"
            />
          </div>
        ))}
      </div>

      {slideCount > 1 && (
        <div
          aria-label="Hero slide progress"
          className="absolute bottom-3.5 right-4 sm:bottom-5 sm:right-6 z-20 flex items-center gap-1.5"
        >
          {normalizedSlides.map((slide, idx) => {
            const isCurrent = idx === activeSlideIndex;
            return (
              <button
                key={slide.id}
                type="button"
                aria-label={`Show hero image ${idx + 1} of ${slideCount}`}
                aria-current={isCurrent ? 'true' : undefined}
                onClick={() => {
                  setDisableTransition(false);
                  setTrackIndex(idx);
                }}
                className={`h-1.5 rounded-sm transition-all duration-300 ${
                  isCurrent
                    ? 'w-6 bg-white shadow-xs'
                    : 'w-2.5 bg-white/45 hover:bg-white/75'
                }`}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
