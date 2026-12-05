import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Clock,
  Eye,
  EyeOff,
  HeartHandshake,
  ImagePlus,
  LayoutTemplate,
  Link2,
  Megaphone,
  PawPrint,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { HERO_MEDIA } from '../../data/seedCatalog';
import { uploadProductImage } from '../../services/apiClient';
import { adminDeleteBanner, adminUpsertBanner } from '../../services/firestoreService';
import type { Banner, BannerPlacement, Category, Product } from '../../types/petdrop';
import { isSafeStorefrontUrl } from '../../utils/catalogHelpers';
import { prepareImageForUpload } from '../../utils/imageUpload';
import { SafeImage } from '../common/SafeImage';

type ManageablePlacement = Exclude<BannerPlacement, 'section_marker'>;

interface AdminHomeSectionsPanelProps {
  banners: Banner[];
  categories: Category[];
  products: Product[];
  onRefreshCatalog: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  onSaveBanner?: (banner: Banner, isNew: boolean) => Promise<void>;
  onDeleteBanner?: (bannerId: string) => Promise<void>;
  initialSection?: 'all' | ManageablePlacement;
  lockedPlacement?: ManageablePlacement;
  heroScrollSeconds?: number;
  onSaveHeroScrollSeconds?: (seconds: number) => Promise<void>;
  canEditScrollTiming?: boolean;
}

const SECTION_META: Record<
  ManageablePlacement,
  {
    label: string;
    shortLabel: string;
    helper: string;
    defaultHeadline: string;
    defaultDescription: string;
    defaultCta: string;
    defaultDest: string;
    defaultImage: string;
    badgeClass: string;
  }
> = {
  hero_slide: {
    label: 'Hero Slider Image',
    shortLabel: 'Hero Images',
    helper:
      'Full-bleed Home Page hero background photos that automatically glide side-by-side.',
    defaultHeadline: 'Sunlit Home Hero Slide',
    defaultDescription: 'Golden Retriever dog and cat in sunlit UAE home',
    defaultCta: '',
    defaultDest: '/shop',
    defaultImage: HERO_MEDIA.heroMain,
    badgeClass: 'bg-[#285943]/10 text-[#1F4A38] border-[#285943]/30',
  },
  weekly_deals: {
    label: 'Weekly Deals Card',
    shortLabel: 'Weekly Deals',
    helper: 'Orange promotional offer card shown above Starter Bundles with optional countdown timer.',
    defaultHeadline: 'Weekly Deals – Up to 30% off',
    defaultDescription: '',
    defaultCta: 'Shop Weekly Offers',
    defaultDest: '/shop?offers=true',
    defaultImage: HERO_MEDIA.salmonDogFood,
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-200',
  },
  subscribe_save: {
    label: 'Subscribe & Save',
    shortLabel: 'Subscribe & Save',
    helper: 'Forest-green recurring food subscription card shown next to Weekly Deals.',
    defaultHeadline: 'Subscribe & Save 10%',
    defaultDescription: 'on recurring food orders',
    defaultCta: 'Explore Food Subscriptions',
    defaultDest: '/shop?type=food',
    defaultImage: HERO_MEDIA.portraitCat,
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-200',
  },
  homepage_promo: {
    label: 'Clinical Pet Wellness & Prescription Care',
    shortLabel: 'Clinical Wellness',
    helper: 'Clinical care & veterinary wellness banner shown beside Track Your Order.',
    defaultHeadline: 'Clinical Pet Wellness & Prescription Care',
    defaultDescription:
      'Authentic manufacturer-sealed supplements, dermatology shampoos, and pharmacist-reviewed veterinary care across all seven Emirates.',
    defaultCta: 'Explore Pet Care',
    defaultDest: '/care',
    defaultImage: HERO_MEDIA.promoVet,
    badgeClass: 'bg-[#EEF4ED] text-[#1F4A38] border-[#CEDDCF]',
  },
  pet_care_tip: {
    label: 'Pet Care Tips for the UAE',
    shortLabel: 'Pet Care Tips',
    helper: 'Article & care guide cards displayed under "Pet Care Tips for the UAE".',
    defaultHeadline: 'Desert Summer Hydration Guide for Dogs',
    defaultDescription: '',
    defaultCta: 'Read More',
    defaultDest: '/care',
    defaultImage: HERO_MEDIA.portraitDog,
    badgeClass: 'bg-sky-50 text-sky-900 border-sky-200',
  },
  announcement: {
    label: 'Top Announcement Bar',
    shortLabel: 'Announcement',
    helper: 'Top header notice strip shown above navigation across the store.',
    defaultHeadline:
      'Complimentary UAE delivery on orders above AED 150 · Same-day Dubai dispatch before 3 PM',
    defaultDescription: '',
    defaultCta: 'Shop Now',
    defaultDest: '/shop',
    defaultImage: '',
    badgeClass: 'bg-stone-100 text-stone-800 border-stone-200',
  },
};

const SECTION_TABS: Array<{ id: 'all' | ManageablePlacement; label: string }> = [
  { id: 'all', label: 'All Sections' },
  { id: 'hero_slide', label: 'Hero Slider' },
  { id: 'weekly_deals', label: 'Weekly Deals' },
  { id: 'subscribe_save', label: 'Subscribe & Save' },
  { id: 'homepage_promo', label: 'Clinical Pet Wellness' },
  { id: 'pet_care_tip', label: 'Pet Care Tips (UAE)' },
  { id: 'announcement', label: 'Announcement Bar' },
];

const STUDIO_IMAGE_PRESETS = [
  { label: 'Hero Pets Home', url: HERO_MEDIA.heroMain },
  { label: 'Hero Patio Morning', url: HERO_MEDIA.heroPetsMorning },
  { label: 'Hero Cozy Cat Villa', url: HERO_MEDIA.heroCatSunlit },
  { label: 'Dog Portrait', url: HERO_MEDIA.portraitDog },
  { label: 'Cat Portrait', url: HERO_MEDIA.portraitCat },
  { label: 'Vet Care Banner', url: HERO_MEDIA.promoVet },
  { label: 'Dog Food', url: HERO_MEDIA.salmonDogFood },
  { label: 'Cat Food', url: HERO_MEDIA.indoorCatFood },
  { label: 'Supplements', url: HERO_MEDIA.wellnessStudio },
  { label: 'Omega Drops', url: HERO_MEDIA.omegaDrops },
  { label: 'Joint Chews', url: HERO_MEDIA.jointProbioticJar },
  { label: 'Grooming Kit', url: HERO_MEDIA.groomingStudio },
  { label: 'Paw Balm', url: HERO_MEDIA.pawBalmTin },
  { label: 'Harness & Collar', url: HERO_MEDIA.harnessCollar },
];

function buildBannerId(placement: ManageablePlacement, headline: string): string {
  const prefixMap: Record<ManageablePlacement, string> = {
    hero_slide: 'hero-slide',
    weekly_deals: 'banner-weekly-deals',
    subscribe_save: 'banner-subscribe-save',
    homepage_promo: 'banner-promo',
    pet_care_tip: 'tip',
    announcement: 'banner-announcement',
  };
  const slug = headline
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const suffix = Date.now().toString().slice(-5);
  return slug ? `${prefixMap[placement]}-${slug}-${suffix}` : `${prefixMap[placement]}-${suffix}`;
}

export function AdminHomeSectionsPanel({
  banners,
  categories,
  products,
  onRefreshCatalog,
  onNotify,
  onSaveBanner = adminUpsertBanner,
  onDeleteBanner = adminDeleteBanner,
  initialSection = 'all',
  lockedPlacement,
  heroScrollSeconds = 3,
  onSaveHeroScrollSeconds,
  canEditScrollTiming = true,
}: AdminHomeSectionsPanelProps) {
  const formTopRef = useRef<HTMLFormElement | null>(null);
  const uploadInputId = useId();

  const effectiveDefaultPlacement: ManageablePlacement =
    lockedPlacement || (initialSection !== 'all' ? initialSection : 'weekly_deals');

  const manageableBanners = useMemo(
    () =>
      banners
        .filter((b): b is Banner & { placement: ManageablePlacement } => b.placement !== 'section_marker')
        .sort(
          (a, b) =>
            (a.display_order ?? 99) - (b.display_order ?? 99) ||
            a.headline.localeCompare(b.headline),
        ),
    [banners],
  );

  const [sectionFilter, setSectionFilter] = useState<'all' | ManageablePlacement>(
    lockedPlacement || initialSection,
  );
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);

  const [placement, setPlacement] = useState<ManageablePlacement>(effectiveDefaultPlacement);
  const [headline, setHeadline] = useState('');
  const [description, setDescription] = useState(SECTION_META[effectiveDefaultPlacement].defaultDescription);
  const [ctaLabel, setCtaLabel] = useState(SECTION_META[effectiveDefaultPlacement].defaultCta);
  const [destinationUrl, setDestinationUrl] = useState(SECTION_META[effectiveDefaultPlacement].defaultDest);
  const [image, setImage] = useState(SECTION_META[effectiveDefaultPlacement].defaultImage);
  const [displayOrder, setDisplayOrder] = useState(() => {
    const initialCount = banners.filter((b) => b.placement === effectiveDefaultPlacement).length;
    return String(initialCount + 1);
  });
  const [secondaryCtaEnabled, setSecondaryCtaEnabled] = useState(true);
  const [active, setActive] = useState(true);

  const [scrollSecondsInput, setScrollSecondsInput] = useState(String(heroScrollSeconds));
  const [savingScrollTiming, setSavingScrollTiming] = useState(false);

  useEffect(() => {
    setScrollSecondsInput(String(heroScrollSeconds));
  }, [heroScrollSeconds]);

  const [imageUrlInput, setImageUrlInput] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deletingBanner, setDeletingBanner] = useState<Banner | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const meta = SECTION_META[placement];

  const destinationPresets = useMemo(() => {
    const catLinks = categories
      .filter((c) => c.active !== false)
      .map((c) => ({
        label: `Category: ${c.name}`,
        url: `/shop?category=${c.id}`,
      }));
    return [
      { label: 'Weekly Offers & Deals', url: '/shop?offers=true' },
      { label: 'Pet Food & Subscriptions', url: '/shop?type=food' },
      { label: 'Pet Care & Clinical Hub', url: '/care' },
      { label: 'Supplements & Vitamins', url: '/shop?type=supplement' },
      { label: 'All Store Products', url: '/shop' },
      ...catLinks,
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

  const applyPlacementDefaults = (nextPlacement: ManageablePlacement) => {
    const nextMeta = SECTION_META[nextPlacement];
    const countInPlacement = manageableBanners.filter((b) => b.placement === nextPlacement).length;
    setPlacement(nextPlacement);
    setHeadline('');
    setDescription(nextMeta.defaultDescription);
    setCtaLabel(nextMeta.defaultCta);
    setDestinationUrl(nextMeta.defaultDest);
    setImage(nextMeta.defaultImage);
    setDisplayOrder(String(countInPlacement + 1));
    setSecondaryCtaEnabled(true);
    setActive(true);
    setImageUrlInput('');
    setImageError(null);
  };

  const resetForm = (targetPlacement: ManageablePlacement = placement) => {
    setEditingBannerId(null);
    applyPlacementDefaults(targetPlacement);
  };

  const handleStartAddInSection = (targetPlacement: ManageablePlacement) => {
    setSectionFilter(targetPlacement);
    setEditingBannerId(null);
    applyPlacementDefaults(targetPlacement);
    formTopRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  };

  const handleEditBanner = (banner: Banner & { placement: ManageablePlacement }) => {
    setEditingBannerId(banner.id);
    setPlacement(banner.placement);
    setHeadline(banner.headline);
    setDescription(banner.description || '');
    setCtaLabel(banner.cta_label || SECTION_META[banner.placement].defaultCta);
    setDestinationUrl(banner.destination_url || SECTION_META[banner.placement].defaultDest);
    setImage(banner.image || SECTION_META[banner.placement].defaultImage);
    setDisplayOrder(String(banner.display_order ?? 1));
    setSecondaryCtaEnabled(banner.secondary_cta_enabled !== false);
    setActive(banner.active !== false);
    setImageUrlInput('');
    setImageError(null);
    formTopRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  };

  const handleSetImageUrl = () => {
    setImageError(null);
    const clean = imageUrlInput.trim();
    if (!isSafeStorefrontUrl(clean, 500)) {
      const msg = 'Enter a valid http(s):// URL or root-relative / path (max 500 chars).';
      setImageError(msg);
      onNotify(msg, 'error');
      return;
    }
    setImage(clean);
    setImageUrlInput('');
    onNotify('Card photo updated.', 'info');
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    setImageError(null);
    try {
      const prepared = await prepareImageForUpload(file);
      const result = await uploadProductImage(prepared);
      setImage(result.url);
      onNotify('Card photo uploaded.');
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
    const trimmedHeadline = headline.trim();
    const trimmedDesc = description.trim();
    const trimmedCta = ctaLabel.trim();
    const trimmedDest = destinationUrl.trim();
    const trimmedImage = placement === 'announcement' ? '' : image.trim();

    if (trimmedHeadline.length < 2 || trimmedHeadline.length > 160) {
      onNotify('Headline must be between 2 and 160 characters.', 'error');
      return;
    }
    if (placement === 'hero_slide' && !trimmedImage) {
      const msg = 'Please upload, select, or paste an image URL for the Hero slide.';
      setImageError(msg);
      onNotify(msg, 'error');
      return;
    }
    if (trimmedDest && !isSafeStorefrontUrl(trimmedDest, 300)) {
      onNotify('Destination link must start with /, https://, or http://.', 'error');
      return;
    }
    if (trimmedImage && !isSafeStorefrontUrl(trimmedImage, 500)) {
      onNotify('Image URL must start with /, https://, or http://.', 'error');
      return;
    }

    const isNew = !editingBannerId;
    const resolvedId = editingBannerId || buildBannerId(placement, trimmedHeadline);
    const parsedOrder = Number(displayOrder);
    const showSecondaryOption = placement === 'weekly_deals' || placement === 'homepage_promo';

    const payload: Banner = {
      id: resolvedId,
      placement,
      headline: trimmedHeadline,
      description: trimmedDesc || undefined,
      cta_label: trimmedCta || undefined,
      destination_url: trimmedDest || meta.defaultDest,
      image: trimmedImage || undefined,
      display_order:
        Number.isFinite(parsedOrder) && parsedOrder >= 0 ? Math.floor(parsedOrder) : 1,
      secondary_cta_enabled: showSecondaryOption ? secondaryCtaEnabled : undefined,
      active,
    };

    setSaving(true);
    try {
      await onSaveBanner(payload, isNew);
      onRefreshCatalog();
      onNotify(
        isNew
          ? `Added "${payload.headline}" to ${meta.shortLabel}.`
          : `Updated "${payload.headline}".`,
      );
      resetForm(placement);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save Home Page item.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleVisible = async (banner: Banner & { placement: ManageablePlacement }) => {
    try {
      const nextActive = banner.active === false;
      await onSaveBanner({ ...banner, active: nextActive }, false);
      onRefreshCatalog();
      onNotify(
        nextActive
          ? `"${banner.headline}" is now visible on the Home Page.`
          : `"${banner.headline}" is now hidden from the Home Page.`,
        'info',
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update visibility.', 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingBanner) return;
    setDeletingBusy(true);
    try {
      await onDeleteBanner(deletingBanner.id);
      if (editingBannerId === deletingBanner.id) {
        resetForm(placement);
      }
      const deletedTitle = deletingBanner.headline;
      setDeletingBanner(null);
      onRefreshCatalog();
      onNotify(`Deleted "${deletedTitle}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete item.', 'error');
    } finally {
      setDeletingBusy(false);
    }
  };

  const handleSaveTiming = async (secondsToSave?: number) => {
    if (!onSaveHeroScrollSeconds) return;
    const raw = typeof secondsToSave === 'number' ? secondsToSave : Number(scrollSecondsInput);
    if (!Number.isFinite(raw) || raw < 1 || raw > 30) {
      onNotify('Hero auto-scroll timing must be between 1 and 30 seconds.', 'error');
      return;
    }
    const cleanSeconds = Math.round(raw);
    setScrollSecondsInput(String(cleanSeconds));
    setSavingScrollTiming(true);
    try {
      await onSaveHeroScrollSeconds(cleanSeconds);
      onNotify(`Hero auto-scroll timing updated to ${cleanSeconds} second${cleanSeconds === 1 ? '' : 's'}.`);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to save hero auto-scroll timing.',
        'error',
      );
    } finally {
      setSavingScrollTiming(false);
    }
  };

  const visibleFilteredBanners = useMemo(() => {
    if (sectionFilter === 'all') return manageableBanners;
    return manageableBanners.filter((b) => b.placement === sectionFilter);
  }, [manageableBanners, sectionFilter]);

  const showScrollTimingControls =
    Boolean(onSaveHeroScrollSeconds) &&
    (lockedPlacement === 'hero_slide' || sectionFilter === 'hero_slide' || placement === 'hero_slide');

  const previewHeadline = headline.trim() || meta.defaultHeadline;
  const previewDescription = description.trim() || meta.defaultDescription;
  const previewCta = ctaLabel.trim() || meta.defaultCta;
  const previewImage = image.trim() || meta.defaultImage;

  return (
    <div className="space-y-6">
      {/* Top Section Header + Filter Pills */}
      <div className="bg-white border border-[#E5E9E3] rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {lockedPlacement === 'hero_slide' ? (
              <ImagePlus className="w-5 h-5 text-[#285943]" />
            ) : (
              <LayoutTemplate className="w-5 h-5 text-[#285943]" />
            )}
            <div>
              <h2 className="font-bold text-base text-[#303A34]">
                {lockedPlacement === 'hero_slide'
                  ? 'Hero Banner Images & Auto-Scroll Train'
                  : 'Home Page Hero Slider, Promos & UAE Pet Care Tips'}
              </h2>
              <p className="text-xs text-[#8A928C]">
                {lockedPlacement === 'hero_slide'
                  ? 'Add, edit, reorder, hide, or delete the full-bleed Hero images and customize how fast they slide.'
                  : 'Customize the auto-sliding Hero photos, Weekly Deals, Subscribe & Save, Clinical Wellness, and Pet Care Tips.'}
              </p>
            </div>
          </div>
          {!lockedPlacement && sectionFilter !== 'all' && (
            <button
              type="button"
              onClick={() => handleStartAddInSection(sectionFilter)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#E87A24] text-white text-xs font-bold hover:bg-[#d56c1b]"
            >
              <Plus className="w-3.5 h-3.5" />
              Add to {SECTION_META[sectionFilter].shortLabel}
            </button>
          )}
        </div>

        {!lockedPlacement && (
          <div role="tablist" aria-label="Filter home sections" className="flex flex-wrap gap-2">
            {SECTION_TABS.map((tabItem) => {
              const count =
                tabItem.id === 'all'
                  ? manageableBanners.length
                  : manageableBanners.filter((b) => b.placement === tabItem.id).length;
              const visibleCount =
                tabItem.id === 'all'
                  ? manageableBanners.filter((b) => b.active !== false).length
                  : manageableBanners.filter(
                      (b) => b.placement === tabItem.id && b.active !== false,
                    ).length;
              const selected = sectionFilter === tabItem.id;
              return (
                <button
                  key={tabItem.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => {
                    setSectionFilter(tabItem.id);
                    if (!editingBannerId && tabItem.id !== 'all') {
                      applyPlacementDefaults(tabItem.id);
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    selected
                      ? 'bg-[#285943] text-white border-[#285943]'
                      : 'bg-[#F6F3E9]/60 text-[#303A34] border-[#E5E9E3] hover:border-[#285943]'
                  }`}
                >
                  <span>{tabItem.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      selected ? 'bg-white/20 text-white' : 'bg-white text-[#8A928C]'
                    }`}
                  >
                    {visibleCount}/{count}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {showScrollTimingControls && (
          <div className="pt-3 border-t border-[#E5E9E3] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#E87A24] shrink-0" />
              <div>
                <p className="text-xs font-bold text-[#303A34]">
                  Hero Auto-Scroll Timing
                </p>
                <p className="text-[11px] text-[#8A928C]">
                  Set how many seconds each Hero photo stays before sliding like a train (default 3s).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {[2, 3, 4, 5].map((presetSec) => (
                <button
                  key={presetSec}
                  type="button"
                  disabled={!canEditScrollTiming || savingScrollTiming}
                  onClick={() => void handleSaveTiming(presetSec)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors disabled:opacity-50 ${
                    Number(scrollSecondsInput) === presetSec
                      ? 'bg-[#285943] text-white border-[#285943]'
                      : 'bg-[#F6F3E9]/70 text-[#303A34] border-[#E5E9E3] hover:border-[#285943]'
                  }`}
                >
                  {presetSec}s
                </button>
              ))}
              <div className="flex items-center gap-1.5">
                <input
                  aria-label="Hero auto-scroll seconds"
                  type="number"
                  min={1}
                  max={30}
                  disabled={!canEditScrollTiming || savingScrollTiming}
                  value={scrollSecondsInput}
                  onChange={(e) => setScrollSecondsInput(e.target.value)}
                  className="w-16 px-2.5 py-1.5 rounded-lg border border-[#E5E9E3] text-xs font-semibold text-center"
                />
                <span className="text-xs text-[#8A928C]">sec</span>
              </div>
              <button
                type="button"
                disabled={!canEditScrollTiming || savingScrollTiming}
                onClick={() => void handleSaveTiming()}
                className="px-3 py-1.5 rounded-lg bg-[#E87A24] text-white text-xs font-bold hover:bg-[#d56c1b] disabled:opacity-50"
              >
                {savingScrollTiming ? 'Saving...' : 'Save Timing'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Editor Form + Live Preview */}
      <form
        ref={formTopRef}
        onSubmit={(e) => void handleSubmit(e)}
        className="bg-white border border-[#E5E9E3] rounded-xl p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E9E3] pb-4">
          <div className="flex items-center gap-2.5">
            <Megaphone className="w-5 h-5 text-[#E87A24]" />
            <div>
              <h3 className="font-bold text-base text-[#303A34]">
                {editingBannerId ? `Edit ${meta.label}` : `Add ${meta.label}`}
              </h3>
              <p className="text-xs text-[#8A928C]">{meta.helper}</p>
            </div>
          </div>
          {editingBannerId && (
            <button
              type="button"
              onClick={() => resetForm(placement)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E9E3] text-xs font-semibold text-[#303A34] hover:bg-[#F6F3E9]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Cancel Edit &amp; Create New
            </button>
          )}
        </div>

        {/* Live Storefront Preview */}
        <div className="space-y-2">
          <p className="text-xs font-bold text-[#285943] uppercase tracking-wide">
            Live Storefront Preview
          </p>
          <div className={!active ? 'opacity-55' : ''}>
            {placement === 'hero_slide' && (
              <div className="relative max-w-2xl rounded-2xl overflow-hidden bg-[#183D2D] min-h-[190px] flex items-center border border-[#E5E9E3] shadow-xs">
                <SafeImage
                  src={previewImage || HERO_MEDIA.heroMain}
                  alt={previewDescription || previewHeadline}
                  className="absolute inset-0 w-full h-full object-cover object-[72%_center] sm:object-[center_60%]"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#122D21]/60 via-[#122D21]/25 via-40% to-transparent to-65%"
                />
                <div className="relative z-10 p-5 max-w-xs space-y-2 text-white">
                  <p className="text-base font-extrabold leading-tight drop-shadow-xs">
                    Everything Your Pet Needs,{' '}
                    <span className="text-[#F59E42]">All in One Place.</span>
                  </p>
                  <p className="text-xs text-white/95">Healthy Pets. Happy Lives.</p>
                  <div className="flex items-center gap-2 pt-1">
                    <span className="px-2.5 py-1 rounded-md bg-[#E87A24] text-white text-[11px] font-bold">
                      Shop Now
                    </span>
                    <span className="px-2.5 py-1 rounded-md bg-white/95 text-[#1F4A38] text-[11px] font-bold">
                      Explore Pet Care
                    </span>
                  </div>
                </div>
                <span className="absolute bottom-2.5 right-3 z-10 text-[10px] font-semibold bg-black/45 text-white px-2 py-0.5 rounded">
                  Slide Preview · {scrollSecondsInput || heroScrollSeconds}s Auto-Train
                </span>
              </div>
            )}

            {placement === 'weekly_deals' && (
              <div className="max-w-xl rounded-2xl bg-gradient-to-r from-[#E87A24] to-[#F3963F] text-white p-5 flex items-center justify-between gap-4 shadow-xs">
                <div className="space-y-2.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <Tag className="w-4 h-4 shrink-0" />
                    <p className="text-base sm:text-lg font-extrabold leading-tight">
                      {previewHeadline}
                    </p>
                  </div>
                  {previewDescription && (
                    <p className="text-xs text-white/90 line-clamp-2">{previewDescription}</p>
                  )}
                  {secondaryCtaEnabled && (
                    <div className="flex items-center gap-1.5 tabular-nums">
                      {[
                        { value: '04', unit: 'Days' },
                        { value: '12', unit: 'Hrs' },
                        { value: '30', unit: 'Min' },
                        { value: '15', unit: 'Sec' },
                      ].map((slot) => (
                        <div
                          key={slot.unit}
                          className="bg-white text-[#303A34] rounded-lg px-2 py-1 text-center min-w-[38px]"
                        >
                          <span className="block text-xs font-extrabold leading-none">
                            {slot.value}
                          </span>
                          <span className="block text-[9px] font-semibold text-[#8A928C] mt-0.5">
                            {slot.unit}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  {previewCta && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-white/95">
                      {previewCta}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  )}
                </div>
                {previewImage && (
                  <div className="w-20 h-20 rounded-xl overflow-hidden border-2 border-white/40 shrink-0">
                    <SafeImage src={previewImage} alt={previewHeadline} className="w-full h-full object-cover" />
                  </div>
                )}
              </div>
            )}

            {placement === 'subscribe_save' && (
              <div className="max-w-xl rounded-2xl bg-gradient-to-r from-[#1B4332] to-[#285943] text-white p-5 flex items-center justify-between gap-4 shadow-xs">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <PawPrint className="w-4 h-4 text-[#F2B96F] shrink-0" />
                    <p className="text-base sm:text-lg font-extrabold leading-tight">
                      {previewHeadline}
                    </p>
                  </div>
                  {previewDescription && (
                    <p className="text-xs sm:text-sm text-[#F6F3E9]/85">{previewDescription}</p>
                  )}
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#F2B96F] pt-1">
                    {previewCta}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
                {previewImage && (
                  <div className="w-20 h-20 rounded-xl overflow-hidden border-2 border-white/25 shrink-0">
                    <SafeImage src={previewImage} alt={previewHeadline} className="w-full h-full object-cover" />
                  </div>
                )}
              </div>
            )}

            {placement === 'homepage_promo' && (
              <div className="max-w-3xl bg-[#E3EDE2] border border-[#CEDDCF] rounded-2xl overflow-hidden grid grid-cols-1 sm:grid-cols-12 items-stretch">
                <div className="sm:col-span-5 min-h-[150px] bg-[#D6E4D4]">
                  <SafeImage
                    src={previewImage || HERO_MEDIA.promoVet}
                    alt={previewHeadline}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="sm:col-span-7 p-5 flex flex-col justify-center gap-3">
                  <h4 className="text-lg font-extrabold text-[#1F4A38] leading-snug">
                    {previewHeadline}
                  </h4>
                  {previewDescription && (
                    <p className="text-xs text-[#303A34]/80 leading-relaxed line-clamp-3">
                      {previewDescription}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#1F4A38] text-white text-xs font-bold">
                      {previewCta}
                      <ArrowRight className="w-3 h-3" />
                    </span>
                    {secondaryCtaEnabled && (
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#25D366] text-white text-xs font-bold">
                        <HeartHandshake className="w-3 h-3" />
                        Ask a Vet on WhatsApp
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {placement === 'pet_care_tip' && (
              <div className="max-w-md bg-white border border-[#E5E9E3] rounded-xl p-3 flex items-center gap-3.5 shadow-xs">
                <div className="w-24 h-16 rounded-lg overflow-hidden bg-[#EEF4ED] shrink-0">
                  <SafeImage
                    src={previewImage || HERO_MEDIA.portraitDog}
                    alt={previewHeadline}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-bold text-[#303A34] leading-snug">{previewHeadline}</p>
                  {previewDescription && (
                    <p className="text-[11px] text-[#8A928C] line-clamp-1">{previewDescription}</p>
                  )}
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#285943]">
                    {previewCta}
                    <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </div>
            )}

            {placement === 'announcement' && (
              <div className="max-w-2xl rounded-xl bg-[#285943] text-[#F6F3E9] px-4 py-2 text-xs font-medium flex items-center justify-between gap-3">
                <span className="truncate">{previewHeadline}</span>
                {previewCta && (
                  <span className="text-[#F2B96F] font-bold shrink-0">{previewCta} →</span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Form Fields */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold block mb-1" htmlFor="home-section-placement">
                  Home Page Section *
                </label>
                <select
                  id="home-section-placement"
                  value={placement}
                  disabled={Boolean(editingBannerId || lockedPlacement)}
                  onChange={(e) => applyPlacementDefaults(e.target.value as ManageablePlacement)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] bg-white text-sm font-semibold disabled:opacity-70"
                >
                  <option value="hero_slide">Hero Slider Image</option>
                  <option value="weekly_deals">Weekly Deals Card</option>
                  <option value="subscribe_save">Subscribe &amp; Save</option>
                  <option value="homepage_promo">Clinical Pet Wellness &amp; Prescription Care</option>
                  <option value="pet_care_tip">Pet Care Tips for the UAE</option>
                  <option value="announcement">Top Announcement Bar</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1" htmlFor="home-section-order">
                  Display Order
                </label>
                <input
                  id="home-section-order"
                  type="number"
                  min={1}
                  max={999}
                  value={displayOrder}
                  onChange={(e) => setDisplayOrder(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold block mb-1" htmlFor="home-section-headline">
                {placement === 'hero_slide' ? 'Slide Name (Admin Label) *' : 'Headline / Title *'}
              </label>
              <input
                id="home-section-headline"
                required
                maxLength={160}
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder={meta.defaultHeadline}
                className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-semibold block mb-1" htmlFor="home-section-description">
                {placement === 'hero_slide'
                  ? 'Image Alt Description (optional, accessibility)'
                  : 'Subtitle / Description (optional)'}
              </label>
              <textarea
                id="home-section-description"
                rows={2}
                maxLength={400}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  meta.defaultDescription || 'Optional short supporting text shown inside the card...'
                }
                className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
              />
            </div>

            {placement !== 'hero_slide' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold block mb-1" htmlFor="home-section-cta">
                      Button / Action Text
                    </label>
                    <input
                      id="home-section-cta"
                      maxLength={60}
                      value={ctaLabel}
                      onChange={(e) => setCtaLabel(e.target.value)}
                      placeholder={meta.defaultCta}
                      className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold block mb-1" htmlFor="home-section-preset">
                      Link Preset
                    </label>
                    <select
                      id="home-section-preset"
                      value={
                        destinationPresets.some((p) => p.url === destinationUrl) ? destinationUrl : ''
                      }
                      onChange={(e) => {
                        if (e.target.value) setDestinationUrl(e.target.value);
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] bg-white text-xs font-semibold"
                    >
                      <option value="">Choose storefront page...</option>
                      {destinationPresets.map((preset) => (
                        <option key={preset.url} value={preset.url}>
                          {preset.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold block mb-1" htmlFor="home-section-dest">
                    Destination URL
                  </label>
                  <input
                    id="home-section-dest"
                    maxLength={300}
                    value={destinationUrl}
                    onChange={(e) => setDestinationUrl(e.target.value)}
                    placeholder={meta.defaultDest}
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-xs font-mono"
                  />
                </div>
              </>
            )}

            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="accent-[#285943]"
                />
                Show on Home Page (uncheck to hide this card)
              </label>

              {placement === 'weekly_deals' && (
                <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={secondaryCtaEnabled}
                    onChange={(e) => setSecondaryCtaEnabled(e.target.checked)}
                    className="accent-[#E87A24]"
                  />
                  Show live Weekly Deals countdown timer
                </label>
              )}

              {placement === 'homepage_promo' && (
                <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={secondaryCtaEnabled}
                    onChange={(e) => setSecondaryCtaEnabled(e.target.checked)}
                    className="accent-[#285943]"
                  />
                  Show &ldquo;Ask a Vet on WhatsApp&rdquo; button
                </label>
              )}
            </div>
          </div>

          {/* Right Column: Card Photo Upload & Picker */}
          {placement !== 'announcement' ? (
            <div className="rounded-xl border border-[#E5E9E3] bg-[#F6F3E9]/60 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ImagePlus className="w-4 h-4 text-[#285943]" />
                  <span className="text-sm font-bold text-[#303A34]">
                    {placement === 'hero_slide' ? 'Hero Slide Background Photo *' : 'Card Image'}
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

              {image && (
                <div className="flex items-center gap-3 p-2.5 bg-white rounded-xl border border-[#E5E9E3]">
                  <div className="w-16 h-16 rounded-lg overflow-hidden bg-[#EEF4ED] shrink-0">
                    <SafeImage src={image} alt="Selected card thumbnail" className="w-full h-full object-cover" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#303A34]">Selected Image</p>
                    <p className="text-[11px] font-mono text-[#8A928C] truncate">{image}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setImage('')}
                    aria-label="Clear selected image"
                    className="p-1.5 rounded-lg text-[#8A928C] hover:text-red-700 hover:bg-red-50"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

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
                        handleSetImageUrl();
                      }
                    }}
                    placeholder="Paste photo URL (https://...)"
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#E5E9E3] bg-white text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSetImageUrl}
                  className="px-3 py-1.5 rounded-lg border border-[#285943] text-[#285943] text-xs font-semibold hover:bg-[#EEF4ED]"
                >
                  Use URL
                </button>
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-[#8A928C]">
                  Or choose a PetDrop studio or product photo:
                </p>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-48 overflow-y-auto pr-1">
                  {imageChoices.map((choice) => {
                    const selected = image === choice.url;
                    return (
                      <button
                        key={choice.url}
                        type="button"
                        onClick={() => {
                          setImageError(null);
                          setImage(choice.url);
                        }}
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
          ) : (
            <div className="rounded-xl border border-[#E5E9E3] bg-[#F6F3E9]/60 p-5 flex items-center gap-3 text-xs text-[#303A34]/80">
              <ShieldCheck className="w-5 h-5 text-[#285943] shrink-0" />
              <p>
                Announcement bar displays clean high-contrast text above the main navigation bar across desktop and mobile. Toggle &ldquo;Show on Home Page&rdquo; to hide or show it anytime.
              </p>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#E5E9E3]">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-lg bg-[#285943] text-white text-xs font-bold hover:bg-[#1E4433] disabled:opacity-50"
          >
            {saving
              ? 'Saving...'
              : editingBannerId
                ? 'Save Changes'
                : `Add to ${meta.shortLabel}`}
          </button>
        </div>
      </form>

      {/* Managed Home Section Items List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#285943]" />
            <h3 className="font-bold text-sm text-[#303A34]">
              {sectionFilter === 'all'
                ? `All Home Page Sections & Tips (${visibleFilteredBanners.length})`
                : `${SECTION_META[sectionFilter].label} (${visibleFilteredBanners.length})`}
            </h3>
          </div>
          <span className="text-xs text-[#8A928C]">
            {visibleFilteredBanners.filter((b) => b.active !== false).length} visible on storefront
          </span>
        </div>

        {visibleFilteredBanners.length === 0 ? (
          <div className="bg-white border border-[#E5E9E3] rounded-xl p-8 text-center space-y-2">
            <p className="text-xs text-[#8A928C]">
              No items configured in this section yet — the section stays hidden on the Home Page until you add one.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleFilteredBanners.map((item) => {
              const itemMeta = SECTION_META[item.placement];
              return (
                <div
                  key={item.id}
                  className={`bg-white border border-[#E5E9E3] rounded-xl p-4 flex flex-col justify-between gap-3 ${
                    item.active === false ? 'bg-[#F6F3E9]/50' : ''
                  }`}
                >
                  <div className={`flex items-start gap-3.5 ${item.active === false ? 'opacity-60' : ''}`}>
                    {item.image && (
                      <div className="w-20 h-16 rounded-lg overflow-hidden bg-[#EEF4ED] border border-[#E5E9E3] shrink-0">
                        <SafeImage
                          src={item.image}
                          alt={item.headline}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded border ${itemMeta.badgeClass}`}
                        >
                          {itemMeta.shortLabel}
                        </span>
                        <span className="text-[10px] font-mono text-[#8A928C]">
                          #{item.display_order ?? 1}
                        </span>
                        {item.active === false && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900">
                            Hidden
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-bold text-[#303A34] leading-snug">
                        {item.headline}
                      </h4>
                      {item.description && (
                        <p className="text-xs text-[#303A34]/75 line-clamp-2">{item.description}</p>
                      )}
                      <p className="text-[11px] text-[#285943] font-medium truncate">
                        {item.cta_label ? `${item.cta_label} · ` : ''}
                        <span className="font-mono text-[#8A928C]">
                          {item.destination_url || itemMeta.defaultDest}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#E5E9E3]">
                    <button
                      type="button"
                      onClick={() => void handleToggleVisible(item)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold ${
                        item.active === false
                          ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                          : 'border-[#E5E9E3] bg-white text-[#285943] hover:bg-[#EEF4ED]'
                      }`}
                    >
                      {item.active === false ? (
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
                      onClick={() => handleEditBanner(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E5E9E3] text-xs font-semibold text-[#303A34] hover:border-[#285943]"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingBanner(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {deletingBanner && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-home-section-heading"
            className="bg-white rounded-2xl border border-[#E5E9E3] max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="delete-home-section-heading" className="text-lg font-bold text-[#303A34]">
                  Delete Home Page Item?
                </h3>
                <p className="text-xs text-[#8A928C] mt-1">
                  Remove <strong>{deletingBanner.headline}</strong>? You can also hide items temporarily without deleting them.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeletingBanner(null)}
                aria-label="Close confirmation"
                className="p-1 text-[#8A928C] hover:text-[#303A34]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingBanner(null)}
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
                {deletingBusy ? 'Deleting...' : 'Delete Item'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
