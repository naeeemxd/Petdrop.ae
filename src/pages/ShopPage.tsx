import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Filter, SlidersHorizontal, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { ProductCard } from '../components/products/ProductCard';
import { useStore } from '../context/StoreContext';

const PAGE_SIZE = 9;

export function ShopPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { products, categories, brands, catalogLoading } = useStore();
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const selectedPet = searchParams.get('pet') || 'all';
  const selectedCategory = searchParams.get('category') || 'all';
  const selectedBrand = searchParams.get('brand') || 'all';
  const selectedType = searchParams.get('type') || 'all';
  const offersOnly = searchParams.get('offers') === 'true';
  const inStockOnly = searchParams.get('stock') === 'true';
  const minRating = Number(searchParams.get('rating') || 0);
  const maxPrice = Number(searchParams.get('maxPrice') || 500);
  const searchQuery = searchParams.get('q') || '';
  const sort = searchParams.get('sort') || 'featured';
  const page = Math.max(1, Number(searchParams.get('page') || 1));

  const updateParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === 'all' || value === 'false') {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  };

  const filtered = useMemo(() => {
    let list = products.filter((p) => p.published);

    if (selectedPet !== 'all') {
      list = list.filter((p) => p.pet_type === selectedPet || p.pet_type === 'both');
    }
    if (selectedCategory !== 'all') {
      list = list.filter((p) => p.category_id === selectedCategory);
    }
    if (selectedBrand !== 'all') {
      list = list.filter((p) => p.brand_id === selectedBrand);
    }
    if (selectedType !== 'all') {
      list = list.filter((p) => p.product_type === selectedType);
    }
    if (offersOnly) {
      list = list.filter((p) => typeof p.compare_at_price === 'number' && p.compare_at_price > p.price);
    }
    if (inStockOnly) {
      list = list.filter((p) => p.stock > 0);
    }
    if (minRating > 0) {
      list = list.filter((p) => p.rating >= minRating);
    }
    if (maxPrice < 500) {
      list = list.filter((p) => p.price <= maxPrice);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q),
      );
    }

    if (sort === 'price_asc') list = [...list].sort((a, b) => a.price - b.price);
    else if (sort === 'price_desc') list = [...list].sort((a, b) => b.price - a.price);
    else if (sort === 'rating') list = [...list].sort((a, b) => b.rating - a.rating);
    else if (sort === 'newest') list = [...list].reverse();
    else if (sort === 'best_selling') {
      list = [...list].sort((a, b) => Number(b.best_seller) - Number(a.best_seller));
    } else {
      list = [...list].sort((a, b) => Number(b.featured) - Number(a.featured));
    }

    return list;
  }, [
    products,
    selectedPet,
    selectedCategory,
    selectedBrand,
    selectedType,
    offersOnly,
    inStockOnly,
    minRating,
    maxPrice,
    searchQuery,
    sort,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const activeCategoryObj = categories.find((c) => c.id === selectedCategory);

  const FilterSidebar = () => (
    <div className="space-y-6">
      <div>
        <h3 className="text-xs font-semibold text-[#8A928C] mb-2.5">Pet Type</h3>
        <div className="space-y-1.5">
          {[
            { id: 'all', label: 'All Pets' },
            { id: 'dog', label: 'Dogs' },
            { id: 'cat', label: 'Cats' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => updateParam('pet', opt.id)}
              className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${
                selectedPet === opt.id
                  ? 'bg-[#285943] text-white font-semibold'
                  : 'hover:bg-[#EEF4ED] text-[#303A34]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <h3 className="text-xs font-semibold text-[#8A928C] mb-2.5">Category</h3>
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => updateParam('category', 'all')}
            className={`w-full text-left px-3 py-1.5 rounded-lg text-sm ${
              selectedCategory === 'all' ? 'bg-[#EEF4ED] text-[#285943] font-semibold' : 'hover:bg-[#EEF4ED]'
            }`}
          >
            All Categories
          </button>
          {categories
            .filter((cat) => cat.active !== false)
            .map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => updateParam('category', cat.id)}
                className={`w-full text-left px-3 py-1.5 rounded-lg text-sm ${
                  selectedCategory === cat.id ? 'bg-[#EEF4ED] text-[#285943] font-semibold' : 'hover:bg-[#EEF4ED]'
                }`}
              >
                {cat.name}
              </button>
            ))}
        </div>
      </div>

      <div>
        <h3 className="text-xs font-semibold text-[#8A928C] mb-2.5">Brand</h3>
        <select
          value={selectedBrand}
          onChange={(e) => updateParam('brand', e.target.value)}
          aria-label="Filter by brand"
          className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] bg-white text-sm"
        >
          <option value="all">All Brands</option>
          {brands
            .filter((b) => b.active !== false)
            .map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
        </select>
      </div>

      <div>
        <h3 className="text-xs font-semibold text-[#8A928C] mb-2.5">
          Max Price (AED {maxPrice})
        </h3>
        <input
          type="range"
          min={50}
          max={500}
          step={25}
          value={maxPrice}
          onChange={(e) => updateParam('maxPrice', e.target.value)}
          aria-label="Maximum price filter"
          className="w-full accent-[#285943]"
        />
      </div>

      <div className="space-y-2 pt-2 border-t border-[#E5E9E3]">
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(e) => updateParam('stock', e.target.checked ? 'true' : null)}
            className="accent-[#285943]"
          />
          In stock only
        </label>
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={offersOnly}
            onChange={(e) => updateParam('offers', e.target.checked ? 'true' : null)}
            className="accent-[#285943]"
          />
          Special offers only
        </label>
      </div>

      <button
        type="button"
        onClick={() => setSearchParams({})}
        className="w-full py-2 rounded-lg border border-[#E5E9E3] text-xs font-semibold text-[#303A34] hover:bg-[#EEF4ED]"
      >
        Reset All Filters
      </button>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="text-xs text-[#8A928C] flex items-center gap-2">
        <Link to="/" className="hover:text-[#285943]">Home</Link>
        <span>/</span>
        <span className="text-[#303A34] font-medium">
          {activeCategoryObj ? activeCategoryObj.name : 'Shop Catalog'}
        </span>
      </nav>

      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[#E5E9E3]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#303A34]">
            {activeCategoryObj ? activeCategoryObj.name : searchQuery ? `Search: "${searchQuery}"` : 'All Pet Essentials'}
          </h1>
          <p className="text-sm text-[#8A928C] mt-1">
            {activeCategoryObj?.description ||
              'Filter by pet, category, brand, availability, and price.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileFiltersOpen(true)}
            className="lg:hidden inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#E5E9E3] bg-white text-sm font-medium"
          >
            <Filter className="w-4 h-4" />
            Filters
          </button>

          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#8A928C]" />
            <select
              value={sort}
              onChange={(e) => updateParam('sort', e.target.value)}
              aria-label="Sort products"
              className="px-3 py-2 rounded-lg border border-[#E5E9E3] bg-white text-sm font-medium"
            >
              <option value="featured">Featured</option>
              <option value="best_selling">Best Selling</option>
              <option value="newest">Newest</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="rating">Highest Rated</option>
            </select>
          </div>
          <span className="text-xs text-[#8A928C] tabular-nums whitespace-nowrap">
            {filtered.length} items
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <aside className="hidden lg:block lg:col-span-3 bg-white border border-[#E5E9E3] rounded-xl p-5 h-fit">
          <FilterSidebar />
        </aside>

        <div className="lg:col-span-9 space-y-8">
          {catalogLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="bg-white border border-[#E5E9E3] rounded-xl h-80 animate-pulse" />
              ))}
            </div>
          ) : paged.length === 0 ? (
            <div className="bg-white border border-[#E5E9E3] rounded-xl p-12 text-center space-y-3">
              <p className="text-lg font-bold text-[#303A34]">No products match these filters</p>
              <p className="text-sm text-[#8A928C]">
                Clear one or more active filters to explore our full UAE pet catalog.
              </p>
              <button
                type="button"
                onClick={() => setSearchParams({})}
                className="px-4 py-2 rounded-lg bg-[#285943] text-white text-sm font-semibold"
              >
                Clear Filters
              </button>
            </div>
          ) : (
            <motion.div
              key={`${selectedPet}:${selectedCategory}:${selectedBrand}:${sort}:${page}:${searchQuery}`}
              initial={{ opacity: 0.92, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
            >
              {paged.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </motion.div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2">
              {Array.from({ length: totalPages }).map((_, idx) => {
                const pageNum = idx + 1;
                return (
                  <button
                    key={pageNum}
                    type="button"
                    onClick={() => updateParam('page', String(pageNum))}
                    className={`w-9 h-9 rounded-lg text-sm font-semibold tabular-nums ${
                      page === pageNum
                        ? 'bg-[#285943] text-white'
                        : 'bg-white border border-[#E5E9E3] hover:bg-[#EEF4ED]'
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      <AnimatePresence>
        {mobileFiltersOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-[#303A34]/40 backdrop-blur-xs flex justify-start lg:hidden"
            onClick={() => setMobileFiltersOpen(false)}
          >
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-80 max-w-full bg-white h-full p-5 overflow-y-auto space-y-4 shadow-xl"
            >
              <div className="flex items-center justify-between border-b border-[#E5E9E3] pb-3">
                <h2 className="font-bold text-base">Filter Catalog</h2>
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(false)}
                  aria-label="Close filters"
                  className="p-1.5 rounded-lg hover:bg-[#EEF4ED]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <FilterSidebar />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
