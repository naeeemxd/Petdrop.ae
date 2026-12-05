import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Gift,
  Layers,
  Pencil,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { HERO_MEDIA } from '../../data/seedCatalog';
import {
  adminDeleteStarterBundle,
  adminUpsertStarterBundle,
} from '../../services/firestoreService';
import type { PetType, Product, ProductType, StarterBundle } from '../../types/petdrop';
import { SafeImage } from '../common/SafeImage';
import { CategoryImageField } from './CategoryImageField';

interface AdminStarterBundlesPanelProps {
  products: Product[];
  starterBundles: StarterBundle[];
  formatPrice: (amount: number) => string;
  onRefreshCatalog: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  onSaveBundle?: (bundle: StarterBundle, isNew: boolean) => Promise<void>;
  onDeleteBundle?: (bundleId: string) => Promise<void>;
}

const ANIMAL_OPTIONS: { id: PetType; label: string; hint: string; portrait: string }[] = [
  { id: 'dog', label: 'Dog', hint: 'Dog food, toys, grooming & meds', portrait: HERO_MEDIA.portraitDog },
  { id: 'cat', label: 'Cat', hint: 'Cat food, scratchers, litter & meds', portrait: HERO_MEDIA.portraitCat },
  { id: 'small_pet', label: 'Small Pet', hint: 'Rabbits, hamsters & small mammals', portrait: HERO_MEDIA.portraitRabbit },
  { id: 'both', label: 'Dog & Cat', hint: 'Multi-pet households & shared care', portrait: HERO_MEDIA.heroMain },
];

const PRODUCT_TYPE_FILTERS: { id: 'all' | ProductType; label: string }[] = [
  { id: 'all', label: 'All Items' },
  { id: 'food', label: 'Food & Treats' },
  { id: 'toy', label: 'Toys' },
  { id: 'medicine', label: 'Medicines' },
  { id: 'supplement', label: 'Supplements' },
  { id: 'grooming', label: 'Grooming' },
  { id: 'accessory', label: 'Accessories' },
  { id: 'hygiene', label: 'Hygiene' },
];

function getDefaultBundlePortrait(petType: PetType): string {
  return ANIMAL_OPTIONS.find((opt) => opt.id === petType)?.portrait || HERO_MEDIA.portraitDog;
}

function getAnimalLabel(petType: PetType): string {
  return ANIMAL_OPTIONS.find((opt) => opt.id === petType)?.label || petType;
}

function slugifyBundleTitle(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

export function AdminStarterBundlesPanel({
  products,
  starterBundles,
  formatPrice,
  onRefreshCatalog,
  onNotify,
  onSaveBundle = adminUpsertStarterBundle,
  onDeleteBundle = adminDeleteStarterBundle,
}: AdminStarterBundlesPanelProps) {
  const formTopRef = useRef<HTMLFormElement | null>(null);

  const [editingBundleId, setEditingBundleId] = useState<string | null>(null);
  const [petType, setPetType] = useState<PetType>('dog');
  const [productTypeFilter, setProductTypeFilter] = useState<'all' | ProductType>('all');
  const [productSearch, setProductSearch] = useState('');
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [bundlePrice, setBundlePrice] = useState('');
  const [compareAtPrice, setCompareAtPrice] = useState('');
  const [pricesEditedManually, setPricesEditedManually] = useState(false);
  const [image, setImage] = useState('');
  const [displayOrder, setDisplayOrder] = useState(String(starterBundles.length + 1));
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const [deletingBundle, setDeletingBundle] = useState<StarterBundle | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const productsById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products],
  );

  const animalCompatibleProducts = useMemo(() => {
    return products.filter((p) => {
      if (petType === 'both') return true;
      return p.pet_type === petType || p.pet_type === 'both';
    });
  }, [products, petType]);

  const typeCounts = useMemo(() => {
    const counts = new Map<'all' | ProductType, number>();
    counts.set('all', animalCompatibleProducts.length);
    for (const p of animalCompatibleProducts) {
      counts.set(p.product_type, (counts.get(p.product_type) || 0) + 1);
    }
    return counts;
  }, [animalCompatibleProducts]);

  const filteredPickerProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return animalCompatibleProducts.filter((p) => {
      if (productTypeFilter !== 'all' && p.product_type !== productTypeFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.product_type.toLowerCase().includes(q)
      );
    });
  }, [animalCompatibleProducts, productTypeFilter, productSearch]);

  const selectedProducts = useMemo(
    () =>
      selectedProductIds
        .map((id) => productsById.get(id))
        .filter((p): p is Product => Boolean(p)),
    [selectedProductIds, productsById],
  );

  const combinedRegularTotal = useMemo(
    () => selectedProducts.reduce((sum, p) => sum + Number(p.price || 0), 0),
    [selectedProducts],
  );

  const syncAutoPricing = (nextIds: string[]) => {
    const total = nextIds.reduce((sum, id) => {
      const prod = productsById.get(id);
      return sum + Number(prod?.price || 0);
    }, 0);
    if (total <= 0) {
      setCompareAtPrice('');
      setBundlePrice('');
      return;
    }
    const suggestedBundle = Math.max(1, Math.round(total * 0.85));
    setCompareAtPrice(String(Math.round(total * 100) / 100));
    setBundlePrice(String(suggestedBundle));
  };

  const handleAnimalChange = (nextPet: PetType) => {
    setPetType(nextPet);
    setProductTypeFilter('all');
    setProductSearch('');
    // Keep only selected items compatible with the newly chosen animal
    const nextSelected = selectedProductIds.filter((id) => {
      const prod = productsById.get(id);
      if (!prod) return false;
      if (nextPet === 'both') return true;
      return prod.pet_type === nextPet || prod.pet_type === 'both';
    });
    if (nextSelected.length !== selectedProductIds.length) {
      setSelectedProductIds(nextSelected);
      if (!pricesEditedManually) {
        syncAutoPricing(nextSelected);
      }
    }
  };

  const handleToggleProduct = (product: Product) => {
    const exists = selectedProductIds.includes(product.id);
    if (exists) {
      const next = selectedProductIds.filter((id) => id !== product.id);
      setSelectedProductIds(next);
      if (!pricesEditedManually) {
        syncAutoPricing(next);
      }
      return;
    }
    if (selectedProductIds.length >= 10) {
      onNotify('A starter bundle can include up to 10 existing products.', 'error');
      return;
    }
    const next = [...selectedProductIds, product.id];
    setSelectedProductIds(next);
    if (!pricesEditedManually) {
      syncAutoPricing(next);
    }
  };

  const resetBuilder = (nextOrder = starterBundles.length + 1) => {
    setEditingBundleId(null);
    setPetType('dog');
    setProductTypeFilter('all');
    setProductSearch('');
    setSelectedProductIds([]);
    setTitle('');
    setDescription('');
    setBundlePrice('');
    setCompareAtPrice('');
    setPricesEditedManually(false);
    setImage('');
    setDisplayOrder(String(nextOrder));
    setActive(true);
  };

  const handleStartEdit = (bundle: StarterBundle) => {
    setEditingBundleId(bundle.id);
    setPetType(bundle.pet_type);
    setProductTypeFilter('all');
    setProductSearch('');
    setSelectedProductIds([...bundle.product_ids]);
    setTitle(bundle.title);
    setDescription(bundle.description || '');
    setBundlePrice(String(bundle.bundle_price));
    setCompareAtPrice(String(bundle.compare_at_price));
    setPricesEditedManually(true);
    setImage(bundle.image || '');
    setDisplayOrder(String(bundle.display_order || 1));
    setActive(bundle.active !== false);
    formTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (cleanTitle.length < 2) {
      onNotify('Please enter a bundle name (at least 2 characters).', 'error');
      return;
    }
    if (selectedProductIds.length === 0) {
      onNotify('Choose at least 1 existing food, toy, medicine, or care item for this bundle.', 'error');
      return;
    }

    const parsedRegular =
      Number(compareAtPrice) > 0 ? Number(compareAtPrice) : Math.max(0, combinedRegularTotal);
    const parsedBundlePrice = Number(bundlePrice);
    if (!Number.isFinite(parsedBundlePrice) || parsedBundlePrice < 0) {
      onNotify('Enter a valid bundle price in AED.', 'error');
      return;
    }

    const isNew = !editingBundleId;
    const baseSlug = slugifyBundleTitle(cleanTitle) || `starter-bundle-${Date.now()}`;
    const existingBundle = starterBundles.find((b) => b.id === editingBundleId);
    const id = editingBundleId || `bundle-${baseSlug}-${Date.now().toString(36).slice(-4)}`;
    const resolvedImage =
      image.trim() || selectedProducts[0]?.images?.[0] || getDefaultBundlePortrait(petType);

    const payload: StarterBundle = {
      id,
      title: cleanTitle,
      slug: existingBundle?.slug || baseSlug,
      pet_type: petType,
      product_ids: selectedProductIds,
      bundle_price: parsedBundlePrice,
      compare_at_price: Math.max(parsedBundlePrice, parsedRegular),
      description: description.trim() || undefined,
      image: resolvedImage,
      display_order: Math.max(1, Number(displayOrder) || starterBundles.length + 1),
      active,
    };

    setSaving(true);
    try {
      await onSaveBundle(payload, isNew);
      resetBuilder(isNew ? starterBundles.length + 2 : starterBundles.length + 1);
      onRefreshCatalog();
      onNotify(
        isNew
          ? `Created starter bundle "${cleanTitle}".`
          : `Updated starter bundle "${cleanTitle}".`,
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save starter bundle.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingBundle) return;
    setDeletingBusy(true);
    try {
      await onDeleteBundle(deletingBundle.id);
      if (editingBundleId === deletingBundle.id) {
        resetBuilder();
      }
      const deletedTitle = deletingBundle.title;
      setDeletingBundle(null);
      onRefreshCatalog();
      onNotify(`Deleted starter bundle "${deletedTitle}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete starter bundle.', 'error');
    } finally {
      setDeletingBusy(false);
    }
  };

  const previewBundlePrice = Number(bundlePrice) || 0;
  const previewCompareAt =
    Number(compareAtPrice) > 0 ? Number(compareAtPrice) : combinedRegularTotal;
  const previewSavings = Math.max(0, previewCompareAt - previewBundlePrice);

  return (
    <div className="space-y-6">
      <form
        ref={formTopRef}
        onSubmit={handleSubmit}
        className="bg-white border border-[#E5E9E3] rounded-xl p-6 space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E9E3] pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#EEF4ED] text-[#285943] flex items-center justify-center">
              <Gift className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#303A34]">
                {editingBundleId ? 'Edit Starter Bundle' : 'Create Starter Bundle from Existing Products'}
              </h2>
              <p className="text-xs text-[#8A928C]">
                Pick an animal first, then choose from your already-added food, toys, medicines, and care products.
              </p>
            </div>
          </div>
          {editingBundleId && (
            <button
              type="button"
              onClick={() => resetBuilder()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E9E3] text-xs font-semibold text-[#303A34] hover:bg-[#EEF4ED]"
            >
              <X className="w-3.5 h-3.5" />
              Cancel Edit
            </button>
          )}
        </div>

        {/* Step 1: Select Animal */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-bold uppercase tracking-wide text-[#285943]">
              1. Select Animal
            </label>
            <span className="text-xs text-[#8A928C]">
              {animalCompatibleProducts.length} existing products available
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3" role="group" aria-label="Select Animal">
            {ANIMAL_OPTIONS.map((opt) => {
              const selected = petType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleAnimalChange(opt.id)}
                  aria-pressed={selected}
                  className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    selected
                      ? 'border-[#285943] bg-[#EEF4ED] ring-2 ring-[#285943]/20'
                      : 'border-[#E5E9E3] bg-white hover:border-[#A8C99A]'
                  }`}
                >
                  <div className="w-11 h-11 rounded-full overflow-hidden border border-[#E5E9E3] shrink-0 bg-[#F6F3E9]">
                    <SafeImage src={opt.portrait} alt={opt.label} className="w-full h-full object-cover" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#303A34]">{opt.label}</p>
                    <p className="text-[11px] text-[#8A928C] line-clamp-1">{opt.hint}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2: Choose Already-Added Food, Toys, Medicines & Care */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="text-xs font-bold uppercase tracking-wide text-[#285943]">
              2. Choose Products ({selectedProductIds.length}/10 Selected)
            </label>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#8A928C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Search added products..."
                aria-label="Search added products"
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#E5E9E3] text-xs bg-white focus:outline-none focus:border-[#285943]"
              />
            </div>
          </div>

          <div
            className="flex flex-wrap items-center gap-2"
            role="group"
            aria-label="Filter existing products by type"
          >
            {PRODUCT_TYPE_FILTERS.map((filterItem) => {
              const count = typeCounts.get(filterItem.id) || 0;
              const isSelected = productTypeFilter === filterItem.id;
              return (
                <button
                  key={filterItem.id}
                  type="button"
                  onClick={() => setProductTypeFilter(filterItem.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#285943] text-white'
                      : 'bg-[#F6F3E9]/70 border border-[#E5E9E3] text-[#303A34] hover:border-[#285943]'
                  }`}
                >
                  {filterItem.label} ({count})
                </button>
              );
            })}
          </div>

          {filteredPickerProducts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#DCE3DA] bg-[#F6F3E9]/50 p-6 text-center space-y-2">
              <p className="text-xs font-semibold text-[#303A34]">
                No added products match this animal and filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setProductTypeFilter('all');
                  setProductSearch('');
                }}
                className="px-3 py-1.5 rounded-lg border border-[#285943] text-xs font-semibold text-[#285943] hover:bg-[#EEF4ED]"
              >
                Show All {getAnimalLabel(petType)} Products
              </button>
            </div>
          ) : (
            <div
              data-testid="bundle-product-picker"
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-80 overflow-y-auto pr-1"
            >
              {filteredPickerProducts.map((product) => {
                const isChecked = selectedProductIds.includes(product.id);
                return (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => handleToggleProduct(product)}
                    aria-pressed={isChecked}
                    className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      isChecked
                        ? 'border-[#285943] bg-[#EEF4ED] shadow-xs'
                        : 'border-[#E5E9E3] bg-white hover:border-[#A8C99A]'
                    }`}
                  >
                    <div className="w-12 h-12 rounded-lg overflow-hidden bg-[#F6F3E9] border border-[#E5E9E3] shrink-0">
                      <SafeImage src={product.images?.[0]} alt={product.name} className="w-full h-full object-cover" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-1.5 py-0.5 rounded bg-[#F6F3E9] text-[10px] font-bold uppercase text-[#285943]">
                          {product.product_type}
                        </span>
                        {product.prescription_required && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-[10px] font-bold text-amber-800">
                            Rx
                          </span>
                        )}
                        {!product.published && (
                          <span className="px-1.5 py-0.5 rounded bg-neutral-200 text-[10px] font-semibold text-neutral-700">
                            Archived
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-bold text-[#303A34] line-clamp-1">{product.name}</p>
                      <p className="text-xs font-semibold text-[#285943] tabular-nums">
                        {formatPrice(product.price)}
                      </p>
                    </div>
                    <div
                      className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 border ${
                        isChecked
                          ? 'bg-[#285943] border-[#285943] text-white'
                          : 'bg-white border-[#DCE3DA] text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {selectedProducts.length > 0 && (
            <div className="rounded-xl border border-[#DCE6DA] bg-[#EDF4EC]/60 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#1F4A38]">
                  Chosen Bundle Items ({selectedProducts.length}) · Combined Value: {formatPrice(combinedRegularTotal)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPricesEditedManually(false);
                    syncAutoPricing(selectedProductIds);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#285943] hover:underline"
                >
                  <RotateCcw className="w-3 h-3" />
                  Recalculate 15% Bundle Price
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {selectedProducts.map((prod) => (
                  <span
                    key={prod.id}
                    className="inline-flex items-center gap-2 pl-1.5 pr-2 py-1 rounded-lg bg-white border border-[#DCE3DA] text-xs font-medium text-[#303A34]"
                  >
                    <img
                      src={prod.images?.[0] || getDefaultBundlePortrait(petType)}
                      alt={prod.name}
                      className="w-5 h-5 rounded object-cover"
                    />
                    <span className="max-w-[180px] truncate">{prod.name}</span>
                    <span className="text-[#8A928C] tabular-nums">{formatPrice(prod.price)}</span>
                    <button
                      type="button"
                      onClick={() => handleToggleProduct(prod)}
                      aria-label={`Remove ${prod.name} from bundle`}
                      className="text-[#8A928C] hover:text-red-700"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Step 3: Bundle Title, Pricing & Display */}
        <div className="space-y-4 pt-2 border-t border-[#E5E9E3]">
          <label className="block text-xs font-bold uppercase tracking-wide text-[#285943]">
            3. Bundle Details &amp; Pricing
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs text-[#8A928C] mb-1">Bundle Title</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Puppy Starter Kit or Indoor Cat Pack"
                aria-label="Bundle Title"
                className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-[#8A928C] mb-1">Bundle Price (AED)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={bundlePrice}
                onChange={(e) => {
                  setPricesEditedManually(true);
                  setBundlePrice(e.target.value);
                }}
                placeholder="129"
                aria-label="Bundle Price AED"
                className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-[#8A928C] mb-1">Regular Price (AED)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={compareAtPrice}
                onChange={(e) => {
                  setPricesEditedManually(true);
                  setCompareAtPrice(e.target.value);
                }}
                placeholder={String(Math.round(combinedRegularTotal) || 169)}
                aria-label="Regular Combined Price AED"
                className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-[#8A928C] mb-1">Display Order</label>
              <input
                type="number"
                min="1"
                value={displayOrder}
                onChange={(e) => setDisplayOrder(e.target.value)}
                aria-label="Bundle Display Order"
                className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 items-center">
            <div className="lg:col-span-2">
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short description shown in Admin (optional)..."
                aria-label="Bundle Description"
                className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
              />
            </div>
            <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg border border-[#E5E9E3] bg-[#F6F3E9]/50">
              <span className="text-xs font-bold text-[#E87A24] inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                {previewSavings > 0
                  ? `Customer saves ${formatPrice(previewSavings)}`
                  : 'Set regular price higher to show savings'}
              </span>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#303A34]">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="accent-[#285943]"
                />
                Show on Home
              </label>
            </div>
          </div>

          {selectedProducts.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-[#8A928C]">Quick Cover from Selected Item:</span>
              {selectedProducts.map((prod) => {
                const thumb = prod.images?.[0];
                if (!thumb) return null;
                return (
                  <button
                    key={prod.id}
                    type="button"
                    onClick={() => setImage(thumb)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium ${
                      image === thumb
                        ? 'border-[#285943] bg-[#EEF4ED] text-[#285943]'
                        : 'border-[#E5E9E3] bg-white hover:border-[#285943]'
                    }`}
                  >
                    <img src={thumb} alt={prod.name} className="w-4 h-4 rounded object-cover" />
                    <span className="max-w-[120px] truncate">{prod.name}</span>
                  </button>
                );
              })}
            </div>
          )}

          <CategoryImageField
            label="Bundle Cover Image (Optional — defaults to first selected product or animal portrait)"
            image={image || selectedProducts[0]?.images?.[0] || getDefaultBundlePortrait(petType)}
            onChange={setImage}
            onNotify={onNotify}
          />

          <div className="flex justify-end gap-2">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-lg bg-[#285943] text-white text-sm font-semibold hover:bg-[#1E4433] disabled:opacity-50"
            >
              {saving
                ? 'Saving...'
                : editingBundleId
                  ? 'Save Bundle Changes'
                  : 'Create Starter Bundle'}
            </button>
          </div>
        </div>
      </form>

      {/* Existing Starter Bundles */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#285943]" />
            <h3 className="text-base font-bold text-[#303A34]">
              Saved Starter Bundles ({starterBundles.length})
            </h3>
          </div>
          <p className="text-xs text-[#8A928C]">
            Active bundles appear on the Home Page under Starter Bundles.
          </p>
        </div>

        {starterBundles.length === 0 ? (
          <div className="bg-white border border-[#E5E9E3] rounded-xl p-8 text-center text-sm text-[#8A928C]">
            No starter bundles saved yet. Select an animal and pick products above to build your first bundle.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {starterBundles.map((bundle) => {
              const bundleItems = bundle.product_ids
                .map((id) => productsById.get(id))
                .filter((p): p is Product => Boolean(p));
              const savings = Math.max(0, bundle.compare_at_price - bundle.bundle_price);
              return (
                <div
                  key={bundle.id}
                  className="bg-white border border-[#E5E9E3] rounded-xl p-4 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="w-20 h-20 rounded-xl overflow-hidden bg-[#EEF4ED] border border-[#E5E9E3] shrink-0">
                        <SafeImage
                          src={bundle.image || bundleItems[0]?.images?.[0] || getDefaultBundlePortrait(bundle.pet_type)}
                          alt={bundle.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2 py-0.5 rounded bg-[#EEF4ED] text-[10px] font-bold uppercase text-[#285943]">
                            {getAnimalLabel(bundle.pet_type)}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-[#F6F3E9] text-[10px] font-mono text-[#303A34]">
                            #{bundle.display_order}
                          </span>
                          {!bundle.active && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-[10px] font-semibold text-amber-800">
                              Hidden
                            </span>
                          )}
                        </div>
                        <h4 className="font-bold text-sm text-[#303A34] truncate">{bundle.title}</h4>
                        <div className="flex items-baseline gap-2 tabular-nums">
                          <span className="text-sm font-extrabold text-[#285943]">
                            {formatPrice(bundle.bundle_price)}
                          </span>
                          {bundle.compare_at_price > bundle.bundle_price && (
                            <span className="text-xs text-[#8A928C] line-through">
                              {formatPrice(bundle.compare_at_price)}
                            </span>
                          )}
                          {savings > 0 && (
                            <span className="text-[11px] font-bold text-[#E87A24]">
                              Save {formatPrice(savings)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {bundle.description && (
                      <p className="text-xs text-[#303A34]/75 line-clamp-2">{bundle.description}</p>
                    )}

                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold text-[#8A928C] uppercase tracking-wide">
                        Included Items ({bundle.product_ids.length})
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {bundleItems.map((item) => (
                          <span
                            key={item.id}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F6F3E9] text-[11px] font-medium text-[#303A34]"
                          >
                            <span className="max-w-[140px] truncate">{item.name}</span>
                            {item.prescription_required && (
                              <span className="text-[10px] font-bold text-amber-700">(Rx)</span>
                            )}
                          </span>
                        ))}
                        {bundleItems.length < bundle.product_ids.length && (
                          <span className="text-[11px] text-amber-700">
                            {bundle.product_ids.length - bundleItems.length} item(s) unavailable
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E5E9E3]">
                    <button
                      type="button"
                      onClick={() => handleStartEdit(bundle)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E9E3] text-xs font-semibold text-[#285943] hover:bg-[#EEF4ED]"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingBundle(bundle)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 bg-red-50/70 text-xs font-semibold text-red-700 hover:bg-red-100"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {deletingBundle && (
        <div
          className="fixed inset-0 z-[60] bg-[#303A34]/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-bundle-title"
        >
          <div className="bg-white border border-[#E5E9E3] rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="w-12 h-12 rounded-xl overflow-hidden border border-[#E5E9E3] bg-[#EEF4ED] shrink-0">
                <SafeImage
                  src={deletingBundle.image || getDefaultBundlePortrait(deletingBundle.pet_type)}
                  alt={deletingBundle.title}
                />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#285943] uppercase">
                  {getAnimalLabel(deletingBundle.pet_type)} Bundle
                </p>
                <h3 id="delete-bundle-title" className="text-base font-bold text-[#303A34]">
                  Delete this starter bundle?
                </h3>
                <p className="text-sm text-[#303A34]/80 mt-0.5 line-clamp-2">
                  {deletingBundle.title}
                </p>
              </div>
            </div>
            <p className="text-xs text-[#8A928C] leading-relaxed">
              This removes the starter bundle from your Home Page and Admin list. Individual products inside the bundle remain untouched in your catalog.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => setDeletingBundle(null)}
                className="px-4 py-2 rounded-lg border border-[#E5E9E3] text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 rounded-lg bg-red-700 text-white text-sm font-semibold hover:bg-red-800 disabled:opacity-50"
              >
                {deletingBusy ? 'Deleting...' : 'Delete Bundle'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
