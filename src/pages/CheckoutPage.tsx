import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  FileUp,
  Loader2,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Truck,
  XCircle,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  CheckoutValidationResponse,
  createPaymentIntentOnServer,
  dispatchNotificationEmail,
  dispatchPrescriptionNotification,
  fetchPaymentGatewayConfig,
  type PaymentGatewayConfigStatus,
  uploadPrescriptionToPrivateStorage,
  validateCheckoutOnServer,
  verifyPaymentOnServer,
  type VerifyPaymentResponse,
} from '../services/apiClient';
import {
  createPrescriptionRecord,
  listUserAddresses,
  listUserPrescriptions,
  placeTransactionalOrder,
} from '../services/firestoreService';
import { prepareImageForUpload, readFileAsDataUrl } from '../utils/imageUpload';
import {
  validateCheckoutStep1Input,
  validateDeliveryPhone,
  validateMeaningfulText,
} from '../utils/checkoutValidation';
import { DeliveryLocationPicker } from '../components/checkout/DeliveryLocationPicker';
import { BOOTSTRAP_ADMIN_EMAIL } from '../firebase/client';
import type { CustomerAddress, OrderStatus, PaymentStatus, Prescription } from '../types/petdrop';

export interface CheckoutPageProps {
  pendingPollIntervalMs?: number;
  pendingTimeoutMs?: number;
  onRedirectToGateway?: (url: string) => void;
}

export function redirectToPaymentGateway(url: string) {
  if (typeof window === 'undefined') return;
  try {
    if (window.top && window.top !== window) {
      window.top.location.href = url;
      return;
    }
  } catch {
    // Cross-origin frame fallback
  }
  window.location.assign(url);
}

interface PendingCardCheckoutSession {
  orderNumber: string;
  idempotencyKey: string;
  userId: string;
  items: CheckoutValidationResponse['items'];
  customerSnapshot: { name: string; email: string; phone: string };
  shippingAddressSnapshot: Omit<CustomerAddress, 'id' | 'user_id' | 'is_default'>;
  deliveryMethod: 'standard' | 'express' | 'same_day';
  subtotal: number;
  discount: number;
  couponCode?: string;
  shippingFee: number;
  tax: number;
  total: number;
  currency: string;
  requiresPrescription: boolean;
  prescriptionId?: string;
  serverSignature: string;
  intentId: string;
  gatewayProvider: string;
  gatewayReference?: string;
  gatewayCurrency?: string;
  gatewayAmount?: number;
  gatewayState?: string;
  sandboxMode?: boolean;
  ngeniusConfigured?: boolean;
  paymentUrl?: string;
  telegramChatId?: string;
  telegramChatId2?: string;
  orderFinalized?: boolean;
  finalizedOrderId?: string;
}

const PENDING_SESSION_KEY = 'petdrop_ngenius_pending';

function readPendingCardSession(): PendingCardCheckoutSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PendingCardCheckoutSession;
  } catch {
    return null;
  }
}

function writePendingCardSession(session: PendingCardCheckoutSession | null) {
  if (typeof window === 'undefined') return;
  try {
    if (!session) {
      window.sessionStorage.removeItem(PENDING_SESSION_KEY);
      return;
    }
    window.sessionStorage.setItem(PENDING_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Non-fatal
  }
}

const checkoutSchema = z.object({
  full_name: z.string().superRefine((val, ctx) => {
    const res = validateMeaningfulText(val, 'Full name', 2, 2);
    if (!res.valid) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: res.reason || 'Full name is required' });
    }
  }),
  email: z.string().email('Valid email required'),
  phone: z.string().superRefine((val, ctx) => {
    const res = validateDeliveryPhone(val);
    if (!res.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: res.reason || 'Enter a valid UAE (+971) or international phone number',
      });
    }
  }),
  country: z.string().superRefine((val, ctx) => {
    const res = validateMeaningfulText(val, 'Country', 2, 2);
    if (!res.valid) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: res.reason || 'Country is required' });
    }
  }),
  emirate: z.string().superRefine((val, ctx) => {
    const res = validateMeaningfulText(val, 'Emirate', 2, 2);
    if (!res.valid) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: res.reason || 'Emirate is required' });
    }
  }),
  city: z.string().superRefine((val, ctx) => {
    const res = validateMeaningfulText(val, 'City', 2, 2);
    if (!res.valid) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: res.reason || 'City is required' });
    }
  }),
  area: z.string().optional(),
  street: z.string().superRefine((val, ctx) => {
    const res = validateMeaningfulText(val, 'Street / Villa address', 5, 3);
    if (!res.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: res.reason || 'Complete street / villa address is required',
      });
    }
  }),
  building: z.string().optional(),
  apartment: z.string().optional(),
  postal_code: z.string().optional(),
  delivery_instructions: z.string().optional(),
  delivery_method: z.enum(['standard', 'express', 'same_day']),
  payment_method: z.enum(['cod', 'card_gateway']),
});

type CheckoutFormValues = z.infer<typeof checkoutSchema>;

export function CheckoutPage({
  pendingPollIntervalMs = 3000,
  pendingTimeoutMs = 60000,
  onRedirectToGateway = redirectToPaymentGateway,
}: CheckoutPageProps = {}) {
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
  const checkoutTopRef = useRef<HTMLDivElement>(null);

  const scrollToCheckoutUpper = useCallback((smooth = true) => {
    if (typeof window === 'undefined') return;
    try {
      if (checkoutTopRef.current) {
        const rect = checkoutTopRef.current.getBoundingClientRect();
        const targetY = Math.max(0, (window.scrollY ?? window.pageYOffset ?? 0) + rect.top - 80);
        if (typeof window.scrollTo === 'function') {
          window.scrollTo({
            top: targetY,
            behavior: smooth ? 'smooth' : 'auto',
          });
        }
        if (typeof checkoutTopRef.current.scrollIntoView === 'function') {
          checkoutTopRef.current.scrollIntoView({
            behavior: smooth ? 'smooth' : 'auto',
            block: 'start',
          });
        }
      } else if (typeof window.scrollTo === 'function') {
        window.scrollTo({
          top: 0,
          behavior: smooth ? 'smooth' : 'auto',
        });
      }
    } catch {
      if (typeof window.scrollTo === 'function') {
        window.scrollTo(0, 0);
      }
    }
  }, []);

  // When step changes (e.g. from 1 to 2, or 2 to 3, or backwards), scroll immediately to the upper section
  useEffect(() => {
    const timer = setTimeout(() => {
      scrollToCheckoutUpper(true);
    }, 15);
    return () => clearTimeout(timer);
  }, [step, scrollToCheckoutUpper]);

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
  const [approvedRx, setApprovedRx] = useState<Prescription | null>(null);
  const [rxUploading, setRxUploading] = useState(false);

  // Finalized confirmed order receipt state (COD or Paid online payment)
  const [confirmedOrder, setConfirmedOrder] = useState<{
    orderId: string;
    orderNumber: string;
    total: number;
    currency: string;
    paymentStatus: string;
    intentId: string;
    paymentMethod: 'cod' | 'card_gateway';
    provider: string;
    gatewayReference?: string;
    gatewayCurrency?: string;
    gatewayAmount?: number;
    gatewayState?: string;
    sandboxMode?: boolean;
    ngeniusConfigured?: boolean;
    cardScheme?: string;
    cardPan?: string;
    resultMessage?: string;
  } | null>(null);

  // Deferred card checkout states (when payment has not yet been confirmed)
  const [redirectingSession, setRedirectingSession] =
    useState<PendingCardCheckoutSession | null>(null);
  const [localSimulatorSession, setLocalSimulatorSession] =
    useState<PendingCardCheckoutSession | null>(null);
  const [cancelledOrderReason, setCancelledOrderReason] = useState<{
    orderNumber?: string;
    reason: string;
  } | null>(null);

  const [gatewayConfig, setGatewayConfig] = useState<PaymentGatewayConfigStatus | null>(null);
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const [returnVerifyResult, setReturnVerifyResult] = useState<VerifyPaymentResponse | null>(null);
  const [returnVerifyError, setReturnVerifyError] = useState<string | null>(null);
  const [pendingRemainingMs, setPendingRemainingMs] = useState<number>(pendingTimeoutMs);
  const [gatewayNotice, setGatewayNotice] = useState<{
    message: string;
    canFallbackSimulation?: boolean;
    canSwitchToCod?: boolean;
  } | null>(null);

  const finalizedIntentRef = useRef<string | null>(null);

  const requiresPrescription = useMemo(
    () => cart.some((item) => item.prescription_required),
    [cart],
  );

  const [pinnedCoords, setPinnedCoords] = useState<{ lat: number; lng: number } | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    watch,
    trigger,
    formState: { errors },
  } = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutSchema),
    mode: 'onTouched',
    defaultValues: {
      full_name: user?.displayName || '',
      email: user?.email || '',
      phone: '+971 ',
      country: settings.default_country || 'United Arab Emirates',
      emirate: settings.emirates[1] || 'Dubai',
      city: '',
      street: '',
      delivery_method: 'standard',
      payment_method:
        settings.cod_enabled || !settings.online_gateway_enabled ? 'cod' : 'card_gateway',
    },
  });

  const watchedDelivery = watch('delivery_method');
  const watchedEmirate = watch('emirate');
  const watchedPaymentMethod = watch('payment_method');

  const userUid = user?.uid || '';
  const userEmail = user?.email || '';
  const userDisplayName = user?.displayName || '';

  useEffect(() => {
    if (!userUid) return;
    setValue('email', userEmail);
    if (userDisplayName) setValue('full_name', userDisplayName);
    let active = true;
    void listUserAddresses(userUid).then((addrs) => {
      if (!active) return;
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
    return () => {
      active = false;
    };
  }, [userUid, userEmail, userDisplayName, setValue]);

  useEffect(() => {
    if (!userUid || typeof fetchPaymentGatewayConfig !== 'function') return;
    let active = true;
    void fetchPaymentGatewayConfig()
      .then((cfg) => {
        if (active) setGatewayConfig(cfg);
      })
      .catch(() => {
        // Non-fatal fallback
      });
    return () => {
      active = false;
    };
  }, [userUid]);

  const paymentReturnMode = searchParams.get('payment_return');
  const paymentReturnRef = searchParams.get('ref') || searchParams.get('gateway_reference') || '';
  const paymentReturnIntentId = searchParams.get('intent_id') || '';
  const paymentReturnOrderNumber = searchParams.get('order_number') || '';

  const finalizePaidCardOrder = useCallback(
    async (session: PendingCardCheckoutSession, verifyRes: VerifyPaymentResponse) => {
      if (session.orderFinalized && session.finalizedOrderId) {
        setConfirmedOrder({
          orderId: session.finalizedOrderId,
          orderNumber: session.orderNumber,
          total: session.total,
          currency: session.currency,
          paymentStatus: 'Paid',
          intentId: session.intentId,
          paymentMethod: 'card_gateway',
          provider: session.gatewayProvider,
          gatewayReference: verifyRes.gateway_reference || session.gatewayReference,
          gatewayCurrency: session.gatewayCurrency,
          gatewayAmount: session.gatewayAmount,
          gatewayState: verifyRes.gateway_state || session.gatewayState,
          sandboxMode: verifyRes.sandbox_mode ?? session.sandboxMode,
          ngeniusConfigured: verifyRes.ngenius_configured ?? session.ngeniusConfigured,
          cardScheme: verifyRes.card_scheme,
          cardPan: verifyRes.card_pan,
          resultMessage: verifyRes.result_message || verifyRes.note,
        });
        setLocalSimulatorSession(null);
        setRedirectingSession(null);
        setStep(4);
        return;
      }

      if (finalizedIntentRef.current === session.intentId) {
        return;
      }
      finalizedIntentRef.current = session.intentId;

      try {
        const orderId = await placeTransactionalOrder({
          userId: session.userId,
          orderNumber: session.orderNumber,
          idempotencyKey: session.idempotencyKey,
          items: session.items,
          customerSnapshot: session.customerSnapshot,
          shippingAddressSnapshot: session.shippingAddressSnapshot,
          deliveryMethod: session.deliveryMethod,
          paymentMethod: 'card_gateway',
          paymentStatus: 'Paid' as PaymentStatus,
          orderStatus: 'Confirmed' as OrderStatus,
          gatewayProvider: session.gatewayProvider,
          subtotal: session.subtotal,
          discount: session.discount,
          couponCode: session.couponCode,
          shippingFee: session.shippingFee,
          tax: session.tax,
          total: session.total,
          currency: session.currency,
          requiresPrescription: session.requiresPrescription,
          prescriptionId: session.prescriptionId,
          serverSignature: session.serverSignature,
          intentId: session.intentId,
        });

        writePendingCardSession({
          ...session,
          orderFinalized: true,
          finalizedOrderId: orderId,
        });

        await dispatchNotificationEmail({
          recipient_email: session.customerSnapshot.email,
          subject: `PetDrop Order Confirmation ${session.orderNumber}`,
          event_type: 'order_created',
          order: {
            order_number: session.orderNumber,
            customer_name: session.customerSnapshot.name,
            customer_email: session.customerSnapshot.email,
            customer_phone: session.customerSnapshot.phone,
            delivery_method: session.deliveryMethod,
            payment_method: 'card_gateway',
            payment_status: 'Paid',
            gateway_reference: verifyRes.gateway_reference || session.gatewayReference,
            card_scheme: verifyRes.card_scheme,
            card_pan: verifyRes.card_pan,
            shipping_address: {
              emirate: session.shippingAddressSnapshot.emirate,
              city: session.shippingAddressSnapshot.city,
              area: session.shippingAddressSnapshot.area,
              street: session.shippingAddressSnapshot.street,
              building: session.shippingAddressSnapshot.building,
              apartment: session.shippingAddressSnapshot.apartment,
              delivery_instructions: session.shippingAddressSnapshot.delivery_instructions,
              lat: session.shippingAddressSnapshot.lat,
              lng: session.shippingAddressSnapshot.lng,
            },
            items: session.items.map((item) => ({
              name: item.name,
              variant_label: item.variant_label,
              sku: item.sku,
              quantity: item.quantity,
              unit_price: item.unit_price,
              line_total: item.line_total,
            })),
            subtotal: session.subtotal,
            discount: session.discount,
            coupon_code: session.couponCode,
            shipping_fee: session.shippingFee,
            tax: session.tax,
            total: session.total,
            currency: session.currency,
            requires_prescription: session.requiresPrescription,
            prescription_id: session.prescriptionId,
          },
          telegram_chat_id: session.telegramChatId || settings.telegram_chat_id || undefined,
          telegram_chat_id_2: session.telegramChatId2 || settings.telegram_chat_id_2 || undefined,
        });

        clearCart();
        setLocalSimulatorSession(null);
        setRedirectingSession(null);
        setConfirmedOrder({
          orderId,
          orderNumber: session.orderNumber,
          total: session.total,
          currency: session.currency,
          paymentStatus: 'Paid',
          intentId: session.intentId,
          paymentMethod: 'card_gateway',
          provider: session.gatewayProvider,
          gatewayReference: verifyRes.gateway_reference || session.gatewayReference,
          gatewayCurrency: session.gatewayCurrency,
          gatewayAmount: session.gatewayAmount,
          gatewayState: verifyRes.gateway_state || session.gatewayState,
          sandboxMode: verifyRes.sandbox_mode ?? session.sandboxMode,
          ngeniusConfigured: verifyRes.ngenius_configured ?? session.ngeniusConfigured,
          cardScheme: verifyRes.card_scheme,
          cardPan: verifyRes.card_pan,
          resultMessage: verifyRes.result_message || verifyRes.note,
        });
        setStep(4);
        pushToast(`Payment confirmed! Order ${session.orderNumber} created.`);
      } catch (err) {
        finalizedIntentRef.current = null;
        throw err;
      }
    },
    [clearCart, pushToast, settings.telegram_chat_id, settings.telegram_chat_id_2],
  );

  const finalizePaidCardOrderRef = useRef(finalizePaidCardOrder);
  finalizePaidCardOrderRef.current = finalizePaidCardOrder;

  // Handle N-Genius return URL verification + pending polling + timeout cancellation
  useEffect(() => {
    if (paymentReturnMode === 'cancelled') {
      const pending = readPendingCardSession();
      setCancelledOrderReason({
        orderNumber: paymentReturnOrderNumber || pending?.orderNumber,
        reason: 'Order cancelled — payment was not completed on the payment page.',
      });
      return;
    }

    if (
      paymentReturnMode !== 'ngenius' ||
      !userUid ||
      typeof verifyPaymentOnServer !== 'function'
    ) {
      return;
    }

    const pending = readPendingCardSession();
    if (pending?.orderFinalized && pending.finalizedOrderId) {
      setConfirmedOrder({
        orderId: pending.finalizedOrderId,
        orderNumber: pending.orderNumber,
        total: pending.total,
        currency: pending.currency,
        paymentStatus: 'Paid',
        intentId: pending.intentId,
        paymentMethod: 'card_gateway',
        provider: pending.gatewayProvider,
        gatewayReference: pending.gatewayReference,
        gatewayState: pending.gatewayState,
        sandboxMode: pending.sandboxMode,
        ngeniusConfigured: pending.ngeniusConfigured,
      });
      setStep(4);
      return;
    }

    const targetIntentId = paymentReturnIntentId || pending?.intentId || '';
    const targetRef = paymentReturnRef || pending?.gatewayReference || '';
    if (!targetIntentId && !targetRef) {
      setReturnVerifyError('Missing N-Genius payment reference in return URL.');
      return;
    }

    let cancelled = false;
    const timeoutDurationMs = Math.max(200, pendingTimeoutMs);
    const deadline = Date.now() + timeoutDurationMs;
    setPendingRemainingMs(timeoutDurationMs);

    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let countdownTimer: ReturnType<typeof setInterval> | null = null;
    let deadlineTimer: ReturnType<typeof setTimeout> | null = null;

    const clearTimers = () => {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
      if (countdownTimer) {
        clearInterval(countdownTimer);
        countdownTimer = null;
      }
      if (deadlineTimer) {
        clearTimeout(deadlineTimer);
        deadlineTimer = null;
      }
    };

    const triggerTimeoutCancellation = (orderRefFromVerify?: string) => {
      if (cancelled) return;
      clearTimers();
      setPendingRemainingMs(0);
      setCancelledOrderReason((prev) =>
        prev || {
          orderNumber: paymentReturnOrderNumber || orderRefFromVerify || pending?.orderNumber,
          reason:
            'Order cancelled — payment was not completed within the confirmation window.',
        },
      );
    };

    const runCheck = async () => {
      if (cancelled) return;
      setVerifyingPayment(true);
      setReturnVerifyError(null);
      try {
        const res = await verifyPaymentOnServer({
          ...(targetIntentId ? { intent_id: targetIntentId } : {}),
          ...(targetRef ? { gateway_reference: targetRef } : {}),
        });
        if (cancelled) return;
        setReturnVerifyResult(res);

        if (res.status === 'Paid') {
          clearTimers();
          if (pending && Array.isArray(pending.items) && pending.items.length > 0) {
            await finalizePaidCardOrderRef.current(pending, res);
          }
          return;
        }

        if (res.status === 'Failed') {
          clearTimers();
          setCancelledOrderReason({
            orderNumber: paymentReturnOrderNumber || res.order_id || pending?.orderNumber,
            reason:
              res.note ||
              res.result_message ||
              'Order cancelled — payment was declined or not completed.',
          });
          return;
        }

        if (Date.now() >= deadline) {
          triggerTimeoutCancellation(res.order_id);
        }
      } catch (err) {
        if (cancelled) return;
        setReturnVerifyError(
          err instanceof Error ? err.message : 'Unable to verify N-Genius payment status.',
        );
      } finally {
        if (!cancelled) setVerifyingPayment(false);
      }
    };

    void runCheck();

    const tickMs = timeoutDurationMs < 2000 ? 50 : 1000;
    countdownTimer = setInterval(() => {
      if (cancelled) return;
      const left = Math.max(0, deadline - Date.now());
      setPendingRemainingMs(left);
      if (left <= 0) {
        triggerTimeoutCancellation();
      }
    }, tickMs);

    pollTimer = setInterval(() => {
      if (cancelled) return;
      if (Date.now() >= deadline) {
        triggerTimeoutCancellation();
        return;
      }
      void runCheck();
    }, Math.max(50, pendingPollIntervalMs));

    deadlineTimer = setTimeout(() => {
      triggerTimeoutCancellation();
    }, timeoutDurationMs);

    return () => {
      cancelled = true;
      clearTimers();
    };
  }, [
    paymentReturnMode,
    paymentReturnRef,
    paymentReturnIntentId,
    paymentReturnOrderNumber,
    userUid,
    pendingPollIntervalMs,
    pendingTimeoutMs,
  ]);

  const rxProductIdsKey = useMemo(
    () =>
      cart
        .filter((i) => i.prescription_required)
        .map((i) => i.product_id)
        .sort()
        .join(','),
    [cart],
  );

  useEffect(() => {
    if (!userUid || !requiresPrescription) {
      setApprovedRx(null);
      return;
    }
    const rxProductIds = new Set(rxProductIdsKey ? rxProductIdsKey.split(',') : []);
    let active = true;
    void listUserPrescriptions(userUid)
      .then((list) => {
        if (!active) return;
        const match =
          list.find(
            (rx) =>
              rx.status === 'Approved' &&
              (!rx.product_id || rxProductIds.has(rx.product_id)),
          ) || null;
        setApprovedRx(match);
        if (match) {
          setRxUploadedId(match.id);
        }
      })
      .catch(() => {
        // Non-fatal
      });
    return () => {
      active = false;
    };
  }, [userUid, requiresPrescription, rxProductIdsKey]);

  const handleRxFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) {
      e.target.value = '';
      return;
    }
    if (!rxPetName.trim()) {
      pushToast('Please enter your pet name before uploading the prescription.', 'error');
      e.target.value = '';
      return;
    }
    setRxUploading(true);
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

      const rxProductNames =
        cart
          .filter((i) => i.prescription_required)
          .map((i) => i.name)
          .join(', ') || undefined;
      const customerFullName = getValues('full_name') || user.displayName || undefined;
      const customerPhone = getValues('phone') || undefined;
      const customerEmail = getValues('email') || user.email || undefined;

      const uploaded = await uploadPrescriptionToPrivateStorage({
        ...payload,
        pet_name: rxPetName.trim(),
        pet_species: rxSpecies,
        clinic_name: rxClinic.trim() || undefined,
        product_name: rxProductNames,
        customer_name: customerFullName,
        customer_email: customerEmail,
        customer_phone: customerPhone,
        telegram_chat_id: settings.telegram_chat_id,
        telegram_chat_id_2: settings.telegram_chat_id_2,
      });

      await createPrescriptionRecord(uploaded.id, {
        user_id: user.uid,
        pet_name: rxPetName.trim(),
        pet_species: rxSpecies,
        clinic_name: rxClinic.trim() || undefined,
        product_name: rxProductNames,
        file_name: uploaded.file_name,
        file_mime: uploaded.file_mime,
        file_size_bytes: uploaded.file_size_bytes,
        private_storage_ref: uploaded.private_storage_ref,
        status: 'Uploaded',
      });
      setRxUploadedId(uploaded.id);

      void dispatchPrescriptionNotification({
        prescription_id: uploaded.id,
        pet_name: rxPetName.trim(),
        pet_species: rxSpecies,
        clinic_name: rxClinic.trim() || undefined,
        product_name: rxProductNames,
        file_name: uploaded.file_name,
        file_mime: uploaded.file_mime,
        file_size_bytes: uploaded.file_size_bytes,
        customer_name: customerFullName,
        customer_email: customerEmail,
        customer_phone: customerPhone,
        telegram_chat_id: settings.telegram_chat_id,
        telegram_chat_id_2: settings.telegram_chat_id_2,
      });

      pushToast('Prescription uploaded securely to private verification storage.');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Prescription upload failed.', 'error');
    } finally {
      setRxUploading(false);
      e.target.value = '';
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
        same_day_shipping_fee: settings.same_day_shipping_fee ?? 45,
        prescription_id: rxUploadedId || undefined,
      });
      setServerQuote(quote);
      setStep(3);
      scrollToCheckoutUpper(true);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not validate checkout.', 'error');
    } finally {
      setValidating(false);
    }
  };

  const onConfirmOrder = async (
    values: CheckoutFormValues,
    forceSimulation: boolean | React.BaseSyntheticEvent = false,
  ) => {
    if (!user || !serverQuote) return;
    const shouldSimulate = typeof forceSimulation === 'boolean' ? forceSimulation : false;
    setPlacingOrder(true);
    setGatewayNotice(null);
    setCancelledOrderReason(null);
    try {
      const orderNumber = `PD-${Date.now().toString().slice(-6)}`;
      const nameParts = values.full_name.trim().split(/\s+/);
      const firstName = nameParts[0] || '';
      const lastName = nameParts.slice(1).join(' ') || firstName;
      const appOrigin =
        typeof window !== 'undefined' && window.location.origin
          ? window.location.origin
          : 'http://localhost:3000';

      const shippingAddressSnapshot: Omit<CustomerAddress, 'id' | 'user_id' | 'is_default'> = {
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
        ...(pinnedCoords ? { lat: pinnedCoords.lat, lng: pinnedCoords.lng } : {}),
      };

      const paymentIntent = await createPaymentIntentOnServer({
        order_id: orderNumber,
        amount: serverQuote.total,
        currency: serverQuote.currency,
        provider: values.payment_method === 'cod' ? 'cod' : 'network_international',
        idempotency_key: idempotencyKey,
        customer_email: values.email,
        force_simulation: shouldSimulate,
        redirect_url: `${appOrigin}/checkout?payment_return=ngenius&order_number=${encodeURIComponent(orderNumber)}`,
        cancel_url: `${appOrigin}/checkout?payment_return=cancelled&order_number=${encodeURIComponent(orderNumber)}`,
        billing_address: {
          firstName,
          lastName,
          address1: values.street,
          city: values.city,
          countryCode: 'ARE',
        },
      });

      // Cash on Delivery: Generate Order ID + save Firestore order + send Telegram immediately
      if (values.payment_method === 'cod') {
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
          shippingAddressSnapshot,
          deliveryMethod: values.delivery_method,
          paymentMethod: 'cod',
          paymentStatus: 'Pending',
          orderStatus: 'Pending',
          gatewayProvider: paymentIntent.provider,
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
          intentId: paymentIntent.intent_id || `pi_fallback_${idempotencyKey}`,
        });

        await dispatchNotificationEmail({
          recipient_email: values.email,
          subject: `PetDrop Order Confirmation ${orderNumber}`,
          event_type: 'order_created',
          order: {
            order_number: orderNumber,
            customer_name: values.full_name,
            customer_email: values.email,
            customer_phone: values.phone,
            delivery_method: values.delivery_method,
            payment_method: 'cod',
            payment_status: paymentIntent.status || 'Pending',
            shipping_address: {
              emirate: values.emirate,
              city: values.city,
              area: values.area,
              street: values.street,
              building: values.building,
              apartment: values.apartment,
              delivery_instructions: values.delivery_instructions,
              lat: shippingAddressSnapshot.lat,
              lng: shippingAddressSnapshot.lng,
            },
            items: serverQuote.items.map((item) => ({
              name: item.name,
              variant_label: item.variant_label,
              sku: item.sku,
              quantity: item.quantity,
              unit_price: item.unit_price,
              line_total: item.line_total,
            })),
            subtotal: serverQuote.subtotal,
            discount: serverQuote.discount,
            coupon_code: serverQuote.coupon_code,
            shipping_fee: serverQuote.shipping_fee,
            tax: serverQuote.tax,
            total: serverQuote.total,
            currency: serverQuote.currency,
            requires_prescription: serverQuote.requires_prescription,
            prescription_id: rxUploadedId || undefined,
          },
          telegram_chat_id: settings.telegram_chat_id || undefined,
          telegram_chat_id_2: settings.telegram_chat_id_2 || undefined,
        });

        clearCart();
        setConfirmedOrder({
          orderId,
          orderNumber,
          total: serverQuote.total,
          currency: serverQuote.currency,
          paymentStatus: paymentIntent.status || 'Pending',
          intentId: paymentIntent.intent_id,
          paymentMethod: 'cod',
          provider: paymentIntent.provider,
        });
        setStep(4);
        pushToast(`Order ${orderNumber} placed successfully.`);
        return;
      }

      // Online Card Payment: Save pending checkout state & wait for payment confirmation before generating order or sending Telegram
      const safePaymentUrl =
        typeof paymentIntent.payment_url === 'string' &&
        paymentIntent.payment_url.startsWith('https://')
          ? paymentIntent.payment_url
          : undefined;

      const pendingSession: PendingCardCheckoutSession = {
        orderNumber,
        idempotencyKey,
        userId: user.uid,
        items: serverQuote.items,
        customerSnapshot: {
          name: values.full_name,
          email: values.email,
          phone: values.phone,
        },
        shippingAddressSnapshot,
        deliveryMethod: values.delivery_method,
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
        gatewayProvider: paymentIntent.provider,
        gatewayReference: paymentIntent.gateway_reference,
        gatewayCurrency: paymentIntent.gateway_currency,
        gatewayAmount: paymentIntent.gateway_amount,
        gatewayState: paymentIntent.gateway_state,
        sandboxMode: paymentIntent.sandbox_mode,
        ngeniusConfigured: paymentIntent.ngenius_configured,
        paymentUrl: safePaymentUrl,
        telegramChatId: settings.telegram_chat_id || undefined,
        telegramChatId2: settings.telegram_chat_id_2 || undefined,
        orderFinalized: false,
      };

      writePendingCardSession(pendingSession);

      if (safePaymentUrl) {
        // Redirect directly to N-Genius hosted payment page without requiring an extra button click
        setRedirectingSession(pendingSession);
        onRedirectToGateway(safePaymentUrl);
        return;
      }

      // Local test simulator fallback when N-Genius gateway secrets are not configured
      setLocalSimulatorSession(pendingSession);
      setStep(4);
    } catch (err) {
      let message = err instanceof Error ? err.message : 'Order creation failed.';
      let canFallbackSimulation = false;
      let canSwitchToCod = false;
      if (message.startsWith('{')) {
        try {
          const parsed = JSON.parse(message) as {
            error?: string;
            message?: string;
            can_fallback_to_simulation?: boolean;
            can_switch_to_cod?: boolean;
          };
          if (parsed.message) message = parsed.message;
          else if (parsed.error) message = parsed.error;
          canFallbackSimulation = Boolean(parsed.can_fallback_to_simulation);
          canSwitchToCod = Boolean(parsed.can_switch_to_cod);
        } catch {
          // keep original message
        }
      }
      if (
        message.toLowerCase().includes('ngenius') ||
        message.toLowerCase().includes('gateway') ||
        message.toLowerCase().includes('badtoken') ||
        message.toLowerCase().includes('identity auth')
      ) {
        canFallbackSimulation = true;
        canSwitchToCod = true;
      }
      if (canFallbackSimulation || canSwitchToCod) {
        setGatewayNotice({
          message,
          canFallbackSimulation,
          canSwitchToCod,
        });
      }
      pushToast(message, 'error');
    } finally {
      setPlacingOrder(false);
    }
  };

  const handleLocalSimulatorAction = async (simulatedOutcome: 'approve' | 'decline') => {
    if (!localSimulatorSession || typeof verifyPaymentOnServer !== 'function') return;
    setVerifyingPayment(true);
    try {
      const res = await verifyPaymentOnServer({
        intent_id: localSimulatorSession.intentId,
        gateway_reference: localSimulatorSession.gatewayReference,
        simulated_outcome: simulatedOutcome,
      });

      if (res.status === 'Paid') {
        await finalizePaidCardOrder(localSimulatorSession, res);
        return;
      }

      if (res.status === 'Failed') {
        writePendingCardSession(null);
        setLocalSimulatorSession(null);
        setCancelledOrderReason({
          orderNumber: localSimulatorSession.orderNumber,
          reason:
            res.result_message ||
            res.note ||
            'Order cancelled — card payment was declined in the test simulator.',
        });
        pushToast('Payment not completed — order cancelled.', 'error');
        return;
      }

      pushToast(res.note || `Payment status: ${res.status}`, 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not verify payment status.', 'error');
    } finally {
      setVerifyingPayment(false);
    }
  };

  const onInvalidOrder = () => {
    setStep(1);
    pushToast('Please complete your required contact and delivery address fields.', 'error');
  };

  // Cancelled / Payment-not-done Screen
  if (cancelledOrderReason && !confirmedOrder) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-14" data-testid="payment-cancelled-panel">
        <div className="bg-white border border-red-200 rounded-2xl p-8 sm:p-10 space-y-6 text-center">
          <XCircle className="w-12 h-12 text-red-600 mx-auto" />
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-red-700">
              Payment Not Completed
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#303A34]">
              Order Cancelled — Payment Not Done
            </h1>
            <p className="text-sm text-[#8A928C]">{cancelledOrderReason.reason}</p>
          </div>
          <p className="text-xs text-[#303A34]/80 bg-[#F6F3E9] rounded-xl p-4">
            No order was created and no charge was captured. Your cart items are still saved if you want to try again.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                writePendingCardSession(null);
                setCancelledOrderReason(null);
                setReturnVerifyResult(null);
                setReturnVerifyError(null);
                setStep(cart.length > 0 && serverQuote ? 3 : 1);
              }}
              className="px-5 py-2.5 rounded-lg bg-[#285943] text-white text-sm font-semibold hover:bg-[#1E4433]"
            >
              Try Checkout Again
            </button>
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

  // Immediate redirect transition screen
  if (redirectingSession && !confirmedOrder) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16" data-testid="ngenius-redirecting-panel">
        <div className="bg-white border border-[#E5E9E3] rounded-2xl p-8 sm:p-10 space-y-4 text-center">
          <Loader2 className="w-10 h-10 text-[#285943] animate-spin mx-auto" />
          <h1 className="text-2xl font-extrabold text-[#303A34]">
            Redirecting to N-Genius Payment Page...
          </h1>
          <p className="text-sm text-[#8A928C]">
            Taking you directly to Network International secure checkout. Your Order ID will be generated once payment succeeds.
          </p>
        </div>
      </div>
    );
  }

  // Handle N-Genius Return Verification (?payment_return=ngenius) before order confirmation
  if (paymentReturnMode === 'ngenius' && !confirmedOrder) {
    const pending = readPendingCardSession();
    const displayOrderNum =
      paymentReturnOrderNumber || returnVerifyResult?.order_id || pending?.orderNumber || 'Order';
    const remainingSecs = Math.max(0, Math.ceil(pendingRemainingMs / 1000));

    return (
      <div className="max-w-2xl mx-auto px-4 py-14" data-testid="ngenius-return-panel">
        <div className="bg-white border border-[#E5E9E3] rounded-2xl p-8 sm:p-10 space-y-6 text-center">
          {returnVerifyResult?.status === 'Paid' ? (
            <ShieldCheck className="w-12 h-12 text-[#285943] mx-auto" />
          ) : (
            <Clock className="w-12 h-12 text-amber-600 mx-auto" />
          )}

          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#285943]">
              Network International · N-Genius Online
              {returnVerifyResult?.sandbox_mode ? ' (Sandbox)' : ''}
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#303A34]">
              {returnVerifyResult?.status === 'Paid'
                ? `Payment Verified (${displayOrderNum})`
                : 'Payment Pending'}
            </h1>
            <p className="text-sm text-[#8A928C]">
              {returnVerifyError
                ? returnVerifyError
                : returnVerifyResult?.status === 'Paid'
                  ? returnVerifyResult.note || 'Payment confirmed with Network International N-Genius.'
                  : `Waiting for payment confirmation from N-Genius. Your order will be generated automatically once confirmed (${remainingSecs}s remaining).`}
            </p>
          </div>

          {!user && (
            <div className="p-4 rounded-xl bg-[#F6F3E9] space-y-3">
              <p className="text-xs text-[#303A34]">
                Sign in to finalize your Network International N-Genius order against your account.
              </p>
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="px-5 py-2.5 rounded-lg bg-[#285943] text-white text-xs font-semibold hover:bg-[#1E4433]"
              >
                Sign in with Google
              </button>
            </div>
          )}

          {(returnVerifyResult || pending) && (
            <div className="bg-[#F6F3E9] rounded-xl p-5 text-left text-sm space-y-2 tabular-nums">
              <div className="flex justify-between">
                <span className="text-[#8A928C]">Order Reference</span>
                <span className="font-bold">{displayOrderNum}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8A928C]">Payment Status</span>
                <span className="font-semibold">
                  {returnVerifyResult?.status === 'Paid' ? 'Paid' : 'Payment Pending'}
                </span>
              </div>
              {(returnVerifyResult?.gateway_state || pending?.gatewayReference) && (
                <div className="flex justify-between">
                  <span className="text-[#8A928C]">N-Genius Ref / State</span>
                  <span className="font-mono text-xs">
                    {returnVerifyResult?.gateway_reference || paymentReturnRef || pending?.gatewayReference}
                    {returnVerifyResult?.gateway_state ? ` (${returnVerifyResult.gateway_state})` : ''}
                  </span>
                </div>
              )}
              {returnVerifyResult?.card_scheme && (
                <div className="flex justify-between">
                  <span className="text-[#8A928C]">Card Used</span>
                  <span className="font-semibold">
                    {returnVerifyResult.card_scheme} {returnVerifyResult.card_pan || ''}
                  </span>
                </div>
              )}
              {typeof pending?.total === 'number' && (
                <div className="flex justify-between pt-2 border-t border-[#E5E9E3] text-base font-extrabold text-[#285943]">
                  <span>Order Total</span>
                  <span>
                    {pending.currency || 'AED'} {pending.total.toFixed(2)}
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap justify-center gap-3">
            {user && returnVerifyResult?.status !== 'Paid' && (
              <button
                type="button"
                disabled={verifyingPayment}
                onClick={() => {
                  const targetIntent = paymentReturnIntentId || pending?.intentId;
                  const targetRef = paymentReturnRef || pending?.gatewayReference;
                  if (!targetIntent && !targetRef) return;
                  setVerifyingPayment(true);
                  void verifyPaymentOnServer({
                    ...(targetIntent ? { intent_id: targetIntent } : {}),
                    ...(targetRef ? { gateway_reference: targetRef } : {}),
                  })
                    .then(async (res) => {
                      setReturnVerifyResult(res);
                      setReturnVerifyError(null);
                      if (res.status === 'Paid' && pending?.items?.length) {
                        await finalizePaidCardOrder(pending, res);
                      } else if (res.status === 'Failed') {
                        setCancelledOrderReason({
                          orderNumber: displayOrderNum,
                          reason:
                            res.note ||
                            'Order cancelled — payment was not completed on N-Genius.',
                        });
                      }
                    })
                    .catch((err) => {
                      setReturnVerifyError(err instanceof Error ? err.message : 'Verification failed.');
                    })
                    .finally(() => setVerifyingPayment(false));
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-[#285943] text-[#285943] text-sm font-semibold hover:bg-[#EEF4ED] disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${verifyingPayment ? 'animate-spin' : ''}`} />
                Check Payment Status Now
              </button>
            )}
            {returnVerifyResult?.status === 'Paid' && (
              <Link
                to={`/account/orders?order=${encodeURIComponent(displayOrderNum)}`}
                className="px-5 py-2.5 rounded-lg bg-[#285943] text-white text-sm font-semibold hover:bg-[#1E4433]"
              >
                Track Order
              </Link>
            )}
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

  // Local test payment simulator (when N-Genius portal credentials are absent & no payment_url)
  if (localSimulatorSession && !confirmedOrder) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-14">
        <div className="bg-white border border-[#E5E9E3] rounded-2xl p-8 sm:p-10 space-y-6 text-center">
          <Clock className="w-12 h-12 text-amber-600 mx-auto" />
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#285943]">
              Network International · Local Test Payment Mode
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#303A34]">
              Payment Pending
            </h1>
            <p className="text-sm text-[#8A928C]">
              Complete or decline the test card authorization below. Your Order ID will be generated once payment succeeds.
            </p>
          </div>

          <div
            className="p-5 rounded-xl bg-[#EEF4ED] border border-[#A8C99A] space-y-3 text-left"
            data-testid="ngenius-local-simulator-box"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-[#285943] text-sm">
                <CreditCard className="w-4 h-4" />
                N-Genius Sandbox Test Simulator
              </div>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-white text-[#285943] border border-[#A8C99A]">
                Local Test Mode
              </span>
            </div>
            <p className="text-xs text-[#303A34]/80">
              Total due:{' '}
              <strong>
                {localSimulatorSession.currency} {localSimulatorSession.total.toFixed(2)}
              </strong>{' '}
              (Pending Order Ref: <span className="font-mono">{localSimulatorSession.orderNumber}</span>)
            </p>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                disabled={verifyingPayment}
                onClick={() => void handleLocalSimulatorAction('approve')}
                className="px-4 py-2 rounded-lg bg-[#285943] text-white text-xs font-semibold hover:bg-[#1E4433] disabled:opacity-50"
              >
                Simulate Approved Card Payment
              </button>
              <button
                type="button"
                disabled={verifyingPayment}
                onClick={() => void handleLocalSimulatorAction('decline')}
                className="px-4 py-2 rounded-lg bg-white border border-red-300 text-red-700 text-xs font-semibold hover:bg-red-50 disabled:opacity-50"
              >
                Simulate Declined Card
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Confirmed Final Order Screen (COD or Verified Paid Online Payment)
  if (confirmedOrder && step === 4) {
    const isGateway = confirmedOrder.paymentMethod === 'card_gateway';
    return (
      <div ref={checkoutTopRef} className="max-w-2xl mx-auto px-4 py-14 scroll-mt-24" data-testid="order-confirmed-panel">
        <div className="bg-white border border-[#E5E9E3] rounded-2xl p-8 sm:p-10 space-y-6 text-center">
          <CheckCircle2 className="w-12 h-12 text-[#285943] mx-auto" />
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#285943]">
              {isGateway ? 'Payment Confirmed · Order Generated' : 'Order Confirmed (Cash on Delivery)'}
            </p>
            <h1 className="text-3xl font-extrabold text-[#303A34]">
              Order {confirmedOrder.orderNumber}
            </h1>
            <p className="text-sm text-[#8A928C]">
              Thank you for shopping with PetDrop. Your order is saved and currently{' '}
              <strong className="text-[#303A34]">waiting for despatch</strong>. Use your Order ID (
              <span className="font-mono font-semibold text-[#1F4A38]">{confirmedOrder.orderNumber}</span>
              ) to track delivery once dispatched.
            </p>
          </div>
          <div className="bg-[#F6F3E9] rounded-xl p-5 text-left text-sm space-y-2 tabular-nums">
            <div className="flex justify-between">
              <span className="text-[#8A928C]">Order ID</span>
              <span className="font-bold">{confirmedOrder.orderNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8A928C]">Despatch Status</span>
              <span className="font-semibold text-amber-800">Waiting for despatch</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8A928C]">Payment Status</span>
              <span
                className={`font-semibold ${
                  confirmedOrder.paymentStatus === 'Paid'
                    ? 'text-[#285943]'
                    : confirmedOrder.paymentStatus === 'Failed'
                      ? 'text-red-600'
                      : 'text-[#303A34]'
                }`}
              >
                {confirmedOrder.paymentStatus}
              </span>
            </div>
            {confirmedOrder.gatewayReference && (
              <div className="flex justify-between">
                <span className="text-[#8A928C]">N-Genius Reference</span>
                <span className="font-mono text-xs">{confirmedOrder.gatewayReference}</span>
              </div>
            )}
            {confirmedOrder.cardScheme && (
              <div className="flex justify-between">
                <span className="text-[#8A928C]">Card Paid</span>
                <span className="font-semibold">
                  {confirmedOrder.cardScheme} {confirmedOrder.cardPan || ''}
                </span>
              </div>
            )}
            <div className="flex justify-between pt-2 border-t border-[#E5E9E3] text-base font-extrabold text-[#285943]">
              <span>Server-Verified Total</span>
              <span>
                {confirmedOrder.currency} {confirmedOrder.total.toFixed(2)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-3">
            <Link
              to={`/account/orders?order=${encodeURIComponent(confirmedOrder.orderNumber)}`}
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
    <div
      ref={checkoutTopRef}
      id="checkout-top"
      className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8 scroll-mt-24"
    >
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
          ].map((s) => {
            const isCurrent = step === s.n;
            const canGoBack = s.n < step;
            if (canGoBack) {
              return (
                <button
                  key={s.n}
                  type="button"
                  onClick={() => {
                    setStep(s.n as 1 | 2 | 3);
                    scrollToCheckoutUpper(true);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-white border border-[#285943] text-[#285943] hover:bg-[#EEF4ED] transition-colors cursor-pointer"
                  title={`Return to ${s.label}`}
                >
                  {s.label}
                </button>
              );
            }
            return (
              <span
                key={s.n}
                className={`px-3 py-1.5 rounded-lg ${
                  isCurrent
                    ? 'bg-[#285943] text-white shadow-sm'
                    : 'bg-white border border-[#E5E9E3] text-[#8A928C]'
                }`}
              >
                {s.label}
              </span>
            );
          })}
        </div>
      </div>

      <form onSubmit={handleSubmit(onConfirmOrder, onInvalidOrder)} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 bg-white border border-[#E5E9E3] rounded-2xl p-6 sm:p-8 space-y-6">
          {step === 1 && (
            <div className="space-y-6">
              <div className="space-y-4">
                <h2 className="text-lg font-bold">Customer Information</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="checkout-full-name" className="block text-xs font-semibold text-[#8A928C] mb-1">
                      Full Name *
                    </label>
                    <input
                      id="checkout-full-name"
                      {...register('full_name')}
                      placeholder="Your full name"
                      className={`w-full px-3.5 py-2.5 rounded-lg border text-sm ${
                        errors.full_name ? 'border-red-400 bg-red-50/30' : 'border-[#E5E9E3]'
                      }`}
                    />
                    {errors.full_name && <p className="text-xs text-red-600 mt-1">{errors.full_name.message}</p>}
                  </div>
                  <div>
                    <label htmlFor="checkout-email" className="block text-xs font-semibold text-[#8A928C] mb-1">
                      Email *
                    </label>
                    <input
                      id="checkout-email"
                      {...register('email')}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9E3] text-sm bg-[#F6F3E9]/50"
                      readOnly
                    />
                    {errors.email && <p className="text-xs text-red-600 mt-1">{errors.email.message}</p>}
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="checkout-phone" className="block text-xs font-semibold text-[#8A928C] mb-1">
                      UAE / Mobile Phone (+971) *
                    </label>
                    <input
                      id="checkout-phone"
                      type="tel"
                      inputMode="tel"
                      {...register('phone')}
                      placeholder="e.g. +971 50 482 1934 or 050 482 1934"
                      className={`w-full px-3.5 py-2.5 rounded-lg border text-sm ${
                        errors.phone ? 'border-red-400 bg-red-50/30' : 'border-[#E5E9E3]'
                      }`}
                    />
                    {errors.phone ? (
                      <p className="text-xs text-red-600 mt-1">{errors.phone.message}</p>
                    ) : (
                      <p className="text-[11px] text-[#8A928C] mt-1">
                        Courier verification requires your active mobile number.
                      </p>
                    )}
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
                          setValue('full_name', addr.full_name, { shouldValidate: true });
                          setValue('phone', addr.phone, { shouldValidate: true });
                          setValue('country', addr.country, { shouldValidate: true });
                          setValue('emirate', addr.emirate, { shouldValidate: true });
                          setValue('city', addr.city, { shouldValidate: true });
                          setValue('area', addr.area || '', { shouldValidate: true });
                          setValue('street', addr.street, { shouldValidate: true });
                          setValue('building', addr.building || '', { shouldValidate: true });
                          setValue('apartment', addr.apartment || '', { shouldValidate: true });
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

                <DeliveryLocationPicker
                  selectedEmirate={watchedEmirate || 'Dubai'}
                  pinnedCoords={pinnedCoords}
                  pushToast={pushToast}
                  onLocationResolved={(resolved) => {
                    const matchedEmirate =
                      settings.emirates.find(
                        (em) => em.toLowerCase() === (resolved.emirate || '').toLowerCase(),
                      ) ||
                      settings.emirates[1] ||
                      'Dubai';
                    setPinnedCoords({ lat: resolved.lat, lng: resolved.lng });
                    setValue('country', resolved.country || settings.default_country || 'United Arab Emirates', {
                      shouldValidate: true,
                      shouldDirty: true,
                    });
                    setValue('emirate', matchedEmirate, {
                      shouldValidate: true,
                      shouldDirty: true,
                    });
                    setValue('city', resolved.city || matchedEmirate, {
                      shouldValidate: true,
                      shouldDirty: true,
                    });
                    if (resolved.resolved_by === 'google_geocoding') {
                      setValue('area', resolved.area || '', { shouldValidate: true, shouldDirty: true });
                      setValue('street', resolved.street || '', { shouldValidate: true, shouldDirty: true });
                      setValue('building', resolved.building || '', { shouldValidate: true, shouldDirty: true });
                      setValue('postal_code', resolved.postal_code || '', {
                        shouldValidate: true,
                        shouldDirty: true,
                      });
                    } else {
                      if (resolved.area) {
                        setValue('area', resolved.area, { shouldValidate: true, shouldDirty: true });
                      }
                      if (resolved.street) {
                        setValue('street', resolved.street, { shouldValidate: true, shouldDirty: true });
                      }
                      if (resolved.building) {
                        setValue('building', resolved.building, { shouldValidate: true, shouldDirty: true });
                      }
                      if (resolved.postal_code) {
                        setValue('postal_code', resolved.postal_code, {
                          shouldValidate: true,
                          shouldDirty: true,
                        });
                      }
                    }
                  }}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="checkout-country" className="block text-xs font-semibold text-[#8A928C] mb-1">
                      Country *
                    </label>
                    <input
                      id="checkout-country"
                      {...register('country')}
                      className={`w-full px-3.5 py-2.5 rounded-lg border text-sm ${
                        errors.country ? 'border-red-400 bg-red-50/30' : 'border-[#E5E9E3]'
                      }`}
                    />
                    {errors.country && <p className="text-xs text-red-600 mt-1">{errors.country.message}</p>}
                  </div>
                  <div>
                    <label htmlFor="checkout-emirate" className="block text-xs font-semibold text-[#8A928C] mb-1">
                      Emirate / State *
                    </label>
                    <select
                      id="checkout-emirate"
                      {...register('emirate')}
                      className={`w-full px-3.5 py-2.5 rounded-lg border text-sm bg-white ${
                        errors.emirate ? 'border-red-400 bg-red-50/30' : 'border-[#E5E9E3]'
                      }`}
                    >
                      {settings.emirates.map((em) => (
                        <option key={em} value={em}>{em}</option>
                      ))}
                    </select>
                    {errors.emirate && <p className="text-xs text-red-600 mt-1">{errors.emirate.message}</p>}
                  </div>
                  <div>
                    <label htmlFor="checkout-city" className="block text-xs font-semibold text-[#8A928C] mb-1">
                      City *
                    </label>
                    <input
                      id="checkout-city"
                      {...register('city')}
                      placeholder="e.g. Dubai / Abu Dhabi / Al Ain"
                      className={`w-full px-3.5 py-2.5 rounded-lg border text-sm ${
                        errors.city ? 'border-red-400 bg-red-50/30' : 'border-[#E5E9E3]'
                      }`}
                    />
                    {errors.city && <p className="text-xs text-red-600 mt-1">{errors.city.message}</p>}
                  </div>
                  <div>
                    <label htmlFor="checkout-area" className="block text-xs font-semibold text-[#8A928C] mb-1">
                      Area / Community
                    </label>
                    <input
                      id="checkout-area"
                      {...register('area')}
                      placeholder="e.g. Jumeirah / Al Reem"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9E3] text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="checkout-street" className="block text-xs font-semibold text-[#8A928C] mb-1">
                      Street / Villa *
                    </label>
                    <input
                      id="checkout-street"
                      {...register('street')}
                      placeholder="Street name and villa/plot number"
                      className={`w-full px-3.5 py-2.5 rounded-lg border text-sm ${
                        errors.street ? 'border-red-400 bg-red-50/30' : 'border-[#E5E9E3]'
                      }`}
                    />
                    {errors.street && <p className="text-xs text-red-600 mt-1">{errors.street.message}</p>}
                  </div>
                  <div>
                    <label htmlFor="checkout-building" className="block text-xs font-semibold text-[#8A928C] mb-1">
                      Building
                    </label>
                    <input
                      id="checkout-building"
                      {...register('building')}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9E3] text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="checkout-apartment" className="block text-xs font-semibold text-[#8A928C] mb-1">
                      Apartment / Unit
                    </label>
                    <input
                      id="checkout-apartment"
                      {...register('apartment')}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9E3] text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="checkout-instructions" className="block text-xs font-semibold text-[#8A928C] mb-1">
                      Delivery Instructions
                    </label>
                    <input
                      id="checkout-instructions"
                      {...register('delivery_instructions')}
                      placeholder="Gate code or call upon arrival"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9E3] text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={async () => {
                    const step1Values = getValues();
                    const check = validateCheckoutStep1Input(step1Values);
                    const valid = await trigger(
                      ['full_name', 'email', 'phone', 'country', 'emirate', 'city', 'street'],
                      { shouldFocus: true },
                    );
                    if (valid && check.valid) {
                      setStep(2);
                      scrollToCheckoutUpper(true);
                    } else {
                      pushToast(
                        check.firstError ||
                          'Please enter a valid phone number and complete delivery address.',
                        'error',
                      );
                    }
                  }}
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
                      desc: `1–2 business days · ${formatPrice(settings.standard_shipping_fee)} (Free over ${formatPrice(settings.free_shipping_threshold)})`,
                    },
                    {
                      id: 'express',
                      title: 'Express Chilled',
                      desc: `Next-day UAE · ${formatPrice(settings.express_shipping_fee)}`,
                    },
                    {
                      id: 'same_day',
                      title: 'Same-Day Dubai',
                      desc: `Before 3 PM · ${formatPrice(settings.same_day_shipping_fee ?? 45)}`,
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
                    Veterinary Prescription Verification
                  </div>
                  {approvedRx ? (
                    <div className="flex items-start gap-2.5 text-sm text-[#285943] bg-white border border-[#A8C99A] rounded-lg p-3.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">
                          Approved Prescription Verified ({approvedRx.pet_name})
                        </p>
                        <p className="text-xs text-[#303A34]/80 mt-0.5">
                          Document: {approvedRx.file_name}
                          {approvedRx.product_name ? ` · ${approvedRx.product_name}` : ''}
                        </p>
                      </div>
                    </div>
                  ) : !settings.restricted_medicine_sales_enabled ? (
                    <p className="text-sm text-red-700">
                      An approved veterinary prescription is required before checkout. Upload your prescription on the product page or in your{' '}
                      <Link to="/account/prescriptions" className="underline font-semibold">
                        Account Prescriptions
                      </Link>{' '}
                      section and wait for approval.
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
                        {rxUploading ? 'Uploading securely...' : rxUploadedId ? 'Prescription Uploaded ✓' : 'Upload Vet Prescription (PDF / JPG / PNG / HEIC)'}
                        <input type="file" accept=".pdf,image/*,.heic,.heif" onChange={(e) => void handleRxFileUpload(e)} className="sr-only" />
                      </label>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setStep(1);
                    scrollToCheckoutUpper(true);
                  }}
                  className="px-4 py-2.5 rounded-lg border border-[#E5E9E3] text-sm font-semibold hover:bg-[#EEF4ED] transition-colors"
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
                {(settings.cod_enabled || !settings.online_gateway_enabled) && (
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
                    <div className="flex-1 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-bold text-[#303A34]">
                          {gatewayConfig?.sandbox_mode
                            ? 'Network International (N-Genius Online Sandbox)'
                            : 'Card / Apple Pay / Payment Link (Network International N-Genius)'}
                        </p>
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                            gatewayConfig?.ngenius_configured
                              ? 'bg-[#EEF4ED] text-[#285943] border-[#A8C99A]'
                              : 'bg-[#F6F3E9] text-[#303A34] border-[#E5E9E3]'
                          }`}
                        >
                          {gatewayConfig?.ngenius_configured
                            ? gatewayConfig?.sandbox_mode
                              ? 'Direct Redirect Ready (Sandbox)'
                              : 'Direct Payment Redirect Ready'
                            : 'Local Test Mode'}
                        </span>
                      </div>
                      <p className="text-xs text-[#8A928C]">
                        {gatewayConfig?.ngenius_configured
                          ? 'Redirects immediately to the N-Genius Hosted Payment Page. Your Order ID is generated once payment succeeds.'
                          : 'Opens the local N-Genius payment test confirmation until live API secrets are configured.'}
                      </p>
                    </div>
                  </label>
                )}
              </div>

              {gatewayNotice && (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-1.5 text-xs flex-1">
                      <p className="font-bold text-sm text-amber-950">
                        N-Genius Payment Gateway Notice
                      </p>
                      <p className="text-amber-900/90 leading-relaxed font-mono text-[11px] bg-white/60 p-2 rounded border border-amber-200">
                        {gatewayNotice.message}
                      </p>
                      <p className="text-[11px] text-amber-800">
                        You can switch to Cash on Delivery or complete this order now using the built-in test simulator while portal credentials are verified.
                      </p>
                      <div className="pt-2 flex flex-wrap items-center gap-2">
                        {gatewayNotice.canSwitchToCod && (
                          <button
                            type="button"
                            onClick={() => {
                              setValue('payment_method', 'cod');
                              setGatewayNotice(null);
                              pushToast('Switched to Cash on Delivery. Click Place Order to confirm.', 'info');
                            }}
                            className="px-3.5 py-1.5 rounded-lg bg-[#285943] text-white text-xs font-semibold hover:bg-[#1E4533] transition"
                          >
                            Switch to Cash on Delivery (COD)
                          </button>
                        )}
                        {gatewayNotice.canFallbackSimulation && (
                          <button
                            type="button"
                            onClick={() => {
                              const formValues = getValues();
                              void onConfirmOrder(formValues, true);
                            }}
                            className="px-3.5 py-1.5 rounded-lg bg-white border border-amber-400 text-amber-900 text-xs font-semibold hover:bg-amber-100/60 transition"
                          >
                            Complete with Test Payment Simulator
                          </button>
                        )}
                        {Boolean(user?.email && user.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) && (
                          <Link
                            to="/admin?tab=settings"
                            className="px-3.5 py-1.5 rounded-lg bg-amber-200/80 border border-amber-400 text-amber-950 text-xs font-semibold hover:bg-amber-200 transition"
                          >
                            Open Admin Gateway Settings
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setStep(2);
                    scrollToCheckoutUpper(true);
                  }}
                  className="px-4 py-2.5 rounded-lg border border-[#E5E9E3] text-sm font-semibold hover:bg-[#EEF4ED] transition-colors"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={placingOrder}
                  className="px-6 py-3 rounded-lg bg-[#285943] text-white text-sm font-semibold hover:bg-[#1E4433] disabled:opacity-50 inline-flex items-center gap-2"
                >
                  {placingOrder ? (
                    'Connecting...'
                  ) : watchedPaymentMethod === 'card_gateway' ? (
                    <>
                      Place Order &amp; Pay ({serverQuote.currency} {serverQuote.total.toFixed(2)})
                      <ExternalLink className="w-4 h-4" />
                    </>
                  ) : (
                    `Place Order (${serverQuote.currency} ${serverQuote.total.toFixed(2)})`
                  )}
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
