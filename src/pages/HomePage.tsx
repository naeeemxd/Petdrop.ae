import { ArrowRight, CheckCircle2, Lock, ShieldCheck, Star, Truck } from 'lucide-react';
import { motion } from 'motion/react';
import { Link } from 'react-router-dom';
import { TrustedBrandsCarousel } from '../components/common/TrustedBrandsCarousel';
import { SafeImage } from '../components/common/SafeImage';
import { ProductCard } from '../components/products/ProductCard';
import { useStore } from '../context/StoreContext';
import { HERO_MEDIA } from '../data/seedCatalog';

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

function scrollRevealProps(delay = 0) {
  if (typeof IntersectionObserver === 'undefined') {
    return {};
  }
  return {
    initial: { opacity: 0.9, y: 10 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount: 0.12 },
    transition: { duration: 0.3, delay, ease: EASE_OUT_EXPO },
  };
}

export function HomePage() {
  const { products, categories, brands, banners, reviews } = useStore();
  const bestSellers = products.filter((p) => p.best_seller && p.published).slice(0, 6);
  const wellnessProducts = products
    .filter((p) => (p.product_type === 'supplement' || p.product_type === 'grooming') && p.published)
    .slice(0, 3);
  const promoBanner = banners.find((b) => b.placement === 'homepage_promo' && b.active);

  return (
    <div className="space-y-16 sm:space-y-20">
      {/* 1. Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10">
        <div className="bg-white border border-[#E5E9E3] rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch shadow-[0_14px_40px_-24px_rgba(48,58,52,0.18)]">
          <motion.div
            initial={{ opacity: 0.92, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
            className="lg:col-span-6 p-8 sm:p-12 lg:p-14 flex flex-col justify-center gap-6"
          >
            <p className="text-xs font-semibold text-[#285943]">
              UAE Pet Nutrition · Healthcare · Everyday Essentials
            </p>
            <h1 className="text-3xl sm:text-5xl font-extrabold text-[#303A34] leading-[1.1] text-balance">
              Everything Your Pet Needs, All in One Place.
            </h1>
            <p className="text-base sm:text-lg text-[#303A34]/75 leading-relaxed max-w-xl">
              Discover premium food, trusted healthcare, and everyday essentials for happier, healthier pets delivered across all seven Emirates.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/shop"
                className="group inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#285943] text-white text-sm font-semibold hover:bg-[#1E4433] transition-all duration-200 active:scale-[0.98] whitespace-nowrap"
              >
                Shop Now
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
              </Link>
              <Link
                to="/care"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#EEF4ED] text-[#285943] text-sm font-semibold hover:bg-[#A8C99A]/40 transition-colors duration-200 active:scale-[0.98] whitespace-nowrap"
              >
                Explore Pet Care
              </Link>
            </div>
          </motion.div>

          <div className="lg:col-span-6 min-h-[280px] lg:min-h-[480px] relative bg-[#EEF4ED] overflow-hidden">
            <motion.div
              initial={{ scale: 1.04 }}
              animate={{ scale: 1 }}
              transition={{ duration: 0.7, ease: EASE_OUT_EXPO }}
              className="w-full h-full"
            >
              <SafeImage
                src={HERO_MEDIA.heroMain}
                alt="Golden Retriever dog and British Shorthair cat resting calmly in sunlit home"
                className="w-full h-full lg:h-full object-cover"
              />
            </motion.div>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/55 via-black/20 to-transparent" />
            <motion.div
              initial={{ opacity: 0.85, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.1, ease: EASE_OUT_EXPO }}
              className="absolute bottom-4 left-4 right-4 sm:right-auto sm:max-w-sm rounded-xl bg-white/90 backdrop-blur-md border border-white/60 px-4 py-3 text-[#303A34]"
            >
              <p className="text-xs font-semibold text-[#285943]">Climate-Safe UAE Dispatch</p>
              <p className="text-xs text-[#303A34]/80 mt-0.5">
                Same-day &amp; next-day refrigerated delivery across all 7 Emirates.
              </p>
            </motion.div>
          </div>
        </div>

        {/* 2. Trust Highlights Strip */}
        <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { icon: CheckCircle2, title: 'Authentic Products', desc: '100% manufacturer-sealed stock' },
            { icon: ShieldCheck, title: 'Trusted Pet Brands', desc: 'Vet-curated nutrition & care' },
            { icon: Lock, title: 'Secure Shopping', desc: 'Protected UAE checkout & Rx' },
            { icon: Truck, title: 'Reliable Delivery', desc: 'Climate-safe across 7 Emirates' },
          ].map((item, idx) => (
            <motion.div
              key={item.title}
              initial={{ opacity: 0.9, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: idx * 0.04, ease: EASE_OUT_EXPO }}
              className="bg-white border border-[#E5E9E3] rounded-xl px-4 py-3.5 flex items-center gap-3 transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-[#A8C99A] hover:shadow-xs"
            >
              <div className="w-9 h-9 rounded-lg bg-[#EEF4ED] flex items-center justify-center shrink-0">
                <item.icon className="w-4.5 h-4.5 text-[#285943]" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#303A34] truncate">{item.title}</p>
                <p className="text-xs text-[#8A928C] truncate">{item.desc}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* 3. Shop by Category */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#303A34]">Shop by Category</h2>
            <p className="text-sm text-[#8A928C] mt-1">Targeted nutrition, supplements, medicines, and essentials.</p>
          </div>
          <Link to="/shop" className="group inline-flex items-center gap-1 text-sm font-semibold text-[#285943] hover:underline whitespace-nowrap">
            View Full Catalog
            <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {categories
            .filter((cat) => cat.active !== false)
            .map((cat, idx) => (
            <motion.div
              key={cat.id}
              {...scrollRevealProps(Math.min(idx * 0.03, 0.2))}
            >
              <Link
                to={`/shop?category=${cat.id}`}
                className="group h-full bg-white border border-[#E5E9E3] rounded-xl p-4 hover:border-[#285943] hover:-translate-y-0.5 hover:shadow-sm transition-[transform,border-color,box-shadow] duration-200 flex flex-col justify-between gap-3"
              >
                <div className="aspect-[4/3] rounded-lg overflow-hidden bg-[#EEF4ED]">
                  <SafeImage
                    src={cat.image}
                    alt={cat.name}
                    className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105"
                  />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#303A34] group-hover:text-[#285943] transition-colors">
                    {cat.name}
                  </h3>
                  <p className="text-xs text-[#8A928C] line-clamp-1 mt-0.5">{cat.description}</p>
                </div>
              </Link>
            </motion.div>
          ))}
        </div>
      </section>

      {/* 4. Best Sellers */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#303A34]">Best Sellers</h2>
            <p className="text-sm text-[#8A928C] mt-1">Most reordered essentials by UAE pet parents.</p>
          </div>
          <Link to="/shop?sort=best_selling" className="group inline-flex items-center gap-1 text-sm font-semibold text-[#285943] hover:underline whitespace-nowrap">
            See All Best Sellers
            <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {bestSellers.map((product, idx) => (
            <motion.div
              key={product.id}
              {...scrollRevealProps(Math.min(idx * 0.04, 0.2))}
            >
              <ProductCard product={product} />
            </motion.div>
          ))}
        </div>
      </section>

      {/* 5. Shop by Pet Split */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-2 gap-6">
        <Link
          to="/shop?pet=dog"
          className="group bg-[#285943] text-white rounded-2xl p-8 sm:p-10 flex flex-col justify-between min-h-[220px] hover:bg-[#1E4433] hover:-translate-y-0.5 transition-[transform,background-color] duration-200"
        >
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#A8C99A]">Canine Care Collection</p>
            <h3 className="text-2xl sm:text-3xl font-bold">Everything for Dogs</h3>
            <p className="text-sm text-white/80 max-w-md">
              Wild-caught salmon formulas, joint mobility chews, paw balms, and organic cotton walk gear.
            </p>
          </div>
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#F2B96F] mt-6">
            Shop Dog Essentials <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1.5" />
          </span>
        </Link>

        <Link
          to="/shop?pet=cat"
          className="group bg-[#EEF4ED] border border-[#E5E9E3] text-[#303A34] rounded-2xl p-8 sm:p-10 flex flex-col justify-between min-h-[220px] hover:border-[#285943] hover:-translate-y-0.5 transition-[transform,border-color] duration-200"
        >
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#285943]">Feline Care Collection</p>
            <h3 className="text-2xl sm:text-3xl font-bold">Everything for Cats</h3>
            <p className="text-sm text-[#303A34]/80 max-w-md">
              High-protein indoor recipes, urinary wellness support, botanical grooming, and natural wool play.
            </p>
          </div>
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#285943] mt-6">
            Shop Cat Essentials <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1.5" />
          </span>
        </Link>
      </section>

      {/* 6. Promotional Banner */}
      {promoBanner && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            {...scrollRevealProps(0)}
            className="group bg-white border border-[#E5E9E3] rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch"
          >
            <div className="lg:col-span-6 min-h-[240px] bg-[#EEF4ED] overflow-hidden">
              <SafeImage
                src={promoBanner.image || HERO_MEDIA.promoVet}
                alt={promoBanner.headline}
                className="w-full h-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
              />
            </div>
            <div className="lg:col-span-6 p-8 sm:p-12 flex flex-col justify-center gap-4">
              <p className="text-xs font-semibold text-[#285943]">Veterinary Standards & Care</p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#303A34] text-balance">
                {promoBanner.headline}
              </h2>
              <p className="text-sm sm:text-base text-[#303A34]/75 leading-relaxed">
                {promoBanner.description}
              </p>
              <div className="pt-2">
                <Link
                  to={promoBanner.destination_url || '/shop?type=supplement'}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#285943] text-white text-sm font-semibold hover:bg-[#1E4433] transition-colors"
                >
                  {promoBanner.cta_label || 'Explore Pet Care'}
                  <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                </Link>
              </div>
            </div>
          </motion.div>
        </section>
      )}

      {/* 7. Pet Health & Wellness */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#303A34]">Pet Health & Wellness</h2>
            <p className="text-sm text-[#8A928C] mt-1">
              Supplements, probiotics, and dermatological care verified for safety and shelf stability.
            </p>
          </div>
          <Link to="/shop?type=supplement" className="group inline-flex items-center gap-1 text-sm font-semibold text-[#285943] hover:underline whitespace-nowrap">
            View Healthcare
            <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {wellnessProducts.map((product, idx) => (
            <motion.div
              key={product.id}
              {...scrollRevealProps(idx * 0.05)}
            >
              <ProductCard product={product} />
            </motion.div>
          ))}
        </div>
      </section>

      {/* 8. Verified Testimonials */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#303A34]">Verified UAE Pet Parents</h2>
          <p className="text-sm text-[#8A928C] mt-1">Approved customer reviews from across the Emirates.</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {reviews.slice(0, 3).map((review, idx) => (
            <motion.div
              key={review.id}
              {...scrollRevealProps(idx * 0.05)}
              className="bg-white border border-[#E5E9E3] rounded-xl p-6 flex flex-col justify-between gap-4 hover:border-[#A8C99A] transition-colors duration-200"
            >
              <div className="space-y-3">
                <div className="flex items-center gap-1 text-[#F2B96F]">
                  {Array.from({ length: review.rating }).map((_, starIdx) => (
                    <Star key={starIdx} className="w-4 h-4 fill-current" />
                  ))}
                </div>
                {review.title && <h3 className="text-base font-bold text-[#303A34]">{review.title}</h3>}
                <p className="text-sm text-[#303A34]/80 leading-relaxed">{review.comment}</p>
              </div>
              <p className="text-xs font-medium text-[#8A928C] border-t border-[#E5E9E3] pt-3">
                {review.author_name} {review.verified_purchase ? '· Verified Order' : ''}
              </p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* 9. Trusted Partner Brands Showcase (End of Home Page) */}
      {brands.some((b) => b.active !== false) && (
        <section
          aria-labelledby="trusted-brands-heading"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-4"
        >
          <motion.div
            {...scrollRevealProps(0.04)}
            className="bg-white border border-[#E5E9E3] rounded-2xl p-6 sm:p-10 shadow-[0_14px_40px_-24px_rgba(48,58,52,0.12)] space-y-8"
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E5E9E3] pb-6">
              <div className="space-y-1.5 max-w-xl">
                <p className="text-xs font-semibold text-[#285943]">
                  Authorized Makers · Veterinary &amp; Nutrition Partners
                </p>
                <h2
                  id="trusted-brands-heading"
                  className="text-2xl sm:text-3xl font-bold text-[#303A34] text-balance"
                >
                  Trusted Partner Brands
                </h2>
                <p className="text-sm text-[#8A928C]">
                  Every brand on PetDrop is sourced directly through certified regional distributors.
                </p>
              </div>
              <Link
                to="/shop"
                className="group inline-flex items-center gap-1.5 text-sm font-semibold text-[#285943] hover:underline whitespace-nowrap shrink-0"
              >
                Explore All Brands
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
            </div>

            <TrustedBrandsCarousel brands={brands} />
          </motion.div>
        </section>
      )}
    </div>
  );
}
