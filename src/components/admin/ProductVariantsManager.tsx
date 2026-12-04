import { Layers, Plus, Trash2 } from 'lucide-react';
import type { ProductVariant } from '../../types/petdrop';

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
  { label: '100 ml', suffix: '100ML' },
  { label: '250 ml', suffix: '250ML' },
  { label: '2 kg Bag', suffix: '2KG' },
  { label: '6 kg Bag', suffix: '6KG' },
];

interface ProductVariantsManagerProps {
  variants: ProductVariant[];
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

export function ProductVariantsManager({
  variants,
  baseSku,
  basePrice,
  baseStock,
  onChange,
  onNotify,
}: ProductVariantsManagerProps) {
  const safeSkuPrefix = (baseSku || 'PD-ITEM').trim().toUpperCase();
  const safeBasePrice = Number.isFinite(basePrice) && basePrice > 0 ? basePrice : 95;
  const safeBaseStock = Number.isFinite(baseStock) && baseStock >= 0 ? baseStock : 15;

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

  const removeRow = (idx: number) => {
    onChange(variants.filter((_, i) => i !== idx));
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

      {/* Grouped Quick-Add Presets (No horizontal scrolling) */}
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
          Optional: Pick any weight range, tablet count, or pack size above (or click Add Option) to give buyers selectable options with separate prices and stock.
        </p>
      ) : (
        <div className="space-y-2">
          <div className="hidden sm:grid sm:grid-cols-12 gap-2 px-2.5 text-[11px] font-semibold text-[#8A928C]">
            <span className="sm:col-span-4">Option Label (e.g. 2–4 kg · 3 Tabs)</span>
            <span className="sm:col-span-2">SKU</span>
            <span className="sm:col-span-2">Price (AED)</span>
            <span className="sm:col-span-2">Compare (AED)</span>
            <span className="sm:col-span-2">Stock</span>
          </div>
          {variants.map((variant, idx) => (
            <div
              key={variant.id}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white border border-[#E5E9E3] rounded-lg p-2.5"
            >
              <input
                value={variant.label}
                onChange={(e) => updateRow(idx, { label: e.target.value })}
                placeholder="Option (e.g. 2–4 kg · 3 Tabs)"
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
                  onChange={(e) => updateRow(idx, { stock: Math.max(0, Number(e.target.value) || 0) })}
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
          ))}
        </div>
      )}
    </div>
  );
}
