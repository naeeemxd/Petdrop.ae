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

  const [announcementDismissed, setAnnouncementDismissed] = useState(false);
  const [megaMenuOpen, setMegaMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterBusy, setNewsletterBusy] = useState(false);

  const announcement = banners.find((b) => b.placement === 'announcement' && b.active);

  const searchResults = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter((p) => {
        const brandName = brands.find((b) => b.id === p.brand_id)?.name.toLowerCase() || '';
        const catName = categories.find((c) => c.id === p.category_id)?.name.toLowerCase() || '';
        return (
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          brandName.includes(q) ||
          catName.includes(q)
        );
      })
      .slice(0, 6);
  }, [searchTerm, products, brands, categories]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchTerm.trim()) return;
    recordSearch(searchTerm);
    setSearchOpen(false);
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
      {/* Slim Dismissible Announcement Bar */}
      <AnimatePresence initial={false}>
        {announcement && !announcementDismissed && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="bg-[#285943] text-[#F6F3E9] text-xs px-4 py-2"
          >
            <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
              <div className="w-4 hidden sm:block" />
              <p className="text-center truncate font-medium">
                {announcement.headline}{' '}
                {announcement.destination_url && (
                  <Link
                    to={announcement.destination_url}
                    className="underline underline-offset-4 text-[#F2B96F] hover:text-white ml-1.5 whitespace-nowrap"
                  >
                    {announcement.cta_label || 'Shop Now'}
                  </Link>
                )}
              </p>
              <button
                type="button"
                onClick={() => setAnnouncementDismissed(true)}
                aria-label="Dismiss announcement"
                className="p-0.5 text-[#F6F3E9]/80 hover:text-white shrink-0 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sticky 3-Zone Header */}
      <header
        className="sticky top-0 z-40 bg-[#F6F3E9]/95 backdrop-blur-md border-b border-[#E5E9E3]"
        onMouseLeave={() => setMegaMenuOpen(false)}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <div className="flex items-center gap-3 shrink-0">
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
            className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#303A34]"
          >
            <div
              className="relative"
              onMouseEnter={() => setMegaMenuOpen(true)}
            >
              <Link
                to="/shop"
                className="pd-nav-link inline-flex items-center gap-1 py-2 hover:text-[#285943] transition-colors whitespace-nowrap shrink-0"
              >
                Shop
                <ChevronDown
                  className={`w-3.5 h-3.5 opacity-70 transition-transform duration-200 ${
                    megaMenuOpen ? 'rotate-180 text-[#285943]' : ''
                  }`}
                />
              </Link>
            </div>
            <Link
              to="/shop?pet=dog"
              className="pd-nav-link py-2 hover:text-[#285943] transition-colors whitespace-nowrap shrink-0"
            >
              Dogs
            </Link>
            <Link
              to="/shop?pet=cat"
              className="pd-nav-link py-2 hover:text-[#285943] transition-colors whitespace-nowrap shrink-0"
            >
              Cats
            </Link>
            <Link
              to="/shop?type=supplement"
              className="pd-nav-link py-2 hover:text-[#285943] transition-colors whitespace-nowrap shrink-0"
            >
              Healthcare
            </Link>
            <Link
              to="/shop?offers=true"
              className="pd-nav-link py-2 hover:text-[#285943] transition-colors whitespace-nowrap shrink-0"
            >
              Offers
            </Link>
          </nav>

          {/* Zone 3: Search, Account/Wishlist & Primary Cart Action */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search catalog"
              className="p-2.5 rounded-lg text-[#303A34] hover:bg-[#EEF4ED] hover:text-[#285943] transition-colors"
            >
              <Search className="w-4 h-4" />
            </button>

            <Link
              to="/account/wishlist"
              aria-label={`Wishlist (${wishlist.length})`}
              className="hidden sm:inline-flex relative p-2.5 rounded-lg text-[#303A34] hover:bg-[#EEF4ED] hover:text-[#285943] transition-colors"
            >
              <Heart className="w-4 h-4" />
              {wishlist.length > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#F2B96F]" />
              )}
            </Link>

            <div className="relative">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((v) => !v)}
                aria-label="Account menu"
                className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-sm font-medium text-[#303A34] hover:bg-[#EEF4ED] transition-colors whitespace-nowrap shrink-0"
              >
                <User className="w-4 h-4" />
                <span className="hidden md:inline max-w-[110px] truncate">
                  {user ? user.displayName?.split(' ')[0] || 'Account' : 'Sign In'}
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
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#285943] text-white text-sm font-semibold hover:bg-[#1E4433] transition-colors whitespace-nowrap shrink-0"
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
              <Link to="/shop?type=supplement" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-medium hover:text-[#285943]">Healthcare & Supplements</Link>
              <Link to="/shop?category=cat-medicines" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-medium hover:text-[#285943]">Veterinary Medicines</Link>
              <Link to="/shop?offers=true" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-medium hover:text-[#285943]">Offers</Link>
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
      <footer className="bg-[#303A34] text-[#F6F3E9] mt-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-4 space-y-4">
            <PetDropLogo inverted />
            <p className="text-sm text-[#F6F3E9]/80 leading-relaxed max-w-sm">
              {settings.tagline} Authentic pet nutrition, clinical wellness, and everyday care delivered across the UAE.
            </p>
            <div className="space-y-3 pt-1">
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex items-center gap-3 px-4 py-2.5 rounded-xl bg-[#25D366]/15 border border-[#25D366]/35 hover:bg-[#25D366]/25 hover:border-[#25D366]/60 transition-all duration-200"
              >
                <span className="w-8 h-8 rounded-lg bg-[#25D366] text-white flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                  <WhatsAppIcon className="w-4 h-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[11px] font-semibold text-[#A8C99A]">
                    Chat on WhatsApp
                  </span>
                  <span className="block text-sm font-bold text-white tabular-nums">
                    {whatsappNumber}
                  </span>
                </span>
              </a>
              <div className="text-xs text-[#F6F3E9]/70 space-y-1">
                <p>
                  Email:{' '}
                  <a
                    href={`mailto:${settings.support_email}`}
                    className="hover:text-white underline underline-offset-2"
                  >
                    {settings.support_email}
                  </a>
                </p>
                <p>Domain: https://{settings.domain}</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-sm font-bold text-white">Shop</h3>
            <ul className="space-y-2 text-sm text-[#F6F3E9]/75">
              <li><Link to="/shop?pet=dog" className="hover:text-white">Dogs</Link></li>
              <li><Link to="/shop?pet=cat" className="hover:text-white">Cats</Link></li>
              <li><Link to="/shop?type=supplement" className="hover:text-white">Vitamins & Supplements</Link></li>
              <li><Link to="/shop?category=cat-medicines" className="hover:text-white">Pet Medicines (Rx)</Link></li>
              <li><Link to="/shop?category=cat-accessories" className="hover:text-white">Accessories</Link></li>
            </ul>
          </div>

          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-sm font-bold text-white">Customer Care</h3>
            <ul className="space-y-2 text-sm text-[#F6F3E9]/75">
              <li><Link to="/account" className="hover:text-white">My Account</Link></li>
              <li><Link to="/account/orders" className="hover:text-white">Track Order</Link></li>
              <li><Link to="/account/prescriptions" className="hover:text-white">Prescription Upload</Link></li>
              <li><Link to="/care" className="hover:text-white">Wellness Standards</Link></li>
              <li><Link to="/privacy" className="hover:text-white">Privacy & Terms</Link></li>
            </ul>
          </div>

          <div className="lg:col-span-4 space-y-3">
            <h3 className="text-sm font-bold text-white">Weekly Pet Care Dispatch</h3>
            <p className="text-sm text-[#F6F3E9]/75">
              Nutrition tips, seasonal UAE heat care guides, and subscriber offers.
            </p>
            <form onSubmit={handleNewsletter} className="flex gap-2">
              <input
                type="email"
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="you@example.com"
                aria-label="Email address for newsletter"
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg bg-[#3D4942] border border-[#4E5C54] text-sm text-white placeholder:text-[#F6F3E9]/50 focus:outline-none focus:border-[#A8C99A]"
              />
              <button
                type="submit"
                disabled={newsletterBusy}
                className="px-4 py-2.5 rounded-lg bg-[#F2B96F] text-[#303A34] text-sm font-bold hover:bg-[#ebb060] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {newsletterBusy ? 'Joining...' : 'Subscribe'}
              </button>
            </form>
            <div className="pt-2 flex flex-wrap items-center justify-between gap-3 text-xs text-[#F6F3E9]/65">
              <span>UAE Cash on Delivery · Visa · Mastercard · Apple Pay Ready</span>
              <button
                type="button"
                onClick={() => setRtlMode(!rtlMode)}
                className="underline hover:text-white"
              >
                {rtlMode ? 'Switch to LTR (EN)' : 'Preview RTL Layout'}
              </button>
            </div>
          </div>
        </div>

        <div className="border-t border-white/10 py-4 px-4 sm:px-6 lg:px-8">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#F6F3E9]/65">
            <p>© {new Date().getFullYear()} {settings.brand_name} ({settings.domain}). All rights reserved.</p>
            <p>PetDrop supplies retail pet essentials and does not replace licensed veterinary advice.</p>
          </div>
        </div>
      </footer>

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

      {/* Floating WhatsApp Chat Action */}
      <motion.a
        href={whatsappHref}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Chat with PetDrop on WhatsApp (${whatsappNumber})`}
        whileHover={{ y: -2 }}
        whileTap={{ scale: 0.96 }}
        className="fixed bottom-4 left-4 z-40 inline-flex items-center gap-2.5 pl-2.5 pr-3.5 py-2 rounded-full bg-[#285943] text-white border border-[#A8C99A]/40 shadow-[0_12px_28px_-10px_rgba(30,68,51,0.55)] hover:bg-[#1E4433] transition-colors"
      >
        <span className="w-8 h-8 rounded-full bg-[#25D366] text-white flex items-center justify-center shrink-0">
          <WhatsAppIcon className="w-4 h-4" />
        </span>
        <span className="hidden sm:block text-left leading-tight">
          <span className="block text-[11px] font-medium text-[#A8C99A]">WhatsApp Chat</span>
          <span className="block text-xs font-bold tabular-nums">{whatsappNumber}</span>
        </span>
      </motion.a>
    </div>
  );
}
