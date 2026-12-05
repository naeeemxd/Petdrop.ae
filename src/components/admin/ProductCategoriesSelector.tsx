import { Check } from 'lucide-react';
import type { Category } from '../../types/petdrop';

interface ProductCategoriesSelectorProps {
  categories: Category[];
  selectedIds: string[];
  onChange: (nextIds: string[]) => void;
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function ProductCategoriesSelector({
  categories,
  selectedIds,
  onChange,
  onNotify,
}: ProductCategoriesSelectorProps) {
  const handleToggle = (categoryId: string) => {
    const exists = selectedIds.includes(categoryId);
    if (exists) {
      if (selectedIds.length <= 1) {
        onNotify?.('Keep at least one category selected for the product.', 'info');
        return;
      }
      onChange(selectedIds.filter((id) => id !== categoryId));
      return;
    }
    if (selectedIds.length >= 10) {
      onNotify?.('A product can belong to up to 10 categories.', 'error');
      return;
    }
    onChange([...selectedIds, categoryId]);
  };

  return (
    <div className="rounded-xl border border-[#E5E9E3] bg-[#F6F3E9]/45 p-3.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-semibold text-[#303A34]">
          Shop Categories ({selectedIds.length} selected)
        </label>
        <span className="text-[11px] text-[#8A928C]">
          Select multiple categories for shared foods or medicines
        </span>
      </div>
      <div
        className="flex flex-wrap gap-2"
        role="group"
        aria-label="Product Categories"
      >
        {categories.map((cat) => {
          const isSelected = selectedIds.includes(cat.id);
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleToggle(cat.id)}
              aria-pressed={isSelected}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                isSelected
                  ? 'border-[#285943] bg-[#EEF4ED] text-[#285943]'
                  : 'border-[#E5E9E3] bg-white text-[#303A34] hover:border-[#A8C99A]'
              }`}
            >
              <span
                className={`w-4 h-4 rounded flex items-center justify-center border ${
                  isSelected
                    ? 'bg-[#285943] border-[#285943] text-white'
                    : 'border-[#DCE3DA] bg-white text-transparent'
                }`}
              >
                <Check className="w-3 h-3" />
              </span>
              <span>{cat.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
