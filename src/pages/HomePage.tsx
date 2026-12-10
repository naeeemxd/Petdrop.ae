import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Gift,
  HeartHandshake,
  Lock,
  PackageSearch,
  PawPrint,
  RotateCcw,
  ShieldCheck,
  Star,
  Tag,
  Truck,
  Wallet,
} from 'lucide-react';
import { motion } from 'motion/react';
import { Link, useNavigate } from 'react-router-dom';
import { TrustedBrandsCarousel } from '../components/common/TrustedBrandsCarousel';
import { SafeImage } from '../components/common/SafeImage';
import { CategoryProductsTrack } from '../components/home/CategoryProductsTrack';
import { CategoryShowcaseCards } from '../components/home/CategoryShowcaseCards';
import { HeroImageTrainSlider } from '../components/home/HeroImageTrainSlider';
import { PetFoodFinder } from '../components/home/PetFoodFinder';
import { ShopCategoryCardTile } from '../components/home/ShopCategoryCardTile';
import { ProductCard } from '../components/products/ProductCard';
import { useStore } from '../context/StoreContext';
import { HERO_MEDIA } from '../data/seedCatalog';
import { subscribeNewsletter } from '../services/firestoreService';
import {
  getProductCategoryIds,
  isExternalHttpUrl,
  sanitizeStorefrontDestination,
} from '../utils/catalogHelpers';

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

type BestSellerFilter = 'all' | 'dog' | 'cat' | 'food' | 'supplement' | 'deals';

function scrollRevealProps(delay = 0) {
  if (typeof IntersectionObserver === 'undefined') {
    return {};
  }
  return {
    initial: { opacity: 0.92, y: 10 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount: 0.1 },
    transition: { duration: 0.3, delay, ease: EASE_OUT_EXPO },
  };
}

function getNextWeeklyResetMs(): number {
  const now = new Date();
  const day = now.getDay();
  const daysUntilSunday = (7 - day) % 7 || 7;
  const target = new Date(now);
  target.setDate(now.getDate() + daysUntilSunday);
  target.setHours(23, 59, 59, 999);
  return target.getTime();
}

function formatCountdown(targetMs: number, nowMs: number) {
  const diff = Math.max(0, targetMs - nowMs);
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const min = Math.floor((totalSec % 3600) / 60);
  const sec = totalSec % 60;
  return {
    days: String(days).padStart(2, '0'),
    hrs: String(hrs).padStart(2, '0'),
    min: String(min).padStart(2, '0'),
    sec: String(sec).padStart(2, '0'),
  };
}

const SHOP_BY_PET = [
  { label: 'Dogs', image: HERO_MEDIA.portraitDog, href: '/shop?pet=dog&type=food' },
  { label: 'Cats', image: HERO_MEDIA.portraitCat, href: '/shop?pet=cat&type=food' },
  { label: 'Birds', image: HERO_MEDIA.portraitBird, href: '/shop?type=food&q=bird' },
  { label: 'Fish', image: HERO_MEDIA.portraitFish, href: '/shop?type=food&q=fish' },
  { label: 'Small Pets', image: HERO_MEDIA.portraitRabbit, href: '/shop?pet=small_pet&type=food' },
];

const FAMILY_GALLERY = [
  { src: HERO_MEDIA.portraitDog, alt: 'Happy Golden Retriever in Dubai' },
  { src: HERO_MEDIA.portraitCat, alt: 'Indoor British Shorthair cat' },
  { src: HERO_MEDIA.groomingStudio, alt: 'Clean freshly groomed dog' },
  { src: HERO_MEDIA.foodStudio, alt: 'Healthy pet nutrition bowl' },
  { src: HERO_MEDIA.portraitRabbit, alt: 'Small pet rabbit at home' },
  { src: HERO_MEDIA.catScratcher, alt: 'Cozy cat scratching lounge' },
  { src: HERO_MEDIA.harnessCollar, alt: 'Dog ready for an evening walk' },
];

export function HomePage() {
  const navigate = useNavigate();
  const {
    products,
    categories,
    brands,
    starterBundles,
    showcaseCards,
    banners,
    reviews,
    settings,
    addToCart,
    pushToast,
    formatPrice,
  } = useStore();

  const [bestSellerFilter, setBestSellerFilter] = useState<BestSellerFilter>('all');
  const [countdownTarget] = useState<number>(() => getNextWeeklyResetMs());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [trackOrderNumber, setTrackOrderNumber] = useState('');
  const [birthdayEmail, setBirthdayEmail] = useState('');
  const [birthdayBusy, setBirthdayBusy] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const countdown = useMemo(() => formatCountdown(countdownTarget, nowMs), [countdownTarget, nowMs]);

  const splitPromoCards = useMemo(
    () =>
      banners
        .filter(
          (b) =>
            (b.placement === 'weekly_deals' || b.placement === 'subscribe_save') &&
            b.active !== false,
        )
        .sort((a, b) => (a.display_order ?? 99) - (b.display_order ?? 99)),
    [banners],
  );

  const clinicalPromoBanners = useMemo(
    () =>
      banners
        .filter((b) => b.placement === 'homepage_promo' && b.active !== false)
        .sort((a, b) => (a.display_order ?? 99) - (b.display_order ?? 99)),
    [banners],
  );

  const petCareTips = useMemo(
    () =>
      banners
        .filter((b) => b.placement === 'pet_care_tip' && b.active !== false)
        .sort((a, b) => (a.display_order ?? 99) - (b.display_order ?? 99)),
    [banners],
  );

  const heroSlides = useMemo(() => {
    const configured = banners
      .filter((b) => b.placement === 'hero_slide' && b.active !== false && Boolean(b.image?.trim()))
      .sort(
        (a, b) => (a.display_order ?? 99) - (b.display_order ?? 99) || a.id.localeCompare(b.id),
      );
    if (configured.length > 0) {
      return configured.map((slide) => ({
        id: slide.id,
        image: slide.image as string,
        alt: slide.description || slide.headline || 'Healthy pets at PetDrop UAE',
      }));
    }
    return [
      {
        id: 'hero-default-main',
        image: HERO_MEDIA.heroMain,
        alt: 'Golden Retriever dog and British Shorthair cat resting calmly in sunlit UAE home',
      },
    ];
  }, [banners]);

  const heroIntervalMs =
    Math.max(1, Math.min(30, Math.round(Number(settings.hero_scroll_seconds) || 3))) * 1000;

  const activeCategories = useMemo(
    () => categories.filter((cat) => cat.active !== false),
    [categories],
  );

  const categoryPreviewImagesMap = useMemo(() => {
    const map = new Map<string, string[]>();
    const publishedProducts = products.filter((p) => p.published !== false);

    activeCategories.forEach((cat) => {
      const images: string[] = [];
      const seen = new Set<string>();
      const pushUnique = (url?: string) => {
        const cleaned = url?.trim();
        if (!cleaned || seen.has(cleaned)) return;
        seen.add(cleaned);
        images.push(cleaned);
      };

      pushUnique(cat.image);
      for (const prod of publishedProducts) {
        if (images.length >= 3) break;
        if (getProductCategoryIds(prod).includes(cat.id)) {
          for (const imgUrl of prod.images || []) {
            if (images.length >= 3) break;
            pushUnique(imgUrl);
          }
        }
      }
      map.set(cat.id, images);
    });

    return map;
  }, [activeCategories, products]);

  const categoryProductsMap = useMemo(() => {
    const map = new Map<string, typeof products>();
    const published = products.filter((p) => p.published !== false);
    for (const cat of activeCategories) {
      const catProds = published.filter((p) =>
        getProductCategoryIds(p).includes(cat.id),
      );
      map.set(cat.id, catProds);
    }
    return map;
  }, [activeCategories, products]);

  const visibleBestSellers = useMemo(() => {
    const published = products.filter((p) => p.published);
    const matchesFilter = (p: (typeof products)[number]) => {
      if (bestSellerFilter === 'all') return p.best_seller;
      if (bestSellerFilter === 'dog') return p.pet_type === 'dog' || p.pet_type === 'both';
      if (bestSellerFilter === 'cat') return p.pet_type === 'cat' || p.pet_type === 'both';
      if (bestSellerFilter === 'food') return p.product_type === 'food';
      if (bestSellerFilter === 'supplement') return p.product_type === 'supplement';
      if (bestSellerFilter === 'deals') {
        return typeof p.compare_at_price === 'number' && p.compare_at_price > p.price;
      }
      return true;
    };

    const filtered = published.filter(matchesFilter);
    return filtered.slice(0, 4);
  }, [products, bestSellerFilter]);

  const visibleStarterBundles = useMemo(() => {
    const productsById = new Map(products.map((p) => [p.id, p]));
    return starterBundles
      .filter((b) => b.active !== false)
      .map((bundle) => {
        const items = bundle.product_ids
          .map((id) => productsById.get(id))
          .filter((p): p is NonNullable<typeof p> => Boolean(p && p.published));
        const fallbackHref =
          bundle.pet_type === 'both' ? '/shop' : `/shop?pet=${bundle.pet_type}`;
        const defaultPortrait =
          bundle.pet_type === 'cat'
            ? HERO_MEDIA.portraitCat
            : bundle.pet_type === 'small_pet'
              ? HERO_MEDIA.portraitRabbit
              : HERO_MEDIA.portraitDog;
        const save = Math.max(0, bundle.compare_at_price - bundle.bundle_price);
        return {
          ...bundle,
          items,
          save,
          displayImage: bundle.image || items[0]?.images?.[0] || defaultPortrait,
          fallbackHref,
        };
      });
  }, [starterBundles, products]);

  const handleAddBundle = (bundle: (typeof visibleStarterBundles)[number]) => {
    const rxItem = bundle.items.find((item) => item.prescription_required);
    if (rxItem) {
      pushToast(
        `${rxItem.name} requires a veterinary prescription. Complete Rx verification first.`,
        'info',
      );
      navigate(`/product/${rxItem.slug}`);
      return;
    }

    const validItems = bundle.items.filter((item) => item.stock > 0);
    if (validItems.length === 0) {
      navigate(bundle.fallbackHref);
      return;
    }
    validItems.forEach((item) => addToCart(item, undefined, 1));
    pushToast(`${bundle.title} items added to your cart.`);
  };

  const handleTrackOrderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = trackOrderNumber.trim().toUpperCase();
    if (!cleaned) {
      pushToast('Please enter your PetDrop Order ID (e.g. PD-123456).', 'error');
      return;
    }
    navigate(`/account/orders?order=${encodeURIComponent(cleaned)}`);
  };

  const handleBirthdayClubSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!birthdayEmail.trim() || !birthdayEmail.includes('@')) {
      pushToast('Please enter a valid email address.', 'error');
      return;
    }
    setBirthdayBusy(true);
    try {
      await subscribeNewsletter(birthdayEmail, 'birthday_club');
      setBirthdayEmail('');
      pushToast('Welcome to the PetDrop Birthday Club!');
    } catch {
      pushToast('Could not join the Birthday Club right now.', 'error');
    } finally {
      setBirthdayBusy(false);
    }
  };

  const whatsappDigits = (settings.support_phone || '+971 55 367 9851').replace(/\D/g, '') || '971553679851';
  const whatsappCareHref = `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
    'Hi PetDrop UAE! I have a question about pet wellness and nutrition.',
  )}`;

  return (
    <div className="space-y-10 sm:space-y-12 pb-6">
      {/* 1. Full-Bleed Multi-Image Hero Train with Overlaid Editorial Copy, CTAs & Trust Row */}
      <section
        data-testid="home-hero-section"
        className="relative bg-[#183D2D] border-b border-[#E5E9E3] overflow-hidden min-h-[430px] sm:min-h-[490px] lg:min-h-[560px] xl:min-h-[600px] flex items-center"
      >
        <HeroImageTrainSlider slides={heroSlides} intervalMs={heroIntervalMs} />
        {/* Gentle green shade stops early on widescreen PC so the pets and sunlit room stay bright */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#122D21]/60 via-[#122D21]/28 to-transparent sm:from-[#122D21]/48 sm:via-[#122D21]/18 sm:via-35% sm:to-transparent sm:to-62%"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#122D21]/30 via-transparent to-transparent sm:hidden"
        />

        <div className="hidden sm:inline-flex absolute top-5 right-6 z-10 items-center gap-2 rounded-xl bg-white/95 backdrop-blur-sm border border-[#E5E9E3] px-3 py-2 shadow-sm">
          <span className="w-6 h-6 rounded-full bg-[#285943] text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-3.5 h-3.5" />
          </span>
          <span className="text-xs font-bold text-[#1F4A38] leading-tight">
            Climate-Safe
            <span className="block font-semibold text-[#303A34]">UAE Dispatch</span>
          </span>
        </div>

        <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-10 pb-12 sm:py-14 lg:py-16">
          <motion.div
            initial={{ opacity: 0.92, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
            className="max-w-xl space-y-4 sm:space-y-5"
          >
            <h1 className="text-3xl sm:text-5xl font-extrabold text-white leading-[1.08] tracking-tight text-balance drop-shadow-sm">
              Everything Your Pet Needs,{' '}
              <span className="text-[#F59E42]">All in One Place.</span>
            </h1>

            <p className="text-base sm:text-xl font-medium text-white/95 drop-shadow-xs">
              Healthy Pets. Happy Lives.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/shop"
                className="group inline-flex items-center gap-2 px-5 sm:px-6 py-3 rounded-xl bg-[#E87A24] text-white text-sm font-bold hover:bg-[#d56c1b] transition-all duration-200 active:scale-[0.98] whitespace-nowrap shadow-md"
              >
                Shop Now
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
              </Link>
              <Link
                to="/care"
                className="inline-flex items-center gap-2 px-5 sm:px-6 py-3 rounded-xl bg-white/95 text-[#1F4A38] text-sm font-bold hover:bg-white transition-colors duration-200 active:scale-[0.98] whitespace-nowrap shadow-md"
              >
                Explore Pet Care
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-x-5 sm:gap-x-6 gap-y-2 text-xs sm:text-sm font-semibold text-white/95">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#A8E09B]" />
                Authentic Products
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#A8E09B]" />
                Vet-Approved
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-[#A8E09B]" />
                Free UAE Delivery
              </span>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. Find the Right Food for Your Pet */}
      <PetFoodFinder />

      {/* 3. Shop by Pet (5 Circular Portraits + Overlapping Dark-Green Tabs) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#1F4A38]">Shop by Pet</h2>
            <p className="text-xs text-[#8A928C] mt-0.5">Explore foods tailored for each pet</p>
          </div>
          <Link
            to="/shop?type=food"
            className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#285943] hover:underline whitespace-nowrap"
          >
            View All Pet Foods
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="flex sm:grid overflow-x-auto sm:overflow-visible snap-x snap-mandatory sm:grid-cols-3 md:grid-cols-5 gap-3 sm:gap-6 pb-1.5 sm:pb-0 -mx-4 px-4 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {SHOP_BY_PET.map((pet) => (
            <Link
              key={pet.label}
              to={pet.href}
              className="group w-[calc((100%-12px)/2)] sm:w-auto shrink-0 snap-start flex flex-col items-center text-center focus-visible:outline-[#285943]"
            >
              <div className="w-24 h-24 sm:w-32 sm:h-32 rounded-full overflow-hidden border-2 border-[#E5E9E3] bg-white shadow-xs group-hover:border-[#285943] transition-colors">
                <SafeImage
                  src={pet.image}
                  alt={pet.label}
                  className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105"
                />
              </div>
              <span className="-mt-3 px-4 sm:px-5 py-1 sm:py-1.5 rounded-full bg-[#1F4A38] text-white text-[11px] sm:text-xs font-bold shadow-sm group-hover:bg-[#E87A24] transition-colors whitespace-nowrap">
                {pet.label}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* 4. Shop by Category (Big Showcase-style banner cards stacked one by one) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5 sm:space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#1F4A38]">Shop by Category</h2>
            <p className="text-xs text-[#8A928C] mt-0.5">
              Curated nutrition, pharmacy &amp; daily essentials
            </p>
          </div>
          <Link
            to="/shop"
            className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#285943] hover:underline whitespace-nowrap"
          >
            View Full Catalog
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div
          data-testid="shop-by-category-list"
          className="grid grid-cols-1 gap-7 sm:gap-9"
        >
          {activeCategories.map((cat, idx) => (
            <div
              key={cat.id}
              className="space-y-3 sm:space-y-4"
              data-testid={`category-row-${cat.id}`}
            >
              <ShopCategoryCardTile
                category={cat}
                index={idx}
                previewImages={categoryPreviewImagesMap.get(cat.id)}
              />
              <CategoryProductsTrack
                category={cat}
                products={categoryProductsMap.get(cat.id) || []}
                accentVariant={idx % 2 === 0 ? 'orange' : 'forest'}
                autoScrollSeconds={Math.max(1, Math.min(30, Number(settings.hero_scroll_seconds) || 3))}
              />
            </div>
          ))}
        </div>
      </section>

      {/* 4b. Featured Accessories & Pet Care Showcase Cards */}
      <CategoryShowcaseCards cards={showcaseCards} />

      {/* 5. Best Sellers with Quick Filter Controls */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#1F4A38]">Best Sellers</h2>
          <div
            role="group"
            aria-label="Filter best sellers"
            className="flex flex-wrap items-center gap-2"
          >
            {[
              { id: 'all', label: 'All' },
              { id: 'dog', label: 'Dogs' },
              { id: 'cat', label: 'Cats' },
              { id: 'food', label: 'Food' },
              { id: 'supplement', label: 'Supplements' },
              { id: 'deals', label: 'Vet-Approved Deals' },
            ].map((filterItem) => {
              const active = bestSellerFilter === filterItem.id;
              return (
                <button
                  key={filterItem.id}
                  type="button"
                  onClick={() => setBestSellerFilter(filterItem.id as BestSellerFilter)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#E87A24] text-white'
                      : 'bg-white border border-[#DCE3DA] text-[#303A34] hover:border-[#285943]'
                  }`}
                >
                  {filterItem.label}
                </button>
              );
            })}
          </div>
        </div>

        <div
          data-testid="best-sellers-track"
          className="flex sm:grid overflow-x-auto sm:overflow-visible snap-x snap-mandatory sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5 pb-2 sm:pb-0 -mx-4 px-4 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {visibleBestSellers.map((product) => (
            <div
              key={product.id}
              className="w-[calc((100%-12px)/2)] sm:w-auto shrink-0 snap-start flex"
            >
              <ProductCard
                product={product}
                ctaLabel="Add to Cart"
                accentVariant="orange"
                showSubscribeNote
              />
            </div>
          ))}
        </div>
      </section>

      {/* 6. Split Promo Banners: Weekly Deals & Subscribe & Save (Admin-managed) */}
      {splitPromoCards.length > 0 && (
        <section
          aria-label="Weekly Deals and Subscriptions"
          className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 gap-5 ${
            splitPromoCards.length > 1 ? 'lg:grid-cols-2' : ''
          }`}
        >
          {splitPromoCards.map((card) => {
            const isWeekly = card.placement === 'weekly_deals';
            const fallbackHref = isWeekly ? '/shop?offers=true' : '/shop?type=food';
            const href = sanitizeStorefrontDestination(card.destination_url, fallbackHref);
            const isExternal = isExternalHttpUrl(href);
            const cardClasses = isWeekly
              ? 'group relative rounded-2xl bg-gradient-to-r from-[#E87A24] to-[#F3963F] text-white p-5 sm:p-6 flex items-center justify-between gap-4 overflow-hidden shadow-xs hover:brightness-[1.02] transition-all'
              : 'group relative rounded-2xl bg-gradient-to-r from-[#1B4332] to-[#285943] text-white p-5 sm:p-6 flex items-center justify-between gap-4 overflow-hidden shadow-xs hover:brightness-[1.03] transition-all';

            const innerContent = isWeekly ? (
              <>
                <div className="space-y-3 z-10 min-w-0">
                  <div className="flex items-center gap-2">
                    <Tag className="w-5 h-5 shrink-0" />
                    <h3 className="text-lg sm:text-xl font-extrabold leading-tight">
                      {card.headline}
                    </h3>
                  </div>
                  {card.description && (
                    <p className="text-xs sm:text-sm text-white/90">{card.description}</p>
                  )}
                  {card.secondary_cta_enabled !== false && (
                    <div
                      className="flex items-center gap-2 tabular-nums"
                      aria-label="Weekly deals countdown"
                      data-testid="weekly-deals-countdown"
                    >
                      {[
                        { value: countdown.days, unit: 'Days' },
                        { value: countdown.hrs, unit: 'Hrs' },
                        { value: countdown.min, unit: 'Min' },
                        { value: countdown.sec, unit: 'Sec' },
                      ].map((slot) => (
                        <div
                          key={slot.unit}
                          className="bg-white text-[#303A34] rounded-lg px-2.5 py-1.5 text-center min-w-[44px]"
                        >
                          <span className="block text-sm font-extrabold leading-none">
                            {slot.value}
                          </span>
                          <span className="block text-[10px] font-semibold text-[#8A928C] mt-0.5">
                            {slot.unit}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  {card.cta_label && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-white/95">
                      {card.cta_label}
                      <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                    </span>
                  )}
                </div>
                {(card.image || HERO_MEDIA.salmonDogFood) && (
                  <div className="w-24 h-24 rounded-xl overflow-hidden border-2 border-white/40 shrink-0 hidden sm:block">
                    <SafeImage
                      src={card.image || HERO_MEDIA.salmonDogFood}
                      alt={card.headline}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="space-y-1.5 z-10 min-w-0">
                  <div className="flex items-center gap-2">
                    <PawPrint className="w-5 h-5 text-[#F2B96F] shrink-0" />
                    <h3 className="text-lg sm:text-xl font-extrabold leading-tight">
                      {card.headline}
                    </h3>
                  </div>
                  {card.description && (
                    <p className="text-sm text-[#F6F3E9]/85">{card.description}</p>
                  )}
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#F2B96F] pt-1">
                    {card.cta_label || 'Explore Food Subscriptions'}
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                  </span>
                </div>
                {(card.image || HERO_MEDIA.portraitCat) && (
                  <div className="w-24 h-24 rounded-xl overflow-hidden border-2 border-white/25 shrink-0 hidden sm:block">
                    <SafeImage
                      src={card.image || HERO_MEDIA.portraitCat}
                      alt={card.headline}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
              </>
            );

            return isExternal ? (
              <a
                key={card.id}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className={cardClasses}
              >
                {innerContent}
              </a>
            ) : (
              <Link key={card.id} to={href} className={cardClasses}>
                {innerContent}
              </Link>
            );
          })}
        </section>
      )}

      {/* 7. Starter Bundles */}
      {visibleStarterBundles.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          <div className="flex items-end justify-between gap-4">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#1F4A38]">Starter Bundles</h2>
            <Link
              to="/shop"
              className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#285943] hover:underline"
            >
              Build Your Bundle
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div
            data-testid="starter-bundles-track"
            className="flex md:grid overflow-x-auto md:overflow-visible snap-x snap-mandatory md:grid-cols-3 gap-3 md:gap-5 pb-2 md:pb-0 -mx-4 px-4 md:mx-0 md:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {visibleStarterBundles.map((bundle) => (
              <div
                key={bundle.id}
                className="w-[calc((100%-12px)/2)] md:w-auto shrink-0 snap-start bg-white border border-[#E5E9E3] rounded-xl p-2.5 sm:p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-4 hover:border-[#A8C99A] hover:shadow-xs transition-all"
              >
                <div className="w-full aspect-[4/3] sm:aspect-square sm:w-24 sm:h-24 rounded-lg sm:rounded-xl overflow-hidden bg-[#EEF4ED] shrink-0">
                  <SafeImage
                    src={bundle.displayImage}
                    alt={bundle.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1 flex flex-col justify-between space-y-1 sm:space-y-1.5">
                  <div className="space-y-1">
                    <h3 className="text-xs sm:text-sm font-extrabold text-[#303A34] line-clamp-2 sm:truncate">
                      {bundle.title}
                    </h3>
                    {bundle.items.length > 0 && (
                      <p className="text-[10px] sm:text-[11px] text-[#8A928C] truncate">
                        {bundle.items.length} {bundle.items.length === 1 ? 'item' : 'items'}:{' '}
                        {bundle.items.map((item) => item.name).join(' + ')}
                      </p>
                    )}
                    <div className="flex items-baseline gap-1.5 sm:gap-2 tabular-nums">
                      <span className="text-xs sm:text-sm font-extrabold text-[#285943]">
                        {formatPrice(bundle.bundle_price)}
                      </span>
                      {bundle.compare_at_price > bundle.bundle_price && (
                        <span className="text-[10px] sm:text-xs text-[#8A928C] line-through">
                          {formatPrice(bundle.compare_at_price)}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAddBundle(bundle)}
                    className="w-full sm:w-fit inline-flex items-center justify-center gap-1 px-2.5 py-1.5 sm:px-3 sm:py-1 rounded-lg sm:rounded-full bg-[#E87A24] hover:bg-[#d56c1b] text-white text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {bundle.save > 0
                      ? `You save ${formatPrice(bundle.save)}`
                      : 'Add Bundle to Cart'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 8. Trusted Brands Carousel + 4-Item Trust Bar + Payment Methods */}
      {brands.some((b) => b.active !== false) && (
        <section
          aria-labelledby="trusted-brands-heading"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4"
        >
          <div className="flex items-end justify-between gap-4">
            <h2
              id="trusted-brands-heading"
              className="text-xl sm:text-2xl font-extrabold text-[#1F4A38]"
            >
              Trusted Brands
            </h2>
            <Link
              to="/shop"
              className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#285943] hover:underline whitespace-nowrap"
            >
              Explore All Brands
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="bg-white border border-[#E5E9E3] rounded-2xl p-5 sm:p-6 shadow-[0_12px_32px_-24px_rgba(48,58,52,0.14)]">
            <TrustedBrandsCarousel brands={brands} />
          </div>

          {/* 4-Item Guarantee Strip */}
          <div className="bg-[#EDF4EC] border border-[#DCE6DA] rounded-xl px-4 py-3 grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-bold text-[#1F4A38]">
            <div className="flex items-center justify-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#285943] shrink-0" />
              <span>100% Genuine Stock</span>
            </div>
            <div className="flex items-center justify-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#285943] shrink-0" />
              <span>Vet-Approved Care</span>
            </div>
            <div className="flex items-center justify-center gap-2">
              <Lock className="w-4 h-4 text-[#285943] shrink-0" />
              <span>Secure Payment</span>
            </div>
            <div className="flex items-center justify-center gap-2">
              <Truck className="w-4 h-4 text-[#285943] shrink-0" />
              <span>Climate-Safe Delivery</span>
            </div>
          </div>

          {/* Payment Methods Row */}
          <div className="bg-white border border-[#E5E9E3] rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-center gap-4 sm:gap-8 text-xs font-bold text-[#303A34]">
            <span className="tracking-wider text-[#1A1F71]">VISA</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3 h-3 rounded-full bg-[#EB001B]" aria-hidden="true" />
              <span className="inline-block -ml-2.5 w-3 h-3 rounded-full bg-[#F79E1B]/90" aria-hidden="true" />
              Mastercard
            </span>
            <span>Apple Pay</span>
            <span className="inline-flex items-center gap-1.5 text-[#1F4A38]">
              <Wallet className="w-3.5 h-3.5" />
              Cash on Delivery
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#1F4A38]">
              <RotateCcw className="w-3.5 h-3.5" />
              7-Day Easy Returns
            </span>
          </div>
        </section>
      )}

      {/* 9. Clinical Pet Wellness Banner(s) + Track Your Order Box */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {clinicalPromoBanners.length > 0 && (() => {
          const primaryPromo = clinicalPromoBanners[0];
          const primaryHref = sanitizeStorefrontDestination(primaryPromo.destination_url, '/care');
          const primaryExternal = isExternalHttpUrl(primaryHref);
          return (
            <motion.div
              {...scrollRevealProps(0)}
              className="lg:col-span-8 bg-[#E3EDE2] border border-[#CEDDCF] rounded-2xl overflow-hidden grid grid-cols-1 sm:grid-cols-12 items-stretch"
            >
              <div className="sm:col-span-5 min-h-[200px] bg-[#D6E4D4]">
                <SafeImage
                  src={primaryPromo.image || HERO_MEDIA.promoVet}
                  alt={primaryPromo.headline}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="sm:col-span-7 p-6 sm:p-7 flex flex-col justify-center gap-4">
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#1F4A38] leading-snug">
                  {primaryPromo.headline}
                </h2>
                {primaryPromo.description && (
                  <p className="text-xs sm:text-sm text-[#303A34]/80 leading-relaxed">
                    {primaryPromo.description}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2.5">
                  {primaryExternal ? (
                    <a
                      href={primaryHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1F4A38] text-white text-xs font-bold hover:bg-[#163628] transition-colors whitespace-nowrap"
                    >
                      {primaryPromo.cta_label || 'Explore Pet Care'}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </a>
                  ) : (
                    <Link
                      to={primaryHref}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1F4A38] text-white text-xs font-bold hover:bg-[#163628] transition-colors whitespace-nowrap"
                    >
                      {primaryPromo.cta_label || 'Explore Pet Care'}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  )}
                  {primaryPromo.secondary_cta_enabled !== false && (
                    <a
                      href={whatsappCareHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#25D366] text-white text-xs font-bold hover:bg-[#1fb857] transition-colors whitespace-nowrap"
                    >
                      <HeartHandshake className="w-3.5 h-3.5" />
                      Ask a Vet on WhatsApp
                    </a>
                  )}
                </div>
              </div>
            </motion.div>
          );
        })()}

        <div
          className={`${
            clinicalPromoBanners.length > 0 ? 'lg:col-span-4' : 'lg:col-span-12'
          } bg-white border border-[#E5E9E3] rounded-2xl p-5 sm:p-6 flex flex-col justify-center gap-3.5`}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FDF2E6] text-[#E87A24] flex items-center justify-center shrink-0">
              <PackageSearch className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#1F4A38]">Track Your Order</h2>
              <p className="text-xs text-[#8A928C]">Enter your Order ID for despatch &amp; delivery updates</p>
            </div>
          </div>
          <form onSubmit={handleTrackOrderSubmit} className="flex gap-2">
            <input
              type="text"
              value={trackOrderNumber}
              onChange={(e) => setTrackOrderNumber(e.target.value)}
              placeholder="Enter Order ID (e.g. PD-123456)"
              aria-label="Enter PetDrop Order ID"
              className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-[#DCE3DA] text-xs text-[#303A34] placeholder:text-[#8A928C] focus:outline-none focus:border-[#285943]"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#E87A24] hover:bg-[#d56c1b] text-white text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
            >
              Track
            </button>
          </form>
        </div>

        {clinicalPromoBanners.slice(1).map((extraPromo) => {
          const extraHref = sanitizeStorefrontDestination(extraPromo.destination_url, '/care');
          const extraExternal = isExternalHttpUrl(extraHref);
          return (
            <div
              key={extraPromo.id}
              className="lg:col-span-12 bg-[#E3EDE2] border border-[#CEDDCF] rounded-2xl overflow-hidden grid grid-cols-1 sm:grid-cols-12 items-stretch"
            >
              <div className="sm:col-span-4 min-h-[180px] bg-[#D6E4D4]">
                <SafeImage
                  src={extraPromo.image || HERO_MEDIA.promoVet}
                  alt={extraPromo.headline}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="sm:col-span-8 p-6 flex flex-col justify-center gap-3.5">
                <h2 className="text-xl font-extrabold text-[#1F4A38] leading-snug">
                  {extraPromo.headline}
                </h2>
                {extraPromo.description && (
                  <p className="text-xs sm:text-sm text-[#303A34]/80 leading-relaxed">
                    {extraPromo.description}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2.5">
                  {extraExternal ? (
                    <a
                      href={extraHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1F4A38] text-white text-xs font-bold hover:bg-[#163628] transition-colors whitespace-nowrap"
                    >
                      {extraPromo.cta_label || 'Explore Pet Care'}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </a>
                  ) : (
                    <Link
                      to={extraHref}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1F4A38] text-white text-xs font-bold hover:bg-[#163628] transition-colors whitespace-nowrap"
                    >
                      {extraPromo.cta_label || 'Explore Pet Care'}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  )}
                  {extraPromo.secondary_cta_enabled !== false && (
                    <a
                      href={whatsappCareHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#25D366] text-white text-xs font-bold hover:bg-[#1fb857] transition-colors whitespace-nowrap"
                    >
                      <HeartHandshake className="w-3.5 h-3.5" />
                      Ask a Vet on WhatsApp
                    </a>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </section>

      {/* 10. Customer Reviews */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
        <h2 className="text-xl sm:text-2xl font-extrabold text-[#1F4A38]">Customer Reviews</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {reviews.slice(0, 3).map((review, idx) => {
            const petThumb =
              idx === 1 ? HERO_MEDIA.portraitCat : HERO_MEDIA.portraitDog;
            return (
              <div
                key={review.id}
                className="bg-white border border-[#E5E9E3] rounded-xl p-4 flex items-center justify-between gap-3 hover:border-[#A8C99A] transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-[#EDF4EC] border border-[#DCE6DA] text-[#1F4A38] text-xs font-extrabold flex items-center justify-center shrink-0">
                    {review.author_name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-0.5 text-[#E87A24]">
                      {Array.from({ length: review.rating }).map((_, starIdx) => (
                        <Star key={starIdx} className="w-3.5 h-3.5 fill-current" />
                      ))}
                    </div>
                    <p className="text-xs font-semibold text-[#303A34] line-clamp-2">
                      "{review.comment}"
                    </p>
                    <p className="text-[11px] text-[#285943] font-medium truncate">
                      {review.author_name} {review.verified_purchase ? '· Verified Order' : ''}
                    </p>
                  </div>
                </div>
                <div className="w-16 h-16 rounded-lg overflow-hidden bg-[#EEF4ED] shrink-0">
                  <SafeImage src={petThumb} alt="Happy PetDrop customer pet" className="w-full h-full object-cover" />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 11. Pet Care Tips for the UAE + Birthday Club + #PetDropFamily */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {petCareTips.length > 0 && (
          <div className="space-y-4">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#1F4A38]">
              Pet Care Tips for the UAE
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
              {petCareTips.map((tip) => {
                const href = sanitizeStorefrontDestination(tip.destination_url, '/care');
                const isExternal = isExternalHttpUrl(href);
                const cardClass =
                  'group bg-white border border-[#E5E9E3] rounded-xl p-3 flex items-center gap-3.5 hover:border-[#285943] hover:shadow-xs transition-all';
                const inner = (
                  <>
                    <div className="w-24 h-16 rounded-lg overflow-hidden bg-[#EEF4ED] shrink-0">
                      <SafeImage
                        src={tip.image || HERO_MEDIA.portraitDog}
                        alt={tip.headline}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <h3 className="text-xs sm:text-sm font-bold text-[#303A34] group-hover:text-[#1F4A38] leading-snug">
                        {tip.headline}
                      </h3>
                      {tip.description && (
                        <p className="text-[11px] text-[#8A928C] line-clamp-1">{tip.description}</p>
                      )}
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#285943]">
                        {tip.cta_label || 'Read More'}
                        <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </>
                );
                return isExternal ? (
                  <a
                    key={tip.id}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cardClass}
                  >
                    {inner}
                  </a>
                ) : (
                  <Link key={tip.id} to={href} className={cardClass}>
                    {inner}
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        {/* Join the Birthday Club */}
        <div className="bg-[#EDF4EC] border border-[#DCE6DA] rounded-xl px-4 py-3.5 flex flex-col lg:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-center sm:text-left">
            <Gift className="w-5 h-5 text-[#285943] shrink-0" />
            <p className="text-xs sm:text-sm font-bold text-[#1F4A38]">
              Join the Birthday Club{' '}
              <span className="font-medium text-[#303A34]/80">
                | Get a treat voucher on your pet's birthday
              </span>
            </p>
          </div>
          <form onSubmit={handleBirthdayClubSubmit} className="flex w-full lg:w-auto gap-2">
            <input
              type="email"
              value={birthdayEmail}
              onChange={(e) => setBirthdayEmail(e.target.value)}
              placeholder="Enter your email address"
              aria-label="Email address for Pet Birthday Club"
              className="flex-1 lg:w-64 min-w-0 px-3 py-2 rounded-lg bg-white border border-[#DCE3DA] text-xs text-[#303A34] placeholder:text-[#8A928C] focus:outline-none focus:border-[#285943]"
            />
            <button
              type="submit"
              disabled={birthdayBusy}
              className="px-5 py-2 rounded-lg bg-[#E87A24] hover:bg-[#d56c1b] text-white text-xs font-bold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              {birthdayBusy ? 'Joining...' : 'Join'}
            </button>
          </form>
        </div>

        {/* #PetDropFamily Gallery Strip */}
        <div className="space-y-3">
          <h3 className="text-sm sm:text-base font-extrabold text-[#1F4A38]">#PetDropFamily</h3>
          <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {FAMILY_GALLERY.map((photo, idx) => (
              <div
                key={idx}
                className="aspect-square rounded-xl overflow-hidden bg-[#EEF4ED] border border-[#E5E9E3]"
              >
                <SafeImage
                  src={photo.src}
                  alt={photo.alt}
                  className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                />
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
