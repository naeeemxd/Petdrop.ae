import React, { useMemo, useState } from 'react';
import { Eye, EyeOff, Palette, Pencil, RotateCcw, Sparkles, Trash2, X } from 'lucide-react';
import { HERO_MEDIA } from '../../data/seedCatalog';
import { adminDeleteCategory, adminUpsertCategory } from '../../services/firestoreService';
import type { Category, CategoryCardTheme, Product } from '../../types/petdrop';
import { getProductCategoryIds } from '../../utils/catalogHelpers';
import { SafeImage } from '../common/SafeImage';
import { CATEGORY_THEME_STYLES, ShopCategoryCardTile } from '../home/ShopCategoryCardTile';
import { CategoryImageField } from './CategoryImageField';

interface AdminCategoriesPanelProps {
  categories: Category[];
  products: Product[];
  onRefreshCatalog: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  onSaveCategory?: (cat: Category, isNew: boolean) => Promise<void>;
  onDeleteCategory?: (categoryId: string) => Promise<void>;
}

const THEME_OPTIONS: Array<{ id: 'auto' | CategoryCardTheme; label: string; swatch?: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'amber', label: 'Amber', swatch: CATEGORY_THEME_STYLES.amber.swatchClass },
  { id: 'forest', label: 'Forest', swatch: CATEGORY_THEME_STYLES.forest.swatchClass },
  { id: 'sage', label: 'Sage', swatch: CATEGORY_THEME_STYLES.sage.swatchClass },
  { id: 'sand', label: 'Terracotta', swatch: CATEGORY_THEME_STYLES.sand.swatchClass },
];

function buildCategorySlug(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 90);
  return cleaned.length >= 2 ? cleaned : `cat-${Date.now().toString().slice(-4)}`;
}

export function AdminCategoriesPanel({
  categories,
  products,
  onRefreshCatalog,
  onNotify,
  onSaveCategory = adminUpsertCategory,
  onDeleteCategory = adminDeleteCategory,
}: AdminCategoriesPanelProps) {
  const [newCatName, setNewCatName] = useState('');
  const [newCatDescription, setNewCatDescription] = useState('');
  const [newCatOrder, setNewCatOrder] = useState('');
  const [newCatSubtitle, setNewCatSubtitle] = useState('');
  const [newCatCtaLabel, setNewCatCtaLabel] = useState('Shop Now');
  const [newCatTheme, setNewCatTheme] = useState<'auto' | CategoryCardTheme>('auto');
  const [newCatImage, setNewCatImage] = useState(HERO_MEDIA.salmonDogFood);
  const [newCatActive, setNewCatActive] = useState(true);
  const [savingNewCat, setSavingNewCat] = useState(false);

  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [savingCategoryEdit, setSavingCategoryEdit] = useState(false);
  const [deletingCategory, setDeletingCategory] = useState<Category | null>(null);
  const [deletingCategoryBusy, setDeletingCategoryBusy] = useState(false);

  const previewNewCategory: Category = useMemo(
    () => ({
      id: 'preview-new-category',
      name: newCatName.trim() || 'Category Title',
      slug: buildCategorySlug(newCatName || 'category'),
      description: newCatDescription.trim() || 'Custom PetDrop category.',
      image: newCatImage || HERO_MEDIA.salmonDogFood,
      display_order: Number(newCatOrder) || categories.length + 1,
      active: newCatActive,
      card_subtitle: newCatSubtitle.trim() || 'Highlight Tags',
      card_cta_label: newCatCtaLabel.trim() || 'Shop Now',
      card_theme: newCatTheme === 'auto' ? undefined : newCatTheme,
    }),
    [
      newCatName,
      newCatDescription,
      newCatImage,
      newCatOrder,
      categories.length,
      newCatActive,
      newCatSubtitle,
      newCatCtaLabel,
      newCatTheme,
    ],
  );

  const resetCreateForm = () => {
    setNewCatName('');
    setNewCatDescription('');
    setNewCatOrder('');
    setNewCatSubtitle('');
    setNewCatCtaLabel('Shop Now');
    setNewCatTheme('auto');
    setNewCatImage(HERO_MEDIA.salmonDogFood);
    setNewCatActive(true);
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newCatName.trim();
    if (trimmedName.length < 2) {
      onNotify('Category name must be at least 2 characters.', 'error');
      return;
    }
    const slug = buildCategorySlug(trimmedName);
    const baseId = `cat-${slug}`;
    const catId = categories.some((c) => c.id === baseId)
      ? `${baseId}-${Date.now().toString().slice(-4)}`
      : baseId;
    const nextOrder =
      newCatOrder.trim() !== '' && Number.isFinite(Number(newCatOrder))
        ? Math.max(1, Number(newCatOrder))
        : categories.reduce((max, c) => Math.max(max, Number(c.display_order || 0)), 0) + 1;

    setSavingNewCat(true);
    try {
      await onSaveCategory(
        {
          id: catId,
          name: trimmedName,
          slug,
          description: newCatDescription.trim() || 'Custom PetDrop category.',
          image: newCatImage.trim() || HERO_MEDIA.salmonDogFood,
          display_order: nextOrder,
          active: newCatActive,
          card_subtitle: newCatSubtitle.trim() || undefined,
          card_cta_label: newCatCtaLabel.trim() || undefined,
          card_theme: newCatTheme === 'auto' ? undefined : newCatTheme,
        },
        true,
      );
      resetCreateForm();
      onRefreshCatalog();
      onNotify(`Added category ${trimmedName}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create category.', 'error');
    } finally {
      setSavingNewCat(false);
    }
  };

  const handleSaveEditedCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;
    const trimmedName = editingCategory.name.trim();
    if (trimmedName.length < 2) {
      onNotify('Category name must be at least 2 characters.', 'error');
      return;
    }
    const cleanSlug = buildCategorySlug(editingCategory.slug || trimmedName);
    setSavingCategoryEdit(true);
    try {
      await onSaveCategory(
        {
          ...editingCategory,
          name: trimmedName,
          slug: cleanSlug,
          description: editingCategory.description?.trim() || 'Custom PetDrop category.',
          image: editingCategory.image?.trim() || HERO_MEDIA.salmonDogFood,
          display_order: Number.isFinite(Number(editingCategory.display_order))
            ? Number(editingCategory.display_order)
            : 1,
          card_subtitle: editingCategory.card_subtitle?.trim() || undefined,
          card_cta_label: editingCategory.card_cta_label?.trim() || undefined,
          card_theme: editingCategory.card_theme || undefined,
        },
        false,
      );
      setEditingCategory(null);
      onRefreshCatalog();
      onNotify(`Updated category ${trimmedName}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update category.', 'error');
    } finally {
      setSavingCategoryEdit(false);
    }
  };

  const handleToggleCategoryActive = async (cat: Category) => {
    try {
      const nextActive = cat.active === false;
      await onSaveCategory({ ...cat, active: nextActive }, false);
      onRefreshCatalog();
      onNotify(
        nextActive
          ? `"${cat.name}" is now visible in Shop by Category.`
          : `"${cat.name}" is now hidden from the storefront.`,
        'info',
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Could not update category visibility.',
        'error',
      );
    }
  };

  const handleConfirmDeleteCategory = async () => {
    if (!deletingCategory) return;
    setDeletingCategoryBusy(true);
    try {
      await onDeleteCategory(deletingCategory.id);
      if (editingCategory?.id === deletingCategory.id) {
        setEditingCategory(null);
      }
      const deletedName = deletingCategory.name;
      setDeletingCategory(null);
      onRefreshCatalog();
      onNotify(`Deleted category ${deletedName}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete category.', 'error');
    } finally {
      setDeletingCategoryBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Add Category & Customize Card Form */}
      <form
        onSubmit={(e) => void handleCreateCategory(e)}
        className="bg-white border border-[#E5E9E3] rounded-xl p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E9E3] pb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#E87A24]" />
            <div>
              <h2 className="text-base font-bold text-[#303A34]">
                Add &amp; Customize Shop by Category Card
              </h2>
              <p className="text-xs text-[#8A928C]">
                Customize colors, highlight tags, CTA text, and photos for Home Page category cards.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetCreateForm}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E5E9E3] text-xs font-semibold text-[#8A928C] hover:text-[#303A34]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Live Card Preview */}
          <div className="lg:col-span-5 space-y-2">
            <p className="text-xs font-bold text-[#285943] uppercase tracking-wide">
              Live Card Preview
            </p>
            <div className="w-full max-w-[440px]">
              <ShopCategoryCardTile
                category={previewNewCategory}
                index={categories.length}
                previewOnly
              />
            </div>
          </div>

          {/* Fields */}
          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold block mb-1" htmlFor="new-cat-name">
                  Category Name *
                </label>
                <input
                  id="new-cat-name"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="Category Name (e.g. Bird Care)"
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1" htmlFor="new-cat-order">
                  Display Order
                </label>
                <input
                  id="new-cat-order"
                  type="number"
                  min="1"
                  value={newCatOrder}
                  onChange={(e) => setNewCatOrder(e.target.value)}
                  placeholder={`#${categories.length + 1}`}
                  aria-label="Display Order"
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                />
              </div>
              <div className="flex items-end">
                <label className="w-full inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm bg-[#F6F3E9]/40 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newCatActive}
                    onChange={(e) => setNewCatActive(e.target.checked)}
                    className="accent-[#285943]"
                  />
                  Visible
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold block mb-1" htmlFor="new-cat-subtitle">
                  Card Highlight Tags
                </label>
                <input
                  id="new-cat-subtitle"
                  maxLength={80}
                  value={newCatSubtitle}
                  onChange={(e) => setNewCatSubtitle(e.target.value)}
                  placeholder="e.g. Seeds · Cages · Perches"
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1" htmlFor="new-cat-cta">
                  Card CTA Button Label
                </label>
                <input
                  id="new-cat-cta"
                  maxLength={32}
                  value={newCatCtaLabel}
                  onChange={(e) => setNewCatCtaLabel(e.target.value)}
                  placeholder="e.g. Shop Now"
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-semibold flex items-center gap-1.5 text-[#303A34]">
                <Palette className="w-3.5 h-3.5 text-[#285943]" />
                Card Color Theme
              </span>
              <div className="flex flex-wrap gap-2">
                {THEME_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setNewCatTheme(opt.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all ${
                      newCatTheme === opt.id
                        ? 'border-[#285943] bg-[#EEF4ED] text-[#1F4A38] ring-1 ring-[#285943]'
                        : 'border-[#E5E9E3] bg-white text-[#303A34] hover:border-[#285943]/60'
                    }`}
                  >
                    {opt.swatch && (
                      <span
                        className={`w-3.5 h-3.5 rounded-full bg-gradient-to-br ${opt.swatch} border border-white shadow-xs`}
                      />
                    )}
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <input
              value={newCatDescription}
              onChange={(e) => setNewCatDescription(e.target.value)}
              placeholder="Short category description..."
              aria-label="Category Description"
              className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
            />

            <CategoryImageField
              image={newCatImage}
              onChange={setNewCatImage}
              onNotify={onNotify}
            />

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingNewCat}
                className="px-5 py-2 rounded-lg bg-[#285943] text-white text-sm font-semibold hover:bg-[#1E4433] disabled:opacity-50"
              >
                {savingNewCat ? 'Adding...' : 'Add Category'}
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Existing Categories Management & Quick Card Customization Grid */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-[#303A34]">
          Manage &amp; Customize Categories ({categories.length})
        </h2>
        <p className="text-xs text-[#8A928C]">
          Customize card theme, highlight text, CTA label, photo, order, or visibility below.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {categories.map((c, idx) => {
          const productCount = products.filter((p) => getProductCategoryIds(p).includes(c.id)).length;
          const previewImgs = [
            c.image,
            ...products
              .filter((p) => getProductCategoryIds(p).includes(c.id))
              .flatMap((p) => p.images || [])
              .filter((img): img is string => Boolean(img)),
          ];
          return (
            <div
              key={c.id}
              className="bg-white border border-[#E5E9E3] rounded-xl p-3.5 flex flex-col justify-between gap-3"
            >
              <div className={c.active === false ? 'opacity-55' : ''}>
                <ShopCategoryCardTile
                  category={c}
                  index={idx}
                  previewImages={previewImgs}
                  previewOnly
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#8A928C]">
                  <span className="font-mono font-semibold text-[#303A34]">#{c.display_order}</span>
                  <span>
                    {productCount} {productCount === 1 ? 'item' : 'items'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-[#E5E9E3]">
                  <button
                    type="button"
                    onClick={() => void handleToggleCategoryActive(c)}
                    className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-xs font-semibold ${
                      c.active === false
                        ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                        : 'border-[#E5E9E3] bg-white text-[#285943] hover:bg-[#EEF4ED]'
                    }`}
                  >
                    {c.active === false ? (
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

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingCategory({ ...c })}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E5E9E3] text-xs font-semibold text-[#285943] hover:bg-[#EEF4ED] transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Customize
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingCategory(c)}
                      aria-label={`Delete ${c.name}`}
                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-red-200 bg-red-50/70 text-xs font-semibold text-red-700 hover:bg-red-100 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Edit & Customize Category Card Modal */}
      {editingCategory && (
        <div
          className="fixed inset-0 z-50 bg-[#303A34]/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-category-title"
        >
          <form
            onSubmit={(e) => void handleSaveEditedCategory(e)}
            className="bg-white border border-[#E5E9E3] rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#E5E9E3] pb-3">
              <div>
                <p className="text-xs font-mono text-[#8A928C]">{editingCategory.id}</p>
                <h3 id="edit-category-title" className="text-lg font-bold text-[#303A34]">
                  Customize Category &amp; Card Design
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingCategory(null)}
                aria-label="Close edit category modal"
                className="p-1.5 rounded-lg text-[#8A928C] hover:bg-[#EEF4ED]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <p className="text-xs font-bold text-[#285943] uppercase tracking-wide">
                  Home Card Preview
                </p>
                <div className="max-w-[460px]">
                  <ShopCategoryCardTile
                    category={editingCategory}
                    previewImages={[
                      editingCategory.image || '',
                      ...products
                        .filter((p) => getProductCategoryIds(p).includes(editingCategory.id))
                        .flatMap((p) => p.images || [])
                        .filter((img): img is string => Boolean(img)),
                    ]}
                    previewOnly
                  />
                </div>
              </div>

              <div className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-[#8A928C] mb-1" htmlFor="edit-cat-name">
                      Category Name
                    </label>
                    <input
                      id="edit-cat-name"
                      value={editingCategory.name}
                      onChange={(e) =>
                        setEditingCategory({ ...editingCategory, name: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#8A928C] mb-1" htmlFor="edit-cat-order">
                      Display Order
                    </label>
                    <input
                      id="edit-cat-order"
                      type="number"
                      min="1"
                      value={editingCategory.display_order}
                      onChange={(e) =>
                        setEditingCategory({
                          ...editingCategory,
                          display_order: Number(e.target.value) || 1,
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      className="block text-xs text-[#8A928C] mb-1"
                      htmlFor="edit-cat-subtitle"
                    >
                      Card Highlight Tags
                    </label>
                    <input
                      id="edit-cat-subtitle"
                      maxLength={80}
                      value={editingCategory.card_subtitle || ''}
                      onChange={(e) =>
                        setEditingCategory({ ...editingCategory, card_subtitle: e.target.value })
                      }
                      placeholder="e.g. Dry · Wet · Vet Diet"
                      className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#8A928C] mb-1" htmlFor="edit-cat-cta">
                      Card CTA Button Label
                    </label>
                    <input
                      id="edit-cat-cta"
                      maxLength={32}
                      value={editingCategory.card_cta_label || ''}
                      onChange={(e) =>
                        setEditingCategory({ ...editingCategory, card_cta_label: e.target.value })
                      }
                      placeholder="Shop Now"
                      className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs text-[#8A928C] block">Card Color Theme</span>
                  <div className="flex flex-wrap gap-2">
                    {THEME_OPTIONS.map((opt) => {
                      const activeTheme = editingCategory.card_theme || 'auto';
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setEditingCategory({
                              ...editingCategory,
                              card_theme: opt.id === 'auto' ? undefined : opt.id,
                            })
                          }
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all ${
                            activeTheme === opt.id
                              ? 'border-[#285943] bg-[#EEF4ED] text-[#1F4A38] ring-1 ring-[#285943]'
                              : 'border-[#E5E9E3] bg-white text-[#303A34] hover:border-[#285943]/60'
                          }`}
                        >
                          {opt.swatch && (
                            <span
                              className={`w-3.5 h-3.5 rounded-full bg-gradient-to-br ${opt.swatch} border border-white shadow-xs`}
                            />
                          )}
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-[#8A928C] mb-1" htmlFor="edit-cat-slug">
                    Slug
                  </label>
                  <input
                    id="edit-cat-slug"
                    value={editingCategory.slug}
                    onChange={(e) =>
                      setEditingCategory({ ...editingCategory, slug: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs text-[#8A928C] mb-1" htmlFor="edit-cat-desc">
                    Description
                  </label>
                  <textarea
                    id="edit-cat-desc"
                    rows={2}
                    value={editingCategory.description || ''}
                    onChange={(e) =>
                      setEditingCategory({ ...editingCategory, description: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                  />
                </div>
              </div>
            </div>

            <CategoryImageField
              image={editingCategory.image || ''}
              onChange={(nextUrl) =>
                setEditingCategory({ ...editingCategory, image: nextUrl })
              }
              onNotify={onNotify}
            />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E5E9E3]">
              <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingCategory.active}
                  onChange={(e) =>
                    setEditingCategory({ ...editingCategory, active: e.target.checked })
                  }
                  className="accent-[#285943]"
                />
                Active on Storefront
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDeletingCategory(editingCategory)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-200 text-red-700 text-sm font-semibold hover:bg-red-50"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete
                </button>
                <button
                  type="button"
                  onClick={() => setEditingCategory(null)}
                  className="px-4 py-2 rounded-lg border border-[#E5E9E3] text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCategoryEdit}
                  className="px-5 py-2 rounded-lg bg-[#285943] text-white text-sm font-semibold hover:bg-[#1E4433] disabled:opacity-50"
                >
                  {savingCategoryEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Delete Category Confirmation Modal */}
      {deletingCategory && (
        <div
          className="fixed inset-0 z-[60] bg-[#303A34]/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-category-title"
        >
          <div className="bg-white border border-[#E5E9E3] rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="w-12 h-12 rounded-xl overflow-hidden border border-[#E5E9E3] bg-[#EEF4ED] shrink-0">
                <SafeImage
                  src={deletingCategory.image || HERO_MEDIA.salmonDogFood}
                  alt={deletingCategory.name}
                />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-mono text-[#8A928C]">{deletingCategory.slug}</p>
                <h3 id="delete-category-title" className="text-base font-bold text-[#303A34]">
                  Delete this category?
                </h3>
                <p className="text-sm text-[#303A34]/80 mt-0.5 line-clamp-2">
                  {deletingCategory.name}
                </p>
              </div>
            </div>
            <p className="text-xs text-[#8A928C] leading-relaxed">
              {(() => {
                const linkedCount = products.filter((p) =>
                  getProductCategoryIds(p).includes(deletingCategory.id),
                ).length;
                return linkedCount > 0
                  ? `${linkedCount} product${linkedCount === 1 ? ' is' : 's are'} currently linked to this category. Products will remain in your catalog, and you can reassign their category anytime.`
                  : 'This removes the category from Admin, the Home page, and Shop category filters.';
              })()}
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deletingCategoryBusy}
                onClick={() => setDeletingCategory(null)}
                className="px-4 py-2 rounded-lg border border-[#E5E9E3] text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingCategoryBusy}
                onClick={() => void handleConfirmDeleteCategory()}
                className="px-4 py-2 rounded-lg bg-red-700 text-white text-sm font-semibold hover:bg-red-800 disabled:opacity-50"
              >
                {deletingCategoryBusy ? 'Deleting...' : 'Delete Category'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
