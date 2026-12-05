import React, { useMemo, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ChevronDown,
  Heart,
  Menu,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useStore } from '../../context/StoreContext';
import { subscribeNewsletter } from '../../services/firestoreService';
import { getProductCategoryIds } from '../../utils/catalogHelpers';
import { PetDropLogo } from '../common/PetDropLogo';
import { SafeImage } from '../common/SafeImage';

function buildWhatsAppUrl(phone: string, message?: string): string {
  const digits = phone.replace(/\D/g, '') || '971553679851';
  const text = message || 'Hi PetDrop UAE! I need help with pet essentials.';
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

function WhatsAppIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2zm5.79 14.01c-.24.68-1.42 1.3-1.97 1.38-.5.07-1.14.1-1.84-.12-.42-.14-.97-.32-1.67-.62-2.94-1.27-4.86-4.24-5.01-4.44-.15-.2-1.2-1.6-1.2-3.05 0-1.45.76-2.16 1.03-2.46.27-.3.59-.37.78-.37h.56c.18 0 .42-.07.66.5.24.59.83 2.04.91 2.19.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.38-.44.51-.15.15-.3.31-.13.61.17.3.77 1.27 1.65 2.06 1.13 1.01 2.09 1.32 2.39 1.47.3.15.47.12.64-.07.17-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.72.81 2.01.96.3.15.49.22.57.34.07.13.07.72-.17 1.4z" />
    </svg>
  );
}

export function StoreLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    user,
    staffRole,
    signInWithGoogle,
    logout,
    products,
    categories,
    brands,
    banners,
    settings,
    cart,
    cartCount,
    cartSubtotal,
    cartDrawerOpen,
    setCartDrawerOpen,
    updateCartQty,
    removeFromCart,
    wishlist,
    searchOpen,
    setSearchOpen,
    recentSearches,
    recordSearch,
    formatPrice,
    rtlMode,
    setRtlMode,
    pushToast,
  } = useStore();

  const [megaMenuOpen, setMegaMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [inlineSearchFocused, setInlineSearchFocused] = useState(false);
  const [deliveryBarDismissed, setDeliveryBarDismissed] = useState(false);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterBusy, setNewsletterBusy] = useState(false);

  const announcement = banners.find((b) => b.placement === 'announcement' && b.active);

  const searchResults = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter((p) => {
        const brandName = brands.find((b) => b.id === p.brand_id)?.name.toLowerCase() || '';
        const catNames = getProductCategoryIds(p)
          .map((cid) => categories.find((c) => c.id === cid)?.name.toLowerCase() || '')
          .filter(Boolean);
        return (
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          brandName.includes(q) ||
          catNames.some((name) => name.includes(q))
        );
      })
      .slice(0, 6);
  }, [searchTerm, products, brands, categories]);

  const matchingCategories = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return [];
    return categories
      .filter((c) => c.active !== false && c.name.toLowerCase().includes(q))
      .slice(0, 3);
  }, [searchTerm, categories]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchTerm.trim()) return;
    recordSearch(searchTerm);
    setSearchOpen(false);
    setInlineSearchFocused(false);
    navigate(`/shop?q=${encodeURIComponent(searchTerm.trim())}`);
  };

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim() || !newsletterEmail.includes('@')) {
      pushToast('Please enter a valid email address.', 'error');
      return;
    }
    setNewsletterBusy(true);
    try {
      await subscribeNewsletter(newsletterEmail, 'footer');
      setNewsletterEmail('');
      pushToast('Subscribed to PetDrop updates.');
    } catch {
      pushToast('Could not complete subscription right now.', 'error');
    } finally {
      setNewsletterBusy(false);
    }
  };

  const freeShippingProgress = Math.min(
    100,
    Math.round((cartSubtotal / Math.max(1, settings.free_shipping_threshold)) * 100),
  );
  const remainingForFreeShipping = Math.max(0, settings.free_shipping_threshold - cartSubtotal);
  const whatsappNumber = settings.support_phone || '+971 55 367 9851';
  const whatsappHref = buildWhatsAppUrl(whatsappNumber);

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F3E9] text-[#303A34]">
      {/* Slim Top Utility & Delivery Strip */}
      <div className="bg-[#1B4332] text-[#F6F3E9] text-xs px-4 py-2">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <p className="flex items-center gap-2 truncate font-medium">
            <span className="inline-block w-2 h-2 rounded-full bg-[#E87A24] shrink-0" aria-hidden="true" />
            <span className="truncate">
              {announcement?.headline ||
                `Free UAE delivery above AED ${settings.free_shipping_threshold} · Same-day dispatch`}
            </span>
          </p>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setRtlMode(!rtlMode)}
              className="text-[11px] font-semibold text-[#F6F3E9]/90 hover:text-white transition-colors whitespace-nowrap"
              aria-label={rtlMode ? 'Switch language direction to English LTR' : 'Switch language direction to Arabic RTL'}
            >
              <span className={!rtlMode ? 'underline underline-offset-4 text-white' : 'opacity-70'}>
                EN
              </span>
              <span className="mx-1.5 opacity-45">|</span>
              <span className={rtlMode ? 'underline underline-offset-4 text-white' : 'opacity-70'}>
                العربية
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Sticky 3-Zone Header */}
      <header
        className="sticky top-0 z-40 bg-[#F8F5EC]/95 backdrop-blur-md border-b border-[#E5E9E3]"
        onMouseLeave={() => setMegaMenuOpen(false)}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Zone 1: Brand Wordmark */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#303A34] hover:bg-[#EEF4ED]"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <Link to="/" className="whitespace-nowrap shrink-0 focus-visible:outline-[#285943]">
              <PetDropLogo />
            </Link>
          </div>

          {/* Zone 2: Concise Single-Line Nav Links */}
          <nav
            aria-label="Main navigation"
            className="hidden lg:flex items-center gap-5 text-[13px] font-semibold text-[#303A34]"
          >
            <div className="relative" onMouseEnter={() => setMegaMenuOpen(true)}>
              <Link
                to="/shop?pet=dog"
                className="pd-nav-link inline-flex items-center gap-1 py-2 hover:text-[#285943] transition-colors whitespace-nowrap shrink-0"
              >
                Dogs
                <ChevronDown
                  className={`w-3.5 h-3.5 opacity-70 transition-transform duration-200 ${
                    megaMenuOpen ? 'rotate-180 text-[#285943]' : ''
                  }`}
                />
              </Link>
            </div>
            <Link
              to="/shop?pet=cat"
              className="pd-nav-link py-2 hover:text-[#285943] transition-colors whitespace-nowrap shrink-0"
            >
              Cats
            </Link>
            <Link
              to="/shop?q=bird"
              className="pd-nav-link py-2 hover:text-[#285943] transition-colors whitespace-nowrap shrink-0"
            >
              Birds
            </Link>
            <Link
              to="/shop?q=fish"
              className="pd-nav-link py-2 hover:text-[#285943] transition-colors whitespace-nowrap shrink-0"
            >
              Fish
            </Link>
            <Link
              to="/shop?pet=small_pet"
              className="pd-nav-link py-2 hover:text-[#285943] transition-colors whitespace-nowrap shrink-0"
            >
              Small Pets
            </Link>
            <Link
              to="/care"
              className="pd-nav-link py-2 hover:text-[#285943] transition-colors whitespace-nowrap shrink-0"
            >
              Pet Care
            </Link>
            <Link
              to="/shop?offers=true"
              className="pd-nav-link py-2 text-[#E87A24] hover:text-[#285943] transition-colors whitespace-nowrap shrink-0"
            >
              Deals
            </Link>
          </nav>

          {/* Zone 3: Live Inline Search, Account/Wishlist & Cart Button */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Desktop Inline Live Search */}
            <div className="hidden md:block relative">
              <form
                onSubmit={handleSearchSubmit}
                className="flex items-center gap-2 px-3 py-1.5 w-52 xl:w-64 rounded-lg bg-white border border-[#DCE3DA] focus-within:border-[#285943] transition-colors"
              >
                <Search className="w-4 h-4 text-[#8A928C] shrink-0" />
                <input
                  type="text"
                  value={searchTerm}
                  onFocus={() => setInlineSearchFocused(true)}
                  onBlur={() => {
                    window.setTimeout(() => setInlineSearchFocused(false), 180);
                  }}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setInlineSearchFocused(true);
                  }}
                  placeholder="Search food, treats..."
                  aria-label="Search PetDrop catalog"
                  className="w-full text-xs bg-transparent text-[#303A34] placeholder:text-[#8A928C] focus:outline-none"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    aria-label="Clear search query"
                    className="text-[#8A928C] hover:text-[#303A34]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </form>

              {inlineSearchFocused && searchTerm.trim().length > 0 && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-[#E5E9E3] rounded-xl shadow-xl p-3 z-50 space-y-3">
                  {searchResults.length > 0 ? (
                    <div className="space-y-1.5">
                      {searchResults.slice(0, 4).map((item) => (
                        <Link
                          key={item.id}
                          to={`/product/${item.slug}`}
                          onClick={() => {
                            recordSearch(searchTerm);
                            setInlineSearchFocused(false);
                          }}
                          className="flex items-center gap-2.5 p-1.5 rounded-lg hover:bg-[#EEF4ED] transition-colors"
                        >
                          <div className="w-10 h-10 rounded-md overflow-hidden bg-[#EEF4ED] shrink-0">
                            <SafeImage src={item.images[0]} alt={item.name} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-semibold text-[#303A34] truncate">
                              {item.name}
                            </p>
                            <p className="text-[11px] font-bold text-[#285943] tabular-nums">
                              {formatPrice(item.price)}
                            </p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#8A928C] py-2 text-center">
                      No matching products found.
                    </p>
                  )}

                  {matchingCategories.length > 0 && (
                    <div className="pt-2 border-t border-[#E5E9E3]">
                      <p className="text-[11px] font-bold text-[#303A34] mb-1">Categories</p>
                      <div className="space-y-1">
                        {matchingCategories.map((cat) => (
                          <Link
                            key={cat.id}
                            to={`/shop?category=${cat.id}`}
                            onClick={() => setInlineSearchFocused(false)}
                            className="flex items-center justify-between text-xs text-[#285943] hover:underline py-0.5"
                          >
                            <span>{cat.name}</span>
                            <ArrowRight className="w-3 h-3" />
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Mobile Search Modal Trigger */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search catalog"
              className="md:hidden p-2 rounded-lg text-[#303A34] hover:bg-[#EEF4ED] hover:text-[#285943] transition-colors"
            >
              <Search className="w-4 h-4" />
            </button>

            <Link
              to="/account/wishlist"
              aria-label={`Wishlist (${wishlist.length})`}
              className="hidden sm:inline-flex relative p-2 rounded-lg text-[#303A34] hover:bg-[#EEF4ED] hover:text-[#285943] transition-colors"
            >
              <Heart className="w-4 h-4" />
              {wishlist.length > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#E87A24]" />
              )}
            </Link>

            <div className="relative">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((v) => !v)}
                aria-label="Account menu"
                className="inline-flex items-center gap-1.5 px-2 py-2 rounded-lg text-sm font-medium text-[#303A34] hover:bg-[#EEF4ED] transition-colors whitespace-nowrap shrink-0"
              >
                <User className="w-4 h-4" />
                <span className="hidden xl:inline max-w-[90px] truncate text-xs font-semibold">
                  {user ? user.displayName?.split(' ')[0] || 'Account' : 'Account'}
                </span>
              </button>

              <AnimatePresence>
                {accountMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                    transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                    onMouseLeave={() => setAccountMenuOpen(false)}
                    className="absolute right-0 mt-2 w-56 bg-white border border-[#E5E9E3] rounded-xl shadow-lg py-2 z-50 origin-top-right"
                  >
                    {user ? (
                      <>
                        <div className="px-4 py-2 border-b border-[#E5E9E3]">
                          <p className="text-xs font-semibold text-[#303A34] truncate">
                            {user.displayName || 'PetDrop Member'}
                          </p>
                          <p className="text-[11px] text-[#8A928C] truncate">{user.email}</p>
                        </div>
                        <Link
                          to="/account"
                          onClick={() => setAccountMenuOpen(false)}
                          className="block px-4 py-2 text-sm hover:bg-[#EEF4ED] text-[#303A34]"
                        >
                          Customer Dashboard
                        </Link>
                        <Link
                          to="/account/orders"
                          onClick={() => setAccountMenuOpen(false)}
                          className="block px-4 py-2 text-sm hover:bg-[#EEF4ED] text-[#303A34]"
                        >
                          My Orders
                        </Link>
                        <Link
                          to="/account/prescriptions"
                          onClick={() => setAccountMenuOpen(false)}
                          className="block px-4 py-2 text-sm hover:bg-[#EEF4ED] text-[#303A34]"
                        >
                          Prescriptions
                        </Link>
                        {staffRole && (
                          <Link
                            to="/admin"
                            onClick={() => setAccountMenuOpen(false)}
                            className="flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#285943] hover:bg-[#EEF4ED] border-t border-[#E5E9E3]"
                          >
                            <ShieldCheck className="w-4 h-4" />
                            Admin Console
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            void logout();
                          }}
                          className="w-full text-left px-4 py-2 text-sm text-[#303A34]/80 hover:bg-[#EEF4ED] border-t border-[#E5E9E3]"
                        >
                          Sign Out
                        </button>
                      </>
                    ) : (
                      <div className="p-3 space-y-2">
                        <button
                          type="button"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            void signInWithGoogle();
                          }}
                          className="w-full px-3 py-2 rounded-lg bg-[#285943] text-white text-sm font-semibold hover:bg-[#1E4433] transition-colors"
                        >
                          Sign in with Google
                        </button>
                        <Link
                          to="/account"
                          onClick={() => setAccountMenuOpen(false)}
                          className="block text-center text-xs text-[#285943] hover:underline py-1"
                        >
                          Account & Order Tracking
                        </Link>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => setCartDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1F4A38] text-white text-xs sm:text-sm font-semibold hover:bg-[#163628] transition-colors whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-4 h-4" />
              <motion.span
                key={cartCount}
                initial={{ scale: 0.85, opacity: 0.7 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.16 }}
                className="tabular-nums"
              >
                Cart ({cartCount})
              </motion.span>
            </motion.button>
          </div>
        </div>

        {/* Desktop Mega Menu */}
        <AnimatePresence>
          {megaMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
              className="hidden lg:block absolute left-0 right-0 bg-white border-b border-[#E5E9E3] shadow-sm z-40"
            >
              <div className="max-w-7xl mx-auto px-8 py-6 grid grid-cols-4 gap-8">
                <div>
                  <p className="text-xs font-semibold text-[#8A928C] mb-3">Nutrition & Treats</p>
                  <ul className="space-y-2 text-sm">
                    <li><Link to="/shop?category=cat-dog-food" onClick={() => setMegaMenuOpen(false)} className="hover:text-[#285943]">Dog Food</Link></li>
                    <li><Link to="/shop?category=cat-cat-food" onClick={() => setMegaMenuOpen(false)} className="hover:text-[#285943]">Cat Food</Link></li>
                    <li><Link to="/shop?category=cat-treats" onClick={() => setMegaMenuOpen(false)} className="hover:text-[#285943]">Freeze-Dried Treats</Link></li>
                  </ul>
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#8A928C] mb-3">Health & Pharmacy</p>
                  <ul className="space-y-2 text-sm">
                    <li><Link to="/shop?category=cat-vitamins" onClick={() => setMegaMenuOpen(false)} className="hover:text-[#285943]">Daily Vitamins</Link></li>
                    <li><Link to="/shop?category=cat-supplements" onClick={() => setMegaMenuOpen(false)} className="hover:text-[#285943]">Joint & Gut Supplements</Link></li>
                    <li><Link to="/shop?category=cat-medicines" onClick={() => setMegaMenuOpen(false)} className="hover:text-[#285943]">Veterinary Medicines (Rx)</Link></li>
                  </ul>
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#8A928C] mb-3">Care & Everyday</p>
                  <ul className="space-y-2 text-sm">
                    <li><Link to="/shop?category=cat-grooming" onClick={() => setMegaMenuOpen(false)} className="hover:text-[#285943]">Grooming & Coat</Link></li>
                    <li><Link to="/shop?category=cat-hygiene" onClick={() => setMegaMenuOpen(false)} className="hover:text-[#285943]">Hygiene & Paw Care</Link></li>
                    <li><Link to="/shop?category=cat-accessories" onClick={() => setMegaMenuOpen(false)} className="hover:text-[#285943]">Leashes, Bowls & Toys</Link></li>
                  </ul>
                </div>
                <div className="bg-[#EEF4ED] rounded-xl p-4 flex flex-col justify-between">
                  <div>
                    <p className="text-xs font-semibold text-[#285943]">PetDrop Care Standard</p>
                    <p className="text-sm font-bold mt-1 text-[#303A34]">
                      Climate-controlled delivery across all 7 Emirates.
                    </p>
                  </div>
                  <Link
                    to="/care"
                    onClick={() => setMegaMenuOpen(false)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#285943] mt-3 hover:underline"
                  >
                    Explore Pet Care <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Mobile Drawer Menu */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="lg:hidden bg-white border-t border-[#E5E9E3] px-4 py-4 space-y-2"
            >
              <Link to="/shop" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-medium hover:text-[#285943]">Shop All</Link>
              <Link to="/shop?pet=dog" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-medium hover:text-[#285943]">Dogs</Link>
              <Link to="/shop?pet=cat" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-medium hover:text-[#285943]">Cats</Link>
              <Link to="/shop?q=bird" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-medium hover:text-[#285943]">Birds</Link>
              <Link to="/shop?q=fish" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-medium hover:text-[#285943]">Fish</Link>
              <Link to="/shop?pet=small_pet" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-medium hover:text-[#285943]">Small Pets</Link>
              <Link to="/care" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-medium hover:text-[#285943]">Pet Care</Link>
              <Link to="/shop?offers=true" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-semibold text-[#E87A24]">Deals</Link>
              <Link to="/account" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-medium hover:text-[#285943]">Customer Account</Link>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0.01, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
        >
          <Outlet />
        </motion.div>
      </main>

      {/* Footer */}
      <footer className="bg-[#1B4332] text-[#F6F3E9] mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-3 space-y-3">
            <PetDropLogo inverted />
            <p className="text-sm font-medium text-[#A8C99A]">Healthy Pets. Happy Lives.</p>
            <p className="text-xs text-[#F6F3E9]/75 leading-relaxed">
              Authentic UAE pet nutrition, clinical wellness, and everyday essentials across all seven Emirates.
            </p>
            <div className="pt-1 flex items-center gap-2 text-xs text-[#F6F3E9]/80">
              <a
                href={`mailto:${settings.support_email}`}
                className="hover:text-white underline underline-offset-2"
              >
                {settings.support_email}
              </a>
            </div>
          </div>

          <div className="lg:col-span-2 space-y-2.5">
            <h3 className="text-sm font-bold text-white">Quick Links</h3>
            <ul className="space-y-2 text-xs text-[#F6F3E9]/80">
              <li><Link to="/" className="hover:text-white">Home</Link></li>
              <li><Link to="/shop" className="hover:text-white">Shop</Link></li>
              <li><Link to="/shop?offers=true" className="hover:text-white">Deals</Link></li>
              <li><Link to="/care" className="hover:text-white">Pet Care</Link></li>
              <li><Link to="/shop?category=cat-medicines" className="hover:text-white">Pet Medicines (Rx)</Link></li>
            </ul>
          </div>

          <div className="lg:col-span-2 space-y-2.5">
            <h3 className="text-sm font-bold text-white">Customer Care</h3>
            <ul className="space-y-2 text-xs text-[#F6F3E9]/80">
              <li><Link to="/account" className="hover:text-white">Contact Us</Link></li>
              <li><Link to="/account/orders" className="hover:text-white">Track Order</Link></li>
              <li><Link to="/account/prescriptions" className="hover:text-white">Prescription Upload</Link></li>
              <li><Link to="/care" className="hover:text-white">Shipping Policy</Link></li>
              <li><Link to="/privacy" className="hover:text-white">Privacy &amp; Returns</Link></li>
            </ul>
          </div>

          <div className="lg:col-span-2 space-y-2.5">
            <h3 className="text-sm font-bold text-white">Follow Us</h3>
            <div className="flex items-center gap-2.5 pt-1">
              {[
                { label: 'WhatsApp', href: whatsappHref, short: 'WA' },
                { label: 'Instagram', href: `https://${settings.domain}`, short: 'IG' },
                { label: 'Facebook', href: `https://${settings.domain}`, short: 'FB' },
                { label: 'YouTube', href: `https://${settings.domain}`, short: 'YT' },
              ].map((social) => (
                <a
                  key={social.label}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={social.label}
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-[#E87A24] text-white text-[11px] font-bold flex items-center justify-center transition-colors"
                >
                  {social.short}
                </a>
              ))}
            </div>
            <p className="text-xs text-[#F6F3E9]/70 pt-1 tabular-nums">{whatsappNumber}</p>
          </div>

          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-sm font-bold text-white">Join Our Newsletter</h3>
            <form onSubmit={handleNewsletter} className="flex gap-2">
              <input
                type="email"
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="Your email address"
                aria-label="Email address for newsletter"
                className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-white text-xs text-[#303A34] placeholder:text-[#8A928C] focus:outline-none"
              />
              <button
                type="submit"
                disabled={newsletterBusy}
                className="px-4 py-2 rounded-lg bg-[#E87A24] text-white text-xs font-bold hover:bg-[#d56c1b] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {newsletterBusy ? 'Joining...' : 'Subscribe'}
              </button>
            </form>
            <div className="flex items-center gap-2 text-xs text-[#F6F3E9]/85 pt-1">
              <span
                className="inline-flex items-center px-1.5 py-0.5 rounded bg-white/15 text-[10px] font-bold tracking-wider"
                aria-hidden="true"
              >
                UAE
              </span>
              <span>Delivering across the UAE</span>
            </div>
          </div>
        </div>

        <div className="border-t border-white/10 py-3.5 px-4 sm:px-6 lg:px-8">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#F6F3E9]/65">
            <p>© {new Date().getFullYear()} {settings.brand_name} ({settings.domain}). All rights reserved.</p>
            <p>PetDrop supplies retail pet essentials and does not replace licensed veterinary advice.</p>
          </div>
        </div>
      </footer>

      {/* Compact Floating Free-Delivery & WhatsApp Helper */}
      {!deliveryBarDismissed && (
        <div className="fixed bottom-4 left-4 z-40 hidden sm:flex items-center gap-2.5 bg-white border border-[#E5E9E3] rounded-xl px-3 py-2 shadow-lg max-w-xs">
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Chat with PetDrop on WhatsApp (${whatsappNumber})`}
            className="w-8 h-8 rounded-full bg-[#25D366] text-white flex items-center justify-center shrink-0 hover:scale-105 transition-transform"
          >
            <WhatsAppIcon className="w-4 h-4" />
          </a>
          <div className="min-w-0 text-[11px] leading-snug text-[#303A34]">
            <p className="font-semibold">
              {remainingForFreeShipping === 0
                ? 'Unlocked free UAE delivery!'
                : `You're ${formatPrice(remainingForFreeShipping)} away from free delivery`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDeliveryBarDismissed(true)}
            aria-label="Dismiss delivery helper"
            className="p-0.5 text-[#8A928C] hover:text-[#303A34]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Search Overlay */}
      <AnimatePresence>
        {searchOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-[#303A34]/45 backdrop-blur-sm flex items-start justify-center p-4 pt-20"
            onClick={() => setSearchOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl bg-white border border-[#E5E9E3] rounded-2xl shadow-xl overflow-hidden"
            >
              <form onSubmit={handleSearchSubmit} className="flex items-center gap-3 px-4 py-3.5 border-b border-[#E5E9E3]">
                <Search className="w-5 h-5 text-[#8A928C]" />
                <input
                  type="text"
                  autoFocus
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search dog food, salmon, omega-3, SKU, or brand..."
                  className="flex-1 text-sm bg-transparent focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  aria-label="Close search"
                  className="p-1.5 rounded-lg hover:bg-[#EEF4ED]"
                >
                  <X className="w-4 h-4" />
                </button>
              </form>

              <div className="p-4 max-h-[65vh] overflow-y-auto space-y-4">
                {!searchTerm.trim() ? (
                  <div className="space-y-4">
                    <div>
                      <p className="text-xs font-semibold text-[#8A928C] mb-2">Popular & Recent Searches</p>
                      <div className="flex flex-wrap gap-2">
                        {recentSearches.map((term) => (
                          <button
                            key={term}
                            type="button"
                            onClick={() => setSearchTerm(term)}
                            className="px-3 py-1.5 rounded-lg bg-[#EEF4ED] text-xs font-medium text-[#285943] hover:bg-[#A8C99A]/40 transition-colors"
                          >
                            {term}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#8A928C] mb-2">Quick Categories</p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {categories.slice(0, 6).map((cat) => (
                          <Link
                            key={cat.id}
                            to={`/shop?category=${cat.id}`}
                            onClick={() => setSearchOpen(false)}
                            className="px-3 py-2 rounded-lg border border-[#E5E9E3] text-xs font-medium hover:border-[#285943]"
                          >
                            {cat.name}
                          </Link>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : searchResults.length > 0 ? (
                  <div className="space-y-2">
                    {searchResults.map((item) => (
                      <Link
                        key={item.id}
                        to={`/product/${item.slug}`}
                        onClick={() => {
                          recordSearch(searchTerm);
                          setSearchOpen(false);
                        }}
                        className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-[#EEF4ED] transition-colors"
                      >
                        <div className="w-14 h-12 rounded-lg overflow-hidden bg-[#EEF4ED] shrink-0">
                          <SafeImage src={item.images[0]} alt={item.name} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-[#303A34] truncate">{item.name}</p>
                          <p className="text-xs text-[#8A928C]">SKU: {item.sku}</p>
                        </div>
                        <span className="text-sm font-bold text-[#285943] tabular-nums whitespace-nowrap">
                          {formatPrice(item.price)}
                        </span>
                      </Link>
                    ))}
                    <button
                      type="button"
                      onClick={handleSearchSubmit}
                      className="w-full py-2 text-xs font-semibold text-[#285943] hover:underline"
                    >
                      View all results for "{searchTerm}"
                    </button>
                  </div>
                ) : (
                  <div className="py-8 text-center space-y-2">
                    <p className="text-sm font-semibold">No products found for "{searchTerm}"</p>
                    <p className="text-xs text-[#8A928C]">
                      Try searching by pet type (dog, cat), ingredient (salmon, oat), or browse our full catalog.
                    </p>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Slide-Over Cart Drawer */}
      <AnimatePresence>
        {cartDrawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-[#303A34]/40 backdrop-blur-xs flex justify-end"
            onClick={() => setCartDrawerOpen(false)}
          >
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              aria-label="Shopping cart"
              className="w-full max-w-md bg-white h-full flex flex-col border-l border-[#E5E9E3] shadow-2xl"
            >
              <div className="px-6 py-4 border-b border-[#E5E9E3] flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-[#303A34]">Your Cart ({cartCount})</h2>
                  <p className="text-xs text-[#8A928C]">UAE VAT (5%) calculated at checkout</p>
                </div>
                <button
                  type="button"
                  onClick={() => setCartDrawerOpen(false)}
                  aria-label="Close cart"
                  className="p-2 rounded-lg hover:bg-[#EEF4ED]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Free Shipping Threshold Progress */}
              <div className="px-6 py-3 bg-[#EEF4ED] border-b border-[#E5E9E3]">
                <p className="text-xs font-medium text-[#285943] mb-1.5">
                  {remainingForFreeShipping === 0
                    ? 'You unlocked complimentary UAE standard shipping.'
                    : `Add ${formatPrice(remainingForFreeShipping)} more for complimentary UAE shipping.`}
                </p>
                <div className="h-1.5 rounded-full bg-white overflow-hidden">
                  <motion.div
                    initial={false}
                    animate={{ scaleX: freeShippingProgress / 100 }}
                    transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                    className="h-full w-full bg-[#285943] origin-left"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
                {cart.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-3">
                    <ShoppingBag className="w-10 h-10 text-[#8A928C]" />
                    <p className="text-base font-semibold">Your PetDrop cart is empty</p>
                    <p className="text-xs text-[#8A928C] max-w-xs">
                      Explore vet-approved dog & cat nutrition, supplements, and everyday accessories.
                    </p>
                    <Link
                      to="/shop"
                      onClick={() => setCartDrawerOpen(false)}
                      className="px-4 py-2 rounded-lg bg-[#285943] text-white text-sm font-semibold hover:bg-[#1E4433]"
                    >
                      Browse Catalog
                    </Link>
                  </div>
                ) : (
                  cart.map((item) => (
                    <div
                      key={`${item.product_id}:${item.variant_id || ''}`}
                      className="flex gap-3.5 pb-4 border-b border-[#E5E9E3]"
                    >
                      <div className="w-20 h-16 rounded-lg overflow-hidden bg-[#EEF4ED] shrink-0">
                        <SafeImage src={item.image} alt={item.name} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-[#303A34] line-clamp-1">
                          {item.name}
                        </p>
                        <p className="text-xs text-[#8A928C]">
                          {item.variant_label || item.sku}
                          {item.prescription_required ? ' · Prescription Required' : ''}
                        </p>
                        <div className="mt-2 flex items-center justify-between">
                          <div className="inline-flex items-center border border-[#E5E9E3] rounded-lg">
                            <button
                              type="button"
                              aria-label="Decrease quantity"
                              onClick={() =>
                                updateCartQty(item.product_id, item.variant_id, item.quantity - 1)
                              }
                              className="p-1.5 hover:bg-[#EEF4ED]"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="px-2.5 text-xs font-semibold tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label="Increase quantity"
                              onClick={() =>
                                updateCartQty(item.product_id, item.variant_id, item.quantity + 1)
                              }
                              className="p-1.5 hover:bg-[#EEF4ED]"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold tabular-nums">
                              {formatPrice(item.unit_price * item.quantity)}
                            </span>
                            <button
                              type="button"
                              aria-label="Remove item"
                              onClick={() => removeFromCart(item.product_id, item.variant_id)}
                              className="p-1 text-[#8A928C] hover:text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {cart.length > 0 && (
                <div className="p-6 border-t border-[#E5E9E3] bg-[#F6F3E9]/60 space-y-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-[#303A34]/80">Subtotal</span>
                    <span className="font-bold text-base tabular-nums">
                      {formatPrice(cartSubtotal)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <Link
                      to="/cart"
                      onClick={() => setCartDrawerOpen(false)}
                      className="py-2.5 px-4 rounded-lg border border-[#285943] text-[#285943] text-sm font-semibold text-center hover:bg-[#EEF4ED] transition-colors"
                    >
                      View Cart
                    </Link>
                    <Link
                      to="/checkout"
                      onClick={() => setCartDrawerOpen(false)}
                      className="py-2.5 px-4 rounded-lg bg-[#285943] text-white text-sm font-semibold text-center hover:bg-[#1E4433] transition-colors"
                    >
                      Checkout
                    </Link>
                  </div>
                </div>
              )}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Compact Floating WhatsApp fallback on mobile or when delivery helper is dismissed */}
      <motion.a
        href={whatsappHref}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Chat with PetDrop on WhatsApp (${whatsappNumber})`}
        whileHover={{ y: -2 }}
        whileTap={{ scale: 0.96 }}
        className={`fixed bottom-4 left-4 z-40 inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#25D366] text-white shadow-[0_12px_28px_-10px_rgba(30,68,51,0.55)] hover:bg-[#1fb857] transition-colors ${
          deliveryBarDismissed ? 'flex' : 'sm:hidden'
        }`}
      >
        <WhatsAppIcon className="w-5 h-5" />
      </motion.a>
    </div>
  );
}
