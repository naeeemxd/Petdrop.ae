export interface PreparedImagePayload {
  file_name: string;
  file_mime: string;
  content_base64: string;
}

export interface PrepareImageOptions {
  maxDimension?: number;
  maxRawBytes?: number;
  maxOutputBytes?: number;
}

const DEFAULT_MAX_DIMENSION = 1280;
const DEFAULT_MAX_RAW_BYTES = 25 * 1024 * 1024; // 25 MB raw photo limit (covers iPhone ProRAW/HEIC)
const DEFAULT_MAX_OUTPUT_BYTES = 650 * 1024; // ~650 KB compressed binary (~870 KB base64)

const DIRECT_SERVER_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/png',
  'image/webp',
  'image/avif',
]);

const EXT_TO_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.jfif': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
};

function getLowerExt(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot >= 0 ? fileName.slice(dot).toLowerCase() : '';
}

function normalizeMime(rawMime: string, fileName: string): string {
  const lower = rawMime.trim().toLowerCase();
  if (lower === 'image/jpg' || lower === 'image/pjpeg') return 'image/jpeg';
  if (lower) return lower;
  return EXT_TO_MIME[getLowerExt(fileName)] || '';
}

export function isSupportedImageCandidate(file: Pick<File, 'name' | 'type'>): boolean {
  const mime = normalizeMime(file.type || '', file.name || '');
  if (mime.startsWith('image/')) return true;
  const ext = getLowerExt(file.name || '');
  return ext in EXT_TO_MIME;
}

function isHeicLike(mime: string, fileName: string): boolean {
  const ext = getLowerExt(fileName);
  return (
    mime === 'image/heic' ||
    mime === 'image/heif' ||
    mime === 'image/heic-sequence' ||
    mime === 'image/heif-sequence' ||
    ext === '.heic' ||
    ext === '.heif'
  );
}

function replaceExtension(fileName: string, newExt: string): string {
  const clean = (fileName || 'image').trim() || 'image';
  const dot = clean.lastIndexOf('.');
  const base = dot > 0 ? clean.slice(0, dot) : clean;
  return `${base}${newExt}`;
}

export function readFileAsDataUrl(file: Blob, fileName = 'file'): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Failed to read ${fileName}.`));
    reader.readAsDataURL(file);
  });
}

function estimateBase64Bytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  return Math.floor((base64.length * 3) / 4);
}

interface DecodedSource {
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, targetW: number, targetH: number) => void;
  cleanup: () => void;
}

function hasCanvas2dSupport(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const probe = document.createElement('canvas');
    return typeof probe.getContext === 'function' && Boolean(probe.getContext('2d'));
  } catch {
    return false;
  }
}

async function decodeImageSource(file: File): Promise<DecodedSource> {
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' && typeof Image !== 'undefined') {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const element = new Image();
        const timer = setTimeout(() => reject(new Error('Image decode timed out')), 12_000);
        element.onload = () => {
          clearTimeout(timer);
          resolve(element);
        };
        element.onerror = () => {
          clearTimeout(timer);
          reject(new Error('Image decode failed'));
        };
        element.src = objectUrl;
      });
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      if (width > 0 && height > 0) {
        return {
          width,
          height,
          draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
          cleanup: () => URL.revokeObjectURL(objectUrl),
        };
      }
      URL.revokeObjectURL(objectUrl);
    } catch {
      URL.revokeObjectURL(objectUrl);
    }
  }

  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    return {
      width: bitmap.width,
      height: bitmap.height,
      draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
      cleanup: () => bitmap.close?.(),
    };
  }

  throw new Error('Browser cannot decode this image format.');
}

function encodeCanvas(
  source: DecodedSource,
  targetW: number,
  targetH: number,
  mime: string,
  quality?: number,
): string {
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.');
  }
  if (mime === 'image/jpeg') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
  }
  source.draw(ctx, targetW, targetH);
  return canvas.toDataURL(mime, quality);
}

/**
 * Normalizes, resizes, and compresses desktop & mobile photos (including iPhone HEIC/HEIF
 * on iOS Safari and multi-MB camera images) before uploading to the server.
 */
export async function prepareImageForUpload(
  file: File,
  options: PrepareImageOptions = {},
): Promise<PreparedImagePayload> {
  const maxDimension = options.maxDimension ?? DEFAULT_MAX_DIMENSION;
  const maxRawBytes = options.maxRawBytes ?? DEFAULT_MAX_RAW_BYTES;
  const maxOutputBytes = options.maxOutputBytes ?? DEFAULT_MAX_OUTPUT_BYTES;

  if (!file || file.size <= 0) {
    throw new Error('Selected file is empty.');
  }
  if (file.size > maxRawBytes) {
    throw new Error(
      `${file.name}: file is too large (max ${Math.round(maxRawBytes / (1024 * 1024))} MB).`,
    );
  }
  if (!isSupportedImageCandidate(file)) {
    throw new Error(`${file.name}: please select an image file (JPG, PNG, WebP, AVIF, or HEIC).`);
  }

  const normalizedMime = normalizeMime(file.type || '', file.name || '');

  // If environment lacks Canvas 2D (e.g., jsdom/headless), pass through small server-compatible images directly
  if (!hasCanvas2dSupport()) {
    if (isHeicLike(normalizedMime, file.name)) {
      throw new Error(
        `${file.name}: HEIC/HEIF photo cannot be converted in this browser. Convert to JPG/PNG, upload from iPhone Safari, or set iPhone Camera → Formats → Most Compatible.`,
      );
    }
    if (DIRECT_SERVER_MIMES.has(normalizedMime) && file.size <= 5 * 1024 * 1024) {
      const contentBase64 = await readFileAsDataUrl(file, file.name);
      return {
        file_name: file.name,
        file_mime: normalizedMime === 'image/jpg' || normalizedMime === 'image/pjpeg' ? 'image/jpeg' : normalizedMime,
        content_base64: contentBase64,
      };
    }
    throw new Error(`${file.name}: image conversion requires Canvas 2D support.`);
  }

  let source: DecodedSource | null = null;
  try {
    source = await decodeImageSource(file);

    const longestSide = Math.max(source.width, source.height);
    const initialScale = longestSide > maxDimension ? maxDimension / longestSide : 1;
    let targetW = Math.max(1, Math.round(source.width * initialScale));
    let targetH = Math.max(1, Math.round(source.height * initialScale));

    // Preserve PNG when original is PNG and stays compact; otherwise convert to JPEG (handles HEIC, large photos, etc.)
    if (normalizedMime === 'image/png') {
      const pngDataUrl = encodeCanvas(source, targetW, targetH, 'image/png');
      if (estimateBase64Bytes(pngDataUrl) <= maxOutputBytes) {
        return {
          file_name: replaceExtension(file.name, '.png'),
          file_mime: 'image/png',
          content_base64: pngDataUrl,
        };
      }
    }

    const attempts: { scale: number; quality: number }[] = [
      { scale: 1, quality: 0.85 },
      { scale: 1, quality: 0.72 },
      { scale: 0.78, quality: 0.7 },
      { scale: 0.6, quality: 0.62 },
    ];

    let bestDataUrl = '';
    for (const attempt of attempts) {
      const w = Math.max(1, Math.round(targetW * attempt.scale));
      const h = Math.max(1, Math.round(targetH * attempt.scale));
      const candidate = encodeCanvas(source, w, h, 'image/jpeg', attempt.quality);
      bestDataUrl = candidate;
      if (estimateBase64Bytes(candidate) <= maxOutputBytes) {
        break;
      }
    }

    if (!bestDataUrl || estimateBase64Bytes(bestDataUrl) > 5 * 1024 * 1024) {
      throw new Error(`${file.name}: compressed image is still larger than 5 MB.`);
    }

    return {
      file_name: replaceExtension(file.name, '.jpg'),
      file_mime: 'image/jpeg',
      content_base64: bestDataUrl,
    };
  } catch (err) {
    if (isHeicLike(normalizedMime, file.name)) {
      throw new Error(
        `${file.name}: HEIC/HEIF photo cannot be converted in this browser. Convert to JPG/PNG, upload from iPhone Safari, or set iPhone Camera → Formats → Most Compatible.`,
      );
    }
    if (DIRECT_SERVER_MIMES.has(normalizedMime) && file.size <= 5 * 1024 * 1024) {
      const fallbackUrl = await readFileAsDataUrl(file, file.name);
      return {
        file_name: file.name,
        file_mime: normalizedMime === 'image/jpg' || normalizedMime === 'image/pjpeg' ? 'image/jpeg' : normalizedMime,
        content_base64: fallbackUrl,
      };
    }
    throw err instanceof Error ? err : new Error(`${file.name}: failed to process image.`);
  } finally {
    source?.cleanup();
  }
}
