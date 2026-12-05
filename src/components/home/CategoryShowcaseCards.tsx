import { useId } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { HERO_MEDIA, SEED_SHOWCASE_CARDS } from '../../data/seedCatalog';
import type { ShowcaseCard } from '../../types/petdrop';
import { isExternalHttpUrl, sanitizeStorefrontDestination } from '../../utils/catalogHelpers';
import { SafeImage } from '../common/SafeImage';

function PawPrintSvg({
  className = 'w-6 h-6',
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <ellipse cx="9" cy="11" rx="2.4" ry="3.2" transform="rotate(-14 9 11)" />
      <ellipse cx="14.5" cy="8.2" rx="2.3" ry="3.2" transform="rotate(-4 14.5 8.2)" />
      <ellipse cx="20.2" cy="9.2" rx="2.3" ry="3.2" transform="rotate(10 20.2 9.2)" />
      <ellipse cx="24.2" cy="13.5" rx="2.2" ry="3" transform="rotate(24 24.2 13.5)" />
      <path d="M16 14.2c-4.2 0-7.4 3.4-7.4 6.8 0 2.5 2 4.3 4.3 4.3 1.4 0 2.2-.5 3.1-.5s1.7.5 3.1.5c2.3 0 4.3-1.8 4.3-4.3 0-3.4-3.2-6.8-7.4-6.8z" />
    </svg>
  );
}

interface ShowcaseCardTileProps {
  card: ShowcaseCard;
  previewOnly?: boolean;
}

export function ShowcaseCardTile({ card, previewOnly = false }: ShowcaseCardTileProps) {
  const reactId = useId();
  const safeUid = reactId.replace(/[^a-zA-Z0-9_-]/g, '');
  const gradId = `pd-showcase-dome-${safeUid}`;

  const isAmber = card.theme !== 'forest';
  const isRightDome = card.dome_side === 'right';
  const destination = sanitizeStorefrontDestination(card.destination_url, '/shop');

  const safeImages = (card.images || []).filter(Boolean).slice(0, 3);
  const displayImages =
    safeImages.length > 0
      ? safeImages
      : [isAmber ? HERO_MEDIA.accessoriesStudio : HERO_MEDIA.groomingStudio];

  const cardSurfaceClass = isAmber
    ? 'border-[#E8C995] bg-gradient-to-br from-[#F9E8C8] via-[#FBF1DA] to-[#F8F5EC] hover:border-[#E87A24] shadow-[0_12px_28px_-22px_rgba(48,58,52,0.28)]'
    : 'border-[#C6DBC3] bg-gradient-to-bl from-[#DDEBD9] via-[#EAF3E7] to-[#F8F5EC] hover:border-[#285943] shadow-[0_12px_28px_-22px_rgba(31,74,56,0.28)]';

  const pawColorClass = isAmber ? 'text-[#E87A24]/20' : 'text-[#285943]/16';
  const subtitleColorClass = isAmber ? 'text-[#FDE6C4]' : 'text-[#A8C99A]';
  const ctaColorClass = isAmber ? 'text-[#FDE6C4]' : 'text-[#F2B96F]';

  const domeSection = (
    <div
      className={`relative z-10 w-[48%] sm:w-[45%] shrink-0 flex flex-col justify-center ${
        previewOnly ? 'px-5 sm:px-7 py-5' : 'px-5 sm:px-10 lg:px-12 py-6 sm:py-8'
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
            <stop offset="0%" stopColor={isAmber ? '#C4580B' : '#1B4332'} />
            <stop offset="100%" stopColor={isAmber ? '#E87A24' : '#285943'} />
          </linearGradient>
        </defs>
        {isRightDome ? (
          <>
            <path
              d="M48,0 L260,0 L260,220 L48,220 C8,162 8,58 48,0 Z"
              fill={`url(#${gradId})`}
            />
            <path
              d="M64,6 C26,62 26,158 64,214"
              fill="none"
              stroke={isAmber ? '#FDE6C4' : '#A8C99A'}
              strokeOpacity="0.6"
              strokeWidth="2.5"
              strokeDasharray="6 6"
            />
          </>
        ) : (
          <>
            <path
              d="M0,0 L212,0 C252,58 252,162 212,220 L0,220 Z"
              fill={`url(#${gradId})`}
            />
            <path
              d="M196,6 C234,62 234,158 196,214"
              fill="none"
              stroke={isAmber ? '#FDE6C4' : '#A8C99A'}
              strokeOpacity="0.65"
              strokeWidth="2.5"
              strokeDasharray="6 6"
            />
          </>
        )}
      </svg>

      {isAmber ? (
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
        <PawPrintSvg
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
        {card.subtitle && (
          <p
            className={`${
              previewOnly ? 'text-[11px]' : 'text-[11px] sm:text-sm'
            } font-bold tracking-wide ${subtitleColorClass}`}
          >
            {card.subtitle}
          </p>
        )}
        <h3
          className={`${
            previewOnly
              ? 'text-xl sm:text-2xl'
              : 'text-xl sm:text-3xl lg:text-[2.15rem]'
          } font-extrabold leading-[1.06] text-white drop-shadow-xs text-balance`}
        >
          {card.title}
        </h3>
        <span
          className={`inline-flex items-center gap-1.5 ${
            previewOnly ? 'text-xs' : 'text-xs sm:text-sm'
          } font-bold pt-1 group-hover:text-white transition-colors ${ctaColorClass} ${
            isRightDome ? 'justify-end' : 'justify-start'
          }`}
        >
          {card.cta_label || 'Shop Now'}
          <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 transition-transform duration-200 group-hover:translate-x-1" />
        </span>
      </div>
    </div>
  );

  const imageClusterSection = (
    <div
      className={`relative z-10 flex-1 flex items-center justify-center ${
        previewOnly ? 'px-3 sm:px-5 py-4' : 'px-3 sm:px-8 py-5 sm:py-6'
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
            alt={card.title}
            className="w-full h-full object-cover"
          />
        </div>
      )}
      {displayImages.length === 2 && (
        <div
          className={`relative w-full ${
            previewOnly
              ? 'max-w-[215px] h-32 sm:h-36'
              : 'max-w-[210px] sm:max-w-[310px] lg:max-w-[350px] h-36 sm:h-44 lg:h-48'
          }`}
        >
          <div
            className={`absolute left-1 sm:left-3 top-3 ${
              previewOnly ? 'w-24 h-24 sm:w-28 sm:h-28' : 'w-24 h-24 sm:w-36 sm:h-36 lg:w-40 lg:h-40'
            } rounded-2xl overflow-hidden border-2 border-white bg-white shadow-md -rotate-6 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-rotate-8 group-hover:-translate-y-0.5`}
          >
            <SafeImage
              src={displayImages[0]}
              alt={`${card.title} preview 1`}
              className="w-full h-full object-cover"
            />
          </div>
          <div
            className={`absolute right-1 sm:right-3 bottom-1 ${
              previewOnly ? 'w-24 h-24 sm:w-28 sm:h-28' : 'w-26 h-26 sm:w-38 sm:h-38 lg:w-44 lg:h-44'
            } rounded-2xl overflow-hidden border-2 border-white bg-white shadow-lg rotate-4 z-10 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105`}
          >
            <SafeImage
              src={displayImages[1]}
              alt={`${card.title} preview 2`}
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      )}
      {displayImages.length >= 3 && (
        <div
          className={`relative w-full ${
            previewOnly
              ? 'max-w-[235px] h-32 sm:h-36'
              : 'max-w-[225px] sm:max-w-[360px] lg:max-w-[420px] h-36 sm:h-44 lg:h-52'
          }`}
        >
          <div
            className={`absolute left-0 sm:left-2 top-3 sm:top-4 ${
              previewOnly ? 'w-24 h-24 sm:w-28 sm:h-28' : 'w-24 h-24 sm:w-36 sm:h-36 lg:w-40 lg:h-40'
            } rounded-2xl overflow-hidden border-2 border-white bg-white shadow-md -rotate-6 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-rotate-8 group-hover:-translate-y-0.5`}
          >
            <SafeImage
              src={displayImages[0]}
              alt={`${card.title} preview 1`}
              className="w-full h-full object-cover"
            />
          </div>
          <div
            className={`absolute ${
              previewOnly
                ? 'left-16 sm:left-20 w-24 h-24 sm:w-28 sm:h-28'
                : 'left-14 sm:left-28 lg:left-32 w-26 h-26 sm:w-38 sm:h-38 lg:w-44 lg:h-44'
            } bottom-1 rounded-2xl overflow-hidden border-2 border-white bg-white shadow-lg rotate-3 z-10 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105`}
          >
            <SafeImage
              src={displayImages[1]}
              alt={`${card.title} preview 2`}
              className="w-full h-full object-cover"
            />
          </div>
          <div
            className={`absolute right-0 sm:right-2 top-1 ${
              previewOnly ? 'w-20 h-20 sm:w-24 sm:h-24' : 'w-20 h-20 sm:w-32 sm:h-32 lg:w-36 lg:h-36'
            } rounded-2xl overflow-hidden border-2 border-white bg-white shadow-md rotate-6 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:rotate-8 group-hover:-translate-y-0.5`}
          >
            <SafeImage
              src={displayImages[2]}
              alt={`${card.title} preview 3`}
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
      <div className={`pointer-events-none absolute inset-0 ${pawColorClass}`} aria-hidden="true">
        {isRightDome ? (
          <>
            <PawPrintSvg className="w-6 h-6 sm:w-8 sm:h-8 absolute top-3 left-5 -rotate-12" />
            <PawPrintSvg className="w-5 h-5 sm:w-7 sm:h-7 absolute bottom-4 left-12 rotate-12" />
            <PawPrintSvg className="w-7 h-7 sm:w-8 sm:h-8 absolute top-4 right-[44%] rotate-16" />
            <PawPrintSvg className="w-5 h-5 sm:w-6 sm:h-6 absolute bottom-3 right-[42%] -rotate-12" />
          </>
        ) : (
          <>
            <PawPrintSvg className="w-6 h-6 sm:w-8 sm:h-8 absolute top-3 left-[44%] -rotate-12" />
            <PawPrintSvg className="w-5 h-5 sm:w-6 sm:h-6 absolute bottom-4 left-[42%] rotate-12" />
            <PawPrintSvg className="w-7 h-7 sm:w-8 sm:h-8 absolute top-4 right-5 rotate-20" />
            <PawPrintSvg className="w-5 h-5 sm:w-7 sm:h-7 absolute bottom-3 right-12 -rotate-18" />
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
    ? 'min-h-[176px] sm:min-h-[204px]'
    : 'min-h-[224px] sm:min-h-[268px] lg:min-h-[296px]';

  const sharedClass = `group relative overflow-hidden rounded-2xl border ${sizeClass} flex items-stretch transition-colors duration-200 focus-visible:outline-[#285943] ${cardSurfaceClass}`;

  if (previewOnly) {
    return (
      <div className={sharedClass} aria-label={`${card.title} preview`}>
        {innerContent}
      </div>
    );
  }

  if (isExternalHttpUrl(destination)) {
    return (
      <a
        href={destination}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={card.title}
        className={sharedClass}
      >
        {innerContent}
      </a>
    );
  }

  return (
    <Link to={destination} aria-label={card.title} className={sharedClass}>
      {innerContent}
    </Link>
  );
}

export function CategoryShowcaseCards({ cards }: { cards?: ShowcaseCard[] }) {
  const sourceCards = cards ?? SEED_SHOWCASE_CARDS;
  const visibleCards = sourceCards.filter((c) => c.active !== false);

  if (visibleCards.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Featured Accessories and Pet Care"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8"
    >
      <div
        data-testid="showcase-cards-list"
        className="grid grid-cols-1 gap-5 sm:gap-6"
      >
        {visibleCards.map((card) => (
          <ShowcaseCardTile key={card.id} card={card} />
        ))}
      </div>
    </section>
  );
}
