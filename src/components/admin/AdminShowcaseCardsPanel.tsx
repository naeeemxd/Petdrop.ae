import React, { useId, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  ImagePlus,
  Layers,
  Link2,
  Palette,
  Pencil,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { HERO_MEDIA } from '../../data/seedCatalog';
import { uploadProductImage } from '../../services/apiClient';
import {
  adminDeleteShowcaseCard,
  adminUpsertShowcaseCard,
} from '../../services/firestoreService';
import type {
  Category,
  Product,
  ShowcaseCard,
  ShowcaseCardDomeSide,
  ShowcaseCardTheme,
} from '../../types/petdrop';
import { isSafeStorefrontUrl } from '../../utils/catalogHelpers';
import { prepareImageForUpload } from '../../utils/imageUpload';
import { SafeImage } from '../common/SafeImage';
import { ShowcaseCardTile } from '../home/CategoryShowcaseCards';

interface AdminShowcaseCardsPanelProps {
  showcaseCards: ShowcaseCard[];
  categories: Category[];
  products: Product[];
  onRefreshCatalog: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  onSaveCard?: (card: ShowcaseCard, isNew: boolean) => Promise<void>;
  onDeleteCard?: (cardId: string) => Promise<void>;
}

const STUDIO_IMAGE_PRESETS = [
  { label: 'Harness & Collar', url: HERO_MEDIA.harnessCollar },
  { label: 'Walking Gear', url: HERO_MEDIA.accessoriesStudio },
  { label: 'Ceramic Bowls', url: HERO_MEDIA.ceramicBowls },
  { label: 'Paw Balm', url: HERO_MEDIA.pawBalmTin },
  { label: 'Grooming Kit', url: HERO_MEDIA.groomingStudio },
  { label: 'Omega Drops', url: HERO_MEDIA.omegaDrops },
  { label: 'Dog Food', url: HERO_MEDIA.salmonDogFood },
  { label: 'Cat Food', url: HERO_MEDIA.indoorCatFood },
  { label: 'Cat Scratcher', url: HERO_MEDIA.catScratcher },
  { label: 'Water Fountain', url: HERO_MEDIA.waterFountain },
  { label: 'Dental Chews', url: HERO_MEDIA.dentalChews },
  { label: 'Treats', url: HERO_MEDIA.freezeDriedTreats },
];

function slugifyCardId(title: string): string {
  const clean = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return clean.length >= 2 ? `showcase-${clean}` : `showcase-${Date.now().toString().slice(-6)}`;
}

export function AdminShowcaseCardsPanel({
  showcaseCards,
  categories,
  products,
  onRefreshCatalog,
  onNotify,
  onSaveCard = adminUpsertShowcaseCard,
  onDeleteCard = adminDeleteShowcaseCard,
}: AdminShowcaseCardsPanelProps) {
  const formTopRef = useRef<HTMLFormElement | null>(null);
  const uploadInputId = useId();

  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [ctaLabel, setCtaLabel] = useState('Shop Now');
  const [destinationUrl, setDestinationUrl] = useState('/shop?category=cat-accessories');
  const [theme, setTheme] = useState<ShowcaseCardTheme>('amber');
  const [domeSide, setDomeSide] = useState<ShowcaseCardDomeSide>('left');
  const [images, setImages] = useState<string[]>([
    HERO_MEDIA.harnessCollar,
    HERO_MEDIA.accessoriesStudio,
    HERO_MEDIA.ceramicBowls,
  ]);
  const [displayOrder, setDisplayOrder] = useState(String(showcaseCards.length + 1));
  const [active, setActive] = useState(true);

  const [imageUrlInput, setImageUrlInput] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deletingCard, setDeletingCard] = useState<ShowcaseCard | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const destinationPresets = useMemo(() => {
    const catLinks = categories
      .filter((c) => c.active !== false)
      .map((c) => ({
        label: `Category: ${c.name}`,
        url: `/shop?category=${c.id}`,
      }));
    return [
      ...catLinks,
      { label: 'All Accessories', url: '/shop?type=accessory' },
      { label: 'Grooming & Coat Care', url: '/shop?type=grooming' },
      { label: 'Pet Food Only', url: '/shop?type=food' },
      { label: 'Supplements & Vitamins', url: '/shop?type=supplement' },
      { label: 'Pet Toys', url: '/shop?type=toy' },
      { label: 'Weekly Offers & Deals', url: '/shop?offers=true' },
      { label: 'Pet Care Hub', url: '/care' },
    ];
  }, [categories]);

  const imageChoices = useMemo(() => {
    const seen = new Set<string>();
    const list: { label: string; url: string }[] = [];
    for (const preset of STUDIO_IMAGE_PRESETS) {
      if (!seen.has(preset.url)) {
        seen.add(preset.url);
        list.push(preset);
      }
    }
    for (const prod of products) {
      const url = prod.images?.[0];
      if (url && !seen.has(url)) {
        seen.add(url);
        list.push({ label: prod.name.slice(0, 22), url });
      }
      if (list.length >= 24) break;
    }
    return list;
  }, [products]);

  const previewCard: ShowcaseCard = useMemo(
    () => ({
      id: editingCardId || 'preview-showcase-card',
      title: title.trim() || 'Your Showcase Title',
      subtitle: subtitle.trim() || 'Highlight tags · Subtitle',
      cta_label: ctaLabel.trim() || 'Shop Now',
      destination_url: destinationUrl.trim() || '/shop',
      theme,
      dome_side: domeSide,
      images: images.length > 0 ? images : [HERO_MEDIA.accessoriesStudio],
      display_order: Number(displayOrder) || 1,
      active,
    }),
    [editingCardId, title, subtitle, ctaLabel, destinationUrl, theme, domeSide, images, displayOrder, active],
  );

  const resetForm = () => {
    setEditingCardId(null);
    setTitle('');
    setSubtitle('');
    setCtaLabel('Shop Now');
    setDestinationUrl('/shop?category=cat-accessories');
    setTheme('amber');
    setDomeSide('left');
    setImages([HERO_MEDIA.harnessCollar, HERO_MEDIA.accessoriesStudio, HERO_MEDIA.ceramicBowls]);
    setDisplayOrder(String(showcaseCards.length + 1));
    setActive(true);
    setImageUrlInput('');
    setImageError(null);
  };

  const handleEditCard = (card: ShowcaseCard) => {
    setEditingCardId(card.id);
    setTitle(card.title);
    setSubtitle(card.subtitle || '');
    setCtaLabel(card.cta_label || 'Shop Now');
    setDestinationUrl(card.destination_url || '/shop');
    setTheme(card.theme === 'forest' ? 'forest' : 'amber');
    setDomeSide(card.dome_side === 'right' ? 'right' : 'left');
    setImages(card.images?.length ? card.images.slice(0, 3) : [HERO_MEDIA.accessoriesStudio]);
    setDisplayOrder(String(card.display_order || 1));
    setActive(card.active !== false);
    setImageError(null);
    formTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleToggleImage = (url: string) => {
    setImageError(null);
    setImages((prev) => {
      if (prev.includes(url)) {
        if (prev.length === 1) {
          onNotify('At least 1 showcase image is required.', 'info');
          return prev;
        }
        return prev.filter((item) => item !== url);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), url];
      }
      return [...prev, url];
    });
  };

  const handleAddImageUrl = () => {
    setImageError(null);
    const clean = imageUrlInput.trim();
    if (!isSafeStorefrontUrl(clean, 500)) {
      const msg = 'Enter a valid http(s):// URL or root-relative / path (max 500 chars).';
      setImageError(msg);
      onNotify(msg, 'error');
      return;
    }
    setImages((prev) => {
      if (prev.includes(clean)) return prev;
      return prev.length >= 3 ? [...prev.slice(1), clean] : [...prev, clean];
    });
    setImageUrlInput('');
    onNotify('Showcase photo added.', 'info');
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    setImageError(null);
    try {
      const prepared = await prepareImageForUpload(file);
      const result = await uploadProductImage(prepared);
      setImages((prev) =>
        prev.length >= 3 ? [...prev.slice(1), result.url] : [...prev, result.url],
      );
      onNotify('Showcase photo uploaded.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Image upload failed.';
      setImageError(msg);
      onNotify(msg, 'error');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    const trimmedCta = ctaLabel.trim();
    const trimmedDest = destinationUrl.trim();

    if (trimmedTitle.length < 2 || trimmedTitle.length > 80) {
      onNotify('Title must be between 2 and 80 characters.', 'error');
      return;
    }
    if (!trimmedCta || trimmedCta.length > 40) {
      onNotify('Button label must be between 1 and 40 characters.', 'error');
      return;
    }
    if (!isSafeStorefrontUrl(trimmedDest, 300)) {
      onNotify('Destination link must start with /, https://, or http://.', 'error');
      return;
    }
    if (images.length === 0) {
      onNotify('Please select or upload at least 1 showcase photo.', 'error');
      return;
    }

    const isNew = !editingCardId;
    const baseId = slugifyCardId(trimmedTitle);
    const resolvedId =
      editingCardId ||
      (showcaseCards.some((c) => c.id === baseId)
        ? `${baseId}-${Date.now().toString().slice(-4)}`
        : baseId);

    const parsedOrder = Number(displayOrder);
    const cardPayload: ShowcaseCard = {
      id: resolvedId,
      title: trimmedTitle,
      subtitle: subtitle.trim() || undefined,
      cta_label: trimmedCta,
      destination_url: trimmedDest,
      theme,
      dome_side: domeSide,
      images: images.slice(0, 3),
      display_order:
        Number.isFinite(parsedOrder) && parsedOrder >= 1
          ? Math.floor(parsedOrder)
          : showcaseCards.length + 1,
      active,
    };

    setSaving(true);
    try {
      await onSaveCard(cardPayload, isNew);
      onRefreshCatalog();
      onNotify(
        isNew
          ? `Added showcase card "${cardPayload.title}".`
          : `Updated showcase card "${cardPayload.title}".`,
      );
      resetForm();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save showcase card.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleCardActive = async (card: ShowcaseCard) => {
    try {
      const nextActive = card.active === false;
      await onSaveCard({ ...card, active: nextActive }, false);
      onRefreshCatalog();
      onNotify(
        nextActive
          ? `"${card.title}" is now visible on the Home Page.`
          : `"${card.title}" is now hidden from the Home Page.`,
        'info',
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update card visibility.', 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingCard) return;
    setDeletingBusy(true);
    try {
      await onDeleteCard(deletingCard.id);
      if (editingCardId === deletingCard.id) {
        resetForm();
      }
      const deletedTitle = deletingCard.title;
      setDeletingCard(null);
      onRefreshCatalog();
      onNotify(`Deleted showcase card "${deletedTitle}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete showcase card.', 'error');
    } finally {
      setDeletingBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Create / Customize Form + Live Preview */}
      <form
        ref={formTopRef}
        onSubmit={(e) => void handleSubmit(e)}
        className="bg-white border border-[#E5E9E3] rounded-xl p-6 space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E9E3] pb-4">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-[#E87A24]" />
            <div>
              <h2 className="font-bold text-base text-[#303A34]">
                {editingCardId ? 'Customize Showcase Card' : 'Add Home Showcase Card'}
              </h2>
              <p className="text-xs text-[#8A928C]">
                Customize the curved PetDrop highlight cards shown on the Home Page above Best Sellers.
              </p>
            </div>
          </div>
          {editingCardId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E9E3] text-xs font-semibold text-[#303A34] hover:bg-[#F6F3E9]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Cancel Edit &amp; New Card
            </button>
          )}
        </div>

        {/* Live Storefront Preview */}
        <div className="space-y-2">
          <p className="text-xs font-bold text-[#285943] uppercase tracking-wide">
            Live Home Page Card Preview
          </p>
          <div className="max-w-xl">
            <ShowcaseCardTile card={previewCard} previewOnly />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left Column: Text, Link & Layout Controls */}
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold block mb-1" htmlFor="showcase-title">
                  Card Title *
                </label>
                <input
                  id="showcase-title"
                  required
                  maxLength={80}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Dog Accessories"
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1" htmlFor="showcase-subtitle">
                  Top Highlight Tags
                </label>
                <input
                  id="showcase-subtitle"
                  maxLength={100}
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="e.g. Collars · Leashes · Bowls"
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold block mb-1" htmlFor="showcase-cta">
                  CTA Button Text *
                </label>
                <input
                  id="showcase-cta"
                  required
                  maxLength={40}
                  value={ctaLabel}
                  onChange={(e) => setCtaLabel(e.target.value)}
                  placeholder="e.g. Shop Gear"
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1" htmlFor="showcase-order">
                  Display Order
                </label>
                <input
                  id="showcase-order"
                  type="number"
                  min={1}
                  max={99}
                  value={displayOrder}
                  onChange={(e) => setDisplayOrder(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                />
              </div>
            </div>

            {/* Destination URL + Category Presets */}
            <div className="space-y-2 rounded-xl border border-[#E5E9E3] bg-[#F6F3E9]/55 p-3.5">
              <label className="text-xs font-semibold block text-[#303A34]" htmlFor="showcase-dest">
                Destination Link *
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  aria-label="Quick destination preset"
                  value={destinationPresets.some((p) => p.url === destinationUrl) ? destinationUrl : ''}
                  onChange={(e) => {
                    if (e.target.value) setDestinationUrl(e.target.value);
                  }}
                  className="px-3 py-2 rounded-lg border border-[#E5E9E3] bg-white text-xs font-semibold text-[#303A34]"
                >
                  <option value="">Choose category / page preset...</option>
                  {destinationPresets.map((preset) => (
                    <option key={preset.url} value={preset.url}>
                      {preset.label}
                    </option>
                  ))}
                </select>
                <input
                  id="showcase-dest"
                  required
                  maxLength={300}
                  value={destinationUrl}
                  onChange={(e) => setDestinationUrl(e.target.value)}
                  placeholder="/shop?category=cat-accessories"
                  className="px-3 py-2 rounded-lg border border-[#E5E9E3] bg-white text-xs font-mono"
                />
              </div>
              <p className="text-[11px] text-[#8A928C]">
                Pick a preset above or enter any storefront path (<code>/shop?...</code>) or <code>https://</code> link.
              </p>
            </div>

            {/* Palette & Curve Side Pickers */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <span className="text-xs font-semibold flex items-center gap-1.5 text-[#303A34]">
                  <Palette className="w-3.5 h-3.5 text-[#285943]" />
                  PetDrop Color Theme
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTheme('amber')}
                    className={`flex items-center gap-2 p-2.5 rounded-lg border text-left transition-all ${
                      theme === 'amber'
                        ? 'border-[#E87A24] bg-[#FBF1DA] ring-1 ring-[#E87A24]'
                        : 'border-[#E5E9E3] bg-white hover:border-[#E87A24]/60'
                    }`}
                  >
                    <span className="w-5 h-5 rounded-full bg-gradient-to-br from-[#C4580B] to-[#E87A24] shrink-0 border border-white shadow-xs" />
                    <span className="text-xs font-bold text-[#303A34]">Amber</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTheme('forest')}
                    className={`flex items-center gap-2 p-2.5 rounded-lg border text-left transition-all ${
                      theme === 'forest'
                        ? 'border-[#285943] bg-[#DDEBD9] ring-1 ring-[#285943]'
                        : 'border-[#E5E9E3] bg-white hover:border-[#285943]/60'
                    }`}
                  >
                    <span className="w-5 h-5 rounded-full bg-gradient-to-br from-[#1B4332] to-[#285943] shrink-0 border border-white shadow-xs" />
                    <span className="text-xs font-bold text-[#1F4A38]">Forest</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-semibold block text-[#303A34]">Curved Dome Side</span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDomeSide('left')}
                    className={`px-3 py-2.5 rounded-lg border text-xs font-bold transition-all ${
                      domeSide === 'left'
                        ? 'border-[#285943] bg-[#EEF4ED] text-[#285943]'
                        : 'border-[#E5E9E3] bg-white text-[#303A34] hover:border-[#285943]/60'
                    }`}
                  >
                    Left Curve
                  </button>
                  <button
                    type="button"
                    onClick={() => setDomeSide('right')}
                    className={`px-3 py-2.5 rounded-lg border text-xs font-bold transition-all ${
                      domeSide === 'right'
                        ? 'border-[#285943] bg-[#EEF4ED] text-[#285943]'
                        : 'border-[#E5E9E3] bg-white text-[#303A34] hover:border-[#285943]/60'
                    }`}
                  >
                    Right Curve
                  </button>
                </div>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
              />
              Show this card on the Home Page
            </label>
          </div>

          {/* Right Column: Up to 3 Showcase Photos */}
          <div className="rounded-xl border border-[#E5E9E3] bg-[#F6F3E9]/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ImagePlus className="w-4 h-4 text-[#285943]" />
                <span className="text-sm font-bold text-[#303A34]">
                  Showcase Photos ({images.length}/3 selected)
                </span>
              </div>
              <label
                htmlFor={uploadInputId}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#285943] text-white text-xs font-semibold hover:bg-[#1E4433] transition-colors ${
                  uploadingImage ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
                }`}
              >
                <input
                  id={uploadInputId}
                  type="file"
                  disabled={uploadingImage}
                  accept="image/*,.heic,.heif,.jpg,.jpeg,.png,.webp,.avif"
                  onChange={(e) => void handleUploadImage(e)}
                  className="sr-only"
                />
                <Upload className="w-3.5 h-3.5" />
                {uploadingImage ? 'Uploading...' : 'Upload Photo'}
              </label>
            </div>

            {imageError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                <span>{imageError}</span>
              </div>
            )}

            {/* Selected images strip */}
            <div className="flex flex-wrap gap-2.5">
              {images.map((url, idx) => (
                <div
                  key={`${url}-${idx}`}
                  className="relative w-20 h-20 rounded-xl overflow-hidden border-2 border-[#285943] bg-white shadow-xs group"
                >
                  <SafeImage src={url} alt={`Selected photo ${idx + 1}`} className="w-full h-full object-cover" />
                  <span className="absolute left-1 bottom-1 px-1.5 py-0.5 rounded bg-black/65 text-white text-[10px] font-bold">
                    #{idx + 1}
                  </span>
                  {images.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleToggleImage(url)}
                      aria-label={`Remove showcase photo ${idx + 1}`}
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-white/95 text-red-700 flex items-center justify-center shadow-xs hover:bg-red-50"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* URL paste */}
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Link2 className="w-3.5 h-3.5 text-[#8A928C] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="url"
                  value={imageUrlInput}
                  onChange={(e) => setImageUrlInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddImageUrl();
                    }
                  }}
                  placeholder="Paste photo URL (https://...)"
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#E5E9E3] bg-white text-xs"
                />
              </div>
              <button
                type="button"
                onClick={handleAddImageUrl}
                className="px-3 py-1.5 rounded-lg border border-[#285943] text-[#285943] text-xs font-semibold hover:bg-[#EEF4ED]"
              >
                Add URL
              </button>
            </div>

            {/* Studio & Product Presets */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-[#8A928C]">
                Tap photos below to include up to 3 in the card collage:
              </p>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-48 overflow-y-auto pr-1">
                {imageChoices.map((choice) => {
                  const selected = images.includes(choice.url);
                  return (
                    <button
                      key={choice.url}
                      type="button"
                      onClick={() => handleToggleImage(choice.url)}
                      className={`flex items-center gap-1.5 p-1.5 rounded-lg border text-left transition-all ${
                        selected
                          ? 'border-[#285943] bg-[#EEF4ED] text-[#285943]'
                          : 'border-[#E5E9E3] bg-white hover:border-[#285943]/60'
                      }`}
                    >
                      <SafeImage
                        src={choice.url}
                        alt={choice.label}
                        className="w-7 h-7 rounded object-cover shrink-0"
                      />
                      <span className="text-[11px] font-semibold line-clamp-2 leading-tight">
                        {choice.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-[#E5E9E3]">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-lg bg-[#285943] text-white text-xs font-bold hover:bg-[#1E4433] disabled:opacity-50"
          >
            {saving
              ? 'Saving Card...'
              : editingCardId
                ? 'Save Card Changes'
                : 'Add Showcase Card to Home'}
          </button>
        </div>
      </form>

      {/* Existing Cards Management Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#285943]" />
            <h3 className="font-bold text-sm text-[#303A34]">
              Configured Home Showcase Cards ({showcaseCards.length})
            </h3>
          </div>
          <span className="text-xs text-[#8A928C]">
            {showcaseCards.filter((c) => c.active !== false).length} visible on Home Page
          </span>
        </div>

        {showcaseCards.length === 0 ? (
          <div className="bg-white border border-[#E5E9E3] rounded-xl p-8 text-center text-xs text-[#8A928C]">
            No showcase cards configured yet. Use the editor above to add your first curved showcase card.
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {showcaseCards.map((card) => (
              <div
                key={card.id}
                className="bg-white border border-[#E5E9E3] rounded-xl p-4 space-y-3"
              >
                <div className={card.active === false ? 'opacity-55' : ''}>
                  <ShowcaseCardTile card={card} previewOnly />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#F6F3E9] text-[#303A34]">
                      Order #{card.display_order}
                    </span>
                    <span className="text-[11px] font-semibold text-[#8A928C] truncate max-w-[200px]">
                      {card.destination_url}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleToggleCardActive(card)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold ${
                        card.active === false
                          ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                          : 'border-[#E5E9E3] bg-white text-[#285943] hover:bg-[#EEF4ED]'
                      }`}
                    >
                      {card.active === false ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          Hidden
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          Visible
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEditCard(card)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E5E9E3] text-xs font-semibold text-[#303A34] hover:border-[#285943]"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Customize
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingCard(card)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {deletingCard && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-showcase-heading"
            className="bg-white rounded-2xl border border-[#E5E9E3] max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="delete-showcase-heading" className="text-lg font-bold text-[#303A34]">
                  Delete Showcase Card?
                </h3>
                <p className="text-xs text-[#8A928C] mt-1">
                  Remove <strong>{deletingCard.title}</strong> from the Home Page? You can recreate it anytime.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeletingCard(null)}
                aria-label="Close confirmation"
                className="p-1 text-[#8A928C] hover:text-[#303A34]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingCard(null)}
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
                {deletingBusy ? 'Deleting...' : 'Delete Card'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
