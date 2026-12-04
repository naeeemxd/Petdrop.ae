import React, { useId, useState } from 'react';
import { AlertCircle, Award, Link2, RotateCcw, Upload } from 'lucide-react';
import { uploadProductImage } from '../../services/apiClient';
import { prepareImageForUpload } from '../../utils/imageUpload';
import { BrandLogoMark } from '../common/BrandLogoMark';

interface BrandLogoFieldProps {
  brandName: string;
  logo: string;
  onChange: (nextLogo: string) => void;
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

export function BrandLogoField({
  brandName,
  logo,
  onChange,
  onNotify,
}: BrandLogoFieldProps) {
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
      const prepared = await prepareImageForUpload(file, {
        maxDimension: 800,
        maxOutputBytes: 450 * 1024,
      });
      const result = await uploadProductImage(prepared);
      onChange(result.url);
      onNotify('Brand icon uploaded.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Brand icon upload failed.';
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
      const msg = 'Enter a valid http(s):// icon URL or root-relative / path (max 500 chars).';
      setLocalError(msg);
      onNotify(msg, 'error');
      return;
    }
    onChange(clean);
    setUrlInput('');
    onNotify('Brand icon URL applied.');
  };

  return (
    <div className="rounded-xl border border-[#E5E9E3] bg-[#F6F3E9]/60 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Award className="w-4 h-4 text-[#285943]" />
          <span className="text-sm font-bold text-[#303A34]">Brand Icon / Logo</span>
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
            {uploading ? 'Optimizing & Uploading...' : 'Upload Brand Icon'}
          </label>
          {logo && (
            <button
              type="button"
              onClick={() => {
                setLocalError(null);
                onChange('');
                onNotify('Brand icon reset to monogram.', 'info');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E5E9E3] bg-white text-xs font-medium text-[#8A928C] hover:text-[#303A34]"
              title="Reset to default monogram"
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

      <div className="flex flex-col sm:flex-row gap-4 items-center sm:items-start">
        <div className="w-36 h-20 rounded-xl border border-[#E5E9E3] bg-white p-3 flex items-center justify-center shrink-0">
          <BrandLogoMark name={brandName || 'PetDrop Brand'} logo={logo || undefined} />
        </div>
        <div className="flex-1 w-full space-y-2 min-w-0">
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
                placeholder="Paste logo URL (https://...)"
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
          <p className="text-[11px] text-[#8A928C]">
            Upload PNG (transparent background recommended), JPG, WebP, AVIF, or iPhone HEIC. If none is uploaded, a clean brand monogram is shown.
          </p>
        </div>
      </div>
    </div>
  );
}
