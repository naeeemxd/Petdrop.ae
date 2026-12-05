import { useId } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { HERO_MEDIA } from '../../data/seedCatalog';
import type { Category, CategoryCardTheme } from '../../types/petdrop';
import { SafeImage } from '../common/SafeImage';

const DEFAULT_THEME_CYCLE: CategoryCardTheme[] = ['amber', 'forest', 'sage', 'sand'];

export const CATEGORY_THEME_STYLES: Record<
  CategoryCardTheme,
  {
    label: string;
    surfaceClass: string;
    pawClass: string;
    gradStart: string;
    gradEnd: string;
    stitchColor: string;
    subtitleClass: string;
    ctaClass: string;
    swatchClass: string;
    isWarm: boolean;
  }
> = {
  amber: {
    label: 'Warm Amber',
    surfaceClass:
      'border-[#E8C995] bg-gradient-to-br from-[#F9E8C8] via-[#FBF1DA] to-[#F8F5EC] hover:border-[#E87A24] shadow-[0_14px_32px_-22px_rgba(184,79,9,0.34)]',
    pawClass: 'text-[#E87A24]/18',
    gradStart: '#C4580B',
    gradEnd: '#E87A24',
    stitchColor: '#FDE6C4',
    subtitleClass: 'text-[#FDE6C4]',
    ctaClass: 'text-[#FFE9CA]',
    swatchClass: 'from-[#C4580B] to-[#E87A24]',
    isWarm: true,
  },
  forest: {
    label: 'Botanical Forest',
    surfaceClass:
      'border-[#C6DBC3] bg-gradient-to-bl from-[#DDEBD9] via-[#EAF3E7] to-[#F8F5EC] hover:border-[#285943] shadow-[0_14px_32px_-22px_rgba(24,61,45,0.32)]',
    pawClass: 'text-[#285943]/16',
    gradStart: '#1B4332',
    gradEnd: '#285943',
    stitchColor: '#A8C99A',
    subtitleClass: 'text-[#BFE0B2]',
    ctaClass: 'text-[#F2B96F]',
    swatchClass: 'from-[#1B4332] to-[#285943]',
    isWarm: false,
  },
  sage: {
    label: 'Meadow Sage',
    surfaceClass:
      'border-[#BBD6C6] bg-gradient-to-bl from-[#D7EAE0] via-[#E8F4ED] to-[#F7F9F5] hover:border-[#2F6B4F] shadow-[0_14px_32px_-22px_rgba(35,82,59,0.28)]',
    pawClass: 'text-[#2F6B4F]/16',
    gradStart: '#23523B',
    gradEnd: '#387557',
    stitchColor: '#CFE8D8',
    subtitleClass: 'text-[#D6EFE0]',
    ctaClass: 'text-[#F9D396]',
    swatchClass: 'from-[#23523B] to-[#387557]',
    isWarm: false,
  },
  sand: {
    label: 'Desert Terracotta',
    surfaceClass:
      'border-[#E4C2A6] bg-gradient-to-br from-[#F6DFCC] via-[#FAEBDD] to-[#F9F6F0] hover:border-[#BA5F27] shadow-[0_14px_32px_-22px_rgba(143,66,21,0.3)]',
    pawClass: 'text-[#BA5F27]/16',
    gradStart: '#8F4215',
    gradEnd: '#BA5F27',
    stitchColor: '#FADCC4',
    subtitleClass: 'text-[#FDE1CA]',
    ctaClass: 'text-[#FFE7CE]',
    swatchClass: 'from-[#8F4215] to-[#BA5F27]',
    isWarm: true,
  },
};

function CategoryPawSvg({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true" className={className}>
      <ellipse cx="9" cy="11" rx="2.4" ry="3.2" transform="rotate(-14 9 11)" />
      <ellipse cx="14.5" cy="8.2" rx="2.3" ry="3.2" transform="rotate(-4 14.5 8.2)" />
      <ellipse cx="20.2" cy="9.2" rx="2.3" ry="3.2" transform="rotate(10 20.2 9.2)" />
      <ellipse cx="24.2" cy="13.5" rx="2.2" ry="3" transform="rotate(24 24.2 13.5)" />
      <path d="M16 14.2c-4.2 0-7.4 3.4-7.4 6.8 0 2.5 2 4.3 4.3 4.3 1.4 0 2.2-.5 3.1-.5s1.7.5 3.1.5c2.3 0 4.3-1.8 4.3-4.3 0-3.4-3.2-6.8-7.4-6.8z" />
    </svg>
  );
}

interface ShopCategoryCardTileProps {
  category: Category;
  index?: number;
  previewImages?: string[];
  previewOnly?: boolean;
}

export function ShopCategoryCardTile({
  category,
  index = 0,
  previewImages,
  previewOnly = false,
}: ShopCategoryCardTileProps) {
  const reactId = useId();
  const safeUid = reactId.replace(/[^a-zA-Z0-9_-]/g, '');
  const gradId = `pd-cat-showcase-dome-${safeUid}`;

  const resolvedTheme: CategoryCardTheme =
    category.card_theme && category.card_theme in CATEGORY_THEME_STYLES
      ? category.card_theme
      : DEFAULT_THEME_CYCLE[index % DEFAULT_THEME_CYCLE.length];

  const palette = CATEGORY_THEME_STYLES[resolvedTheme];
  const isRightDome = index % 2 === 1;
  const fallbackImage = category.image?.trim() || HERO_MEDIA.salmonDogFood;

  const uniqueImages = Array.from(
    new Set(
      [fallbackImage, ...(previewImages || [])]
        .map((url) => url?.trim())
        .filter((url): url is string => Boolean(url)),
    ),
  ).slice(0, 3);

  const displayImages = uniqueImages.length > 0 ? uniqueImages : [HERO_MEDIA.salmonDogFood];
  const ctaLabel = category.card_cta_label?.trim() || 'Shop Now';
  const subtitle = category.card_subtitle?.trim();

  const domeSection = (
    <div
      className={`relative z-10 w-[48%] sm:w-[45%] shrink-0 flex flex-col justify-center ${
        previewOnly ? 'px-4 sm:px-6 py-4' : 'px-5 sm:px-10 lg:px-12 py-6 sm:py-8'
      } text-white ${isRightDome ? 'items-end text-right' : 'items-start text-left'}`}
    >
      <svg
        viewBox="0 0 260 220"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={palette.gradStart} />
            <stop offset="100%" stopColor={palette.gradEnd} />
          </linearGradient>
        </defs>
        {isRightDome ? (
          <>
            <path d="M48,0 L260,0 L260,220 L48,220 C8,162 8,58 48,0 Z" fill={`url(#${gradId})`} />
            <path
              d="M64,6 C26,62 26,158 64,214"
              fill="none"
              stroke={palette.stitchColor}
              strokeOpacity="0.6"
              strokeWidth="2.5"
              strokeDasharray="6 6"
            />
          </>
        ) : (
          <>
            <path d="M0,0 L212,0 C252,58 252,162 212,220 L0,220 Z" fill={`url(#${gradId})`} />
            <path
              d="M196,6 C234,62 234,158 196,214"
              fill="none"
              stroke={palette.stitchColor}
              strokeOpacity="0.65"
              strokeWidth="2.5"
              strokeDasharray="6 6"
            />
          </>
        )}
      </svg>

      {palette.isWarm ? (
        <svg
          viewBox="0 0 120 120"
          aria-hidden="true"
          className={`absolute ${
            isRightDome ? 'right-3 sm:right-5' : 'left-3 sm:left-5'
          } bottom-1 w-24 h-24 sm:w-32 sm:h-32 text-white/12 pointer-events-none`}
          fill="currentColor"
        >
          <path d="M35 28c-6 0-12 6-12 16 0 7 4 12 8 14l-5 34c-1 5 3 10 8 10h42c5 0 9-5 8-10l-4-26c8-3 14-10 14-19 0-9-6-16-14-16-4 0-8 2-11 5-4-4-10-6-16-6-6 0-12 2-18-2z" />
        </svg>
      ) : (
        <CategoryPawSvg
          className={`absolute ${
            isRightDome ? 'right-3 sm:right-5' : 'left-3 sm:left-5'
          } bottom-2 w-20 h-20 sm:w-28 sm:h-28 text-white/10 rotate-12 pointer-events-none`}
        />
      )}

      <div
        className={`relative z-10 space-y-1.5 sm:space-y-2.5 ${
          isRightDome ? 'rotate-1 pl-3 sm:pl-6' : '-rotate-2 pr-3 sm:pr-6'
        }`}
      >
        {subtitle && (
          <p
            className={`${
              previewOnly ? 'text-[10px] sm:text-[11px]' : 'text-[11px] sm:text-sm'
            } font-bold tracking-wide ${palette.subtitleClass}`}
          >
            {subtitle}
          </p>
        )}
        <h3
          className={`${
            previewOnly
              ? 'text-lg sm:text-xl'
              : 'text-xl sm:text-3xl lg:text-[2.15rem]'
          } font-extrabold leading-[1.06] text-white drop-shadow-xs text-balance`}
        >
          {category.name}
        </h3>
        <span
          className={`inline-flex items-center gap-1.5 ${
            previewOnly ? 'text-xs' : 'text-xs sm:text-sm'
          } font-bold pt-1 group-hover:text-white transition-colors ${palette.ctaClass} ${
            isRightDome ? 'justify-end' : 'justify-start'
          }`}
        >
          {ctaLabel}
          <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 transition-transform duration-200 group-hover:translate-x-1" />
        </span>
      </div>
    </div>
  );

  const imageClusterSection = (
    <div
      className={`relative z-10 flex-1 flex items-center justify-center ${
        previewOnly ? 'px-3 py-3' : 'px-3 sm:px-8 py-5 sm:py-6'
      }`}
    >
      {displayImages.length === 1 && (
        <div
          className={`${
            previewOnly
              ? 'w-28 h-28 sm:w-32 sm:h-32'
              : 'w-32 h-32 sm:w-44 sm:h-44 lg:w-48 lg:h-48'
          } rounded-2xl overflow-hidden border-2 border-white bg-white shadow-lg rotate-2 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105`}
        >
          <SafeImage
            src={displayImages[0]}
            alt={category.name}
            className="w-full h-full object-cover"
          />
        </div>
      )}

      {displayImages.length === 2 && (
        <div
          className={`relative w-full ${
            previewOnly
              ? 'max-w-[215px] h-32'
              : 'max-w-[210px] sm:max-w-[310px] lg:max-w-[350px] h-36 sm:h-44 lg:h-48'
          }`}
        >
          <div
            className={`absolute left-1 sm:left-3 top-3 ${
              previewOnly
                ? 'w-24 h-24'
                : 'w-24 h-24 sm:w-36 sm:h-36 lg:w-40 lg:h-40'
            } rounded-2xl overflow-hidden border-2 border-white bg-white shadow-md -rotate-6 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-rotate-8 group-hover:-translate-y-0.5`}
          >
            <SafeImage
              src={displayImages[0]}
              alt={`${category.name} preview 1`}
              className="w-full h-full object-cover"
            />
          </div>
          <div
            className={`absolute right-1 sm:right-3 bottom-1 ${
              previewOnly
                ? 'w-24 h-24'
                : 'w-26 h-26 sm:w-38 sm:h-38 lg:w-44 lg:h-44'
            } rounded-2xl overflow-hidden border-2 border-white bg-white shadow-lg rotate-4 z-10 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105`}
          >
            <SafeImage
              src={displayImages[1]}
              alt={`${category.name} preview 2`}
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      )}

      {displayImages.length >= 3 && (
        <div
          className={`relative w-full ${
            previewOnly
              ? 'max-w-[235px] h-32'
              : 'max-w-[225px] sm:max-w-[360px] lg:max-w-[420px] h-36 sm:h-44 lg:h-52'
          }`}
        >
          <div
            className={`absolute left-0 sm:left-2 top-3 sm:top-4 ${
              previewOnly
                ? 'w-24 h-24'
                : 'w-24 h-24 sm:w-36 sm:h-36 lg:w-40 lg:h-40'
            } rounded-2xl overflow-hidden border-2 border-white bg-white shadow-md -rotate-6 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-rotate-8 group-hover:-translate-y-0.5`}
          >
            <SafeImage
              src={displayImages[0]}
              alt={`${category.name} preview 1`}
              className="w-full h-full object-cover"
            />
          </div>
          <div
            className={`absolute ${
              previewOnly
                ? 'left-16 w-24 h-24'
                : 'left-14 sm:left-28 lg:left-32 w-26 h-26 sm:w-38 sm:h-38 lg:w-44 lg:h-44'
            } bottom-1 rounded-2xl overflow-hidden border-2 border-white bg-white shadow-lg rotate-3 z-10 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105`}
          >
            <SafeImage
              src={displayImages[1]}
              alt={`${category.name} preview 2`}
              className="w-full h-full object-cover"
            />
          </div>
          <div
            className={`absolute right-0 sm:right-2 top-1 ${
              previewOnly
                ? 'w-20 h-20'
                : 'w-20 h-20 sm:w-32 sm:h-32 lg:w-36 lg:h-36'
            } rounded-2xl overflow-hidden border-2 border-white bg-white shadow-md rotate-6 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:rotate-8 group-hover:-translate-y-0.5`}
          >
            <SafeImage
              src={displayImages[2]}
              alt={`${category.name} preview 3`}
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      )}
    </div>
  );

  const innerContent = (
    <>
      {/* Decorative scattered paw prints */}
      <div className={`pointer-events-none absolute inset-0 ${palette.pawClass}`} aria-hidden="true">
        {isRightDome ? (
          <>
            <CategoryPawSvg className="w-6 h-6 sm:w-8 sm:h-8 absolute top-3 left-5 -rotate-12" />
            <CategoryPawSvg className="w-5 h-5 sm:w-7 sm:h-7 absolute bottom-4 left-12 rotate-12" />
            <CategoryPawSvg className="w-7 h-7 sm:w-8 sm:h-8 absolute top-4 right-[44%] rotate-16" />
            <CategoryPawSvg className="w-5 h-5 sm:w-6 sm:h-6 absolute bottom-3 right-[42%] -rotate-12" />
          </>
        ) : (
          <>
            <CategoryPawSvg className="w-6 h-6 sm:w-8 sm:h-8 absolute top-3 left-[44%] -rotate-12" />
            <CategoryPawSvg className="w-5 h-5 sm:w-6 sm:h-6 absolute bottom-4 left-[42%] rotate-12" />
            <CategoryPawSvg className="w-7 h-7 sm:w-8 sm:h-8 absolute top-4 right-5 rotate-20" />
            <CategoryPawSvg className="w-5 h-5 sm:w-7 sm:h-7 absolute bottom-3 right-12 -rotate-18" />
          </>
        )}
      </div>

      {isRightDome ? (
        <>
          {imageClusterSection}
          {domeSection}
        </>
      ) : (
        <>
          {domeSection}
          {imageClusterSection}
        </>
      )}
    </>
  );

  const sizeClass = previewOnly
    ? 'min-h-[176px] sm:min-h-[196px]'
    : 'min-h-[224px] sm:min-h-[268px] lg:min-h-[296px]';

  const cardClass = `group relative w-full overflow-hidden rounded-2xl border ${sizeClass} flex items-stretch transition-colors duration-200 focus-visible:outline-[#285943] ${palette.surfaceClass}`;

  if (previewOnly) {
    return (
      <div className={cardClass} aria-label={`${category.name} card preview`}>
        {innerContent}
      </div>
    );
  }

  return (
    <Link to={`/shop?category=${category.id}`} aria-label={category.name} className={cardClass}>
      {innerContent}
    </Link>
  );
}
