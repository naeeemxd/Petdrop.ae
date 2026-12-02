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
  Users,
  X,
} from 'lucide-react';
import { ProductImageManager } from '../components/admin/ProductImageManager';
import { PetDropLogo } from '../components/common/PetDropLogo';
import { SafeImage } from '../components/common/SafeImage';
import { useStore } from '../context/StoreContext';
import { HERO_MEDIA } from '../data/seedCatalog';
import { syncAdminProductToServer } from '../services/apiClient';
import {
  adminAdjustStock,
  adminFetchAllOperationalData,
  adminModerateReview,
  adminReviewPrescription,
  adminSaveStoreSettings,
  adminUpdateOrderStatus,
  adminUpsertCategory,
  adminUpsertCoupon,
  adminUpsertProduct,
  adminUpsertStaffMember,
  seedCatalogToFirestore,
} from '../services/firestoreService';
import type {
  AdminMember,
  Coupon,
  InventoryMovement,
  InventoryRecord,
  Order,
  OrderStatus,
  Prescription,
  Product,
  Review,
  StaffRole,
  StoreSettings,
} from '../types/petdrop';

type AdminTab =
  | 'overview'
  | 'products'
  | 'categories'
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
  const [newProdStock, setNewProdStock] = useState('25');
  const [newProdCat, setNewProdCat] = useState(categories[0]?.id || 'cat-dog-food');
  const [newProdBrand, setNewProdBrand] = useState(brands[0]?.id || 'brand-verdant-paws');
  const [newProdPetType, setNewProdPetType] = useState<Product['pet_type']>('both');
  const [newProdType, setNewProdType] = useState<Product['product_type']>('food');
  const [newProdDescription, setNewProdDescription] = useState('');
  const [newProdImages, setNewProdImages] = useState<string[]>([]);
  const [newProdRx, setNewProdRx] = useState(false);

  // Edit Product Modal State
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // New Category Form
  const [newCatName, setNewCatName] = useState('');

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

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newProdName.trim().length < 2 || newProdSku.trim().length < 2) {
      pushToast('Product name and SKU must each be at least 2 characters.', 'error');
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
      price: Number(newProdPrice) || 95,
      variants: [],
      stock: Number(newProdStock) || 0,
      specifications: { Source: 'PetDrop Admin' },
      ingredients: 'Manufacturer verified formula.',
      prescription_required: newProdRx,
      featured: false,
      best_seller: false,
      published: true,
      rating: 5,
      review_count: 0,
    };
    try {
      await adminUpsertProduct(product, true);
      await syncAdminProductToServer(product);
      setNewProdName('');
      setNewProdSku('');
      setNewProdDescription('');
      setNewProdImages([]);
      setNewProdRx(false);
      refetchCatalog();
      pushToast(`Created product ${product.name}.`);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to create product.', 'error');
    }
  };

  const handleSaveEditedProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    if (editingProduct.name.trim().length < 2 || editingProduct.sku.trim().length < 2) {
      pushToast('Product name and SKU must each be at least 2 characters.', 'error');
      return;
    }
    setSavingEdit(true);
    try {
      const selectedCategory = categories.find((c) => c.id === editingProduct.category_id);
      const updated: Product = {
        ...editingProduct,
        name: editingProduct.name.trim(),
        sku: editingProduct.sku.trim().toUpperCase(),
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

  const navItems: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'products', label: 'Products', icon: ShoppingBag },
    { id: 'categories', label: 'Categories', icon: Boxes },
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
              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <input value={newProdName} onChange={(e) => setNewProdName(e.target.value)} placeholder="Product Name" className="sm:col-span-2 px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm" />
                <input value={newProdSku} onChange={(e) => setNewProdSku(e.target.value)} placeholder="SKU" className="px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm" />
                <input type="number" step="0.01" min="0" value={newProdPrice} onChange={(e) => setNewProdPrice(e.target.value)} placeholder="Price AED" className="px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm" />
                <input type="number" min="0" value={newProdStock} onChange={(e) => setNewProdStock(e.target.value)} placeholder="Stock" className="px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm" />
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
                <button type="submit" className="px-5 py-2 rounded-lg bg-[#285943] text-white text-sm font-semibold hover:bg-[#1E4433]">
                  Publish Product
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
                              {!p.published ? ' · Archived' : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">{formatPrice(p.price)}</td>
                      <td className="px-4 py-3 text-right">{p.stock}</td>
                      <td className="px-4 py-3 text-xs">{p.prescription_required ? 'Rx' : 'OTC'}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => setEditingProduct({ ...p, images: [...(p.images || [])] })}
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
                    <div className="flex items-center gap-2">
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
          </div>
        )}

        {tab === 'categories' && (
          <div className="space-y-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newCatName.trim()) return;
                const slug = newCatName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
                await adminUpsertCategory(
                  {
                    id: `cat-${slug}`,
                    name: newCatName.trim(),
                    slug,
                    description: 'Custom PetDrop category.',
                    image: HERO_MEDIA.salmonDogFood,
                    display_order: categories.length + 1,
                    active: true,
                  },
                  true,
                );
                setNewCatName('');
                refetchCatalog();
                pushToast('Category added.');
              }}
              className="bg-white border border-[#E5E9E3] rounded-xl p-5 flex gap-3"
            >
              <input value={newCatName} onChange={(e) => setNewCatName(e.target.value)} placeholder="New Category Name" className="flex-1 px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm" />
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#285943] text-white text-sm font-semibold">Add Category</button>
            </form>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {categories.map((c) => (
                <div key={c.id} className="bg-white border border-[#E5E9E3] rounded-xl p-4">
                  <p className="font-bold text-sm">{c.name}</p>
                  <p className="text-xs text-[#8A928C] mt-1">{c.slug}</p>
                </div>
              ))}
            </div>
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
          <div className="space-y-4">
            <h2 className="text-lg font-bold">Veterinary Prescription Review Queue</h2>
            {prescriptions.length === 0 ? (
              <div className="bg-white border border-[#E5E9E3] rounded-xl p-8 text-sm text-[#8A928C]">
                No prescriptions awaiting review.
              </div>
            ) : (
              prescriptions.map((rx) => (
                <div key={rx.id} className="bg-white border border-[#E5E9E3] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold">{rx.pet_name} ({rx.pet_species}) · {rx.file_name}</p>
                    <p className="text-xs text-[#8A928C]">Current Status: <strong>{rx.status}</strong> · User: {rx.user_id}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await adminReviewPrescription(rx.id, 'Approved', 'Manually verified by authorized staff.', user.uid);
                        void loadOperationalData();
                        pushToast('Prescription approved.');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#285943] text-white text-xs font-semibold"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await adminReviewPrescription(rx.id, 'Rejected', 'Unclear or expired veterinary prescription.', user.uid);
                        void loadOperationalData();
                        pushToast('Prescription rejected.', 'info');
                      }}
                      className="px-3 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs font-semibold"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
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
