import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Award,
  Boxes,
  Check,
  Database,
  FileCheck2,
  LayoutDashboard,
  Package,
  Pencil,
  Percent,
  Settings as SettingsIcon,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { AdminPrescriptionsQueue } from '../components/admin/AdminPrescriptionsQueue';
import { BrandLogoField } from '../components/admin/BrandLogoField';
import { CategoryImageField } from '../components/admin/CategoryImageField';
import { ProductImageManager } from '../components/admin/ProductImageManager';
import {
  ProductSpecificationsEditor,
  type ProductSpecRow,
  specRecordToRows,
  specRowsToRecord,
} from '../components/admin/ProductSpecificationsEditor';
import { ProductVariantsManager } from '../components/admin/ProductVariantsManager';
import { BrandLogoMark } from '../components/common/BrandLogoMark';
import { PetDropLogo } from '../components/common/PetDropLogo';
import { SafeImage } from '../components/common/SafeImage';
import { useStore } from '../context/StoreContext';
import { HERO_MEDIA } from '../data/seedCatalog';
import {
  deleteAdminProductOnServer,
  syncAdminProductToServer,
} from '../services/apiClient';
import {
  adminAdjustStock,
  adminDeleteBrand,
  adminDeleteCategory,
  adminDeleteProduct,
  adminFetchAllOperationalData,
  adminModerateReview,
  adminReviewPrescription,
  adminSaveStoreSettings,
  adminUpdateOrderStatus,
  adminUpsertBrand,
  adminUpsertCategory,
  adminUpsertCoupon,
  adminUpsertProduct,
  adminUpsertStaffMember,
  seedCatalogToFirestore,
} from '../services/firestoreService';
import type {
  AdminMember,
  Brand,
  Category,
  Coupon,
  InventoryMovement,
  InventoryRecord,
  Order,
  OrderStatus,
  Prescription,
  Product,
  ProductVariant,
  Review,
  StaffRole,
  StoreSettings,
} from '../types/petdrop';

type AdminTab =
  | 'overview'
  | 'products'
  | 'categories'
  | 'brands'
  | 'orders'
  | 'inventory'
  | 'prescriptions'
  | 'coupons'
  | 'reviews'
  | 'customers'
  | 'staff'
  | 'settings';

export function AdminDashboardPage() {
  const {
    user,
    authReady,
    staffRole,
    signInWithGoogle,
    products,
    categories,
    brands,
    settings,
    isFirestoreSeeded,
    refetchCatalog,
    formatPrice,
    pushToast,
  } = useStore();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [dateRange, setDateRange] = useState<'today' | '7d' | '30d' | '90d'>('30d');
  const [seeding, setSeeding] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [customers, setCustomers] = useState<{ id: string; uid: string; email: string; display_name: string; preferred_emirate?: string }[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [inventory, setInventory] = useState<InventoryRecord[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [staff, setStaff] = useState<AdminMember[]>([]);

  // New Product Form
  const [newProdName, setNewProdName] = useState('');
  const [newProdSku, setNewProdSku] = useState('');
  const [newProdPrice, setNewProdPrice] = useState('95');
  const [newProdCompareAtPrice, setNewProdCompareAtPrice] = useState('');
  const [newProdStock, setNewProdStock] = useState('25');
  const [newProdCat, setNewProdCat] = useState(categories[0]?.id || 'cat-dog-food');
  const [newProdBrand, setNewProdBrand] = useState(brands[0]?.id || 'brand-verdant-paws');
  const [newProdPetType, setNewProdPetType] = useState<Product['pet_type']>('both');
  const [newProdType, setNewProdType] = useState<Product['product_type']>('food');
  const [newProdDescription, setNewProdDescription] = useState('');
  const [newProdIngredients, setNewProdIngredients] = useState('');
  const [newProdSpecRows, setNewProdSpecRows] = useState<ProductSpecRow[]>([]);
  const [newProdPackCount, setNewProdPackCount] = useState('');
  const [newProdWeightSize, setNewProdWeightSize] = useState('');
  const [newProdVariants, setNewProdVariants] = useState<ProductVariant[]>([]);
  const [newProdImages, setNewProdImages] = useState<string[]>([]);
  const [newProdRx, setNewProdRx] = useState(false);
  const [savingNewProd, setSavingNewProd] = useState(false);

  // Edit & Delete Product Modal State
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editingSpecRows, setEditingSpecRows] = useState<ProductSpecRow[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  // New & Edit/Delete Category State
  const [newCatName, setNewCatName] = useState('');
  const [newCatDescription, setNewCatDescription] = useState('');
  const [newCatOrder, setNewCatOrder] = useState('');
  const [newCatImage, setNewCatImage] = useState(HERO_MEDIA.salmonDogFood);
  const [newCatActive, setNewCatActive] = useState(true);
  const [savingNewCat, setSavingNewCat] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [savingCategoryEdit, setSavingCategoryEdit] = useState(false);
  const [deletingCategory, setDeletingCategory] = useState<Category | null>(null);
  const [deletingCategoryBusy, setDeletingCategoryBusy] = useState(false);

  // New & Edit/Delete Brand State
  const [newBrandName, setNewBrandName] = useState('');
  const [newBrandWebsite, setNewBrandWebsite] = useState('');
  const [newBrandDescription, setNewBrandDescription] = useState('');
  const [newBrandLogo, setNewBrandLogo] = useState('');
  const [newBrandActive, setNewBrandActive] = useState(true);
  const [savingNewBrand, setSavingNewBrand] = useState(false);
  const [editingBrand, setEditingBrand] = useState<Brand | null>(null);
  const [savingBrandEdit, setSavingBrandEdit] = useState(false);
  const [deletingBrand, setDeletingBrand] = useState<Brand | null>(null);
  const [deletingBrandBusy, setDeletingBrandBusy] = useState(false);

  // New Coupon Form
  const [newCouponCode, setNewCouponCode] = useState('');
  const [newCouponValue, setNewCouponValue] = useState('15');

  // New Staff Form
  const [staffUid, setStaffUid] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [newStaffRole, setNewStaffRole] = useState<StaffRole>('STORE_MANAGER');

  // Editable Settings State
  const [settingsDraft, setSettingsDraft] = useState<StoreSettings>(settings);

  useEffect(() => {
    setSettingsDraft(settings);
  }, [settings]);

  const loadOperationalData = async () => {
    if (!user || !staffRole) return;
    try {
      const data = await adminFetchAllOperationalData();
      setOrders(data.orders);
      setPrescriptions(data.prescriptions);
      setCustomers(data.customers);
      setReviews(data.reviews);
      setCoupons(data.coupons);
      setInventory(data.inventory);
      setMovements(data.movements);
      setStaff(data.staff);
    } catch (err) {
      console.error('Admin operational fetch error:', err);
    }
  };

  useEffect(() => {
    void loadOperationalData();
  }, [user, staffRole]);

  useEffect(() => {
    if (tab === 'prescriptions' && user && staffRole) {
      void loadOperationalData();
    }
  }, [tab, user, staffRole]);

  const metrics = useMemo(() => {
    const validOrders = orders.filter((o) => o.order_status !== 'Cancelled');
    const revenue = validOrders.reduce((s, o) => s + Number(o.total || 0), 0);
    const pendingOrders = orders.filter((o) =>
      ['Pending', 'Awaiting Payment', 'Processing'].includes(o.order_status),
    ).length;
    const lowStock = products.filter((p) => p.stock > 0 && p.stock <= 10).length;
    const outOfStock = products.filter((p) => p.stock <= 0).length;
    return { revenue, totalOrders: orders.length, pendingOrders, lowStock, outOfStock };
  }, [orders, products]);

  const categoryChartData = useMemo(() => {
    return categories.slice(0, 6).map((cat) => ({
      name: cat.name,
      products: products.filter((p) => p.category_id === cat.id).length,
      stock: products
        .filter((p) => p.category_id === cat.id)
        .reduce((sum, p) => sum + p.stock, 0),
    }));
  }, [categories, products]);

  if (!authReady) {
    return <div className="min-h-screen flex items-center justify-center text-sm">Loading Admin Console...</div>;
  }

  if (!user || !staffRole) {
    return (
      <div className="min-h-screen bg-[#F6F3E9] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E5E9E3] rounded-2xl p-8 text-center space-y-4">
          <ShieldCheck className="w-10 h-10 text-[#285943] mx-auto" />
          <h1 className="text-2xl font-bold text-[#303A34]">PetDrop Admin Console</h1>
          <p className="text-sm text-[#8A928C]">
            Role-based administrative access is enforced via verified Firebase Authentication and Firestore Security Rules.
          </p>
          {!user ? (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="w-full py-2.5 rounded-lg bg-[#285943] text-white text-sm font-semibold hover:bg-[#1E4433]"
            >
              Sign in with Staff Account
            </button>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-red-700">
                Signed in as {user.email}, which does not hold an active staff role.
              </p>
              <Link to="/" className="inline-block px-4 py-2 rounded-lg border border-[#E5E9E3] text-xs font-semibold">
                Return to Storefront
              </Link>
            </div>
          )}
        </div>
      </div>
    );
  }

  const handleSeedFirestore = async () => {
    setSeeding(true);
    try {
      await seedCatalogToFirestore(user.uid, user.email || '');
      refetchCatalog();
      await loadOperationalData();
      pushToast('Catalog, brands, categories, banners, coupons, and UAE settings synced to Firestore.');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Seed failed.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const sanitizeVariants = (
    list: ProductVariant[],
    baseSku: string,
    fallbackPrice: number,
    fallbackStock: number,
  ): ProductVariant[] => {
    const cleanSku = baseSku.trim().toUpperCase() || 'PD-ITEM';
    return list
      .filter((v) => v.label.trim().length > 0)
      .slice(0, 20)
      .map((v, idx) => {
        const parsedCompare =
          typeof v.compare_at_price === 'number' &&
          Number.isFinite(v.compare_at_price) &&
          v.compare_at_price > 0
            ? v.compare_at_price
            : undefined;
        return {
          id: v.id || `v-${idx + 1}`,
          label: v.label.trim(),
          sku: (v.sku || `${cleanSku}-V${idx + 1}`).trim().toUpperCase(),
          price: Number.isFinite(Number(v.price)) && Number(v.price) >= 0 ? Number(v.price) : fallbackPrice,
          ...(parsedCompare !== undefined ? { compare_at_price: parsedCompare } : {}),
          stock: Math.max(0, Math.floor(Number(v.stock ?? fallbackStock) || 0)),
        };
      });
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newProdName.trim().length < 2 || newProdSku.trim().length < 2) {
      pushToast('Product name and SKU must each be at least 2 characters.', 'error');
      return;
    }
    if (newProdVariants.some((v) => v.label.trim().length === 0)) {
      pushToast('Fill in the label for each pack/weight option or remove blank rows.', 'error');
      return;
    }
    const slug = newProdName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const selectedCategory = categories.find((c) => c.id === newProdCat);
    const resolvedImages =
      newProdImages.length > 0
        ? newProdImages
        : [selectedCategory?.image || HERO_MEDIA.salmonDogFood];

    const basePrice = Number(newProdPrice) || 95;
    const baseStock = Number(newProdStock) || 0;
    const cleanVariants = sanitizeVariants(newProdVariants, newProdSku, basePrice, baseStock);
    const resolvedPrice =
      newProdPrice.trim() !== '' && Number(newProdPrice) > 0
        ? Number(newProdPrice)
        : cleanVariants[0]?.price || 95;
    const totalVariantStock = cleanVariants.reduce((sum, v) => sum + v.stock, 0);
    const resolvedStock =
      cleanVariants.length > 0 && baseStock <= 0 ? totalVariantStock : baseStock;

    const customSpecs = specRowsToRecord(newProdSpecRows);
    const specs: Record<string, string> = {
      ...(Object.keys(customSpecs).length === 0 ? { Source: 'PetDrop Admin' } : {}),
      ...customSpecs,
    };
    if (newProdPackCount.trim()) {
      specs['Pack / Tablet Count'] = newProdPackCount.trim();
    }
    if (newProdWeightSize.trim()) {
      specs['Pet Weight / Breed Size'] = newProdWeightSize.trim();
    }

    const parsedCompare =
      newProdCompareAtPrice.trim() !== '' ? Number(newProdCompareAtPrice) : undefined;
    const product: Product = {
      id: `prod_${Date.now()}`,
      name: newProdName.trim(),
      slug: `${slug}-${Date.now().toString().slice(-4)}`,
      sku: newProdSku.trim().toUpperCase(),
      brand_id: newProdBrand,
      category_id: newProdCat,
      pet_type: newProdPetType,
      product_type: newProdRx ? 'medicine' : newProdType,
      description: newProdDescription.trim() || 'Added via PetDrop Admin Console.',
      images: resolvedImages,
      price: resolvedPrice,
      ...(parsedCompare !== undefined && Number.isFinite(parsedCompare) && parsedCompare > 0
        ? { compare_at_price: parsedCompare }
        : {}),
      variants: cleanVariants,
      stock: resolvedStock,
      specifications: specs,
      ingredients: newProdIngredients.trim() || 'Manufacturer verified formula.',
      prescription_required: newProdRx,
      featured: false,
      best_seller: false,
      published: true,
      rating: 5,
      review_count: 0,
    };
    setSavingNewProd(true);
    try {
      await adminUpsertProduct(product, true);
      await syncAdminProductToServer(product);
      setNewProdName('');
      setNewProdSku('');
      setNewProdCompareAtPrice('');
      setNewProdDescription('');
      setNewProdIngredients('');
      setNewProdSpecRows([]);
      setNewProdPackCount('');
      setNewProdWeightSize('');
      setNewProdVariants([]);
      setNewProdImages([]);
      setNewProdRx(false);
      refetchCatalog();
      pushToast(`Created product ${product.name}.`);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to create product.', 'error');
    } finally {
      setSavingNewProd(false);
    }
  };

  const handleSaveEditedProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    if (editingProduct.name.trim().length < 2 || editingProduct.sku.trim().length < 2) {
      pushToast('Product name and SKU must each be at least 2 characters.', 'error');
      return;
    }
    if ((editingProduct.variants || []).some((v) => v.label.trim().length === 0)) {
      pushToast('Fill in the label for each pack/weight option or remove blank rows.', 'error');
      return;
    }
    setSavingEdit(true);
    try {
      const selectedCategory = categories.find((c) => c.id === editingProduct.category_id);
      const validCompare =
        typeof editingProduct.compare_at_price === 'number' &&
        Number.isFinite(editingProduct.compare_at_price) &&
        editingProduct.compare_at_price > 0
          ? editingProduct.compare_at_price
          : undefined;
      const cleanVariants = sanitizeVariants(
        editingProduct.variants || [],
        editingProduct.sku,
        editingProduct.price,
        editingProduct.stock,
      );
      const customUpdatedSpecs = specRowsToRecord(editingSpecRows);
      const updatedSpecs: Record<string, string> = { ...customUpdatedSpecs };
      if (editingProduct.specifications?.['Pack / Tablet Count']?.trim()) {
        updatedSpecs['Pack / Tablet Count'] = editingProduct.specifications['Pack / Tablet Count'].trim();
      }
      if (editingProduct.specifications?.['Pet Weight / Breed Size']?.trim()) {
        updatedSpecs['Pet Weight / Breed Size'] = editingProduct.specifications['Pet Weight / Breed Size'].trim();
      }
      if (Object.keys(updatedSpecs).length === 0 && editingProduct.specifications?.Source) {
        updatedSpecs.Source = editingProduct.specifications.Source;
      }
      const updated: Product = {
        ...editingProduct,
        name: editingProduct.name.trim(),
        sku: editingProduct.sku.trim().toUpperCase(),
        compare_at_price: validCompare,
        variants: cleanVariants,
        specifications: updatedSpecs,
        ingredients: editingProduct.ingredients?.trim() || 'Manufacturer verified formula.',
        description: editingProduct.description.trim() || 'Added via PetDrop Admin Console.',
        images:
          editingProduct.images.length > 0
            ? editingProduct.images
            : [selectedCategory?.image || HERO_MEDIA.salmonDogFood],
      };
      await adminUpsertProduct(updated, false);
      await syncAdminProductToServer(updated);
      setEditingProduct(null);
      refetchCatalog();
      pushToast(`Updated ${updated.name}.`);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to update product.', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDeleteProduct = async () => {
    if (!deletingProduct) return;
    setDeletingBusy(true);
    try {
      await adminDeleteProduct(deletingProduct.id);
      await deleteAdminProductOnServer(deletingProduct.id);
      if (editingProduct?.id === deletingProduct.id) {
        setEditingProduct(null);
      }
      const deletedName = deletingProduct.name;
      setDeletingProduct(null);
      refetchCatalog();
      pushToast(`Deleted ${deletedName}.`);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to delete product.', 'error');
    } finally {
      setDeletingBusy(false);
    }
  };

  const buildCategorySlug = (raw: string) => {
    const cleaned = raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 90);
    return cleaned.length >= 2 ? cleaned : `cat-${Date.now().toString().slice(-4)}`;
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newCatName.trim();
    if (trimmedName.length < 2) {
      pushToast('Category name must be at least 2 characters.', 'error');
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
      await adminUpsertCategory(
        {
          id: catId,
          name: trimmedName,
          slug,
          description: newCatDescription.trim() || 'Custom PetDrop category.',
          image: newCatImage.trim() || HERO_MEDIA.salmonDogFood,
          display_order: nextOrder,
          active: newCatActive,
        },
        true,
      );
      setNewCatName('');
      setNewCatDescription('');
      setNewCatOrder('');
      setNewCatImage(HERO_MEDIA.salmonDogFood);
      setNewCatActive(true);
      refetchCatalog();
      pushToast(`Added category ${trimmedName}.`);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to create category.', 'error');
    } finally {
      setSavingNewCat(false);
    }
  };

  const handleSaveEditedCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;
    const trimmedName = editingCategory.name.trim();
    if (trimmedName.length < 2) {
      pushToast('Category name must be at least 2 characters.', 'error');
      return;
    }
    const cleanSlug = buildCategorySlug(editingCategory.slug || trimmedName);
    setSavingCategoryEdit(true);
    try {
      await adminUpsertCategory(
        {
          ...editingCategory,
          name: trimmedName,
          slug: cleanSlug,
          description: editingCategory.description?.trim() || 'Custom PetDrop category.',
          image: editingCategory.image?.trim() || HERO_MEDIA.salmonDogFood,
          display_order: Number.isFinite(Number(editingCategory.display_order))
            ? Number(editingCategory.display_order)
            : 1,
        },
        false,
      );
      setEditingCategory(null);
      refetchCatalog();
      pushToast(`Updated category ${trimmedName}.`);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to update category.', 'error');
    } finally {
      setSavingCategoryEdit(false);
    }
  };

  const handleConfirmDeleteCategory = async () => {
    if (!deletingCategory) return;
    setDeletingCategoryBusy(true);
    try {
      await adminDeleteCategory(deletingCategory.id);
      if (editingCategory?.id === deletingCategory.id) {
        setEditingCategory(null);
      }
      const deletedName = deletingCategory.name;
      setDeletingCategory(null);
      refetchCatalog();
      pushToast(`Deleted category ${deletedName}.`);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to delete category.', 'error');
    } finally {
      setDeletingCategoryBusy(false);
    }
  };

  const handleCreateBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newBrandName.trim();
    if (trimmedName.length < 2) {
      pushToast('Brand name must be at least 2 characters.', 'error');
      return;
    }
    const slug = buildCategorySlug(trimmedName);
    const baseId = `brand-${slug}`;
    const brandId = brands.some((b) => b.id === baseId)
      ? `${baseId}-${Date.now().toString().slice(-4)}`
      : baseId;

    setSavingNewBrand(true);
    try {
      await adminUpsertBrand(
        {
          id: brandId,
          name: trimmedName,
          slug,
          logo: newBrandLogo.trim() || undefined,
          description: newBrandDescription.trim() || 'Authorized PetDrop partner brand.',
          website: newBrandWebsite.trim() || undefined,
          active: newBrandActive,
        },
        true,
      );
      setNewBrandName('');
      setNewBrandWebsite('');
      setNewBrandDescription('');
      setNewBrandLogo('');
      setNewBrandActive(true);
      refetchCatalog();
      pushToast(`Added brand ${trimmedName}.`);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to create brand.', 'error');
    } finally {
      setSavingNewBrand(false);
    }
  };

  const handleSaveEditedBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBrand) return;
    const trimmedName = editingBrand.name.trim();
    if (trimmedName.length < 2) {
      pushToast('Brand name must be at least 2 characters.', 'error');
      return;
    }
    const cleanSlug = buildCategorySlug(editingBrand.slug || trimmedName);
    setSavingBrandEdit(true);
    try {
      await adminUpsertBrand(
        {
          ...editingBrand,
          name: trimmedName,
          slug: cleanSlug,
          logo: editingBrand.logo?.trim() || undefined,
          description: editingBrand.description?.trim() || 'Authorized PetDrop partner brand.',
          website: editingBrand.website?.trim() || undefined,
        },
        false,
      );
      setEditingBrand(null);
      refetchCatalog();
      pushToast(`Updated brand ${trimmedName}.`);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to update brand.', 'error');
    } finally {
      setSavingBrandEdit(false);
    }
  };

  const handleConfirmDeleteBrand = async () => {
    if (!deletingBrand) return;
    setDeletingBrandBusy(true);
    try {
      await adminDeleteBrand(deletingBrand.id);
      if (editingBrand?.id === deletingBrand.id) {
        setEditingBrand(null);
      }
      const deletedName = deletingBrand.name;
      setDeletingBrand(null);
      refetchCatalog();
      pushToast(`Deleted brand ${deletedName}.`);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to delete brand.', 'error');
    } finally {
      setDeletingBrandBusy(false);
    }
  };

  const navItems: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'products', label: 'Products', icon: ShoppingBag },
    { id: 'categories', label: 'Categories', icon: Boxes },
    { id: 'brands', label: 'Brands', icon: Award },
    { id: 'orders', label: 'Orders', icon: Package },
    { id: 'inventory', label: 'Inventory', icon: Database },
    { id: 'prescriptions', label: 'Prescriptions', icon: FileCheck2 },
    { id: 'coupons', label: 'Coupons', icon: Percent },
    { id: 'reviews', label: 'Reviews', icon: Check },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'staff', label: 'Staff Roles', icon: ShieldCheck },
    { id: 'settings', label: 'Settings', icon: SettingsIcon },
  ];

  return (
    <div className="min-h-screen bg-[#F6F3E9] text-[#303A34] flex flex-col lg:flex-row">
      {/* Separate Admin Sidebar */}
      <aside className="lg:w-64 bg-white border-b lg:border-b-0 lg:border-r border-[#E5E9E3] p-4 flex flex-col justify-between shrink-0">
        <div className="space-y-4">
          <div className="px-2 py-2 flex items-center justify-between">
            <PetDropLogo size="sm" />
            <span className="text-[11px] font-mono text-[#285943] font-semibold">{staffRole}</span>
          </div>
          <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-2 lg:pb-0">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                  tab === item.id
                    ? 'bg-[#285943] text-white'
                    : 'text-[#303A34] hover:bg-[#EEF4ED]'
                }`}
              >
                <item.icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="hidden lg:block pt-4 border-t border-[#E5E9E3] space-y-2">
          <Link to="/" className="block text-xs font-semibold text-[#285943] hover:underline">
            ← Back to Storefront
          </Link>
        </div>
      </aside>

      {/* Main Workspace */}
      <main className="flex-1 p-6 lg:p-8 space-y-6 overflow-x-hidden">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E9E3] pb-4">
          <div>
            <p className="text-xs text-[#8A928C]">PetDrop Operations / {tab.toUpperCase()}</p>
            <h1 className="text-2xl font-bold text-[#303A34]">Administrative Workspace</h1>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={seeding}
              onClick={() => void handleSeedFirestore()}
              className={`px-4 py-2 rounded-lg text-xs font-bold ${
                isFirestoreSeeded
                  ? 'border border-[#E5E9E3] bg-white text-[#303A34] hover:bg-[#EEF4ED]'
                  : 'bg-[#F2B96F] text-[#303A34] hover:bg-[#ebb060]'
              }`}
            >
              {seeding
                ? 'Syncing...'
                : isFirestoreSeeded
                  ? 'Re-sync Catalog & Images'
                  : 'Sync Seed Catalog to Firestore'}
            </button>
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as 'today' | '7d' | '30d' | '90d')}
              className="px-3 py-2 rounded-lg border border-[#E5E9E3] bg-white text-xs font-semibold"
            >
              <option value="today">Today</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="90d">Last 90 Days</option>
            </select>
          </div>
        </header>

        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 tabular-nums">
              <div className="bg-white border border-[#E5E9E3] rounded-xl p-4">
                <p className="text-xs text-[#8A928C]">Revenue</p>
                <p className="text-xl font-extrabold text-[#285943] mt-1">{formatPrice(metrics.revenue)}</p>
              </div>
              <div className="bg-white border border-[#E5E9E3] rounded-xl p-4">
                <p className="text-xs text-[#8A928C]">Orders</p>
                <p className="text-xl font-extrabold mt-1">{metrics.totalOrders}</p>
              </div>
              <div className="bg-white border border-[#E5E9E3] rounded-xl p-4">
                <p className="text-xs text-[#8A928C]">Pending Fulfillment</p>
                <p className="text-xl font-extrabold mt-1">{metrics.pendingOrders}</p>
              </div>
              <div className="bg-white border border-[#E5E9E3] rounded-xl p-4">
                <p className="text-xs text-[#8A928C]">Customers</p>
                <p className="text-xl font-extrabold mt-1">{customers.length}</p>
              </div>
              <div className="bg-white border border-[#E5E9E3] rounded-xl p-4">
                <p className="text-xs text-[#8A928C]">Low / Out Stock</p>
                <p className="text-xl font-extrabold text-amber-700 mt-1">
                  {metrics.lowStock} / {metrics.outOfStock}
                </p>
              </div>
            </div>

            <div className="bg-white border border-[#E5E9E3] rounded-xl p-6 space-y-4">
              <h2 className="text-base font-bold">Catalog Stock by Category</h2>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categoryChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E9E3" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="stock" fill="#285943" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {tab === 'products' && (
          <div className="space-y-6">
            <form onSubmit={handleCreateProduct} className="bg-white border border-[#E5E9E3] rounded-xl p-6 space-y-4">
              <h2 className="text-base font-bold">Create New Product</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-7 gap-3">
                <input value={newProdName} onChange={(e) => setNewProdName(e.target.value)} placeholder="Product Name" className="sm:col-span-2 px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm" />
                <input value={newProdSku} onChange={(e) => setNewProdSku(e.target.value)} placeholder="SKU" className="px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm" />
                <input type="number" step="0.01" min="0" value={newProdPrice} onChange={(e) => setNewProdPrice(e.target.value)} placeholder="Price AED" aria-label="Price AED" className="px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm" />
                <input type="number" step="0.01" min="0" value={newProdCompareAtPrice} onChange={(e) => setNewProdCompareAtPrice(e.target.value)} placeholder="Compare at AED" aria-label="Compare at price AED" className="px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm" />
                <input type="number" min="0" value={newProdStock} onChange={(e) => setNewProdStock(e.target.value)} placeholder="Stock" aria-label="Stock" className="px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm" />
                <select value={newProdCat} onChange={(e) => setNewProdCat(e.target.value)} className="px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm bg-white">
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <select value={newProdBrand} onChange={(e) => setNewProdBrand(e.target.value)} className="px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm bg-white">
                  {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
                <select value={newProdPetType} onChange={(e) => setNewProdPetType(e.target.value as Product['pet_type'])} className="px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm bg-white">
                  <option value="both">Dog &amp; Cat</option>
                  <option value="dog">Dog Only</option>
                  <option value="cat">Cat Only</option>
                  <option value="small_pet">Small Pet</option>
                </select>
                <select value={newProdType} onChange={(e) => setNewProdType(e.target.value as Product['product_type'])} className="px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm bg-white">
                  <option value="food">Food</option>
                  <option value="medicine">Medicine</option>
                  <option value="supplement">Supplement</option>
                  <option value="grooming">Grooming</option>
                  <option value="toy">Toy</option>
                  <option value="accessory">Accessory</option>
                  <option value="hygiene">Hygiene</option>
                </select>
                <input
                  value={newProdDescription}
                  onChange={(e) => setNewProdDescription(e.target.value)}
                  placeholder="Short description..."
                  className="sm:col-span-3 px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  value={newProdPackCount}
                  onChange={(e) => setNewProdPackCount(e.target.value)}
                  placeholder="Pack / Tablet Count (optional, e.g. 6 Chewable Tablets)"
                  className="px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                />
                <input
                  value={newProdWeightSize}
                  onChange={(e) => setNewProdWeightSize(e.target.value)}
                  placeholder="Pet Weight / Breed Size (optional, e.g. 2–4 kg, 10–20 kg)"
                  className="px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8A928C] mb-1">
                  Ingredients &amp; Composition
                </label>
                <textarea
                  rows={2}
                  value={newProdIngredients}
                  onChange={(e) => setNewProdIngredients(e.target.value)}
                  placeholder="e.g. Wild salmon (40%), sweet potato, omega-3 fish oil, vitamins & minerals (or active veterinary ingredients)..."
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                />
              </div>

              <ProductSpecificationsEditor
                rows={newProdSpecRows}
                onChange={setNewProdSpecRows}
              />

              <ProductVariantsManager
                variants={newProdVariants}
                baseSku={newProdSku}
                basePrice={Number(newProdPrice) || 95}
                baseStock={Number(newProdStock) || 25}
                onChange={setNewProdVariants}
                onNotify={pushToast}
              />

              <ProductImageManager
                images={newProdImages}
                onChange={setNewProdImages}
                onNotify={pushToast}
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={newProdRx} onChange={(e) => setNewProdRx(e.target.checked)} className="accent-[#285943]" />
                  Prescription Required (Rx)
                </label>
                <button
                  type="submit"
                  disabled={savingNewProd}
                  className="px-5 py-2 rounded-lg bg-[#285943] text-white text-sm font-semibold hover:bg-[#1E4433] disabled:opacity-50"
                >
                  {savingNewProd ? 'Publishing...' : 'Publish Product'}
                </button>
              </div>
            </form>

            <div className="bg-white border border-[#E5E9E3] rounded-xl overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#EEF4ED] text-xs text-[#285943]">
                  <tr>
                    <th className="px-4 py-3">SKU</th>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3 text-right">Price</th>
                    <th className="px-4 py-3 text-right">Stock</th>
                    <th className="px-4 py-3">Rx</th>
                    <th className="px-4 py-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E9E3] tabular-nums">
                  {products.map((p) => (
                    <tr key={p.id} className="hover:bg-[#F6F3E9]/50">
                      <td className="px-4 py-3 font-mono text-xs">{p.sku}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg overflow-hidden border border-[#E5E9E3] bg-[#EEF4ED] shrink-0">
                            <SafeImage src={p.images?.[0]} alt={p.name} />
                          </div>
                          <div>
                            <p className="font-semibold text-[#303A34]">{p.name}</p>
                            <p className="text-[11px] text-[#8A928C]">
                              {p.images?.length || 0} {p.images?.length === 1 ? 'image' : 'images'}
                              {p.variants?.length > 0 ? ` · ${p.variants.length} ${p.variants.length === 1 ? 'option' : 'options'}` : ''}
                              {!p.published ? ' · Archived' : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span>{formatPrice(p.price)}</span>
                        {typeof p.compare_at_price === 'number' && p.compare_at_price > p.price && (
                          <span className="block text-[11px] text-[#8A928C] line-through">
                            {formatPrice(p.compare_at_price)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">{p.stock}</td>
                      <td className="px-4 py-3 text-xs">{p.prescription_required ? 'Rx' : 'OTC'}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProduct({
                                ...p,
                                images: [...(p.images || [])],
                                variants: (p.variants || []).map((v) => ({ ...v })),
                                specifications: { ...(p.specifications || {}) },
                              });
                              setEditingSpecRows(specRecordToRows(p.specifications));
                            }}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#285943] hover:underline"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const updated = { ...p, published: !p.published };
                                await adminUpsertProduct(updated, false);
                                await syncAdminProductToServer(updated);
                                refetchCatalog();
                                pushToast(`${p.name} ${p.published ? 'archived' : 'published'}.`);
                              } catch (err) {
                                pushToast(err instanceof Error ? err.message : 'Failed to update product status.', 'error');
                              }
                            }}
                            className="text-xs font-semibold text-[#8A928C] hover:text-[#303A34] hover:underline"
                          >
                            {p.published ? 'Archive' : 'Publish'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingProduct(p)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:underline"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {editingProduct && (
              <div
                className="fixed inset-0 z-50 bg-[#303A34]/50 backdrop-blur-xs flex items-center justify-center p-4"
                role="dialog"
                aria-modal="true"
                aria-labelledby="edit-product-title"
              >
                <form
                  onSubmit={handleSaveEditedProduct}
                  className="bg-white border border-[#E5E9E3] rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-xl"
                >
                  <div className="flex items-center justify-between border-b border-[#E5E9E3] pb-3">
                    <div>
                      <p className="text-xs font-mono text-[#8A928C]">{editingProduct.sku}</p>
                      <h3 id="edit-product-title" className="text-lg font-bold text-[#303A34]">
                        Edit Product &amp; Images
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingProduct(null)}
                      aria-label="Close edit product modal"
                      className="p-1.5 rounded-lg text-[#8A928C] hover:bg-[#EEF4ED]"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs text-[#8A928C] mb-1">Product Name</label>
                      <input
                        value={editingProduct.name}
                        onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#8A928C] mb-1">SKU</label>
                      <input
                        value={editingProduct.sku}
                        onChange={(e) => setEditingProduct({ ...editingProduct, sku: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#8A928C] mb-1">Price (AED)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={editingProduct.price}
                        onChange={(e) => setEditingProduct({ ...editingProduct, price: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#8A928C] mb-1">Compare-at Price (AED)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="Optional"
                        value={editingProduct.compare_at_price ?? ''}
                        onChange={(e) =>
                          setEditingProduct({
                            ...editingProduct,
                            compare_at_price:
                              e.target.value === '' ? undefined : Number(e.target.value),
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#8A928C] mb-1">Stock</label>
                      <input
                        type="number"
                        min="0"
                        value={editingProduct.stock}
                        onChange={(e) => setEditingProduct({ ...editingProduct, stock: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#8A928C] mb-1">Category</label>
                      <select
                        value={editingProduct.category_id}
                        onChange={(e) => setEditingProduct({ ...editingProduct, category_id: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm bg-white"
                      >
                        {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-[#8A928C] mb-1">Brand</label>
                      <select
                        value={editingProduct.brand_id}
                        onChange={(e) => setEditingProduct({ ...editingProduct, brand_id: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm bg-white"
                      >
                        {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-[#8A928C] mb-1">Pet Type</label>
                      <select
                        value={editingProduct.pet_type}
                        onChange={(e) => setEditingProduct({ ...editingProduct, pet_type: e.target.value as Product['pet_type'] })}
                        className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm bg-white"
                      >
                        <option value="both">Dog &amp; Cat</option>
                        <option value="dog">Dog Only</option>
                        <option value="cat">Cat Only</option>
                        <option value="small_pet">Small Pet</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-[#8A928C] mb-1">Description</label>
                    <textarea
                      rows={2}
                      value={editingProduct.description}
                      onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-[#8A928C] mb-1">Pack / Tablet Count</label>
                      <input
                        value={editingProduct.specifications?.['Pack / Tablet Count'] || ''}
                        onChange={(e) =>
                          setEditingProduct({
                            ...editingProduct,
                            specifications: {
                              ...(editingProduct.specifications || {}),
                              'Pack / Tablet Count': e.target.value,
                            },
                          })
                        }
                        placeholder="e.g. 6 Chewable Tablets"
                        className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#8A928C] mb-1">Pet Weight / Breed Size</label>
                      <input
                        value={editingProduct.specifications?.['Pet Weight / Breed Size'] || ''}
                        onChange={(e) =>
                          setEditingProduct({
                            ...editingProduct,
                            specifications: {
                              ...(editingProduct.specifications || {}),
                              'Pet Weight / Breed Size': e.target.value,
                            },
                          })
                        }
                        placeholder="e.g. 2–4 kg, 10–20 kg"
                        className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-[#8A928C] mb-1">Ingredients &amp; Composition</label>
                    <textarea
                      rows={2}
                      value={editingProduct.ingredients || ''}
                      onChange={(e) => setEditingProduct({ ...editingProduct, ingredients: e.target.value })}
                      placeholder="Active ingredients, nutrients, or composition details..."
                      className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                    />
                  </div>

                  <ProductSpecificationsEditor
                    rows={editingSpecRows}
                    onChange={setEditingSpecRows}
                  />

                  <ProductVariantsManager
                    variants={editingProduct.variants || []}
                    baseSku={editingProduct.sku}
                    basePrice={editingProduct.price}
                    baseStock={editingProduct.stock}
                    onChange={(nextVariants) =>
                      setEditingProduct({ ...editingProduct, variants: nextVariants })
                    }
                    onNotify={pushToast}
                  />

                  <ProductImageManager
                    images={editingProduct.images}
                    onChange={(imgs) => setEditingProduct({ ...editingProduct, images: imgs })}
                    onNotify={pushToast}
                  />

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E5E9E3]">
                    <div className="flex items-center gap-4">
                      <label className="inline-flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={editingProduct.published}
                          onChange={(e) => setEditingProduct({ ...editingProduct, published: e.target.checked })}
                          className="accent-[#285943]"
                        />
                        Published
                      </label>
                      <label className="inline-flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={editingProduct.prescription_required}
                          onChange={(e) => setEditingProduct({ ...editingProduct, prescription_required: e.target.checked })}
                          className="accent-[#285943]"
                        />
                        Prescription Required (Rx)
                      </label>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDeletingProduct(editingProduct)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-200 text-red-700 text-sm font-semibold hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingProduct(null)}
                        className="px-4 py-2 rounded-lg border border-[#E5E9E3] text-sm font-semibold"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingEdit}
                        className="px-5 py-2 rounded-lg bg-[#285943] text-white text-sm font-semibold hover:bg-[#1E4433] disabled:opacity-50"
                      >
                        {savingEdit ? 'Saving...' : 'Save Changes'}
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            )}

            {deletingProduct && (
              <div
                className="fixed inset-0 z-[60] bg-[#303A34]/55 backdrop-blur-xs flex items-center justify-center p-4"
                role="dialog"
                aria-modal="true"
                aria-labelledby="delete-product-title"
              >
                <div className="bg-white border border-[#E5E9E3] rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
                  <div className="flex items-start gap-3">
                    <div className="w-12 h-12 rounded-xl overflow-hidden border border-[#E5E9E3] bg-[#EEF4ED] shrink-0">
                      <SafeImage src={deletingProduct.images?.[0]} alt={deletingProduct.name} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-mono text-[#8A928C]">{deletingProduct.sku}</p>
                      <h3 id="delete-product-title" className="text-base font-bold text-[#303A34]">
                        Delete this product?
                      </h3>
                      <p className="text-sm text-[#303A34]/80 mt-0.5 line-clamp-2">
                        {deletingProduct.name}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-[#8A928C] leading-relaxed">
                    This permanently removes the product from your catalog and storefront listings. Existing customer order records remain intact.
                  </p>
                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      disabled={deletingBusy}
                      onClick={() => setDeletingProduct(null)}
                      className="px-4 py-2 rounded-lg border border-[#E5E9E3] text-sm font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={deletingBusy}
                      onClick={() => void handleConfirmDeleteProduct()}
                      className="px-4 py-2 rounded-lg bg-red-700 text-white text-sm font-semibold hover:bg-red-800 disabled:opacity-50"
                    >
                      {deletingBusy ? 'Deleting...' : 'Delete Product'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'categories' && (
          <div className="space-y-6">
            <form
              onSubmit={handleCreateCategory}
              className="bg-white border border-[#E5E9E3] rounded-xl p-6 space-y-4"
            >
              <h2 className="text-base font-bold">Add New Category</h2>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <input
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="Category Name (e.g. Bird Care)"
                  className="sm:col-span-2 px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                />
                <input
                  type="number"
                  min="1"
                  value={newCatOrder}
                  onChange={(e) => setNewCatOrder(e.target.value)}
                  placeholder={`Order (#${categories.length + 1})`}
                  aria-label="Display Order"
                  className="px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                />
                <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm bg-[#F6F3E9]/40">
                  <input
                    type="checkbox"
                    checked={newCatActive}
                    onChange={(e) => setNewCatActive(e.target.checked)}
                    className="accent-[#285943]"
                  />
                  Show on Storefront
                </label>
              </div>

              <input
                value={newCatDescription}
                onChange={(e) => setNewCatDescription(e.target.value)}
                placeholder="Short category description..."
                className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
              />

              <CategoryImageField
                image={newCatImage}
                onChange={setNewCatImage}
                onNotify={pushToast}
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
            </form>

            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#303A34]">
                Manage Categories ({categories.length})
              </h2>
              <p className="text-xs text-[#8A928C]">Edit details, change image, or delete categories below.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {categories.map((c) => {
                const productCount = products.filter((p) => p.category_id === c.id).length;
                return (
                  <div
                    key={c.id}
                    className="bg-white border border-[#E5E9E3] rounded-xl overflow-hidden flex flex-col justify-between"
                  >
                    <div className="aspect-[4/3] bg-[#EEF4ED] relative">
                      <SafeImage
                        src={c.image || HERO_MEDIA.salmonDogFood}
                        alt={c.name}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-white/90 text-[11px] font-mono font-semibold text-[#303A34]">
                        #{c.display_order}
                      </span>
                      {!c.active && (
                        <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-semibold">
                          Hidden
                        </span>
                      )}
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-bold text-sm text-[#303A34]">{c.name}</p>
                          <span className="text-[11px] text-[#8A928C] whitespace-nowrap">
                            {productCount} {productCount === 1 ? 'item' : 'items'}
                          </span>
                        </div>
                        <p className="text-[11px] font-mono text-[#8A928C] mt-0.5">{c.slug}</p>
                        {c.description && (
                          <p className="text-xs text-[#303A34]/75 line-clamp-2 mt-1.5">
                            {c.description}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E5E9E3]">
                        <button
                          type="button"
                          onClick={() => setEditingCategory({ ...c })}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E9E3] text-xs font-semibold text-[#285943] hover:bg-[#EEF4ED] transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingCategory(c)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 bg-red-50/70 text-xs font-semibold text-red-700 hover:bg-red-100 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {editingCategory && (
              <div
                className="fixed inset-0 z-50 bg-[#303A34]/50 backdrop-blur-xs flex items-center justify-center p-4"
                role="dialog"
                aria-modal="true"
                aria-labelledby="edit-category-title"
              >
                <form
                  onSubmit={handleSaveEditedCategory}
                  className="bg-white border border-[#E5E9E3] rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-xl"
                >
                  <div className="flex items-center justify-between border-b border-[#E5E9E3] pb-3">
                    <div>
                      <p className="text-xs font-mono text-[#8A928C]">{editingCategory.id}</p>
                      <h3 id="edit-category-title" className="text-lg font-bold text-[#303A34]">
                        Edit Category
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

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs text-[#8A928C] mb-1">Category Name</label>
                      <input
                        value={editingCategory.name}
                        onChange={(e) =>
                          setEditingCategory({ ...editingCategory, name: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#8A928C] mb-1">Display Order</label>
                      <input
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

                  <div>
                    <label className="block text-xs text-[#8A928C] mb-1">Slug</label>
                    <input
                      value={editingCategory.slug}
                      onChange={(e) =>
                        setEditingCategory({ ...editingCategory, slug: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-[#8A928C] mb-1">Description</label>
                    <textarea
                      rows={2}
                      value={editingCategory.description || ''}
                      onChange={(e) =>
                        setEditingCategory({ ...editingCategory, description: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                    />
                  </div>

                  <CategoryImageField
                    image={editingCategory.image || ''}
                    onChange={(nextUrl) =>
                      setEditingCategory({ ...editingCategory, image: nextUrl })
                    }
                    onNotify={pushToast}
                  />

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E5E9E3]">
                    <label className="inline-flex items-center gap-2 text-sm">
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
                      const linkedCount = products.filter(
                        (p) => p.category_id === deletingCategory.id,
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
        )}

        {tab === 'brands' && (
          <div className="space-y-6">
            <form
              onSubmit={handleCreateBrand}
              className="bg-white border border-[#E5E9E3] rounded-xl p-6 space-y-4"
            >
              <h2 className="text-base font-bold">Add Partner Brand &amp; Home Icon</h2>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <input
                  value={newBrandName}
                  onChange={(e) => setNewBrandName(e.target.value)}
                  placeholder="Brand Name (e.g. Royal Canin)"
                  className="sm:col-span-2 px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                />
                <input
                  type="url"
                  value={newBrandWebsite}
                  onChange={(e) => setNewBrandWebsite(e.target.value)}
                  placeholder="Website (optional, https://...)"
                  className="px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                />
                <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm bg-[#F6F3E9]/40">
                  <input
                    type="checkbox"
                    checked={newBrandActive}
                    onChange={(e) => setNewBrandActive(e.target.checked)}
                    className="accent-[#285943]"
                  />
                  Show on Home &amp; Shop
                </label>
              </div>

              <input
                value={newBrandDescription}
                onChange={(e) => setNewBrandDescription(e.target.value)}
                placeholder="Short brand tagline or description..."
                className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
              />

              <BrandLogoField
                brandName={newBrandName}
                logo={newBrandLogo}
                onChange={setNewBrandLogo}
                onNotify={pushToast}
              />

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingNewBrand}
                  className="px-5 py-2 rounded-lg bg-[#285943] text-white text-sm font-semibold hover:bg-[#1E4433] disabled:opacity-50"
                >
                  {savingNewBrand ? 'Adding...' : 'Add Brand'}
                </button>
              </div>
            </form>

            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#303A34]">
                Manage Partner Brands ({brands.length})
              </h2>
              <p className="text-xs text-[#8A928C]">
                Active brands appear in the Trusted Partner Brands section at the end of the Home page.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {brands.map((b) => {
                const productCount = products.filter((p) => p.brand_id === b.id).length;
                return (
                  <div
                    key={b.id}
                    className="bg-white border border-[#E5E9E3] rounded-xl overflow-hidden flex flex-col justify-between"
                  >
                    <div className="p-4 bg-[#F6F3E9]/55 border-b border-[#E5E9E3] flex items-center justify-center h-28 relative">
                      <BrandLogoMark name={b.name} logo={b.logo} />
                      {!b.active && (
                        <span className="absolute top-2.5 right-2.5 text-[11px] font-semibold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-md">
                          Hidden
                        </span>
                      )}
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-bold text-sm text-[#303A34]">{b.name}</p>
                          <span className="text-[11px] text-[#8A928C] whitespace-nowrap">
                            {productCount} {productCount === 1 ? 'item' : 'items'}
                          </span>
                        </div>
                        <p className="text-[11px] font-mono text-[#8A928C] mt-0.5">{b.slug}</p>
                        {b.description && (
                          <p className="text-xs text-[#303A34]/75 line-clamp-2 mt-1.5">
                            {b.description}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E5E9E3]">
                        <button
                          type="button"
                          onClick={() => setEditingBrand({ ...b })}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E9E3] text-xs font-semibold text-[#285943] hover:bg-[#EEF4ED] transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingBrand(b)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 bg-red-50/70 text-xs font-semibold text-red-700 hover:bg-red-100 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {editingBrand && (
              <div
                className="fixed inset-0 z-50 bg-[#303A34]/50 backdrop-blur-xs flex items-center justify-center p-4"
                role="dialog"
                aria-modal="true"
                aria-labelledby="edit-brand-title"
              >
                <form
                  onSubmit={handleSaveEditedBrand}
                  className="bg-white border border-[#E5E9E3] rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-xl"
                >
                  <div className="flex items-center justify-between border-b border-[#E5E9E3] pb-3">
                    <div>
                      <p className="text-xs font-mono text-[#8A928C]">{editingBrand.id}</p>
                      <h3 id="edit-brand-title" className="text-lg font-bold text-[#303A34]">
                        Edit Brand &amp; Icon
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingBrand(null)}
                      aria-label="Close edit brand modal"
                      className="p-1.5 rounded-lg text-[#8A928C] hover:bg-[#EEF4ED]"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-[#8A928C] mb-1">Brand Name</label>
                      <input
                        value={editingBrand.name}
                        onChange={(e) =>
                          setEditingBrand({ ...editingBrand, name: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#8A928C] mb-1">Slug</label>
                      <input
                        value={editingBrand.slug}
                        onChange={(e) =>
                          setEditingBrand({ ...editingBrand, slug: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-[#8A928C] mb-1">Website (Optional)</label>
                    <input
                      type="url"
                      value={editingBrand.website || ''}
                      onChange={(e) =>
                        setEditingBrand({ ...editingBrand, website: e.target.value })
                      }
                      placeholder="https://..."
                      className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-[#8A928C] mb-1">Description</label>
                    <textarea
                      rows={2}
                      value={editingBrand.description || ''}
                      onChange={(e) =>
                        setEditingBrand({ ...editingBrand, description: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
                    />
                  </div>

                  <BrandLogoField
                    brandName={editingBrand.name}
                    logo={editingBrand.logo || ''}
                    onChange={(nextLogo) =>
                      setEditingBrand({ ...editingBrand, logo: nextLogo })
                    }
                    onNotify={pushToast}
                  />

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E5E9E3]">
                    <label className="inline-flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={editingBrand.active}
                        onChange={(e) =>
                          setEditingBrand({ ...editingBrand, active: e.target.checked })
                        }
                        className="accent-[#285943]"
                      />
                      Active on Home &amp; Storefront
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDeletingBrand(editingBrand)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-200 text-red-700 text-sm font-semibold hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingBrand(null)}
                        className="px-4 py-2 rounded-lg border border-[#E5E9E3] text-sm font-semibold"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingBrandEdit}
                        className="px-5 py-2 rounded-lg bg-[#285943] text-white text-sm font-semibold hover:bg-[#1E4433] disabled:opacity-50"
                      >
                        {savingBrandEdit ? 'Saving...' : 'Save Changes'}
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            )}

            {deletingBrand && (
              <div
                className="fixed inset-0 z-[60] bg-[#303A34]/55 backdrop-blur-xs flex items-center justify-center p-4"
                role="dialog"
                aria-modal="true"
                aria-labelledby="delete-brand-title"
              >
                <div className="bg-white border border-[#E5E9E3] rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
                  <div className="flex items-start gap-3">
                    <div className="w-16 h-12 rounded-xl border border-[#E5E9E3] bg-[#F6F3E9]/70 p-2 flex items-center justify-center shrink-0">
                      <BrandLogoMark name={deletingBrand.name} logo={deletingBrand.logo} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-mono text-[#8A928C]">{deletingBrand.slug}</p>
                      <h3 id="delete-brand-title" className="text-base font-bold text-[#303A34]">
                        Delete this brand?
                      </h3>
                      <p className="text-sm text-[#303A34]/80 mt-0.5 line-clamp-2">
                        {deletingBrand.name}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-[#8A928C] leading-relaxed">
                    {(() => {
                      const linkedCount = products.filter(
                        (p) => p.brand_id === deletingBrand.id,
                      ).length;
                      return linkedCount > 0
                        ? `${linkedCount} product${linkedCount === 1 ? ' is' : 's are'} currently linked to this brand. Products will stay in your catalog, and you can reassign their brand anytime.`
                        : 'This removes the brand from Admin, the Home page showcase, and Shop filters.';
                    })()}
                  </p>
                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      disabled={deletingBrandBusy}
                      onClick={() => setDeletingBrand(null)}
                      className="px-4 py-2 rounded-lg border border-[#E5E9E3] text-sm font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={deletingBrandBusy}
                      onClick={() => void handleConfirmDeleteBrand()}
                      className="px-4 py-2 rounded-lg bg-red-700 text-white text-sm font-semibold hover:bg-red-800 disabled:opacity-50"
                    >
                      {deletingBrandBusy ? 'Deleting...' : 'Delete Brand'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'orders' && (
          <div className="bg-white border border-[#E5E9E3] rounded-xl overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#EEF4ED] text-xs text-[#285943]">
                <tr>
                  <th className="px-4 py-3">Order #</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3">Order Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E9E3] tabular-nums">
                {orders.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-[#8A928C]">
                      No orders recorded in Firestore yet.
                    </td>
                  </tr>
                ) : (
                  orders.map((order) => (
                    <tr key={order.id}>
                      <td className="px-4 py-3 font-mono text-xs font-bold">{order.order_number}</td>
                      <td className="px-4 py-3 text-xs">{order.customer_snapshot?.email}</td>
                      <td className="px-4 py-3 text-right font-semibold">{order.currency} {order.total.toFixed(2)}</td>
                      <td className="px-4 py-3 text-xs">{order.payment_status}</td>
                      <td className="px-4 py-3">
                        <select
                          value={order.order_status}
                          onChange={async (e) => {
                            const nextStatus = e.target.value as OrderStatus;
                            await adminUpdateOrderStatus(
                              order,
                              nextStatus,
                              nextStatus === 'Delivered' ? 'Paid' : order.payment_status,
                              user.email || 'admin',
                            );
                            pushToast(`Updated ${order.order_number} to ${nextStatus}.`);
                            void loadOperationalData();
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-[#E5E9E3] bg-white text-xs font-semibold"
                        >
                          {['Pending', 'Awaiting Payment', 'Confirmed', 'Processing', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled', 'Refunded'].map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'inventory' && (
          <div className="space-y-6">
            <div className="bg-white border border-[#E5E9E3] rounded-xl overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#EEF4ED] text-xs text-[#285943]">
                  <tr>
                    <th className="px-4 py-3">SKU</th>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3 text-right">On Hand</th>
                    <th className="px-4 py-3">Quick Restock</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E9E3] tabular-nums">
                  {products.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-mono text-xs">{p.sku}</td>
                      <td className="px-4 py-3 font-semibold">{p.name}</td>
                      <td className="px-4 py-3 text-right">{p.stock}</td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={async () => {
                            await adminAdjustStock(p.id, p.sku, p.stock + 10, 10, 'restock', user.uid, 'Admin +10 restock');
                            refetchCatalog();
                            void loadOperationalData();
                            pushToast(`Added +10 stock to ${p.sku}.`);
                          }}
                          className="px-3 py-1 rounded-lg bg-[#EEF4ED] text-[#285943] text-xs font-semibold"
                        >
                          +10 Units
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {movements.length > 0 && (
              <div className="bg-white border border-[#E5E9E3] rounded-xl p-5 space-y-2">
                <h3 className="text-sm font-bold">Recent Stock Movements ({inventory.length} SKUs tracked)</h3>
                {movements.slice(0, 8).map((m) => (
                  <p key={m.id} className="text-xs text-[#303A34]/80">
                    <span className="font-mono">{m.sku}</span> · {m.delta > 0 ? `+${m.delta}` : m.delta} · {m.reason} ({m.note})
                  </p>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'prescriptions' && (
          <AdminPrescriptionsQueue
            prescriptions={prescriptions}
            reviewerUid={user.uid}
            onReview={adminReviewPrescription}
            onRefresh={() => void loadOperationalData()}
            pushToast={pushToast}
          />
        )}

        {tab === 'coupons' && (
          <div className="space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newCouponCode.trim()) return;
                const code = newCouponCode.trim().toUpperCase();
                await adminUpsertCoupon(
                  {
                    id: `coupon-${code.toLowerCase()}`,
                    code,
                    type: 'percentage',
                    value: Number(newCouponValue) || 10,
                    min_order_amount: 100,
                    max_uses: 500,
                    uses_count: 0,
                    active: true,
                  },
                  true,
                );
                setNewCouponCode('');
                void loadOperationalData();
                pushToast(`Coupon ${code} created.`);
              }}
              className="bg-white border border-[#E5E9E3] rounded-xl p-5 flex flex-wrap gap-3"
            >
              <input value={newCouponCode} onChange={(e) => setNewCouponCode(e.target.value)} placeholder="Coupon Code" className="px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm" />
              <input type="number" value={newCouponValue} onChange={(e) => setNewCouponValue(e.target.value)} placeholder="% Discount" className="w-32 px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm" />
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#285943] text-white text-sm font-semibold">Create Coupon</button>
            </form>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {coupons.map((c) => (
                <div key={c.id} className="bg-white border border-[#E5E9E3] rounded-xl p-4">
                  <p className="font-mono font-bold text-[#285943]">{c.code}</p>
                  <p className="text-xs text-[#8A928C] mt-1">{c.value}{c.type === 'percentage' ? '%' : ' AED'} off · Used {c.uses_count}/{c.max_uses}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'reviews' && (
          <div className="space-y-3">
            {reviews.map((r) => (
              <div key={r.id} className="bg-white border border-[#E5E9E3] rounded-xl p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-bold">{r.author_name} · {r.rating}/5</p>
                  <p className="text-xs text-[#303A34]/80">{r.comment}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await adminModerateReview(r.id, !r.approved);
                    void loadOperationalData();
                    pushToast(`Review ${r.approved ? 'hidden' : 'approved'}.`);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-[#E5E9E3] text-xs font-semibold"
                >
                  {r.approved ? 'Unpublish' : 'Approve'}
                </button>
              </div>
            ))}
          </div>
        )}

        {tab === 'customers' && (
          <div className="bg-white border border-[#E5E9E3] rounded-xl overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#EEF4ED] text-xs text-[#285943]">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Emirate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E9E3]">
                {customers.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-semibold">{c.display_name}</td>
                    <td className="px-4 py-3 text-xs">{c.email}</td>
                    <td className="px-4 py-3 text-xs">{c.preferred_emirate || 'Dubai'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'staff' && (
          <div className="space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!staffUid.trim() || !staffEmail.trim()) return;
                await adminUpsertStaffMember({
                  id: staffUid.trim(),
                  uid: staffUid.trim(),
                  email: staffEmail.trim(),
                  role: newStaffRole,
                  active: true,
                });
                setStaffUid('');
                setStaffEmail('');
                void loadOperationalData();
                pushToast('Staff role updated.');
              }}
              className="bg-white border border-[#E5E9E3] rounded-xl p-5 grid grid-cols-1 sm:grid-cols-4 gap-3"
            >
              <input value={staffUid} onChange={(e) => setStaffUid(e.target.value)} placeholder="Firebase User UID" className="px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm" />
              <input value={staffEmail} onChange={(e) => setStaffEmail(e.target.value)} placeholder="Staff Email" className="px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm" />
              <select value={newStaffRole} onChange={(e) => setNewStaffRole(e.target.value as StaffRole)} className="px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm bg-white">
                <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                <option value="STORE_MANAGER">STORE_MANAGER</option>
                <option value="INVENTORY_MANAGER">INVENTORY_MANAGER</option>
                <option value="ORDER_MANAGER">ORDER_MANAGER</option>
              </select>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#285943] text-white text-sm font-semibold">Assign Role</button>
            </form>
            <div className="bg-white border border-[#E5E9E3] rounded-xl p-5 space-y-2 text-xs">
              <p className="font-bold text-sm">Active Staff Members ({staff.length + 1})</p>
              <p>naeemkk10000@gmail.com · SUPER_ADMIN (Bootstrapped Owner)</p>
              {staff.map((m) => (
                <p key={m.id}>{m.email} ({m.uid}) · {m.role}</p>
              ))}
            </div>
          </div>
        )}

        {tab === 'settings' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await adminSaveStoreSettings(settingsDraft);
              refetchCatalog();
              pushToast('Store settings saved to Firestore.');
            }}
            className="bg-white border border-[#E5E9E3] rounded-xl p-6 space-y-5"
          >
            <h2 className="text-lg font-bold">Storefront, UAE VAT & Compliance Settings</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-[#8A928C] mb-1">Brand Name</label>
                <input value={settingsDraft.brand_name} onChange={(e) => setSettingsDraft({ ...settingsDraft, brand_name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm" />
              </div>
              <div>
                <label className="block text-xs text-[#8A928C] mb-1">Currency</label>
                <input value={settingsDraft.currency_code} onChange={(e) => setSettingsDraft({ ...settingsDraft, currency_code: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm" />
              </div>
              <div>
                <label className="block text-xs text-[#8A928C] mb-1">UAE VAT (%)</label>
                <input type="number" step="0.5" value={settingsDraft.vat_rate_percent} onChange={(e) => setSettingsDraft({ ...settingsDraft, vat_rate_percent: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm" />
              </div>
              <div>
                <label className="block text-xs text-[#8A928C] mb-1">Free Shipping Threshold (AED)</label>
                <input type="number" value={settingsDraft.free_shipping_threshold} onChange={(e) => setSettingsDraft({ ...settingsDraft, free_shipping_threshold: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm" />
              </div>
              <div>
                <label className="block text-xs text-[#8A928C] mb-1">Standard Shipping Fee (AED)</label>
                <input type="number" value={settingsDraft.standard_shipping_fee} onChange={(e) => setSettingsDraft({ ...settingsDraft, standard_shipping_fee: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm" />
              </div>
              <div>
                <label className="block text-xs text-[#8A928C] mb-1">Express Shipping Fee (AED)</label>
                <input type="number" value={settingsDraft.express_shipping_fee} onChange={(e) => setSettingsDraft({ ...settingsDraft, express_shipping_fee: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm" />
              </div>
              <div>
                <label className="block text-xs text-[#8A928C] mb-1">WhatsApp / Support Number</label>
                <input value={settingsDraft.support_phone} onChange={(e) => setSettingsDraft({ ...settingsDraft, support_phone: e.target.value })} placeholder="+971 55 367 9851" className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm" />
              </div>
              <div>
                <label className="block text-xs text-[#8A928C] mb-1">Support Email</label>
                <input type="email" value={settingsDraft.support_email} onChange={(e) => setSettingsDraft({ ...settingsDraft, support_email: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm" />
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-[#E5E9E3]">
              <label className="flex items-center gap-2.5 text-sm">
                <input type="checkbox" checked={settingsDraft.cod_enabled} onChange={(e) => setSettingsDraft({ ...settingsDraft, cod_enabled: e.target.checked })} className="accent-[#285943]" />
                Enable Cash on Delivery (COD)
              </label>
              <label className="flex items-center gap-2.5 text-sm">
                <input type="checkbox" checked={settingsDraft.online_gateway_enabled} onChange={(e) => setSettingsDraft({ ...settingsDraft, online_gateway_enabled: e.target.checked })} className="accent-[#285943]" />
                Enable UAE Online Payment Gateway Layer
              </label>
              <div className="p-4 rounded-xl bg-[#EEF4ED] border border-[#A8C99A] space-y-1.5">
                <label className="flex items-center gap-2.5 text-sm font-bold text-[#285943]">
                  <input
                    type="checkbox"
                    checked={settingsDraft.restricted_medicine_sales_enabled}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, restricted_medicine_sales_enabled: e.target.checked })}
                    className="accent-[#285943]"
                  />
                  Enable Restricted Veterinary Medicine Sales (Compliance Flag)
                </label>
                <p className="text-xs text-[#303A34]/80 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#285943] shrink-0 mt-0.5" />
                  Keep disabled until applicable UAE veterinary, pharmacy, and online sales licensing (e.g., MOCCAE and emirate municipal/health approvals) are confirmed for legal review.
                </p>
              </div>
            </div>

            <button type="submit" className="px-6 py-2.5 rounded-lg bg-[#285943] text-white text-sm font-semibold hover:bg-[#1E4433]">
              Save Store Settings
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
