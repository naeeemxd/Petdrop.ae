import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  FileText,
  Heart,
  LayoutDashboard,
  MapPin,
  Package,
  ShieldCheck,
  Star,
  Trash2,
  Truck,
  User as UserIcon,
} from 'lucide-react';
import { doc, getDoc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { DeliveryTrackingCard } from '../components/orders/DeliveryTrackingCard';
import { useStore } from '../context/StoreContext';
import { db } from '../firebase/client';
import {
  dispatchPrescriptionNotification,
  getPrescriptionSignedUrl,
  uploadPrescriptionToPrivateStorage,
} from '../services/apiClient';
import { prepareImageForUpload, readFileAsDataUrl } from '../utils/imageUpload';
import {
  cancelCustomerOrder,
  createPrescriptionRecord,
  deleteAddress,
  listUserAddresses,
  listUserOrders,
  listUserPrescriptions,
  saveAddress,
  subscribeUserOrders,
} from '../services/firestoreService';
import type { CustomerAddress, Order, Prescription } from '../types/petdrop';

type AccountTab =
  | 'overview'
  | 'orders'
  | 'addresses'
  | 'wishlist'
  | 'reviews'
  | 'profile'
  | 'prescriptions';

export function CustomerDashboardPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    user,
    authReady,
    signInWithGoogle,
    logout,
    products,
    reviews,
    wishlist,
    toggleWishlist,
    addToCart,
    settings,
    formatPrice,
    pushToast,
  } = useStore();

  const deriveTab = (): AccountTab => {
    if (location.pathname.includes('/orders')) return 'orders';
    if (location.pathname.includes('/wishlist')) return 'wishlist';
    if (location.pathname.includes('/prescriptions')) return 'prescriptions';
    return 'overview';
  };

  const searchParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const queryOrder = (searchParams.get('order') || '').trim();
  const queryTracking = (searchParams.get('tracking') || '').trim();
  const initialLookupOrder = queryOrder || queryTracking;

  const [activeTab, setActiveTab] = useState<AccountTab>(deriveTab);
  const [orders, setOrders] = useState<Order[]>([]);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedOrderNumber, setSelectedOrderNumber] = useState(initialLookupOrder);
  const [autoTrackRequested, setAutoTrackRequested] = useState(Boolean(initialLookupOrder));
  const trackingPanelRef = useRef<HTMLDivElement | null>(null);

  // Profile fields
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('+971 ');
  const [preferredEmirate, setPreferredEmirate] = useState('Dubai');

  // Address form
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrCity, setAddrCity] = useState('Dubai');
  const [addrEmirate, setAddrEmirate] = useState('Dubai');
  const [addrPhone, setAddrPhone] = useState('+971 50 ');

  // Rx upload
  const [rxPetName, setRxPetName] = useState('');
  const [rxSpecies, setRxSpecies] = useState<'dog' | 'cat' | 'other'>('dog');
  const [rxClinic, setRxClinic] = useState('');

  useEffect(() => {
    setActiveTab(deriveTab());
  }, [location.pathname]);

  useEffect(() => {
    if (initialLookupOrder) {
      setSelectedOrderNumber(initialLookupOrder);
      setAutoTrackRequested(true);
    }
  }, [initialLookupOrder]);

  const loadAccountData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [ord, addr, rx, userSnap] = await Promise.all([
        listUserOrders(user.uid),
        listUserAddresses(user.uid),
        listUserPrescriptions(user.uid),
        getDoc(doc(db, 'users', user.uid)),
      ]);
      setOrders(ord);
      setAddresses(addr);
      setPrescriptions(rx);
      if (userSnap.exists()) {
        const u = userSnap.data();
        setDisplayName(u.display_name || user.displayName || '');
        setPhone(u.phone || '+971 ');
        setPreferredEmirate(u.preferred_emirate || 'Dubai');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAccountData();
  }, [user]);

  // Real-time Firestore subscription: instantly updates user order status & courier tracking when Admin saves Track ID
  useEffect(() => {
    if (!user) {
      setOrders([]);
      return;
    }
    const unsubscribe = subscribeUserOrders(
      user.uid,
      (liveOrders) => {
        setOrders(liveOrders);
      },
      (err) => {
        console.warn('Real-time order sync warning:', err);
      },
    );
    return () => unsubscribe();
  }, [user]);

  const handleTrackOrderDelivery = (orderNumber: string) => {
    const clean = orderNumber.trim().toUpperCase();
    if (!clean) return;
    setSelectedOrderNumber(clean);
    setAutoTrackRequested(true);
    trackingPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (!authReady) {
    return <div className="max-w-5xl mx-auto p-12 text-sm text-[#8A928C]">Loading account...</div>;
  }

  if (!user) {
    const isOrdersRoute = location.pathname.includes('/orders');
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 space-y-6">
        {isOrdersRoute && (
          <DeliveryTrackingCard
            mode="order"
            initialOrderNumber={initialLookupOrder}
            autoLookup={Boolean(initialLookupOrder)}
            title="Track Your Order"
            subtitle="Enter your PetDrop Order ID (e.g. PD-123456) to check despatch and live delivery updates."
          />
        )}
        <div className="bg-white border border-[#E5E9E3] rounded-2xl p-8 text-center space-y-4 max-w-xl mx-auto">
          <UserIcon className="w-10 h-10 text-[#285943] mx-auto" />
          <h1 className="text-2xl font-bold text-[#303A34]">Customer Account</h1>
          <p className="text-sm text-[#8A928C]">
            Sign in with Google to view your PetDrop order history, manage UAE delivery addresses, save wishlists, and upload veterinary prescriptions.
          </p>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="px-6 py-3 rounded-lg bg-[#285943] text-white text-sm font-semibold hover:bg-[#1E4433]"
          >
            Sign in with Google
          </button>
        </div>
      </div>
    );
  }

  const wishlistedProducts = products.filter((p) => wishlist.includes(p.id));
  const myReviews = reviews.filter((r) => r.user_id === user.uid);

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addrStreet.trim()) {
      pushToast('Street address is required.', 'error');
      return;
    }
    await saveAddress(user.uid, {
      label: addrLabel,
      full_name: displayName || user.displayName || 'PetDrop Customer',
      phone: addrPhone,
      country: settings.default_country,
      emirate: addrEmirate,
      city: addrCity,
      street: addrStreet,
      is_default: addresses.length === 0,
    });
    setAddrStreet('');
    pushToast('Address saved.');
    void loadAccountData();
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateDoc(doc(db, 'users', user.uid), {
      display_name: displayName.trim() || 'PetDrop Customer',
      phone: phone.trim(),
      preferred_emirate: preferredEmirate,
      updated_at: serverTimestamp(),
    });
    pushToast('Profile updated.');
  };

  const handleUploadRx = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !rxPetName.trim()) {
      pushToast('Enter your pet name before selecting a file.', 'error');
      e.target.value = '';
      return;
    }
    try {
      const isPdf =
        file.type.toLowerCase() === 'application/pdf' ||
        file.name.toLowerCase().endsWith('.pdf');
      const payload = isPdf
        ? {
            file_name: file.name,
            file_mime: 'application/pdf',
            content_base64: await readFileAsDataUrl(file, file.name),
          }
        : await prepareImageForUpload(file, {
            maxDimension: 1400,
            maxOutputBytes: 620 * 1024,
          });
      const uploaded = await uploadPrescriptionToPrivateStorage({
        ...payload,
        pet_name: rxPetName.trim(),
        pet_species: rxSpecies,
        clinic_name: rxClinic.trim() || undefined,
        customer_name: displayName || user.displayName || undefined,
        customer_phone: phone || undefined,
        telegram_chat_id: settings.telegram_chat_id,
        telegram_chat_id_2: settings.telegram_chat_id_2,
      });
      await createPrescriptionRecord(uploaded.id, {
        user_id: user.uid,
        pet_name: rxPetName.trim(),
        pet_species: rxSpecies,
        clinic_name: rxClinic.trim() || undefined,
        file_name: uploaded.file_name,
        file_mime: uploaded.file_mime,
        file_size_bytes: uploaded.file_size_bytes,
        private_storage_ref: uploaded.private_storage_ref,
        status: 'Uploaded',
      });
      void dispatchPrescriptionNotification({
        prescription_id: uploaded.id,
        pet_name: rxPetName.trim(),
        pet_species: rxSpecies,
        clinic_name: rxClinic.trim() || undefined,
        file_name: uploaded.file_name,
        file_mime: uploaded.file_mime,
        file_size_bytes: uploaded.file_size_bytes,
        customer_name: displayName || user.displayName || undefined,
        customer_phone: phone || undefined,
        telegram_chat_id: settings.telegram_chat_id,
        telegram_chat_id_2: settings.telegram_chat_id_2,
      });
      setRxPetName('');
      setRxClinic('');
      pushToast('Prescription document uploaded. Staff will review and verify shortly.');
      void loadAccountData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Prescription upload failed.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const sidebarItems: { id: AccountTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'orders', label: 'My Orders & Tracking', icon: Package },
    { id: 'addresses', label: 'My Addresses', icon: MapPin },
    { id: 'wishlist', label: 'My Wishlist', icon: Heart },
    { id: 'prescriptions', label: 'Prescription Documents', icon: FileText },
    { id: 'reviews', label: 'My Reviews', icon: Star },
    { id: 'profile', label: 'Profile & Security', icon: ShieldCheck },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <aside className="lg:col-span-3 bg-white border border-[#E5E9E3] rounded-2xl p-4 space-y-1">
          <div className="px-3 py-3 border-b border-[#E5E9E3] mb-2">
            <p className="text-sm font-bold text-[#303A34] truncate">{displayName || user.displayName}</p>
            <p className="text-xs text-[#8A928C] truncate">{user.email}</p>
          </div>
          {sidebarItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                if (item.id === 'orders') navigate('/account/orders');
                else if (item.id === 'wishlist') navigate('/account/wishlist');
                else if (item.id === 'prescriptions') navigate('/account/prescriptions');
                else navigate('/account');
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                activeTab === item.id
                  ? 'bg-[#285943] text-white'
                  : 'text-[#303A34] hover:bg-[#EEF4ED]'
              }`}
            >
              <item.icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => void logout()}
            className="w-full text-left px-3 py-2.5 rounded-xl text-sm text-[#8A928C] hover:text-[#303A34] mt-2 border-t border-[#E5E9E3]"
          >
            Sign Out
          </button>
        </aside>

        <div className="lg:col-span-9 space-y-6">
          {loading && <p className="text-xs text-[#8A928C]">Refreshing dashboard...</p>}

          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#E5E9E3] rounded-2xl p-6">
                <h1 className="text-2xl font-bold text-[#303A34]">
                  Welcome back, {(displayName || user.displayName || 'Friend').split(' ')[0]}
                </h1>
                <p className="text-sm text-[#8A928C] mt-1">
                  Manage your UAE deliveries, saved pet essentials, and prescription verifications.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
                <div className="bg-white border border-[#E5E9E3] rounded-xl p-5">
                  <p className="text-xs text-[#8A928C]">Total Orders</p>
                  <p className="text-2xl font-extrabold text-[#285943] mt-1">{orders.length}</p>
                </div>
                <div className="bg-white border border-[#E5E9E3] rounded-xl p-5">
                  <p className="text-xs text-[#8A928C]">Saved Addresses</p>
                  <p className="text-2xl font-extrabold text-[#285943] mt-1">{addresses.length}</p>
                </div>
                <div className="bg-white border border-[#E5E9E3] rounded-xl p-5">
                  <p className="text-xs text-[#8A928C]">Wishlist Items</p>
                  <p className="text-2xl font-extrabold text-[#285943] mt-1">{wishlist.length}</p>
                </div>
              </div>

              {orders[0] && (
                <div className="bg-white border border-[#E5E9E3] rounded-2xl p-6 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-bold">Latest Order · {orders[0].order_number}</h2>
                    <span className="text-xs font-semibold text-[#285943]">{orders[0].order_status}</span>
                  </div>
                  <p className="text-sm text-[#8A928C] tabular-nums">
                    {orders[0].items.length} item(s) · {formatPrice(orders[0].total)} · Payment: {orders[0].payment_status}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E5E9E3]">
                    <span className="text-xs text-[#303A34]">
                      {orders[0].order_status === 'Cancelled' || orders[0].order_status === 'Refunded'
                        ? `Order ${orders[0].order_status}`
                        : orders[0].tracking_number
                          ? `Dispatched via ${orders[0].courier_name || 'Max Express UAE'}`
                          : 'Waiting for despatch — courier tracking updates once dispatched'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedOrderNumber(orders[0].order_number);
                        setAutoTrackRequested(true);
                        navigate(`/account/orders?order=${encodeURIComponent(orders[0].order_number)}`);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#285943] text-white text-xs font-semibold hover:bg-[#1E4433]"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      Track Order
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'orders' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h1 className="text-2xl font-bold text-[#303A34]">Orders & Tracking</h1>
                {initialLookupOrder && (
                  <p className="text-xs text-[#8A928C]">
                    Order lookup: <strong className="text-[#303A34]">{initialLookupOrder}</strong>
                  </p>
                )}
              </div>

              <div ref={trackingPanelRef}>
                <DeliveryTrackingCard
                  mode="order"
                  initialOrderNumber={selectedOrderNumber}
                  autoLookup={autoTrackRequested}
                  title="Track Your Order"
                  subtitle="Enter your PetDrop Order ID (e.g. PD-123456) or click Track Order on any order below."
                />
              </div>

              {orders.length === 0 ? (
                <div className="bg-white border border-[#E5E9E3] rounded-2xl p-10 text-center space-y-3">
                  <p className="text-sm text-[#8A928C]">You have not placed any orders yet.</p>
                  <Link to="/shop" className="inline-block px-4 py-2 rounded-lg bg-[#285943] text-white text-sm font-semibold">
                    Start Shopping
                  </Link>
                </div>
              ) : (
                orders.map((order) => (
                  <div key={order.id} className="bg-white border border-[#E5E9E3] rounded-2xl p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E9E3] pb-3">
                      <div>
                        <p className="text-base font-bold text-[#303A34]">{order.order_number}</p>
                        <p className="text-xs text-[#8A928C]">
                          Status: {order.order_status} · Payment: {order.payment_status} · Rx: {order.prescription_status}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 tabular-nums">
                        <span className="text-base font-extrabold text-[#285943]">
                          {order.currency} {order.total.toFixed(2)}
                        </span>
                        {['Pending', 'Awaiting Payment'].includes(order.order_status) && (
                          <button
                            type="button"
                            onClick={async () => {
                              await cancelCustomerOrder(order);
                              pushToast(`Order ${order.order_number} cancelled.`);
                              void loadAccountData();
                            }}
                            className="px-3 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50"
                          >
                            Cancel Order
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F6F3E9] border border-[#E5E9E3] px-4 py-2.5 text-xs">
                      <div className="flex items-center gap-2 text-[#303A34]">
                        <Truck className="w-4 h-4 text-[#285943] shrink-0" />
                        <span>
                          {order.order_status === 'Cancelled' || order.order_status === 'Refunded'
                            ? `Order ${order.order_status}`
                            : order.tracking_number
                              ? `Dispatched via ${order.courier_name || 'Max Express UAE'} — ready for live tracking`
                              : 'Waiting for despatch — courier booking pending manual registration'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleTrackOrderDelivery(order.order_number)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#285943] text-white font-semibold hover:bg-[#1E4433] transition-colors cursor-pointer"
                      >
                        Track Order
                      </button>
                    </div>

                    <div className="space-y-1.5 text-xs">
                      {order.items.map((item, idx) => (
                        <div key={idx} className="flex justify-between">
                          <span>{item.quantity}× {item.name} ({item.sku})</span>
                          <span className="tabular-nums font-medium">{order.currency} {(item.unit_price * item.quantity).toFixed(2)}</span>
                        </div>
                      ))}
                    </div>

                    {order.timeline && order.timeline.length > 0 && (
                      <div className="pt-3 border-t border-[#E5E9E3] space-y-1.5">
                        <p className="text-xs font-semibold text-[#8A928C]">Tracking Timeline</p>
                        {order.timeline.map((t, i) => (
                          <div key={i} className="text-xs flex justify-between gap-4 text-[#303A34]/80">
                            <span><strong>{t.status}</strong> — {t.note}</span>
                            <span className="text-[#8A928C] shrink-0">{new Date(t.timestamp).toLocaleDateString()}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'addresses' && (
            <div className="space-y-6">
              <h1 className="text-2xl font-bold text-[#303A34]">Delivery Addresses</h1>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {addresses.map((addr) => (
                  <div key={addr.id} className="bg-white border border-[#E5E9E3] rounded-xl p-5 flex justify-between gap-3">
                    <div className="text-sm space-y-1">
                      <p className="font-bold">{addr.label || 'Saved Address'}</p>
                      <p className="text-xs text-[#8A928C]">{addr.street}, {addr.city}, {addr.emirate}</p>
                      <p className="text-xs text-[#8A928C]">{addr.phone}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteAddress(addr.id);
                        pushToast('Address removed.');
                        void loadAccountData();
                      }}
                      className="text-[#8A928C] hover:text-red-600 self-start"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <form onSubmit={handleSaveAddress} className="bg-white border border-[#E5E9E3] rounded-2xl p-6 space-y-4">
                <h2 className="text-base font-bold">Add UAE Address</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input value={addrLabel} onChange={(e) => setAddrLabel(e.target.value)} placeholder="Label (Home / Office)" className="px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm" />
                  <input value={addrPhone} onChange={(e) => setAddrPhone(e.target.value)} placeholder="+971 50..." className="px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm" />
                  <select value={addrEmirate} onChange={(e) => setAddrEmirate(e.target.value)} className="px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm bg-white">
                    {settings.emirates.map((em) => <option key={em} value={em}>{em}</option>)}
                  </select>
                  <input value={addrCity} onChange={(e) => setAddrCity(e.target.value)} placeholder="City" className="px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm" />
                  <input value={addrStreet} onChange={(e) => setAddrStreet(e.target.value)} placeholder="Street & Building" className="sm:col-span-2 px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm" />
                </div>
                <button type="submit" className="px-5 py-2.5 rounded-lg bg-[#285943] text-white text-sm font-semibold">
                  Save Address
                </button>
              </form>
            </div>
          )}

          {activeTab === 'wishlist' && (
            <div className="space-y-4">
              <h1 className="text-2xl font-bold text-[#303A34]">Saved Wishlist</h1>
              {wishlistedProducts.length === 0 ? (
                <div className="bg-white border border-[#E5E9E3] rounded-2xl p-10 text-center text-sm text-[#8A928C]">
                  No saved items yet. Tap the heart icon on any product to save it here.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {wishlistedProducts.map((p) => (
                    <div key={p.id} className="bg-white border border-[#E5E9E3] rounded-xl p-4 flex items-center justify-between gap-4">
                      <div>
                        <Link to={`/product/${p.slug}`} className="text-sm font-bold hover:text-[#285943]">{p.name}</Link>
                        <p className="text-xs text-[#285943] font-semibold tabular-nums mt-0.5">{formatPrice(p.price)}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => addToCart(p)}
                          className="px-3 py-1.5 rounded-lg bg-[#285943] text-white text-xs font-semibold"
                        >
                          Move to Cart
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleWishlist(p.id)}
                          className="p-1.5 text-[#8A928C] hover:text-red-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'prescriptions' && (
            <div className="space-y-6">
              <h1 className="text-2xl font-bold text-[#303A34]">Prescription Documents</h1>
              <div className="bg-white border border-[#E5E9E3] rounded-2xl p-6 space-y-4">
                <h2 className="text-base font-bold">Upload New Veterinary Prescription</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input value={rxPetName} onChange={(e) => setRxPetName(e.target.value)} placeholder="Pet Name" className="px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm" />
                  <select value={rxSpecies} onChange={(e) => setRxSpecies(e.target.value as 'dog' | 'cat' | 'other')} className="px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm bg-white">
                    <option value="dog">Dog</option>
                    <option value="cat">Cat</option>
                    <option value="other">Other</option>
                  </select>
                  <input value={rxClinic} onChange={(e) => setRxClinic(e.target.value)} placeholder="Clinic Name" className="px-3 py-2 rounded-lg border border-[#E5E9E3] text-sm" />
                </div>
                <label className="inline-flex px-4 py-2.5 rounded-lg bg-[#285943] text-white text-xs font-semibold cursor-pointer">
                  Select File (PDF, JPG, PNG, HEIC)
                  <input type="file" accept=".pdf,image/*,.heic,.heif" onChange={(e) => void handleUploadRx(e)} className="sr-only" />
                </label>
              </div>

              <div className="space-y-3">
                {prescriptions.map((rx) => (
                  <div key={rx.id} className="bg-white border border-[#E5E9E3] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-bold">{rx.pet_name} ({rx.pet_species}) · {rx.file_name}</p>
                      <p className="text-xs text-[#8A928C]">
                        Status: <strong>{rx.status}</strong> {rx.clinic_name ? `· ${rx.clinic_name}` : ''}
                      </p>
                      {rx.review_notes && <p className="text-xs text-[#285943] mt-1">Staff Note: {rx.review_notes}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const url = await getPrescriptionSignedUrl(rx.id);
                          const a = document.createElement('a');
                          a.href = url;
                          a.target = '_blank';
                          a.rel = 'noopener noreferrer';
                          a.click();
                        } catch (err) {
                          pushToast(err instanceof Error ? err.message : 'Document stored privately on server.', 'info');
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg border border-[#E5E9E3] text-xs font-semibold hover:bg-[#EEF4ED]"
                    >
                      Open Signed View
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'reviews' && (
            <div className="space-y-4">
              <h1 className="text-2xl font-bold text-[#303A34]">My Submitted Reviews</h1>
              {myReviews.length === 0 ? (
                <div className="bg-white border border-[#E5E9E3] rounded-2xl p-8 text-sm text-[#8A928C]">
                  Reviews you submit on product pages appear here once approved.
                </div>
              ) : (
                myReviews.map((r) => (
                  <div key={r.id} className="bg-white border border-[#E5E9E3] rounded-xl p-5 space-y-1">
                    <p className="text-sm font-bold">{r.title || 'Product Review'} · {r.rating}/5</p>
                    <p className="text-sm text-[#303A34]/80">{r.comment}</p>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'profile' && (
            <form onSubmit={handleSaveProfile} className="bg-white border border-[#E5E9E3] rounded-2xl p-6 space-y-4">
              <h1 className="text-2xl font-bold text-[#303A34]">Profile & Security</h1>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#8A928C] mb-1">Display Name</label>
                  <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9E3] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#8A928C] mb-1">Verified Email</label>
                  <input value={user.email || ''} readOnly className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9E3] text-sm bg-[#F6F3E9]/50" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#8A928C] mb-1">Phone Number</label>
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9E3] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#8A928C] mb-1">Preferred Emirate</label>
                  <select value={preferredEmirate} onChange={(e) => setPreferredEmirate(e.target.value)} className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9E3] text-sm bg-white">
                    {settings.emirates.map((em) => <option key={em} value={em}>{em}</option>)}
                  </select>
                </div>
              </div>
              <p className="text-xs text-[#8A928C]">
                Email Verification Status: <strong>{user.emailVerified ? 'Verified' : 'Unverified'}</strong> · Managed via Firebase Authentication.
              </p>
              <button type="submit" className="px-5 py-2.5 rounded-lg bg-[#285943] text-white text-sm font-semibold">
                Save Profile
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
