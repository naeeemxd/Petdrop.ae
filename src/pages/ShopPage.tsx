import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Filter, SlidersHorizontal, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { ProductCard } from '../components/products/ProductCard';
import { useStore } from '../context/StoreContext';
import { getProductCategoryIds } from '../utils/catalogHelpers';

const PAGE_SIZE = 9;

const PET_FILTER_OPTIONS = [
  { id: 'all', label: 'All Pets' },
  { id: 'dog', label: 'Dogs' },
  { id: 'cat', label: 'Cats' },
  { id: 'small_pet', label: 'Small Pets' },
];

const PRODUCT_TYPE_OPTIONS = [
  { id: 'all', label: 'All Types' },
  { id: 'food', label: 'Food' },
  { id: 'medicine', label: 'Medicines' },
  { id: 'supplement', label: 'Supplements' },
  { id: 'grooming', label: 'Grooming' },
  { id: 'toy', label: 'Toys' },
  { id: 'accessory', label: 'Accessories' },
  { id: 'hygiene', label: 'Hygiene' },
] as const;

const GROUPED_SECTION_ORDER: Array<{
  type: Exclude<(typeof PRODUCT_TYPE_OPTIONS)[number]['id'], 'all'>;
  label: string;
}> = [
  { type: 'food', label: 'Food' },
  { type: 'medicine', label: 'Medicines' },
  { type: 'supplement', label: 'Supplements' },
  { type: 'grooming', label: 'Grooming' },
  { type: 'toy', label: 'Toys' },
  { type: 'accessory', label: 'Accessories' },
  { type: 'hygiene', label: 'Hygiene' },
];

const PET_SINGULAR_LABELS: Record<string, string> = {
  dog: 'Dog',
  cat: 'Cat',
  small_pet: 'Small Pet',
};

const STANDARD_CATEGORY_TO_GROUP: Record<string, (typeof GROUPED_SECTION_ORDER)[number]['type']> = {
  'cat-dog-food': 'food',
  'cat-cat-food': 'food',
  'cat-treats': 'food',
  'cat-medicines': 'medicine',
  'cat-vitamins': 'supplement',
  'cat-supplements': 'supplement',
  'cat-grooming': 'grooming',
  'cat-toys': 'toy',
  'cat-accessories': 'accessory',
  'cat-hygiene': 'hygiene',
};

function resolveSectionGroupsForProduct(product: {
  product_type: string;
  prescription_required: boolean;
  category_id: string;
  category_ids?: string[];
}): string[] {
  const catIds = getProductCategoryIds(product);
  const groups = new Set<string>();

  if (product.prescription_required || product.product_type === 'medicine') {
    groups.add('medicine');
  }

  for (const cid of catIds) {
    const mapped = STANDARD_CATEGORY_TO_GROUP[cid];
    if (mapped) {
      groups.add(mapped);
    } else if (cid) {
      groups.add(`custom:${cid}`);
    }
  }

  const hasStandardCategory = catIds.some((cid) => Boolean(STANDARD_CATEGORY_TO_GROUP[cid]));

  if (groups.size === 0 && product.product_type) {
    groups.add(product.product_type);
  } else if (product.product_type && (product.product_type !== 'food' || !hasStandardCategory)) {
    groups.add(product.product_type);
  }

  return Array.from(groups);
}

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

  const resetPetSubfilters = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('type');
    next.delete('category');
    next.delete('page');
    setSearchParams(next);
  };

  const categoryNameMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name.toLowerCase()])),
    [categories],
  );

  const filtered = useMemo(() => {
    let list = products.filter((p) => p.published);

    if (selectedPet !== 'all') {
      list = list.filter((p) => p.pet_type === selectedPet || p.pet_type === 'both');
    }
    if (selectedCategory !== 'all') {
      list = list.filter((p) => getProductCategoryIds(p).includes(selectedCategory));
    }
    if (selectedBrand !== 'all') {
      list = list.filter((p) => p.brand_id === selectedBrand);
    }
    if (selectedType !== 'all') {
      list = list.filter((p) => resolveSectionGroupsForProduct(p).includes(selectedType));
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
          p.description.toLowerCase().includes(q) ||
          getProductCategoryIds(p).some((cid) => categoryNameMap.get(cid)?.includes(q)),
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
    categoryNameMap,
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

  const shouldGroupByCategory =
    selectedPet !== 'all' &&
    selectedType === 'all' &&
    selectedCategory === 'all' &&
    !searchQuery.trim();

  const groupedSections = useMemo(() => {
    if (!shouldGroupByCategory) return [];
    const petPrefix = PET_SINGULAR_LABELS[selectedPet] || '';
    const buckets = new Map<string, typeof filtered>();
    for (const item of filtered) {
      const groupKeys = resolveSectionGroupsForProduct(item);
      for (const key of groupKeys) {
        const existing = buckets.get(key);
        if (existing) {
          if (!existing.some((p) => p.id === item.id)) existing.push(item);
        } else {
          buckets.set(key, [item]);
        }
      }
    }

    const ordered = GROUPED_SECTION_ORDER.map((group) => ({
      type: group.type as string,
      filterParamType: group.type as string | null,
      filterParamCategory: null as string | null,
      heading: petPrefix ? `${petPrefix} ${group.label}` : group.label,
      shortLabel: group.label,
      items: buckets.get(group.type) || [],
    })).filter((section) => section.items.length > 0);

    for (const cat of categories) {
      if (cat.active === false || STANDARD_CATEGORY_TO_GROUP[cat.id]) continue;
      const customItems = buckets.get(`custom:${cat.id}`) || [];
      if (customItems.length > 0) {
        ordered.push({
          type: `custom:${cat.id}`,
          filterParamType: null,
          filterParamCategory: cat.id,
          heading: petPrefix ? `${petPrefix} ${cat.name}` : cat.name,
          shortLabel: cat.name,
          items: customItems,
        });
      }
    }

    return ordered;
  }, [shouldGroupByCategory, selectedPet, filtered, categories]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const activeCategoryObj = categories.find((c) => c.id === selectedCategory);
  const activePetLabel = PET_FILTER_OPTIONS.find((opt) => opt.id === selectedPet && opt.id !== 'all')?.label;
  const activeTypeLabel = PRODUCT_TYPE_OPTIONS.find((opt) => opt.id === selectedType && opt.id !== 'all')?.label;

  const pageTitle = activeCategoryObj
    ? activeTypeLabel
      ? `${activeCategoryObj.name} · ${activeTypeLabel}`
      : activeCategoryObj.name
    : searchQuery
      ? activeTypeLabel
        ? `Search: "${searchQuery}" · ${activeTypeLabel}`
        : `Search: "${searchQuery}"`
      : activePetLabel && activeTypeLabel
        ? `${activePetLabel} · ${activeTypeLabel}`
        : activeTypeLabel
          ? `Pet ${activeTypeLabel}`
          : activePetLabel
            ? `${activePetLabel} Essentials`
            : 'All Pet Essentials';

  const FilterSidebar = () => (
    <div className="space-y-6">
      <div>
        <h3 className="text-xs font-semibold text-[#8A928C] mb-2.5">Pet Type</h3>
        <div className="space-y-1.5">
          {PET_FILTER_OPTIONS.map((opt) => (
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
        <h3 className="text-xs font-semibold text-[#8A928C] mb-2.5">Product Type</h3>
        <div className="flex flex-wrap gap-1.5">
          {PRODUCT_TYPE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => updateParam('type', opt.id)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                selectedType === opt.id
                  ? 'bg-[#285943] text-white font-semibold'
                  : 'bg-[#F6F3E9] text-[#303A34] hover:bg-[#EEF4ED]'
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
            {pageTitle}
          </h1>
          <p className="text-sm text-[#8A928C] mt-1">
            {activeCategoryObj?.description ||
              (selectedType === 'food'
                ? 'Showing nutritious pet food items matching your selection.'
                : 'Filter by pet, type, category, brand, availability, and price.')}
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
            <div className="flex sm:grid overflow-x-auto sm:overflow-visible snap-x snap-mandatory sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6 pb-2 sm:pb-0 -mx-4 px-4 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="w-[calc((100%-12px)/2)] sm:w-auto shrink-0 snap-start bg-white border border-[#E5E9E3] rounded-xl h-64 sm:h-80 animate-pulse"
                />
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
          ) : shouldGroupByCategory ? (
            <div data-testid="shop-grouped-sections" className="space-y-8">
              {/* Quick Category Section Pills */}
              {groupedSections.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  <span className="px-3 py-1.5 rounded-lg bg-[#285943] text-white text-xs font-bold whitespace-nowrap shrink-0">
                    All Categories
                  </span>
                  {groupedSections.map((section) => (
                    <button
                      key={`pill-${section.type}`}
                      type="button"
                      onClick={() => {
                        if (section.filterParamCategory) {
                          updateParam('category', section.filterParamCategory);
                        } else if (section.filterParamType) {
                          updateParam('type', section.filterParamType);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white border border-[#E5E9E3] text-[#303A34] hover:border-[#285943] text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                    >
                      {section.shortLabel} ({section.items.length})
                    </button>
                  ))}
                </div>
              )}

              {groupedSections.map((section, idx) => (
                <section
                  key={section.type}
                  data-testid={`shop-group-${section.type}`}
                  aria-labelledby={`shop-group-heading-${section.type}`}
                  className="space-y-3"
                >
                  <div className="flex items-end justify-between gap-3 border-b border-[#E5E9E3] pb-2">
                    <div className="flex items-baseline gap-2">
                      <h2
                        id={`shop-group-heading-${section.type}`}
                        className="text-lg sm:text-xl font-extrabold text-[#1F4A38]"
                      >
                        {section.heading}
                      </h2>
                      <span className="text-xs font-semibold text-[#8A928C] tabular-nums">
                        ({section.items.length})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (section.filterParamCategory) {
                          updateParam('category', section.filterParamCategory);
                        } else if (section.filterParamType) {
                          updateParam('type', section.filterParamType);
                        }
                      }}
                      className="text-xs font-semibold text-[#285943] hover:underline whitespace-nowrap"
                    >
                      View only →
                    </button>
                  </div>

                  {section.items.length > 2 && (
                    <p className="sm:hidden text-[11px] font-medium text-[#8A928C]">
                      Swipe horizontally to browse more →
                    </p>
                  )}

                  <div
                    data-testid={idx === 0 ? 'shop-products-track' : undefined}
                    className="flex sm:grid overflow-x-auto sm:overflow-visible snap-x snap-mandatory sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6 pb-2 sm:pb-0 -mx-4 px-4 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  >
                    {section.items.map((p) => (
                      <div
                        key={p.id}
                        className="w-[calc((100%-12px)/2)] sm:w-auto shrink-0 snap-start flex"
                      >
                        <ProductCard product={p} />
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className="space-y-2">
              {selectedPet !== 'all' &&
                !searchQuery.trim() &&
                (selectedType !== 'all' || selectedCategory !== 'all') && (
                  <div className="flex items-center gap-2 pb-1">
                    <button
                      type="button"
                      onClick={resetPetSubfilters}
                      className="px-3 py-1.5 rounded-lg bg-[#EEF4ED] hover:bg-[#DDE9DA] text-[#1F4A38] text-xs font-semibold transition-colors"
                    >
                      ← All {PET_SINGULAR_LABELS[selectedPet] || 'Pet'} Categories
                    </button>
                  </div>
                )}
              {paged.length > 2 && (
                <p className="sm:hidden text-[11px] font-medium text-[#8A928C]">
                  Swipe horizontally to browse more items →
                </p>
              )}
              <motion.div
                key={`${selectedPet}:${selectedCategory}:${selectedBrand}:${selectedType}:${sort}:${page}:${searchQuery}`}
                data-testid="shop-products-track"
                initial={{ opacity: 0.92, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="flex sm:grid overflow-x-auto sm:overflow-visible snap-x snap-mandatory sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6 pb-2 sm:pb-0 -mx-4 px-4 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {paged.map((p) => (
                  <div
                    key={p.id}
                    className="w-[calc((100%-12px)/2)] sm:w-auto shrink-0 snap-start flex"
                  >
                    <ProductCard product={p} />
                  </div>
                ))}
              </motion.div>
            </div>
          )}

          {!shouldGroupByCategory && totalPages > 1 && (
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
