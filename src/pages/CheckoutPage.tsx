import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, FileUp, Lock, ShieldAlert, Truck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  CheckoutValidationResponse,
  createPaymentIntentOnServer,
  dispatchNotificationEmail,
  uploadPrescriptionToPrivateStorage,
  validateCheckoutOnServer,
} from '../services/apiClient';
import {
  createPrescriptionRecord,
  listUserAddresses,
  placeTransactionalOrder,
} from '../services/firestoreService';
import type { CustomerAddress } from '../types/petdrop';

const checkoutSchema = z.object({
  full_name: z.string().min(2, 'Full name is required'),
  email: z.string().email('Valid email required'),
  phone: z
    .string()
    .min(7, 'Phone number required')
    .regex(/^\+?[0-9\s\-]{7,20}$/, 'Enter a valid UAE (+971) or international phone number'),
  country: z.string().min(2),
  emirate: z.string().min(2, 'Emirate is required'),
  city: z.string().min(2, 'City is required'),
  area: z.string().optional(),
  street: z.string().min(2, 'Street address is required'),
  building: z.string().optional(),
  apartment: z.string().optional(),
  postal_code: z.string().optional(),
  delivery_instructions: z.string().optional(),
  delivery_method: z.enum(['standard', 'express', 'same_day']),
  payment_method: z.enum(['cod', 'card_gateway']),
});

type CheckoutFormValues = z.infer<typeof checkoutSchema>;

export function CheckoutPage() {
  const [searchParams] = useSearchParams();
  const {
    user,
    signInWithGoogle,
    cart,
    settings,
    clearCart,
    formatPrice,
    pushToast,
  } = useStore();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [savedAddresses, setSavedAddresses] = useState<CustomerAddress[]>([]);
  const [couponCode, setCouponCode] = useState(searchParams.get('coupon') || '');
  const [idempotencyKey] = useState(
    () => `chk_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
  );
  const [serverQuote, setServerQuote] = useState<CheckoutValidationResponse | null>(null);
  const [validating, setValidating] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);

  // Prescription upload state (when cart contains Rx medicine)
  const [rxPetName, setRxPetName] = useState('');
  const [rxSpecies, setRxSpecies] = useState<'dog' | 'cat' | 'other'>('dog');
  const [rxClinic, setRxClinic] = useState('');
  const [rxUploadedId, setRxUploadedId] = useState<string | null>(null);
  const [rxUploading, setRxUploading] = useState(false);

  // Confirmed receipt state
  const [confirmedOrder, setConfirmedOrder] = useState<{
    orderId: string;
    orderNumber: string;
    total: number;
    currency: string;
    paymentStatus: string;
    intentId: string;
  } | null>(null);

  const requiresPrescription = useMemo(
    () => cart.some((item) => item.prescription_required),
    [cart],
  );

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      full_name: user?.displayName || '',
      email: user?.email || '',
      phone: '+971 50 ',
      country: settings.default_country,
      emirate: settings.emirates[1] || 'Dubai',
      city: 'Dubai',
      street: '',
      delivery_method: 'standard',
      payment_method: settings.cod_enabled ? 'cod' : 'card_gateway',
    },
  });

  const watchedDelivery = watch('delivery_method');

  useEffect(() => {
    if (user) {
      setValue('email', user.email || '');
      if (user.displayName) setValue('full_name', user.displayName);
      void listUserAddresses(user.uid).then((addrs) => {
        setSavedAddresses(addrs);
        const def = addrs.find((a) => a.is_default) || addrs[0];
        if (def) {
          setValue('full_name', def.full_name);
          setValue('phone', def.phone);
          setValue('country', def.country);
          setValue('emirate', def.emirate);
          setValue('city', def.city);
          setValue('area', def.area || '');
          setValue('street', def.street);
          setValue('building', def.building || '');
          setValue('apartment', def.apartment || '');
          setValue('postal_code', def.postal_code || '');
          setValue('delivery_instructions', def.delivery_instructions || '');
        }
      });
    }
  }, [user, setValue]);

  const handleRxFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    if (!rxPetName.trim()) {
      pushToast('Please enter your pet name before uploading the prescription.', 'error');
      return;
    }
    setRxUploading(true);
    try {
      const contentBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });

      const uploaded = await uploadPrescriptionToPrivateStorage({
        file_name: file.name,
        file_mime: file.type,
        content_base64: contentBase64,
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
      setRxUploadedId(uploaded.id);
      pushToast('Prescription uploaded securely to private verification storage.');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Prescription upload failed.', 'error');
    } finally {
      setRxUploading(false);
    }
  };

  const runServerValidation = async () => {
    if (!user) return;
    setValidating(true);
    try {
      const quote = await validateCheckoutOnServer({
        items: cart.map((i) => ({
          product_id: i.product_id,
          variant_id: i.variant_id,
          quantity: i.quantity,
        })),
        delivery_method: watchedDelivery,
        coupon_code: couponCode.trim() || undefined,
        idempotency_key: idempotencyKey,
        restricted_medicine_sales_enabled: settings.restricted_medicine_sales_enabled,
        vat_rate_percent: settings.vat_rate_percent,
        free_shipping_threshold: settings.free_shipping_threshold,
        standard_shipping_fee: settings.standard_shipping_fee,
        express_shipping_fee: settings.express_shipping_fee,
        prescription_id: rxUploadedId || undefined,
      });
      setServerQuote(quote);
      setStep(3);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not validate checkout.', 'error');
    } finally {
      setValidating(false);
    }
  };

  const onConfirmOrder = async (values: CheckoutFormValues) => {
    if (!user || !serverQuote) return;
    setPlacingOrder(true);
    try {
      const orderNumber = `PD-${Date.now().toString().slice(-6)}`;
      const paymentIntent = await createPaymentIntentOnServer({
        order_id: orderNumber,
        amount: serverQuote.total,
        currency: serverQuote.currency,
        provider: values.payment_method === 'cod' ? 'cod' : 'uae_gateway_sandbox',
        idempotency_key: idempotencyKey,
      });

      const orderId = await placeTransactionalOrder({
        userId: user.uid,
        orderNumber,
        idempotencyKey,
        items: serverQuote.items,
        customerSnapshot: {
          name: values.full_name,
          email: values.email,
          phone: values.phone,
        },
        shippingAddressSnapshot: {
          full_name: values.full_name,
          phone: values.phone,
          country: values.country,
          emirate: values.emirate,
          city: values.city,
          area: values.area,
          street: values.street,
          building: values.building,
          apartment: values.apartment,
          postal_code: values.postal_code,
          delivery_instructions: values.delivery_instructions,
        },
        deliveryMethod: values.delivery_method,
        paymentMethod: values.payment_method,
        subtotal: serverQuote.subtotal,
        discount: serverQuote.discount,
        couponCode: serverQuote.coupon_code,
        shippingFee: serverQuote.shipping_fee,
        tax: serverQuote.tax,
        total: serverQuote.total,
        currency: serverQuote.currency,
        requiresPrescription: serverQuote.requires_prescription,
        prescriptionId: rxUploadedId || undefined,
        serverSignature: serverQuote.server_signature,
        intentId: paymentIntent.intent_id,
      });

      void dispatchNotificationEmail({
        recipient_email: values.email,
        subject: `PetDrop Order Confirmation ${orderNumber}`,
        event_type: 'order_created',
      });

      clearCart();
      setConfirmedOrder({
        orderId,
        orderNumber,
        total: serverQuote.total,
        currency: serverQuote.currency,
        paymentStatus: paymentIntent.status,
        intentId: paymentIntent.intent_id,
      });
      setStep(4);
      pushToast(`Order ${orderNumber} placed successfully.`);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Order creation failed.', 'error');
    } finally {
      setPlacingOrder(false);
    }
  };

  if (confirmedOrder && step === 4) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-14">
        <div className="bg-white border border-[#E5E9E3] rounded-2xl p-8 sm:p-10 space-y-6 text-center">
          <CheckCircle2 className="w-12 h-12 text-[#285943] mx-auto" />
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#285943]">Order Confirmed</p>
            <h1 className="text-3xl font-extrabold text-[#303A34]">
              Order {confirmedOrder.orderNumber}
            </h1>
            <p className="text-sm text-[#8A928C]">
              Thank you for shopping with PetDrop. Your order and UAE VAT invoice summary are saved in your dashboard.
            </p>
          </div>
          <div className="bg-[#F6F3E9] rounded-xl p-5 text-left text-sm space-y-2 tabular-nums">
            <div className="flex justify-between">
              <span className="text-[#8A928C]">Order Reference</span>
              <span className="font-bold">{confirmedOrder.orderNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8A928C]">Payment Status</span>
              <span className="font-semibold">{confirmedOrder.paymentStatus}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8A928C]">Intent Reference</span>
              <span className="font-mono text-xs">{confirmedOrder.intentId}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-[#E5E9E3] text-base font-extrabold text-[#285943]">
              <span>Server-Verified Total</span>
              <span>
                {confirmedOrder.currency} {confirmedOrder.total.toFixed(2)}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              to="/account/orders"
              className="px-5 py-2.5 rounded-lg bg-[#285943] text-white text-sm font-semibold hover:bg-[#1E4433]"
            >
              Track Order
            </Link>
            <Link
              to="/shop"
              className="px-5 py-2.5 rounded-lg border border-[#E5E9E3] text-sm font-semibold hover:bg-[#EEF4ED]"
            >
              Continue Shopping
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="text-2xl font-bold">No items in cart</h1>
        <Link to="/shop" className="inline-block px-5 py-2.5 rounded-lg bg-[#285943] text-white text-sm font-semibold">
          Browse Catalog
        </Link>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="bg-white border border-[#E5E9E3] rounded-2xl p-8 text-center space-y-4">
          <Lock className="w-10 h-10 text-[#285943] mx-auto" />
          <h1 className="text-2xl font-bold text-[#303A34]">Sign in to complete checkout</h1>
          <p className="text-sm text-[#8A928C]">
            PetDrop verifies your account with Firebase Authentication so your UAE delivery addresses, orders, and prescriptions stay protected. Your guest cart will sync automatically.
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

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E9E3] pb-4">
        <div>
          <h1 className="text-3xl font-bold text-[#303A34]">Secure UAE Checkout</h1>
          <p className="text-sm text-[#8A928C] mt-1">
            Step {step} of 3 · Server-verified pricing, UAE 5% VAT, and atomic stock reservation
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold">
          {[
            { n: 1, label: '1. Customer & Address' },
            { n: 2, label: '2. Delivery & Rx' },
            { n: 3, label: '3. Payment & Confirm' },
          ].map((s) => (
            <span
              key={s.n}
              className={`px-3 py-1.5 rounded-lg ${
                step === s.n ? 'bg-[#285943] text-white' : 'bg-white border border-[#E5E9E3] text-[#8A928C]'
              }`}
            >
              {s.label}
            </span>
          ))}
        </div>
      </div>

      <form onSubmit={handleSubmit(onConfirmOrder)} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 bg-white border border-[#E5E9E3] rounded-2xl p-6 sm:p-8 space-y-6">
          {step === 1 && (
            <div className="space-y-6">
              <div className="space-y-4">
                <h2 className="text-lg font-bold">Customer Information</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#8A928C] mb-1">Full Name</label>
                    <input {...register('full_name')} className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9E3] text-sm" />
                    {errors.full_name && <p className="text-xs text-red-600 mt-1">{errors.full_name.message}</p>}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#8A928C] mb-1">Email</label>
                    <input {...register('email')} className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9E3] text-sm bg-[#F6F3E9]/50" readOnly />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#8A928C] mb-1">UAE / Mobile Phone (+971)</label>
                    <input {...register('phone')} className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9E3] text-sm" />
                    {errors.phone && <p className="text-xs text-red-600 mt-1">{errors.phone.message}</p>}
                  </div>
                </div>
              </div>

              {savedAddresses.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#8A928C]">Saved Delivery Addresses</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {savedAddresses.map((addr) => (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => {
                          setValue('full_name', addr.full_name);
                          setValue('phone', addr.phone);
                          setValue('emirate', addr.emirate);
                          setValue('city', addr.city);
                          setValue('street', addr.street);
                          setValue('building', addr.building || '');
                          setValue('apartment', addr.apartment || '');
                        }}
                        className="text-left p-3 rounded-xl border border-[#E5E9E3] hover:border-[#285943] text-xs space-y-0.5"
                      >
                        <p className="font-bold text-[#303A34]">{addr.label || addr.emirate}</p>
                        <p className="text-[#8A928C] truncate">{addr.street}, {addr.city}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-4 pt-2 border-t border-[#E5E9E3]">
                <h2 className="text-lg font-bold">Delivery Address</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#8A928C] mb-1">Country</label>
                    <input {...register('country')} className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9E3] text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#8A928C] mb-1">Emirate / State</label>
                    <select {...register('emirate')} className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9E3] text-sm bg-white">
                      {settings.emirates.map((em) => (
                        <option key={em} value={em}>{em}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#8A928C] mb-1">City</label>
                    <input {...register('city')} className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9E3] text-sm" />
                    {errors.city && <p className="text-xs text-red-600 mt-1">{errors.city.message}</p>}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#8A928C] mb-1">Area / Community</label>
                    <input {...register('area')} placeholder="e.g. Jumeirah / Al Reem" className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9E3] text-sm" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#8A928C] mb-1">Street / Villa</label>
                    <input {...register('street')} placeholder="Street name and villa/plot" className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9E3] text-sm" />
                    {errors.street && <p className="text-xs text-red-600 mt-1">{errors.street.message}</p>}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#8A928C] mb-1">Building</label>
                    <input {...register('building')} className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9E3] text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#8A928C] mb-1">Apartment / Unit</label>
                    <input {...register('apartment')} className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9E3] text-sm" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#8A928C] mb-1">Delivery Instructions</label>
                    <input {...register('delivery_instructions')} placeholder="Gate code or call upon arrival" className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9E3] text-sm" />
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="px-6 py-2.5 rounded-lg bg-[#285943] text-white text-sm font-semibold hover:bg-[#1E4433]"
                >
                  Continue to Delivery & Verification
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div className="space-y-3">
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <Truck className="w-5 h-5 text-[#285943]" />
                  Delivery Method
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    {
                      id: 'standard',
                      title: 'Standard UAE',
                      desc: `1–2 business days · Free over ${formatPrice(settings.free_shipping_threshold)}`,
                    },
                    {
                      id: 'express',
                      title: 'Express Chilled',
                      desc: `Next-day UAE · ${formatPrice(settings.express_shipping_fee)}`,
                    },
                    {
                      id: 'same_day',
                      title: 'Same-Day Dubai',
                      desc: `Before 3 PM · ${formatPrice(45)}`,
                    },
                  ].map((opt) => (
                    <label
                      key={opt.id}
                      className={`p-4 rounded-xl border cursor-pointer space-y-1 ${
                        watchedDelivery === opt.id
                          ? 'border-[#285943] bg-[#EEF4ED]'
                          : 'border-[#E5E9E3]'
                      }`}
                    >
                      <input
                        type="radio"
                        value={opt.id}
                        {...register('delivery_method')}
                        className="sr-only"
                      />
                      <p className="text-sm font-bold text-[#303A34]">{opt.title}</p>
                      <p className="text-xs text-[#8A928C]">{opt.desc}</p>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8A928C] mb-1">Promotional Coupon Code</label>
                <input
                  type="text"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value)}
                  placeholder="Optional (e.g. PETDROP10)"
                  className="w-full sm:w-72 px-3.5 py-2.5 rounded-lg border border-[#E5E9E3] text-sm"
                />
              </div>

              {requiresPrescription && (
                <div className="p-5 rounded-xl bg-[#EEF4ED] border border-[#A8C99A] space-y-4">
                  <div className="flex items-center gap-2 font-bold text-[#285943]">
                    <ShieldAlert className="w-5 h-5" />
                    Veterinary Prescription Verification Required
                  </div>
                  {!settings.restricted_medicine_sales_enabled ? (
                    <p className="text-sm text-red-700">
                      Restricted medicine checkout is disabled pending UAE veterinary licensing confirmation. Please remove prescription-only items from your cart to proceed.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input
                          type="text"
                          value={rxPetName}
                          onChange={(e) => setRxPetName(e.target.value)}
                          placeholder="Pet Name"
                          className="px-3 py-2 rounded-lg border border-[#E5E9E3] bg-white text-sm"
                        />
                        <select
                          value={rxSpecies}
                          onChange={(e) => setRxSpecies(e.target.value as 'dog' | 'cat' | 'other')}
                          className="px-3 py-2 rounded-lg border border-[#E5E9E3] bg-white text-sm"
                        >
                          <option value="dog">Dog</option>
                          <option value="cat">Cat</option>
                          <option value="other">Other</option>
                        </select>
                        <input
                          type="text"
                          value={rxClinic}
                          onChange={(e) => setRxClinic(e.target.value)}
                          placeholder="Veterinary Clinic Name"
                          className="px-3 py-2 rounded-lg border border-[#E5E9E3] bg-white text-sm"
                        />
                      </div>
                      <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#285943] text-white text-xs font-semibold cursor-pointer">
                        <FileUp className="w-4 h-4" />
                        {rxUploading ? 'Uploading securely...' : rxUploadedId ? 'Prescription Uploaded ✓' : 'Upload Vet Prescription (PDF / JPG / PNG)'}
                        <input type="file" accept=".pdf,image/*" onChange={handleRxFileUpload} className="hidden" />
                      </label>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-4 py-2.5 rounded-lg border border-[#E5E9E3] text-sm font-semibold"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={validating}
                  onClick={() => void runServerValidation()}
                  className="px-6 py-2.5 rounded-lg bg-[#285943] text-white text-sm font-semibold hover:bg-[#1E4433] disabled:opacity-50"
                >
                  {validating ? 'Verifying Server Totals...' : 'Validate & Review Payment'}
                </button>
              </div>
            </div>
          )}

          {step === 3 && serverQuote && (
            <div className="space-y-6">
              <h2 className="text-lg font-bold">Select Payment Method</h2>
              <div className="space-y-3">
                {settings.cod_enabled && (
                  <label className="flex items-start gap-3 p-4 rounded-xl border border-[#E5E9E3] cursor-pointer hover:border-[#285943]">
                    <input type="radio" value="cod" {...register('payment_method')} className="mt-1 accent-[#285943]" />
                    <div>
                      <p className="text-sm font-bold">Cash on Delivery (UAE)</p>
                      <p className="text-xs text-[#8A928C]">Pay in AED by cash or mobile POS terminal upon courier arrival.</p>
                    </div>
                  </label>
                )}
                {settings.online_gateway_enabled && (
                  <label className="flex items-start gap-3 p-4 rounded-xl border border-[#E5E9E3] cursor-pointer hover:border-[#285943]">
                    <input type="radio" value="card_gateway" {...register('payment_method')} className="mt-1 accent-[#285943]" />
                    <div>
                      <p className="text-sm font-bold">UAE Online Gateway (Sandbox Intent)</p>
                      <p className="text-xs text-[#8A928C]">
                        Creates an idempotent payment intent ready for Telr / Network International / Stripe UAE credentials. No live card charge occurs in sandbox mode.
                      </p>
                    </div>
                  </label>
                )}
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="px-4 py-2.5 rounded-lg border border-[#E5E9E3] text-sm font-semibold"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={placingOrder}
                  className="px-6 py-3 rounded-lg bg-[#285943] text-white text-sm font-semibold hover:bg-[#1E4433] disabled:opacity-50"
                >
                  {placingOrder ? 'Placing Order...' : `Place Order (${serverQuote.currency} ${serverQuote.total.toFixed(2)})`}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Summary */}
        <aside className="lg:col-span-4 bg-white border border-[#E5E9E3] rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-bold">Order Items ({cart.length})</h2>
          <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
            {cart.map((item) => (
              <div key={`${item.product_id}:${item.variant_id || ''}`} className="flex justify-between gap-3 text-xs">
                <span className="text-[#303A34]">
                  {item.quantity}× {item.name}
                </span>
                <span className="font-semibold tabular-nums shrink-0">
                  {formatPrice(item.unit_price * item.quantity)}
                </span>
              </div>
            ))}
          </div>

          {serverQuote ? (
            <dl className="space-y-2 text-sm border-t border-[#E5E9E3] pt-4 tabular-nums">
              <div className="flex justify-between">
                <dt className="text-[#8A928C]">Server Subtotal</dt>
                <dd>{formatPrice(serverQuote.subtotal)}</dd>
              </div>
              {serverQuote.discount > 0 && (
                <div className="flex justify-between text-[#285943]">
                  <dt>Coupon ({serverQuote.coupon_code})</dt>
                  <dd>-{formatPrice(serverQuote.discount)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-[#8A928C]">Shipping</dt>
                <dd>{serverQuote.shipping_fee === 0 ? 'Complimentary' : formatPrice(serverQuote.shipping_fee)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#8A928C]">UAE VAT ({serverQuote.vat_rate_percent}%)</dt>
                <dd>{formatPrice(serverQuote.tax)}</dd>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#E5E9E3] text-base font-extrabold text-[#285943]">
                <dt>Verified Total</dt>
                <dd>{formatPrice(serverQuote.total)}</dd>
              </div>
            </dl>
          ) : (
            <p className="text-xs text-[#8A928C] border-t border-[#E5E9E3] pt-3">
              Server-verified totals, coupons, and 5% UAE VAT are locked in Step 2.
            </p>
          )}
        </aside>
      </form>
    </div>
  );
}
