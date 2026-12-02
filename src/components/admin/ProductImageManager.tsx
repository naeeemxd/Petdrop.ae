import React, { useRef, useState } from 'react';
import { ImagePlus, Link2, Star, Trash2, Upload } from 'lucide-react';
import { HERO_MEDIA } from '../../data/seedCatalog';
import { uploadProductImage } from '../../services/apiClient';
import { SafeImage } from '../common/SafeImage';

const MAX_IMAGES = 10;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);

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

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}.`));
    reader.readAsDataURL(file);
  });
}

export function ProductImageManager({
  images,
  onChange,
  onNotify,
}: ProductImageManagerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [urlInput, setUrlInput] = useState('');
  const [uploading, setUploading] = useState(false);

  const appendImage = (url: string) => {
    if (images.length >= MAX_IMAGES) {
      onNotify(`Maximum of ${MAX_IMAGES} images per product reached.`, 'error');
      return;
    }
    if (images.includes(url)) {
      onNotify('This image is already attached to the product.', 'info');
      return;
    }
    onChange([...images, url]);
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList);
    const remainingSlots = MAX_IMAGES - images.length;
    if (remainingSlots <= 0) {
      onNotify(`Maximum of ${MAX_IMAGES} images per product reached.`, 'error');
      e.target.value = '';
      return;
    }

    setUploading(true);
    const uploadedUrls: string[] = [];

    try {
      for (const file of files.slice(0, remainingSlots)) {
        if (!ALLOWED_MIMES.has(file.type.toLowerCase())) {
          onNotify(`${file.name}: only JPG, PNG, WebP, or AVIF images are allowed.`, 'error');
          continue;
        }
        if (file.size <= 0 || file.size > MAX_FILE_BYTES) {
          onNotify(`${file.name}: image must be 5 MB or smaller.`, 'error');
          continue;
        }
        const contentBase64 = await readFileAsDataUrl(file);
        const result = await uploadProductImage({
          file_name: file.name,
          file_mime: file.type,
          content_base64: contentBase64,
        });
        uploadedUrls.push(result.url);
      }

      if (uploadedUrls.length > 0) {
        onChange([...images, ...uploadedUrls].slice(0, MAX_IMAGES));
        onNotify(
          uploadedUrls.length === 1
            ? 'Product image uploaded.'
            : `${uploadedUrls.length} product images uploaded.`,
        );
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Image upload failed.', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleAddUrl = () => {
    const clean = urlInput.trim();
    if (!isSafeImageUrl(clean)) {
      onNotify('Enter a valid http(s):// image URL or root-relative / path.', 'error');
      return;
    }
    appendImage(clean);
    setUrlInput('');
  };

  const handleSetPrimary = (index: number) => {
    if (index === 0 || index >= images.length) return;
    const chosen = images[index];
    const next = [chosen, ...images.filter((_, i) => i !== index)];
    onChange(next);
  };

  const handleRemove = (index: number) => {
    onChange(images.filter((_, i) => i !== index));
  };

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
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,image/avif"
            onChange={(e) => void handleFilesSelected(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading || images.length >= MAX_IMAGES}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#285943] text-white text-xs font-semibold hover:bg-[#1E4433] disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" />
            {uploading ? 'Uploading...' : 'Upload Image File'}
          </button>
        </div>
      </div>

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
          No custom photos added yet. Upload JPG/PNG/WebP/AVIF files (max 5 MB), paste an image URL, or pick a studio preset below.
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
