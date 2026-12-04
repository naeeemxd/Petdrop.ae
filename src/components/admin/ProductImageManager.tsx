import React, { useId, useState } from 'react';
import { AlertCircle, ImagePlus, Link2, Star, Trash2, Upload } from 'lucide-react';
import { HERO_MEDIA } from '../../data/seedCatalog';
import { uploadProductImage } from '../../services/apiClient';
import { prepareImageForUpload } from '../../utils/imageUpload';
import { SafeImage } from '../common/SafeImage';

const MAX_IMAGES = 10;

const STUDIO_PRESETS = [
  { label: 'Salmon Dog Food', url: HERO_MEDIA.salmonDogFood },
  { label: 'Indoor Cat Food', url: HERO_MEDIA.indoorCatFood },
  { label: 'Omega-3 Drops', url: HERO_MEDIA.omegaDrops },
  { label: 'Joint & Probiotic', url: HERO_MEDIA.jointProbioticJar },
  { label: 'Paw Balm Tin', url: HERO_MEDIA.pawBalmTin },
  { label: 'Vet Medicine Pack', url: HERO_MEDIA.vetMedicinePack },
  { label: 'Oat Shampoo', url: HERO_MEDIA.groomingStudio },
  { label: 'Leash & Collar', url: HERO_MEDIA.accessoriesStudio },
  { label: 'Cat Scratcher', url: HERO_MEDIA.catScratcher },
  { label: 'Ceramic Bowls', url: HERO_MEDIA.ceramicBowls },
  { label: 'Training Treats', url: HERO_MEDIA.freezeDriedTreats },
  { label: 'Dog Harness', url: HERO_MEDIA.harnessCollar },
  { label: 'Water Fountain', url: HERO_MEDIA.waterFountain },
  { label: 'Dental Chews', url: HERO_MEDIA.dentalChews },
];

interface ProductImageManagerProps {
  images: string[];
  onChange: (nextImages: string[]) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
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

export function ProductImageManager({
  images,
  onChange,
  onNotify,
}: ProductImageManagerProps) {
  const fileInputId = useId();
  const [urlInput, setUrlInput] = useState('');
  const [uploading, setUploading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const appendImage = (url: string, sourceLabel = 'Image added to product.') => {
    setLocalError(null);
    if (images.length >= MAX_IMAGES) {
      const msg = `Maximum of ${MAX_IMAGES} images per product reached.`;
      setLocalError(msg);
      onNotify(msg, 'error');
      return false;
    }
    if (images.includes(url)) {
      onNotify('This image is already attached to the product.', 'info');
      return false;
    }
    onChange([...images, url]);
    onNotify(sourceLabel);
    return true;
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList);
    const remainingSlots = MAX_IMAGES - images.length;
    if (remainingSlots <= 0) {
      const msg = `Maximum of ${MAX_IMAGES} images per product reached.`;
      setLocalError(msg);
      onNotify(msg, 'error');
      e.target.value = '';
      return;
    }

    setUploading(true);
    setLocalError(null);
    const uploadedUrls: string[] = [];
    const errors: string[] = [];

    try {
      for (const file of files.slice(0, remainingSlots)) {
        try {
          const prepared = await prepareImageForUpload(file);
          const result = await uploadProductImage(prepared);
          uploadedUrls.push(result.url);
        } catch (fileErr) {
          const msg = fileErr instanceof Error ? fileErr.message : `${file.name}: upload failed.`;
          errors.push(msg);
        }
      }

      if (uploadedUrls.length > 0) {
        onChange([...images, ...uploadedUrls].slice(0, MAX_IMAGES));
        onNotify(
          uploadedUrls.length === 1
            ? 'Product image uploaded.'
            : `${uploadedUrls.length} product images uploaded.`,
        );
      }

      if (errors.length > 0) {
        const combined = errors.join(' ');
        setLocalError(combined);
        onNotify(combined, 'error');
      }
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleAddUrl = () => {
    const clean = urlInput.trim();
    if (!isSafeImageUrl(clean)) {
      const msg = 'Enter a valid http(s):// image URL or root-relative / path.';
      setLocalError(msg);
      onNotify(msg, 'error');
      return;
    }
    if (appendImage(clean, 'Image URL added to product.')) {
      setUrlInput('');
    }
  };

  const handleSetPrimary = (index: number) => {
    if (index === 0 || index >= images.length) return;
    const chosen = images[index];
    const next = [chosen, ...images.filter((_, i) => i !== index)];
    onChange(next);
    onNotify('Primary product photo updated.', 'info');
  };

  const handleRemove = (index: number) => {
    onChange(images.filter((_, i) => i !== index));
    onNotify('Product image removed.', 'info');
  };

  const uploadDisabled = uploading || images.length >= MAX_IMAGES;

  return (
    <div className="rounded-xl border border-[#E5E9E3] bg-[#F6F3E9]/60 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ImagePlus className="w-4 h-4 text-[#285943]" />
          <span className="text-sm font-bold text-[#303A34]">Product Images</span>
          <span className="text-xs text-[#8A928C] tabular-nums">
            ({images.length}/{MAX_IMAGES})
          </span>
        </div>
        <div className="flex items-center gap-2">
          <label
            htmlFor={fileInputId}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#285943] text-white text-xs font-semibold hover:bg-[#1E4433] transition-colors ${
              uploadDisabled ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
            }`}
          >
            <input
              id={fileInputId}
              type="file"
              multiple
              disabled={uploadDisabled}
              accept="image/*,.heic,.heif,.jpg,.jpeg,.png,.webp,.avif"
              onChange={(e) => void handleFilesSelected(e)}
              className="sr-only"
            />
            <Upload className="w-3.5 h-3.5" />
            {uploading ? 'Optimizing & Uploading...' : 'Upload Image File'}
          </label>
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

      {/* Image Gallery Preview */}
      {images.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
          {images.map((url, idx) => (
            <div
              key={`${url}-${idx}`}
              className={`group relative rounded-lg border bg-white overflow-hidden ${
                idx === 0 ? 'border-[#285943] ring-1 ring-[#285943]' : 'border-[#E5E9E3]'
              }`}
            >
              <div className="aspect-square bg-[#EEF4ED]">
                <SafeImage src={url} alt={`Product image ${idx + 1}`} />
              </div>
              <div className="p-1.5 flex items-center justify-between gap-1 bg-white border-t border-[#E5E9E3]">
                {idx === 0 ? (
                  <span className="text-[10px] font-bold text-[#285943] uppercase tracking-wide">
                    Primary
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSetPrimary(idx)}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#285943] hover:underline"
                    title="Make primary photo"
                  >
                    <Star className="w-3 h-3" />
                    Primary
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleRemove(idx)}
                  aria-label={`Remove image ${idx + 1}`}
                  className="p-1 rounded text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-[#8A928C]">
          No custom photos added yet. Upload JPG, PNG, WebP, AVIF, or iPhone HEIC photos (auto-compressed), paste an image URL, or pick a studio preset below.
        </p>
      )}

      {/* Add via URL + Studio Presets */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-2 border-t border-[#E5E9E3]">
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
                  handleAddUrl();
                }
              }}
              placeholder="Paste image URL (https://...)"
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#E5E9E3] bg-white text-xs"
            />
          </div>
          <button
            type="button"
            onClick={handleAddUrl}
            className="px-3 py-1.5 rounded-lg border border-[#285943] text-[#285943] text-xs font-semibold hover:bg-[#EEF4ED]"
          >
            Add URL
          </button>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <span className="text-[11px] font-medium text-[#8A928C] shrink-0">Presets:</span>
          {STUDIO_PRESETS.map((preset) => (
            <button
              key={preset.url}
              type="button"
              onClick={() => appendImage(preset.url)}
              className="inline-flex items-center gap-1.5 pr-2 rounded-lg border border-[#E5E9E3] bg-white hover:border-[#285943] text-[11px] font-medium shrink-0 overflow-hidden"
              title={`Add ${preset.label} preset`}
            >
              <img src={preset.url} alt={preset.label} className="w-6 h-6 object-cover" />
              <span>{preset.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
