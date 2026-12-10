import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  MapPin,
  PackageCheck,
  RefreshCw,
  Search,
  Truck,
} from 'lucide-react';
import {
  trackMaxExDelivery,
  trackOrderByOrderId,
  type MaxExTrackingResult,
  type MaxExTrackingStep,
  type OrderTrackingResult,
} from '../../services/apiClient';

interface DeliveryTrackingCardProps {
  mode?: 'order' | 'admin_courier';
  initialOrderNumber?: string;
  initialTrackingNumber?: string;
  autoLookup?: boolean;
  title?: string;
  subtitle?: string;
  compact?: boolean;
  hideSearchForm?: boolean;
}

const DEFAULT_STEP_LABELS = [
  'Order Placed',
  'Waiting for Despatch',
  'In Transit',
  'Delivered',
];

const DEFAULT_COURIER_STEP_LABELS = [
  'Submitted / Collected',
  'Processing',
  'In Transit',
  'Delivered',
];

export function DeliveryTrackingCard({
  mode = 'order',
  initialOrderNumber = '',
  initialTrackingNumber = '',
  autoLookup = false,
  title,
  subtitle,
  compact = false,
  hideSearchForm = false,
}: DeliveryTrackingCardProps) {
  const isAdminCourier = mode === 'admin_courier';
  const effectiveInitial = isAdminCourier
    ? initialTrackingNumber
    : initialOrderNumber || initialTrackingNumber;

  const resolvedTitle =
    title ??
    (isAdminCourier ? 'Live Courier Delivery Tracking' : 'Track Your Order');
  const resolvedSubtitle =
    subtitle ??
    (isAdminCourier
      ? 'Powered by Max Express Courier Services UAE — enter your Tracking / AWB / Booking Number.'
      : 'Enter your PetDrop Order ID (e.g. PD-123456) to check despatch and live delivery progress.');

  const [trackingInput, setTrackingInput] = useState(effectiveInitial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [orderResult, setOrderResult] = useState<OrderTrackingResult | null>(null);
  const [courierResult, setCourierResult] = useState<MaxExTrackingResult | null>(null);

  const runLookup = useCallback(
    async (rawNumber: string) => {
      const cleaned = rawNumber.trim();
      if (!cleaned) {
        setError(
          isAdminCourier
            ? 'Enter a Max Express tracking number to check delivery progress.'
            : 'Incorrect Order ID. Please enter a valid PetDrop Order ID (e.g. PD-123456).',
        );
        setOrderResult(null);
        setCourierResult(null);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        if (isAdminCourier) {
          const data = await trackMaxExDelivery(cleaned);
          setCourierResult(data);
          setOrderResult(null);
        } else {
          const data = await trackOrderByOrderId(cleaned);
          setOrderResult(data);
          setCourierResult(null);
        }
      } catch (err) {
        setOrderResult(null);
        setCourierResult(null);
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to fetch delivery tracking status right now.',
        );
      } finally {
        setLoading(false);
      }
    },
    [isAdminCourier],
  );

  useEffect(() => {
    const trimmed = effectiveInitial.trim();
    setTrackingInput(trimmed);
    if (autoLookup && trimmed) {
      void runLookup(trimmed);
    } else if (!trimmed) {
      setOrderResult(null);
      setCourierResult(null);
      setError(null);
    }
  }, [effectiveInitial, autoLookup, runLookup]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runLookup(trackingInput);
  };

  const renderProgressStepper = (rawSteps?: MaxExTrackingStep[]) => {
    const fallbackLabels = isAdminCourier ? DEFAULT_COURIER_STEP_LABELS : DEFAULT_STEP_LABELS;
    const stepsToRender =
      rawSteps && rawSteps.length > 0
        ? rawSteps
        : fallbackLabels.map((label) => ({ label, status: 'pending' as const }));

    const completedCount = stepsToRender.filter(
      (s) => s.status === 'complete' || s.status === 'active',
    ).length;
    const progressRatio =
      stepsToRender.length > 1
        ? Math.max(0, Math.min(1, (completedCount - 1) / (stepsToRender.length - 1)))
        : 0;

    return (
      <div className="px-2 py-2">
        <div className="relative">
          <div
            aria-hidden="true"
            className="hidden sm:block absolute left-[12.5%] right-[12.5%] top-4 h-1 bg-[#E5E9E3] rounded-full"
          />
          <div
            aria-hidden="true"
            style={{ width: `${progressRatio * 75}%` }}
            className="hidden sm:block absolute left-[12.5%] top-4 h-1 bg-[#285943] rounded-full transition-all duration-300"
          />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 relative z-10">
            {stepsToRender.map((step, index) => {
              const isDone = step.status === 'complete' || step.status === 'active';
              return (
                <div
                  key={`${step.label}-${index}`}
                  className="flex flex-col items-center text-center gap-1.5"
                >
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center border-2 transition-colors ${
                      isDone
                        ? 'bg-[#285943] border-[#285943] text-white'
                        : 'bg-white border-[#D6DDD4] text-[#8A928C]'
                    }`}
                  >
                    {step.status === 'complete' ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <span className="text-xs font-bold tabular-nums">{index + 1}</span>
                    )}
                  </div>
                  <span
                    className={`text-xs font-bold leading-tight ${
                      isDone ? 'text-[#1F4A38]' : 'text-[#8A928C]'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  const renderSummaryAndHistory = (
    summary?: OrderTrackingResult['summary'],
    history: OrderTrackingResult['history'] = [],
  ) => (
    <>
      {summary && (
        <div className="rounded-xl border border-[#E5E9E3] overflow-hidden">
          <div className="bg-[#EEF4ED] px-4 py-2 text-xs font-bold text-[#285943] uppercase tracking-wide">
            Shipment Summary
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E5E9E3] text-xs">
            <div className="p-3.5 space-y-0.5">
              <p className="text-[11px] font-semibold text-[#8A928C]">From</p>
              <p className="text-sm font-extrabold text-[#E87A24]">
                {summary.fromLocation || '—'}
              </p>
              <p className="text-[#303A34]/80">{summary.fromCountry}</p>
            </div>
            <div className="p-3.5 space-y-0.5">
              <p className="text-[11px] font-semibold text-[#8A928C]">To</p>
              <p className="text-sm font-extrabold text-[#285943]">
                {summary.toLocation || '—'}
              </p>
              <p className="text-[#303A34]/80">{summary.toCountry}</p>
            </div>
            <div className="p-3.5 space-y-0.5">
              <p className="text-[11px] font-semibold text-[#8A928C]">Current Status</p>
              <p className="text-sm font-extrabold text-[#303A34]">
                {summary.currentStatus || '—'}
              </p>
            </div>
            <div className="p-3.5 space-y-0.5">
              <p className="text-[11px] font-semibold text-[#8A928C]">Current Activity</p>
              <p className="font-semibold text-[#303A34] tabular-nums">
                {summary.currentActivity || '—'}
              </p>
            </div>
          </div>
        </div>
      )}

      {history.length > 0 && (
        <div className="rounded-xl border border-[#E5E9E3] overflow-hidden">
          <div className="bg-[#EEF4ED] px-4 py-2 flex items-center justify-between text-xs font-bold text-[#285943] uppercase tracking-wide">
            <span>Where Your Shipment Has Been</span>
            <span className="tabular-nums font-semibold">
              {history.length} {history.length === 1 ? 'update' : 'updates'}
            </span>
          </div>
          <div className="divide-y divide-[#E5E9E3]">
            {history.map((entry, idx) => (
              <div
                key={`${entry.date}-${entry.time}-${idx}`}
                className="px-4 py-3 grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-4 items-center text-xs"
              >
                <div className="sm:col-span-3 flex items-center gap-2 text-[#303A34] tabular-nums">
                  <Clock className="w-3.5 h-3.5 text-[#8A928C] shrink-0" />
                  <div>
                    <p className="font-bold">{entry.date}</p>
                    {entry.time && <p className="text-[11px] text-[#8A928C]">{entry.time}</p>}
                  </div>
                </div>
                <div className="sm:col-span-3 flex items-center gap-1.5 font-semibold text-[#285943]">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>{entry.location || '—'}</span>
                </div>
                <div className="sm:col-span-6 text-[#303A34] font-medium">{entry.activity}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );

  return (
    <div
      data-testid="delivery-tracking-card"
      className={`bg-white border border-[#E5E9E3] rounded-2xl ${
        compact ? 'p-4 space-y-4' : 'p-5 sm:p-6 space-y-5'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#EEF4ED] text-[#285943] flex items-center justify-center shrink-0">
            <Truck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-[#1F4A38]">
              {resolvedTitle}
            </h2>
            <p className="text-xs text-[#8A928C] mt-0.5">{resolvedSubtitle}</p>
          </div>
        </div>
        {isAdminCourier && (
          <a
            href="https://maxexuae.com/tracking/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#285943] hover:underline shrink-0"
          >
            MaxEx UAE Portal
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>

      {!hideSearchForm && (
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#8A928C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={trackingInput}
              onChange={(e) => setTrackingInput(e.target.value)}
              placeholder={
                isAdminCourier
                  ? 'Tracking / Reference / Booking Number (e.g. 5873378)'
                  : 'Order ID (e.g. PD-123456)'
              }
              aria-label={isAdminCourier ? 'Max Express Tracking Number' : 'PetDrop Order ID'}
              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#DCE3DA] text-sm text-[#303A34] placeholder:text-[#8A928C] focus:outline-none focus:border-[#285943]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#285943] hover:bg-[#1E4433] text-white text-sm font-bold transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Checking...
              </>
            ) : (
              <>
                <PackageCheck className="w-4 h-4" />
                Track Now
              </>
            )}
          </button>
        </form>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 flex items-start gap-2.5 text-xs text-red-800"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Customer Order-ID-Only Tracking Results */}
      {!isAdminCourier && orderResult && orderResult.status === 'invalid' && (
        <div
          role="alert"
          data-testid="invalid-order-id-alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 flex items-start gap-2.5 text-xs text-red-800"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
          <div>
            <p className="font-bold">Incorrect Order ID</p>
            <p className="text-red-800/90 mt-0.5">
              {orderResult.message ||
                'Please enter a valid PetDrop Order ID (e.g. PD-123456). Courier tracking numbers cannot be searched directly.'}
            </p>
          </div>
        </div>
      )}

      {!isAdminCourier && orderResult && orderResult.status === 'cancelled' && (
        <div
          role="status"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 flex items-start gap-2.5 text-xs text-red-800"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
          <div>
            <p className="font-bold">
              Order ID: {orderResult.orderNumber} · {orderResult.orderStatus || 'Cancelled'}
            </p>
            <p className="text-red-800/90 mt-0.5">
              {orderResult.message || 'This order has been cancelled.'}
            </p>
          </div>
        </div>
      )}

      {!isAdminCourier && orderResult && orderResult.status === 'waiting_for_dispatch' && (
        <div className="space-y-5 pt-1" data-testid="waiting-for-dispatch-result">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#FDF7EB] border border-amber-200 px-4 py-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">
                Waiting for Despatch
              </p>
              <p className="text-base font-extrabold text-[#1F4A38] tabular-nums">
                Order ID: {orderResult.orderNumber}
              </p>
              <p className="text-xs text-amber-900/90 mt-1">
                {orderResult.message ||
                  'Waiting for despatch — courier tracking will appear once our team registers your shipment manually.'}
              </p>
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={() => void runLookup(orderResult.orderNumber)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-xs font-semibold text-[#1F4A38] hover:bg-amber-50 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh Status
            </button>
          </div>

          {renderProgressStepper(orderResult.steps)}
        </div>
      )}

      {!isAdminCourier && orderResult && orderResult.status === 'dispatched' && (
        <div className="space-y-5 pt-1" data-testid="delivery-tracking-result">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F6F3E9] border border-[#E5E9E3] px-4 py-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8A928C]">
                {orderResult.courier || 'Max Express UAE'} · Dispatched
              </p>
              <p className="text-base font-extrabold text-[#1F4A38] tabular-nums">
                Order ID: {orderResult.orderNumber}
              </p>
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={() => void runLookup(orderResult.orderNumber)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#DCE3DA] text-xs font-semibold text-[#285943] hover:bg-[#EEF4ED] disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh Status
            </button>
          </div>

          {renderProgressStepper(orderResult.steps)}

          {orderResult.message && !orderResult.summary && orderResult.history.length === 0 && (
            <div className="rounded-xl border border-[#E5E9E3] bg-[#EEF4ED]/60 px-4 py-3 text-xs text-[#1F4A38]">
              {orderResult.message}
            </div>
          )}

          {renderSummaryAndHistory(orderResult.summary, orderResult.history)}
        </div>
      )}

      {/* Admin Direct MaxEx Courier Tracking Mode */}
      {isAdminCourier && courierResult && !courierResult.found && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <div>
              <p className="font-bold">
                Tracking #{courierResult.trackingNumber}: {courierResult.message || 'Not found'}
              </p>
              <p className="text-amber-800/90 mt-0.5">
                Double-check your Max Express airwaybill / booking ID or verify directly on maxexuae.com.
              </p>
            </div>
          </div>
          <a
            href={courierResult.courierUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-amber-300 font-semibold text-amber-900 hover:bg-amber-100"
          >
            Open MaxEx
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      )}

      {isAdminCourier && courierResult && courierResult.found && (
        <div className="space-y-5 pt-1" data-testid="delivery-tracking-result">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F6F3E9] border border-[#E5E9E3] px-4 py-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8A928C]">
                {courierResult.courier}
              </p>
              <p className="text-base font-extrabold text-[#1F4A38] tabular-nums">
                Tracking Number: {courierResult.trackingNumber}
              </p>
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={() => void runLookup(courierResult.trackingNumber)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#DCE3DA] text-xs font-semibold text-[#285943] hover:bg-[#EEF4ED] disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh Status
            </button>
          </div>

          {renderProgressStepper(courierResult.steps)}
          {renderSummaryAndHistory(courierResult.summary, courierResult.history)}
        </div>
      )}
    </div>
  );
}
