import React, { useId, useState } from 'react';
import { AlertCircle, ImagePlus, Link2, RotateCcw, Upload } from 'lucide-react';
import { HERO_MEDIA } from '../../data/seedCatalog';
import { uploadProductImage } from '../../services/apiClient';
import { prepareImageForUpload } from '../../utils/imageUpload';
import { SafeImage } from '../common/SafeImage';

const CATEGORY_PRESETS = [
  { label: 'Dog Food', url: HERO_MEDIA.salmonDogFood },
  { label: 'Cat Food', url: HERO_MEDIA.indoorCatFood },
  { label: 'Medicines', url: HERO_MEDIA.vetMedicinePack },
  { label: 'Vitamins', url: HERO_MEDIA.omegaDrops },
  { label: 'Supplements', url: HERO_MEDIA.jointProbioticJar },
  { label: 'Grooming', url: HERO_MEDIA.groomingStudio },
  { label: 'Toys', url: HERO_MEDIA.catScratcher },
  { label: 'Accessories', url: HERO_MEDIA.ceramicBowls },
  { label: 'Hygiene', url: HERO_MEDIA.pawBalmTin },
  { label: 'Treats', url: HERO_MEDIA.freezeDriedTreats },
  { label: 'Harness', url: HERO_MEDIA.harnessCollar },
  { label: 'Fountain', url: HERO_MEDIA.waterFountain },
];

interface CategoryImageFieldProps {
  image: string;
  onChange: (nextImage: string) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  label?: string;
}

function isSafeImageUrl(raw: string): boolean {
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

export function CategoryImageField({
  image,
  onChange,
  onNotify,
  label = 'Category Image',
}: CategoryImageFieldProps) {
  const fileInputId = useId();
  const [urlInput, setUrlInput] = useState('');
  const [uploading, setUploading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setLocalError(null);
    try {
      const prepared = await prepareImageForUpload(file);
      const result = await uploadProductImage(prepared);
      onChange(result.url);
      onNotify('Category image uploaded.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Category image upload failed.';
      setLocalError(msg);
      onNotify(msg, 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleApplyUrl = () => {
    setLocalError(null);
    const clean = urlInput.trim();
    if (!isSafeImageUrl(clean)) {
      const msg = 'Enter a valid http(s):// image URL or root-relative / path (max 500 chars).';
      setLocalError(msg);
      onNotify(msg, 'error');
      return;
    }
    onChange(clean);
    setUrlInput('');
    onNotify('Category image URL applied.');
  };

  return (
    <div className="rounded-xl border border-[#E5E9E3] bg-[#F6F3E9]/60 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ImagePlus className="w-4 h-4 text-[#285943]" />
          <span className="text-sm font-bold text-[#303A34]">{label}</span>
        </div>
        <div className="flex items-center gap-2">
          <label
            htmlFor={fileInputId}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#285943] text-white text-xs font-semibold hover:bg-[#1E4433] transition-colors ${
              uploading ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
            }`}
          >
            <input
              id={fileInputId}
              type="file"
              disabled={uploading}
              accept="image/*,.heic,.heif,.jpg,.jpeg,.png,.webp,.avif"
              onChange={(e) => void handleFileSelected(e)}
              className="sr-only"
            />
            <Upload className="w-3.5 h-3.5" />
            {uploading ? 'Optimizing & Uploading...' : 'Upload Image'}
          </label>
          {image && (
            <button
              type="button"
              onClick={() => {
                setLocalError(null);
                onChange('');
                onNotify('Category image reset.', 'info');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E5E9E3] bg-white text-xs font-medium text-[#8A928C] hover:text-[#303A34]"
              title="Reset image selection"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}
        </div>
      </div>

      {localError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
          <span>{localError}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-4 items-start">
        <div className="w-36 aspect-[4/3] rounded-lg overflow-hidden border border-[#E5E9E3] bg-[#EEF4ED] shrink-0">
          <SafeImage src={image || HERO_MEDIA.salmonDogFood} alt="Category preview" />
        </div>
        <div className="flex-1 w-full space-y-2.5 min-w-0">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Link2 className="w-3.5 h-3.5 text-[#8A928C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleApplyUrl();
                  }
                }}
                placeholder="Paste image URL (https://...)"
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#E5E9E3] bg-white text-xs"
              />
            </div>
            <button
              type="button"
              onClick={handleApplyUrl}
              className="px-3 py-1.5 rounded-lg border border-[#285943] text-[#285943] text-xs font-semibold hover:bg-[#EEF4ED]"
            >
              Set URL
            </button>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <span className="text-[11px] font-medium text-[#8A928C] shrink-0">Presets:</span>
            {CATEGORY_PRESETS.map((preset) => (
              <button
                key={preset.url}
                type="button"
                onClick={() => {
                  setLocalError(null);
                  onChange(preset.url);
                  onNotify(`Selected ${preset.label} preset image.`, 'info');
                }}
                className={`inline-flex items-center gap-1.5 pr-2 rounded-lg border text-[11px] font-medium shrink-0 overflow-hidden ${
                  image === preset.url
                    ? 'border-[#285943] bg-[#EEF4ED] text-[#285943]'
                    : 'border-[#E5E9E3] bg-white hover:border-[#285943]'
                }`}
                title={`Use ${preset.label} photo`}
              >
                <img src={preset.url} alt={preset.label} className="w-6 h-6 object-cover" />
                <span>{preset.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
