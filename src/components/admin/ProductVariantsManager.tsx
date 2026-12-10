import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Image as ImageIcon,
  Layers,
  Link2,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { uploadProductImage } from '../../services/apiClient';
import type { ProductVariant } from '../../types/petdrop';
import { prepareImageForUpload } from '../../utils/imageUpload';
import { SafeImage } from '../common/SafeImage';

const MAX_VARIANTS = 20;

const DOG_WEIGHT_PRESETS = [
  { label: 'Toy / XS (2–4 kg)', suffix: '2-4KG' },
  { label: 'Small Dog (4–10 kg)', suffix: '4-10KG' },
  { label: 'Medium Dog (10–20 kg)', suffix: '10-20KG' },
  { label: 'Large Dog (20–40 kg)', suffix: '20-40KG' },
  { label: 'XL Dog (40–60 kg)', suffix: '40-60KG' },
];

const TABLET_COUNT_PRESETS = [
  { label: '1 Tablet', suffix: '1TAB' },
  { label: '3 Tablets', suffix: '3TAB' },
  { label: '6 Tablets', suffix: '6TAB' },
  { label: '12 Tablets', suffix: '12TAB' },
  { label: '30 Tablets', suffix: '30TAB' },
  { label: '60 Tablets', suffix: '60TAB' },
];

const PACK_SIZE_PRESETS = [
  { label: '30 ml', suffix: '30ML' },
  { label: '40 ml', suffix: '40ML' },
  { label: '100 ml', suffix: '100ML' },
  { label: '250 ml', suffix: '250ML' },
  { label: '2 kg Bag', suffix: '2KG' },
  { label: '6 kg Bag', suffix: '6KG' },
];

interface ProductVariantsManagerProps {
  variants: ProductVariant[];
  productImages?: string[];
  baseSku: string;
  basePrice: number;
  baseStock: number;
  onChange: (nextVariants: ProductVariant[]) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

function makeVariantId(seed: string) {
  const clean = seed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 24);
  return `v-${clean || 'opt'}-${Math.random().toString(36).slice(2, 6)}`;
}

function isSafeVariantImageUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function ProductVariantsManager({
  variants,
  productImages = [],
  baseSku,
  basePrice,
  baseStock,
  onChange,
  onNotify,
}: ProductVariantsManagerProps) {
  const safeSkuPrefix = (baseSku || 'PD-ITEM').trim().toUpperCase();
  const safeBasePrice = Number.isFinite(basePrice) && basePrice > 0 ? basePrice : 95;
  const safeBaseStock = Number.isFinite(baseStock) && baseStock >= 0 ? baseStock : 15;

  const [uploadingVariantId, setUploadingVariantId] = useState<string | null>(null);
  const [urlDrafts, setUrlDrafts] = useState<Record<string, string>>({});
  const [expandedDetailsIds, setExpandedDetailsIds] = useState<Record<string, boolean>>({});
  const variantsRef = useRef(variants);
  useEffect(() => {
    variantsRef.current = variants;
  }, [variants]);

  const toggleDetailsPanel = (variantId: string, currentlyOpen: boolean) => {
    setExpandedDetailsIds((prev) => ({ ...prev, [variantId]: !currentlyOpen }));
  };

  const addVariantSpecRow = (idx: number, key = '') => {
    const target = variants[idx];
    if (!target) return;
    const currentEntries = Object.entries(target.specifications || {});
    if (key && currentEntries.some(([k]) => k.trim().toLowerCase() === key.toLowerCase())) {
      return;
    }
    const nextSpecs: Record<string, string> = { ...(target.specifications || {}) };
    const newKey = key || `Spec ${currentEntries.length + 1}`;
    if (!(newKey in nextSpecs)) {
      nextSpecs[newKey] = '';
    }
    updateRow(idx, { specifications: nextSpecs });
  };

  const updateVariantSpecEntry = (
    idx: number,
    entryIdx: number,
    newKey: string,
    newValue: string,
  ) => {
    const target = variants[idx];
    if (!target) return;
    const entries = Object.entries(target.specifications || {});
    const rebuilt: Record<string, string> = {};
    entries.forEach(([k, v], i) => {
      if (i === entryIdx) {
        rebuilt[newKey] = newValue;
      } else {
        rebuilt[k] = v;
      }
    });
    updateRow(idx, { specifications: rebuilt });
  };

  const removeVariantSpecEntry = (idx: number, entryIdx: number) => {
    const target = variants[idx];
    if (!target) return;
    const entries = Object.entries(target.specifications || {}).filter((_, i) => i !== entryIdx);
    updateRow(idx, {
      specifications: entries.length > 0 ? Object.fromEntries(entries) : undefined,
    });
  };

  const appendVariant = (label = '', suffix = '') => {
    if (variants.length >= MAX_VARIANTS) {
      onNotify(`Maximum of ${MAX_VARIANTS} package/weight options reached.`, 'error');
      return;
    }
    const cleanSuffix = suffix || `V${variants.length + 1}`;
    const next: ProductVariant = {
      id: makeVariantId(label || cleanSuffix),
      label,
      sku: `${safeSkuPrefix}-${cleanSuffix}`,
      price: safeBasePrice,
      stock: safeBaseStock,
    };
    onChange([...variants, next]);
  };

  const appendBatchPresets = (presets: { label: string; suffix: string }[]) => {
    const existingLabels = new Set(variants.map((v) => v.label.toLowerCase()));
    const additions: ProductVariant[] = [];
    for (const preset of presets) {
      if (variants.length + additions.length >= MAX_VARIANTS) break;
      if (existingLabels.has(preset.label.toLowerCase())) continue;
      additions.push({
        id: makeVariantId(preset.suffix),
        label: preset.label,
        sku: `${safeSkuPrefix}-${preset.suffix}`,
        price: safeBasePrice,
        stock: safeBaseStock,
      });
    }
    if (additions.length === 0) {
      onNotify('These weight or tablet options are already added.', 'info');
      return;
    }
    onChange([...variants, ...additions]);
  };

  const updateRow = (idx: number, patch: Partial<ProductVariant>) => {
    const next = variants.map((v, i) => (i === idx ? { ...v, ...patch } : v));
    onChange(next);
  };

  const updateById = (variantId: string, patch: Partial<ProductVariant>) => {
    const next = variantsRef.current.map((v) => (v.id === variantId ? { ...v, ...patch } : v));
    onChange(next);
  };

  const removeRow = (idx: number) => {
    onChange(variants.filter((_, i) => i !== idx));
  };

  const handleVariantImageUpload = async (
    variantId: string,
    variantLabel: string,
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingVariantId(variantId);
    try {
      const prepared = await prepareImageForUpload(file);
      const result = await uploadProductImage(prepared);
      updateById(variantId, { image: result.url });
      setUrlDrafts((prev) => ({ ...prev, [variantId]: '' }));
      onNotify(
        `Photo attached to ${variantLabel.trim() || 'option'}.`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Option image upload failed.';
      onNotify(msg, 'error');
    } finally {
      setUploadingVariantId(null);
      e.target.value = '';
    }
  };

  const handleApplyVariantImageUrl = (variantId: string, variantLabel: string) => {
    const clean = (urlDrafts[variantId] || '').trim();
    if (!isSafeVariantImageUrl(clean)) {
      onNotify('Enter a valid http(s):// image URL or root-relative / path.', 'error');
      return;
    }
    updateById(variantId, { image: clean });
    setUrlDrafts((prev) => ({ ...prev, [variantId]: '' }));
    onNotify(`Image URL set for ${variantLabel.trim() || 'option'}.`);
  };

  return (
    <div className="rounded-xl border border-[#E5E9E3] bg-[#F6F3E9]/60 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#285943]" />
          <span className="text-sm font-bold text-[#303A34]">
            Pack Sizes, Tablet Counts &amp; Breed Weights
          </span>
          <span className="text-xs text-[#8A928C] tabular-nums">
            ({variants.length}/{MAX_VARIANTS})
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => appendBatchPresets(DOG_WEIGHT_PRESETS.slice(0, 4))}
            className="px-2.5 py-1 rounded-lg border border-[#E5E9E3] bg-white text-[11px] font-semibold text-[#285943] hover:bg-[#EEF4ED]"
          >
            + Weight Ranges (2–40 kg)
          </button>
          <button
            type="button"
            onClick={() => appendBatchPresets(TABLET_COUNT_PRESETS.slice(1, 4))}
            className="px-2.5 py-1 rounded-lg border border-[#E5E9E3] bg-white text-[11px] font-semibold text-[#285943] hover:bg-[#EEF4ED]"
          >
            + Tablet Packs (3 / 6 / 12)
          </button>
          <button
            type="button"
            disabled={variants.length >= MAX_VARIANTS}
            onClick={() => appendVariant()}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#285943] text-white text-xs font-semibold hover:bg-[#1E4433] disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Option
          </button>
        </div>
      </div>

      {/* Grouped Quick-Add Presets */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
        <div className="bg-white border border-[#E5E9E3] rounded-lg p-2.5 space-y-2">
          <p className="text-[11px] font-bold text-[#285943]">Dog Weight Ranges</p>
          <div className="flex flex-wrap gap-1.5">
            {DOG_WEIGHT_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => appendVariant(preset.label, preset.suffix)}
                className="px-2 py-1 rounded-md border border-[#E5E9E3] bg-[#F6F3E9]/50 hover:border-[#285943] hover:bg-[#EEF4ED] text-[11px] font-medium text-[#303A34] transition-colors"
              >
                + {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white border border-[#E5E9E3] rounded-lg p-2.5 space-y-2">
          <p className="text-[11px] font-bold text-[#285943]">Tablet Counts</p>
          <div className="flex flex-wrap gap-1.5">
            {TABLET_COUNT_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => appendVariant(preset.label, preset.suffix)}
                className="px-2 py-1 rounded-md border border-[#E5E9E3] bg-[#F6F3E9]/50 hover:border-[#285943] hover:bg-[#EEF4ED] text-[11px] font-medium text-[#303A34] transition-colors"
              >
                + {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white border border-[#E5E9E3] rounded-lg p-2.5 space-y-2">
          <p className="text-[11px] font-bold text-[#285943]">Bottle &amp; Bag Sizes</p>
          <div className="flex flex-wrap gap-1.5">
            {PACK_SIZE_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => appendVariant(preset.label, preset.suffix)}
                className="px-2 py-1 rounded-md border border-[#E5E9E3] bg-[#F6F3E9]/50 hover:border-[#285943] hover:bg-[#EEF4ED] text-[11px] font-medium text-[#303A34] transition-colors"
              >
                + {preset.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {variants.length === 0 ? (
        <p className="text-xs text-[#8A928C]">
          Optional: Pick any weight range, tablet count, or bottle/pack size above (or click Add Option) to give buyers selectable options with separate prices, stock, and bottle/pack photos.
        </p>
      ) : (
        <div className="space-y-2.5">
          <div className="hidden sm:grid sm:grid-cols-12 gap-2 px-2.5 text-[11px] font-semibold text-[#8A928C]">
            <span className="sm:col-span-4">Option Label (e.g. 30 ml, 40 ml, 3 Tabs)</span>
            <span className="sm:col-span-2">SKU</span>
            <span className="sm:col-span-2">Price (AED)</span>
            <span className="sm:col-span-2">Compare (AED)</span>
            <span className="sm:col-span-2">Stock</span>
          </div>
          {variants.map((variant, idx) => {
            const isUploadingThis = uploadingVariantId === variant.id;
            const fileId = `variant-img-${variant.id}-${idx}`;
            const specEntries = Object.entries(variant.specifications || {});
            const hasVariantDetails = Boolean(
              variant.ingredients?.trim() || specEntries.length > 0,
            );
            const isDetailsOpen = expandedDetailsIds[variant.id] ?? hasVariantDetails;
            return (
              <div
                key={variant.id}
                className="bg-white border border-[#E5E9E3] rounded-lg p-2.5 space-y-2.5"
              >
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <input
                    value={variant.label}
                    onChange={(e) => updateRow(idx, { label: e.target.value })}
                    placeholder="Option (e.g. 30 ml Bottle)"
                    aria-label={`Option label ${idx + 1}`}
                    className="sm:col-span-4 px-2.5 py-1.5 rounded-md border border-[#E5E9E3] text-xs"
                  />
                  <input
                    value={variant.sku}
                    onChange={(e) => updateRow(idx, { sku: e.target.value.toUpperCase() })}
                    placeholder="Option SKU"
                    aria-label={`Option SKU ${idx + 1}`}
                    className="sm:col-span-2 px-2.5 py-1.5 rounded-md border border-[#E5E9E3] text-xs font-mono"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={variant.price}
                    onChange={(e) => updateRow(idx, { price: Number(e.target.value) || 0 })}
                    placeholder="Price AED"
                    aria-label={`Option price ${idx + 1}`}
                    className="sm:col-span-2 px-2.5 py-1.5 rounded-md border border-[#E5E9E3] text-xs"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={variant.compare_at_price ?? ''}
                    onChange={(e) =>
                      updateRow(idx, {
                        compare_at_price:
                          e.target.value === '' ? undefined : Number(e.target.value),
                      })
                    }
                    placeholder="Compare AED"
                    aria-label={`Option compare-at price ${idx + 1}`}
                    className="sm:col-span-2 px-2.5 py-1.5 rounded-md border border-[#E5E9E3] text-xs"
                  />
                  <div className="sm:col-span-2 flex items-center gap-1.5">
                    <input
                      type="number"
                      min="0"
                      value={variant.stock}
                      onChange={(e) =>
                        updateRow(idx, { stock: Math.max(0, Number(e.target.value) || 0) })
                      }
                      placeholder="Stock"
                      aria-label={`Option stock ${idx + 1}`}
                      className="w-full px-2.5 py-1.5 rounded-md border border-[#E5E9E3] text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => removeRow(idx)}
                      aria-label={`Remove option ${idx + 1}`}
                      className="p-1.5 rounded-md text-red-700 hover:bg-red-50 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Variant-specific Bottle / Pack Image Selector */}
                <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-dashed border-[#E5E9E3]">
                  <div className="flex items-center gap-2 shrink-0">
                    {variant.image ? (
                      <div className="relative w-10 h-10 rounded-md overflow-hidden border border-[#285943] bg-[#EEF4ED]">
                        <SafeImage
                          src={variant.image}
                          alt={variant.label || `Option ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="w-10 h-10 rounded-md border border-dashed border-[#CBD5CD] bg-[#F6F3E9]/70 flex items-center justify-center text-[#8A928C]">
                        <ImageIcon className="w-4 h-4" />
                      </div>
                    )}
                    <div className="text-[11px] leading-tight">
                      <p className="font-semibold text-[#303A34]">Option Photo</p>
                      <p className="text-[#8A928C]">
                        {variant.image ? 'Custom bottle/pack photo' : 'Uses main photo'}
                      </p>
                    </div>
                  </div>

                  <label
                    htmlFor={fileId}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#285943] text-[#285943] bg-[#EEF4ED]/60 hover:bg-[#EEF4ED] text-[11px] font-semibold transition-colors ${
                      isUploadingThis ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
                    }`}
                  >
                    <input
                      id={fileId}
                      type="file"
                      disabled={isUploadingThis}
                      accept="image/*,.heic,.heif,.jpg,.jpeg,.png,.webp,.avif"
                      aria-label={`Upload photo for option ${idx + 1}`}
                      onChange={(e) =>
                        void handleVariantImageUpload(variant.id, variant.label, e)
                      }
                      className="sr-only"
                    />
                    <Upload className="w-3 h-3" />
                    {isUploadingThis ? 'Uploading...' : variant.image ? 'Change Photo' : 'Upload Bottle/Pack Photo'}
                  </label>

                  <div className="flex items-center gap-1 flex-1 min-w-[180px] max-w-xs">
                    <div className="relative flex-1">
                      <Link2 className="w-3 h-3 text-[#8A928C] absolute left-2 top-1/2 -translate-y-1/2" />
                      <input
                        type="url"
                        value={urlDrafts[variant.id] ?? ''}
                        onChange={(e) =>
                          setUrlDrafts((prev) => ({ ...prev, [variant.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleApplyVariantImageUrl(variant.id, variant.label);
                          }
                        }}
                        placeholder="Paste option image URL..."
                        aria-label={`Option image URL ${idx + 1}`}
                        className="w-full pl-6 pr-2 py-1 rounded-md border border-[#E5E9E3] text-[11px]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleApplyVariantImageUrl(variant.id, variant.label)}
                      className="px-2 py-1 rounded-md border border-[#E5E9E3] bg-[#F6F3E9]/60 hover:border-[#285943] text-[11px] font-semibold text-[#303A34]"
                    >
                      Set
                    </button>
                  </div>

                  {productImages.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-medium text-[#8A928C]">
                        Or pick from gallery:
                      </span>
                      {productImages.map((imgUrl, imgIdx) => {
                        const selected = variant.image === imgUrl;
                        return (
                          <button
                            key={`${imgUrl}-${imgIdx}`}
                            type="button"
                            onClick={() => updateRow(idx, { image: imgUrl })}
                            title={`Assign product photo ${imgIdx + 1} to ${variant.label || `Option ${idx + 1}`}`}
                            aria-label={`Assign gallery image ${imgIdx + 1} to option ${idx + 1}`}
                            className={`w-7 h-7 rounded overflow-hidden border transition-all ${
                              selected
                                ? 'border-[#285943] ring-2 ring-[#285943]/40'
                                : 'border-[#E5E9E3] opacity-80 hover:opacity-100 hover:border-[#285943]'
                            }`}
                          >
                            <SafeImage
                              src={imgUrl}
                              alt={`Gallery option ${imgIdx + 1}`}
                              className="w-full h-full object-cover"
                            />
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {variant.image && (
                    <button
                      type="button"
                      onClick={() => updateRow(idx, { image: undefined })}
                      aria-label={`Clear photo for option ${idx + 1}`}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold text-red-700 hover:bg-red-50 ml-auto"
                    >
                      <X className="w-3 h-3" />
                      Clear
                    </button>
                  )}
                </div>

                {/* Variant-specific Specifications & Ingredients */}
                <div className="pt-2 border-t border-dashed border-[#E5E9E3] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => toggleDetailsPanel(variant.id, isDetailsOpen)}
                      aria-expanded={isDetailsOpen}
                      aria-label={`Toggle specs and ingredients for option ${idx + 1}`}
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#285943] hover:underline"
                    >
                      <ClipboardList className="w-3.5 h-3.5" />
                      <span>
                        Separate Specs &amp; Ingredients for {variant.label.trim() || `Option ${idx + 1}`}
                      </span>
                      {(specEntries.length > 0 || Boolean(variant.ingredients?.trim())) && (
                        <span className="px-1.5 py-0.5 rounded bg-[#EEF4ED] text-[#285943] text-[10px] font-bold">
                          {specEntries.length} {specEntries.length === 1 ? 'spec' : 'specs'}
                          {variant.ingredients?.trim() ? ' · custom ingredients' : ''}
                        </span>
                      )}
                      {isDetailsOpen ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  {isDetailsOpen && (
                    <div className="rounded-lg bg-[#F6F3E9]/55 border border-[#E5E9E3] p-3 space-y-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#303A34] mb-1">
                          Ingredients &amp; Composition ({variant.label.trim() || `Option ${idx + 1}`})
                        </label>
                        <textarea
                          rows={2}
                          value={variant.ingredients ?? ''}
                          onChange={(e) => updateRow(idx, { ingredients: e.target.value })}
                          placeholder="Optional: Separate ingredients & composition for this size/count (leave empty to use main product ingredients)..."
                          aria-label={`Option ingredients ${idx + 1}`}
                          className="w-full px-2.5 py-1.5 rounded-md border border-[#E5E9E3] bg-white text-xs"
                        />
                      </div>

                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-[#303A34]">
                            Specifications ({variant.label.trim() || `Option ${idx + 1}`})
                          </span>
                          <button
                            type="button"
                            onClick={() => addVariantSpecRow(idx, '')}
                            aria-label={`Add specification for option ${idx + 1}`}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#285943] text-white text-[11px] font-semibold hover:bg-[#1E4433]"
                          >
                            <Plus className="w-3 h-3" />
                            Add Spec
                          </button>
                        </div>

                        <div className="flex flex-wrap gap-1">
                          {['Dosage', 'Volume / Weight', 'Active Strength', 'Life Stage', 'Storage'].map(
                            (preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => addVariantSpecRow(idx, preset)}
                                className="px-2 py-0.5 rounded border border-[#E5E9E3] bg-white hover:border-[#285943] hover:bg-[#EEF4ED] text-[10px] font-medium text-[#303A34]"
                              >
                                + {preset}
                              </button>
                            ),
                          )}
                        </div>

                        {specEntries.length === 0 ? (
                          <p className="text-[11px] text-[#8A928C]">
                            Optional: Add size- or strength-specific details (e.g. Dosage, Volume, Strength) shown when this option is selected.
                          </p>
                        ) : (
                          <div className="space-y-1.5">
                            {specEntries.map(([specKey, specVal], sIdx) => (
                              <div
                                key={`${variant.id}-spec-${sIdx}`}
                                className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center"
                              >
                                <input
                                  value={specKey}
                                  onChange={(e) =>
                                    updateVariantSpecEntry(idx, sIdx, e.target.value, specVal)
                                  }
                                  placeholder="Spec name (e.g. Dosage)"
                                  aria-label={`Option ${idx + 1} specification name ${sIdx + 1}`}
                                  className="sm:col-span-5 px-2 py-1 rounded border border-[#E5E9E3] bg-white text-[11px] font-semibold"
                                />
                                <input
                                  value={specVal}
                                  onChange={(e) =>
                                    updateVariantSpecEntry(idx, sIdx, specKey, e.target.value)
                                  }
                                  placeholder="Value (e.g. 2 ml daily)"
                                  aria-label={`Option ${idx + 1} specification value ${sIdx + 1}`}
                                  className="sm:col-span-6 px-2 py-1 rounded border border-[#E5E9E3] bg-white text-[11px]"
                                />
                                <div className="sm:col-span-1 flex justify-end">
                                  <button
                                    type="button"
                                    onClick={() => removeVariantSpecEntry(idx, sIdx)}
                                    aria-label={`Remove option ${idx + 1} specification ${sIdx + 1}`}
                                    className="p-1 rounded text-red-700 hover:bg-red-50"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
