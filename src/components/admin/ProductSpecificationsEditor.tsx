import { ClipboardList, Plus, Trash2 } from 'lucide-react';

export interface ProductSpecRow {
  id: string;
  key: string;
  value: string;
}

const SPEC_PRESETS = [
  'Life Stage',
  'Dosage',
  'Storage',
  'Manufacturer',
  'Country of Origin',
  'Shelf Life',
];

export function specRecordToRows(
  specs: Record<string, string> | undefined,
  excludedKeys: string[] = ['Pack / Tablet Count', 'Pet Weight / Breed Size', 'Source'],
): ProductSpecRow[] {
  if (!specs) return [];
  return Object.entries(specs)
    .filter(([k]) => !excludedKeys.includes(k))
    .map(([key, value], idx) => ({
      id: `spec-${idx}-${key.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
      key,
      value: String(value ?? ''),
    }));
}

export function specRowsToRecord(rows: ProductSpecRow[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const row of rows) {
    const cleanKey = row.key.trim();
    const cleanVal = row.value.trim();
    if (cleanKey && cleanVal) {
      out[cleanKey] = cleanVal;
    }
  }
  return out;
}

interface ProductSpecificationsEditorProps {
  rows: ProductSpecRow[];
  onChange: (nextRows: ProductSpecRow[]) => void;
}

export function ProductSpecificationsEditor({
  rows,
  onChange,
}: ProductSpecificationsEditorProps) {
  const addRow = (key = '') => {
    if (key && rows.some((r) => r.key.trim().toLowerCase() === key.toLowerCase())) {
      return;
    }
    onChange([
      ...rows,
      {
        id: `spec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        key,
        value: '',
      },
    ]);
  };

  const updateRow = (idx: number, patch: Partial<ProductSpecRow>) => {
    onChange(rows.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const removeRow = (idx: number) => {
    onChange(rows.filter((_, i) => i !== idx));
  };

  return (
    <div className="rounded-xl border border-[#E5E9E3] bg-[#F6F3E9]/60 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ClipboardList className="w-4 h-4 text-[#285943]" />
          <span className="text-sm font-bold text-[#303A34]">Specifications</span>
          <span className="text-xs text-[#8A928C] tabular-nums">({rows.length})</span>
        </div>
        <button
          type="button"
          onClick={() => addRow('')}
          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#285943] text-white text-xs font-semibold hover:bg-[#1E4433]"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Specification
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {SPEC_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => addRow(preset)}
            className="px-2 py-1 rounded-md border border-[#E5E9E3] bg-white hover:border-[#285943] hover:bg-[#EEF4ED] text-[11px] font-medium text-[#303A34] transition-colors"
          >
            + {preset}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <p className="text-xs text-[#8A928C]">
          Optional: Add custom product details (such as Life Stage, Dosage, Storage, Origin) shown in the Specifications table on the product page.
        </p>
      ) : (
        <div className="space-y-2">
          {rows.map((row, idx) => (
            <div
              key={row.id}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white border border-[#E5E9E3] rounded-lg p-2.5"
            >
              <input
                value={row.key}
                onChange={(e) => updateRow(idx, { key: e.target.value })}
                placeholder="Specification name (e.g. Storage)"
                aria-label={`Specification name ${idx + 1}`}
                className="sm:col-span-5 px-2.5 py-1.5 rounded-md border border-[#E5E9E3] text-xs font-semibold"
              />
              <input
                value={row.value}
                onChange={(e) => updateRow(idx, { value: e.target.value })}
                placeholder="Value (e.g. Store below 25°C)"
                aria-label={`Specification value ${idx + 1}`}
                className="sm:col-span-6 px-2.5 py-1.5 rounded-md border border-[#E5E9E3] text-xs"
              />
              <div className="sm:col-span-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => removeRow(idx)}
                  aria-label={`Remove specification ${idx + 1}`}
                  className="p-1.5 rounded-md text-red-700 hover:bg-red-50"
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
