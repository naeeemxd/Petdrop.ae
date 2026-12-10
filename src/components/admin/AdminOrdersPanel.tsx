import { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  CreditCard,
  Eye,
  FileCheck2,
  MapPin,
  Package,
  Phone,
  RefreshCw,
  Search,
  Truck,
  User,
  X,
} from 'lucide-react';
import {
  adminUpdateOrderStatus,
  adminUpdateOrderTracking,
} from '../../services/firestoreService';
import type { Order, OrderStatus, PaymentStatus } from '../../types/petdrop';
import { SafeImage } from '../common/SafeImage';
import { DeliveryTrackingCard } from '../orders/DeliveryTrackingCard';

interface AdminOrdersPanelProps {
  orders: Order[];
  adminEmail: string;
  onRefreshOrders: () => Promise<void> | void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  onUpdateStatus?: (
    order: Order,
    newStatus: OrderStatus,
    paymentStatus: PaymentStatus,
    actorEmail: string,
  ) => Promise<void>;
  onUpdateTracking?: (
    order: Order,
    trackingNumber: string,
    courierName: string,
    actorEmail: string,
  ) => Promise<void>;
}

const ORDER_STATUS_OPTIONS: OrderStatus[] = [
  'Pending',
  'Awaiting Payment',
  'Confirmed',
  'Processing',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
  'Refunded',
];

const PAYMENT_STATUS_OPTIONS: PaymentStatus[] = [
  'Pending',
  'Awaiting Payment',
  'Paid',
  'Failed',
  'Refunded',
];

function formatOrderTimestamp(raw: unknown): string {
  if (!raw) return 'Just placed';
  try {
    if (typeof raw === 'string' || typeof raw === 'number') {
      const d = new Date(raw);
      return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('en-AE', { dateStyle: 'medium', timeStyle: 'short' });
    }
    if (typeof raw === 'object') {
      const maybeTs = raw as { toDate?: () => Date; seconds?: number };
      if (typeof maybeTs.toDate === 'function') {
        return maybeTs.toDate().toLocaleString('en-AE', { dateStyle: 'medium', timeStyle: 'short' });
      }
      if (typeof maybeTs.seconds === 'number' && Number.isFinite(maybeTs.seconds)) {
        return new Date(maybeTs.seconds * 1000).toLocaleString('en-AE', {
          dateStyle: 'medium',
          timeStyle: 'short',
        });
      }
    }
  } catch {
    return '—';
  }
  return '—';
}

function getOrderStatusBadgeClass(status: OrderStatus): string {
  if (status === 'Delivered') return 'bg-emerald-50 text-emerald-800 border-emerald-200';
  if (status === 'Cancelled' || status === 'Refunded') return 'bg-red-50 text-red-700 border-red-200';
  if (status === 'Shipped' || status === 'Out for Delivery') return 'bg-sky-50 text-sky-800 border-sky-200';
  if (status === 'Confirmed' || status === 'Processing' || status === 'Packed') {
    return 'bg-[#EEF4ED] text-[#285943] border-[#C6DBC3]';
  }
  return 'bg-amber-50 text-amber-800 border-amber-200';
}

function formatDeliveryMethodLabel(method: Order['delivery_method']): string {
  if (method === 'same_day') return 'Same-Day Dispatch';
  if (method === 'express') return 'Express UAE Courier';
  return 'Standard UAE Delivery';
}

function formatPaymentMethodLabel(method: Order['payment_method']): string {
  return method === 'cod' ? 'Cash on Delivery (COD)' : 'Online Card Gateway';
}

export function AdminOrdersPanel({
  orders,
  adminEmail,
  onRefreshOrders,
  onNotify,
  onUpdateStatus = adminUpdateOrderStatus,
  onUpdateTracking = adminUpdateOrderTracking,
}: AdminOrdersPanelProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStatus>('ALL');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [trackingDraft, setTrackingDraft] = useState('');
  const [savingTracking, setSavingTracking] = useState(false);
  const [previewLiveTracking, setPreviewLiveTracking] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) || null,
    [orders, selectedOrderId],
  );

  useEffect(() => {
    setTrackingDraft(selectedOrder?.tracking_number || '');
    setPreviewLiveTracking(false);
  }, [selectedOrder?.id, selectedOrder?.tracking_number]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== 'ALL' && order.order_status !== statusFilter) return false;
      if (!q) return true;
      const addr = order.shipping_address_snapshot;
      const itemNames = (order.items || []).map((i) => i.name.toLowerCase()).join(' ');
      return (
        order.order_number.toLowerCase().includes(q) ||
        (order.tracking_number || '').toLowerCase().includes(q) ||
        (order.customer_snapshot?.name || '').toLowerCase().includes(q) ||
        (order.customer_snapshot?.email || '').toLowerCase().includes(q) ||
        (order.customer_snapshot?.phone || '').toLowerCase().includes(q) ||
        (addr?.emirate || '').toLowerCase().includes(q) ||
        (addr?.city || '').toLowerCase().includes(q) ||
        itemNames.includes(q)
      );
    });
  }, [orders, searchQuery, statusFilter]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshOrders();
      onNotify('Orders refreshed.', 'info');
    } catch {
      onNotify('Could not refresh orders right now.', 'error');
    } finally {
      setRefreshing(false);
    }
  };

  const handleChangeStatus = async (
    order: Order,
    nextStatus: OrderStatus,
    nextPaymentStatus: PaymentStatus,
  ) => {
    setUpdatingOrderId(order.id);
    try {
      await onUpdateStatus(order, nextStatus, nextPaymentStatus, adminEmail);
      onNotify(`Updated ${order.order_number} (${nextStatus} · Payment: ${nextPaymentStatus}).`);
      await onRefreshOrders();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update order.', 'error');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleSaveTracking = async (order: Order) => {
    setSavingTracking(true);
    try {
      await onUpdateTracking(order, trackingDraft.trim(), 'Max Express UAE', adminEmail);
      onNotify(
        trackingDraft.trim()
          ? `Assigned Max Express tracking #${trackingDraft.trim()} to ${order.order_number}.`
          : `Cleared courier tracking ID on ${order.order_number}.`,
      );
      await onRefreshOrders();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save tracking ID.', 'error');
    } finally {
      setSavingTracking(false);
    }
  };

  const renderMapLink = (order: Order) => {
    const lat = Number(order.shipping_address_snapshot?.lat);
    const lng = Number(order.shipping_address_snapshot?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
      return null;
    }
    const href = `https://www.google.com/maps?q=${encodeURIComponent(`${lat},${lng}`)}`;
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#285943] hover:underline mt-1"
      >
        <MapPin className="w-3.5 h-3.5" />
        Open Pinned Map Coordinates ({lat.toFixed(4)}, {lng.toFixed(4)})
      </a>
    );
  };

  return (
    <div className="space-y-4">
      {/* Search, Filter & Refresh Toolbar */}
      <div className="bg-white border border-[#E5E9E3] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-[#8A928C] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search order #, customer name, phone, emirate, item..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#E5E9E3] text-xs"
            />
          </div>
          <select
            aria-label="Filter orders by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | OrderStatus)}
            className="px-3 py-2 rounded-lg border border-[#E5E9E3] bg-white text-xs font-semibold"
          >
            <option value="ALL">All Statuses ({orders.length})</option>
            {ORDER_STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          disabled={refreshing}
          onClick={() => void handleRefresh()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E5E9E3] bg-white text-xs font-semibold text-[#303A34] hover:bg-[#EEF4ED] disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          {refreshing ? 'Refreshing...' : 'Refresh Orders'}
        </button>
      </div>

      {/* Rich Orders Table */}
      <div className="bg-white border border-[#E5E9E3] rounded-xl overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-[#EEF4ED] text-xs text-[#285943]">
            <tr>
              <th className="px-4 py-3">Order &amp; Date</th>
              <th className="px-4 py-3">Customer &amp; Contact</th>
              <th className="px-4 py-3">Items Ordered</th>
              <th className="px-4 py-3">Delivery Location</th>
              <th className="px-4 py-3 text-right">Total &amp; Payment</th>
              <th className="px-4 py-3">Order Status</th>
              <th className="px-4 py-3 text-right">Full Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E9E3] tabular-nums">
            {filteredOrders.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-xs text-[#8A928C]">
                  {orders.length === 0
                    ? 'No orders recorded in Firestore yet.'
                    : 'No orders match your current search or filter.'}
                </td>
              </tr>
            ) : (
              filteredOrders.map((order) => {
                const addr = order.shipping_address_snapshot;
                const items = order.items || [];
                const totalQty = items.reduce((s, i) => s + Number(i.quantity || 0), 0);
                const firstItemsLabel = items
                  .slice(0, 2)
                  .map((i) => `${i.quantity}× ${i.name}`)
                  .join(', ');
                const remainingCount = Math.max(0, items.length - 2);

                return (
                  <tr key={order.id} className="hover:bg-[#F6F3E9]/45 align-top">
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => setSelectedOrderId(order.id)}
                        className="font-mono text-xs font-bold text-[#285943] hover:underline text-left"
                      >
                        {order.order_number}
                      </button>
                      <p className="text-[11px] text-[#8A928C] mt-0.5">
                        {formatOrderTimestamp(order.created_at)}
                      </p>
                      {order.prescription_status !== 'Not Required' && (
                        <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-[10px] font-semibold text-amber-800">
                          <FileCheck2 className="w-3 h-3" />
                          Rx: {order.prescription_status}
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-xs space-y-0.5">
                      <p className="font-bold text-[#303A34]">
                        {order.customer_snapshot?.name || addr?.full_name || 'Customer'}
                      </p>
                      {order.customer_snapshot?.phone && (
                        <p className="text-[#303A34] font-medium flex items-center gap-1">
                          <Phone className="w-3 h-3 text-[#285943]" />
                          {order.customer_snapshot.phone}
                        </p>
                      )}
                      <p className="text-[#8A928C] truncate max-w-[190px]">
                        {order.customer_snapshot?.email || '—'}
                      </p>
                    </td>

                    <td className="px-4 py-3.5 text-xs max-w-[230px]">
                      <p className="font-semibold text-[#303A34]">
                        {totalQty} {totalQty === 1 ? 'unit' : 'units'} ({items.length}{' '}
                        {items.length === 1 ? 'item' : 'items'})
                      </p>
                      <p className="text-[11px] text-[#8A928C] line-clamp-2 mt-0.5">
                        {firstItemsLabel || '—'}
                        {remainingCount > 0 ? ` +${remainingCount} more` : ''}
                      </p>
                    </td>

                    <td className="px-4 py-3.5 text-xs max-w-[220px]">
                      <p className="font-semibold text-[#303A34]">
                        {[addr?.emirate, addr?.city].filter(Boolean).join(' · ') || 'UAE'}
                      </p>
                      <p className="text-[11px] text-[#8A928C] line-clamp-2 mt-0.5">
                        {[addr?.area, addr?.street, addr?.building].filter(Boolean).join(', ') || '—'}
                      </p>
                      <p className="text-[10px] font-semibold text-[#285943] mt-0.5">
                        {formatDeliveryMethodLabel(order.delivery_method)}
                      </p>
                      {order.tracking_number ? (
                        <p className="text-[10px] font-mono font-bold text-[#1F4A38] mt-0.5">
                          MaxEx #{order.tracking_number}
                        </p>
                      ) : (
                        order.order_status !== 'Cancelled' &&
                        order.order_status !== 'Refunded' && (
                          <p className="text-[10px] font-semibold text-amber-700 mt-0.5">
                            Waiting for despatch
                          </p>
                        )
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-right text-xs">
                      <p className="font-extrabold text-[#303A34]">
                        {order.currency} {Number(order.total || 0).toFixed(2)}
                      </p>
                      <p className="text-[11px] text-[#8A928C] mt-0.5">
                        {order.payment_method === 'cod' ? 'COD' : 'Card'} · {order.payment_status}
                      </p>
                    </td>

                    <td className="px-4 py-3.5">
                      <select
                        aria-label={`Update order status for ${order.order_number}`}
                        disabled={updatingOrderId === order.id}
                        value={order.order_status}
                        onChange={(e) => {
                          const nextStatus = e.target.value as OrderStatus;
                          const nextPayment =
                            nextStatus === 'Delivered' ? 'Paid' : order.payment_status;
                          void handleChangeStatus(order, nextStatus, nextPayment);
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-[#E5E9E3] bg-white text-xs font-semibold disabled:opacity-50"
                      >
                        {ORDER_STATUS_OPTIONS.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedOrderId(order.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#285943] text-[#285943] text-xs font-semibold hover:bg-[#EEF4ED] whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View Details
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Full Order Details Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-detail-heading"
            className="bg-white border border-[#E5E9E3] rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl"
          >
            {/* Modal Header */}
            <div className="sticky top-0 z-10 bg-white border-b border-[#E5E9E3] px-6 py-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <Package className="w-5 h-5 text-[#285943]" />
                  <h2 id="order-detail-heading" className="text-lg font-extrabold text-[#303A34] font-mono">
                    {selectedOrder.order_number}
                  </h2>
                  <span
                    className={`px-2.5 py-0.5 rounded-md border text-xs font-bold ${getOrderStatusBadgeClass(
                      selectedOrder.order_status,
                    )}`}
                  >
                    {selectedOrder.order_status}
                  </span>
                </div>
                <p className="text-xs text-[#8A928C] mt-1">
                  Placed {formatOrderTimestamp(selectedOrder.created_at)} · Ref ID:{' '}
                  <span className="font-mono">{selectedOrder.id}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrderId(null)}
                aria-label="Close order details"
                className="p-2 rounded-lg border border-[#E5E9E3] text-[#8A928C] hover:text-[#303A34] hover:bg-[#F6F3E9]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Quick Status & Payment Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-[#E5E9E3] bg-[#F6F3E9]/65 p-4">
                <div>
                  <label
                    htmlFor="modal-order-status"
                    className="text-xs font-bold text-[#303A34] block mb-1.5"
                  >
                    Order Fulfillment Status
                  </label>
                  <select
                    id="modal-order-status"
                    disabled={updatingOrderId === selectedOrder.id}
                    value={selectedOrder.order_status}
                    onChange={(e) => {
                      const nextStatus = e.target.value as OrderStatus;
                      const nextPayment =
                        nextStatus === 'Delivered' ? 'Paid' : selectedOrder.payment_status;
                      void handleChangeStatus(selectedOrder, nextStatus, nextPayment);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] bg-white text-xs font-semibold"
                  >
                    {ORDER_STATUS_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="modal-payment-status"
                    className="text-xs font-bold text-[#303A34] block mb-1.5"
                  >
                    Payment Status ({formatPaymentMethodLabel(selectedOrder.payment_method)})
                  </label>
                  <select
                    id="modal-payment-status"
                    disabled={updatingOrderId === selectedOrder.id}
                    value={selectedOrder.payment_status}
                    onChange={(e) => {
                      const nextPay = e.target.value as PaymentStatus;
                      void handleChangeStatus(selectedOrder, selectedOrder.order_status, nextPay);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E9E3] bg-white text-xs font-semibold"
                  >
                    {PAYMENT_STATUS_OPTIONS.map((ps) => (
                      <option key={ps} value={ps}>
                        {ps}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Max Express Courier Tracking Assignment & Live Preview */}
              <div className="rounded-xl border border-[#E5E9E3] bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#285943] uppercase tracking-wide">
                    <Truck className="w-4 h-4" />
                    Max Express UAE Courier Tracking
                  </div>
                  {trackingDraft.trim() && (
                    <button
                      type="button"
                      onClick={() => setPreviewLiveTracking((prev) => !prev)}
                      className="text-xs font-semibold text-[#285943] hover:underline"
                    >
                      {previewLiveTracking ? 'Hide Live Courier Status' : 'Preview Live Courier Status'}
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    type="text"
                    value={trackingDraft}
                    onChange={(e) => setTrackingDraft(e.target.value)}
                    placeholder="Enter Max Express AWB / Tracking ID (e.g. 5873378)"
                    aria-label="Max Express Tracking ID"
                    className="flex-1 min-w-[210px] px-3 py-2 rounded-lg border border-[#DCE3DA] text-xs font-mono text-[#303A34]"
                  />
                  <button
                    type="button"
                    disabled={savingTracking}
                    onClick={() => void handleSaveTracking(selectedOrder)}
                    className="px-4 py-2 rounded-lg bg-[#285943] hover:bg-[#1E4433] text-white text-xs font-bold disabled:opacity-50"
                  >
                    {savingTracking ? 'Saving...' : 'Save Tracking ID'}
                  </button>
                </div>

                <p className="text-[11px] text-[#8A928C]">
                  Linking a courier Track ID here connects it to this Order ID so customers can track
                  delivery using their Order ID without seeing the courier number.
                </p>

                {previewLiveTracking && trackingDraft.trim() && (
                  <DeliveryTrackingCard
                    mode="admin_courier"
                    initialTrackingNumber={trackingDraft.trim()}
                    autoLookup
                    compact
                    hideSearchForm
                    title="Max Express Live Status"
                    subtitle="Live courier milestone status fetched via maxexuae.com."
                  />
                )}
              </div>

              {/* Customer & UAE Shipping Address Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-[#E5E9E3] p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#285943] uppercase tracking-wide">
                    <User className="w-4 h-4" />
                    Customer Details
                  </div>
                  <div className="text-xs space-y-1 text-[#303A34]">
                    <p className="text-sm font-bold">
                      {selectedOrder.customer_snapshot?.name ||
                        selectedOrder.shipping_address_snapshot?.full_name ||
                        'Customer'}
                    </p>
                    <p>
                      <span className="text-[#8A928C]">Email:</span>{' '}
                      {selectedOrder.customer_snapshot?.email || '—'}
                    </p>
                    <p>
                      <span className="text-[#8A928C]">Phone:</span>{' '}
                      <span className="font-semibold">
                        {selectedOrder.customer_snapshot?.phone ||
                          selectedOrder.shipping_address_snapshot?.phone ||
                          '—'}
                      </span>
                    </p>
                    <p>
                      <span className="text-[#8A928C]">User UID:</span>{' '}
                      <span className="font-mono text-[11px]">{selectedOrder.user_id}</span>
                    </p>
                    {selectedOrder.prescription_status !== 'Not Required' && (
                      <p className="pt-1 text-amber-800 font-semibold">
                        Veterinary Rx: {selectedOrder.prescription_status}
                        {selectedOrder.prescription_id ? ` (ID: ${selectedOrder.prescription_id})` : ''}
                      </p>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-[#E5E9E3] p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#285943] uppercase tracking-wide">
                    <Truck className="w-4 h-4" />
                    Delivery Address &amp; Method
                  </div>
                  <div className="text-xs space-y-1 text-[#303A34]">
                    <p className="font-bold">
                      {selectedOrder.shipping_address_snapshot?.full_name ||
                        selectedOrder.customer_snapshot?.name}
                      {selectedOrder.shipping_address_snapshot?.label
                        ? ` (${selectedOrder.shipping_address_snapshot.label})`
                        : ''}
                    </p>
                    <p>
                      {[
                        selectedOrder.shipping_address_snapshot?.apartment &&
                          `Apt/Villa ${selectedOrder.shipping_address_snapshot.apartment}`,
                        selectedOrder.shipping_address_snapshot?.building,
                        selectedOrder.shipping_address_snapshot?.street,
                        selectedOrder.shipping_address_snapshot?.area,
                      ]
                        .filter(Boolean)
                        .join(', ') || '—'}
                    </p>
                    <p className="font-semibold">
                      {[
                        selectedOrder.shipping_address_snapshot?.city,
                        selectedOrder.shipping_address_snapshot?.emirate,
                        selectedOrder.shipping_address_snapshot?.country,
                        selectedOrder.shipping_address_snapshot?.postal_code,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                    <p>
                      <span className="text-[#8A928C]">Delivery Phone:</span>{' '}
                      {selectedOrder.shipping_address_snapshot?.phone || '—'}
                    </p>
                    <p>
                      <span className="text-[#8A928C]">Shipping Option:</span>{' '}
                      <span className="font-semibold text-[#285943]">
                        {formatDeliveryMethodLabel(selectedOrder.delivery_method)}
                      </span>
                    </p>
                    {selectedOrder.shipping_address_snapshot?.delivery_instructions && (
                      <p className="rounded-lg bg-[#F6F3E9] px-2.5 py-1.5 mt-1 text-[11px]">
                        <span className="font-semibold">Notes:</span>{' '}
                        {selectedOrder.shipping_address_snapshot.delivery_instructions}
                      </p>
                    )}
                    {renderMapLink(selectedOrder)}
                  </div>
                </div>
              </div>

              {/* Ordered Items Table */}
              <div className="rounded-xl border border-[#E5E9E3] overflow-hidden">
                <div className="bg-[#EEF4ED] px-4 py-2.5 flex items-center justify-between">
                  <span className="text-xs font-bold text-[#285943] uppercase tracking-wide">
                    Ordered Items ({(selectedOrder.items || []).length})
                  </span>
                  <span className="text-xs font-semibold text-[#285943]">
                    {selectedOrder.currency}
                  </span>
                </div>
                <div className="divide-y divide-[#E5E9E3]">
                  {(selectedOrder.items || []).map((item, idx) => (
                    <div
                      key={`${item.product_id}-${item.variant_id || idx}`}
                      className="p-3.5 flex items-center justify-between gap-4 text-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-12 h-12 rounded-lg overflow-hidden border border-[#E5E9E3] bg-[#F6F3E9] shrink-0">
                          <SafeImage src={item.image} alt={item.name} className="w-full h-full object-cover" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-[#303A34] truncate">{item.name}</p>
                          <p className="text-[11px] text-[#8A928C]">
                            SKU: <span className="font-mono">{item.sku}</span>
                            {item.variant_label ? ` · ${item.variant_label}` : ''}
                          </p>
                          {item.prescription_required && (
                            <span className="inline-block mt-0.5 text-[10px] font-bold text-amber-800">
                              Prescription Item
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-right tabular-nums shrink-0">
                        <p className="font-bold text-[#303A34]">
                          {selectedOrder.currency}{' '}
                          {(Number(item.unit_price || 0) * Number(item.quantity || 0)).toFixed(2)}
                        </p>
                        <p className="text-[11px] text-[#8A928C]">
                          {item.quantity} × {selectedOrder.currency}{' '}
                          {Number(item.unit_price || 0).toFixed(2)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Pricing Breakdown & Order Timeline */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-[#E5E9E3] p-4 space-y-2 text-xs tabular-nums">
                  <div className="flex items-center gap-2 font-bold text-[#285943] uppercase tracking-wide mb-2">
                    <CreditCard className="w-4 h-4" />
                    Payment Breakdown
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8A928C]">Subtotal</span>
                    <span className="font-semibold">
                      {selectedOrder.currency} {Number(selectedOrder.subtotal || 0).toFixed(2)}
                    </span>
                  </div>
                  {Number(selectedOrder.discount || 0) > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>
                        Discount {selectedOrder.coupon_code ? `(${selectedOrder.coupon_code})` : ''}
                      </span>
                      <span className="font-semibold">
                        -{selectedOrder.currency} {Number(selectedOrder.discount).toFixed(2)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-[#8A928C]">Shipping Fee</span>
                    <span className="font-semibold">
                      {selectedOrder.currency} {Number(selectedOrder.shipping_fee || 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8A928C]">UAE VAT (5%)</span>
                    <span className="font-semibold">
                      {selectedOrder.currency} {Number(selectedOrder.tax || 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-[#E5E9E3] text-sm font-extrabold text-[#303A34]">
                    <span>Order Total</span>
                    <span>
                      {selectedOrder.currency} {Number(selectedOrder.total || 0).toFixed(2)}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-[#E5E9E3] p-4 space-y-2.5 text-xs">
                  <div className="flex items-center gap-2 font-bold text-[#285943] uppercase tracking-wide">
                    <Clock className="w-4 h-4" />
                    Status Timeline
                  </div>
                  {(selectedOrder.timeline || []).length === 0 ? (
                    <p className="text-[#8A928C]">No timeline events recorded.</p>
                  ) : (
                    <ol className="space-y-2 max-h-44 overflow-y-auto pr-1">
                      {(selectedOrder.timeline || []).map((entry, idx) => (
                        <li
                          key={`${entry.status}-${idx}`}
                          className="rounded-lg bg-[#F6F3E9]/70 px-3 py-2 space-y-0.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[#303A34]">{entry.status}</span>
                            <span className="text-[10px] text-[#8A928C]">
                              {formatOrderTimestamp(entry.timestamp)}
                            </span>
                          </div>
                          {entry.note && <p className="text-[11px] text-[#303A34]">{entry.note}</p>}
                          {entry.actor && (
                            <p className="text-[10px] text-[#8A928C]">By: {entry.actor}</p>
                          )}
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
