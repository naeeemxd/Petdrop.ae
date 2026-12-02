import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Minus, Plus, ShoppingBag, Tag, Trash2 } from 'lucide-react';
import { SafeImage } from '../components/common/SafeImage';
import { useStore } from '../context/StoreContext';
import { SEED_COUPONS } from '../data/seedCatalog';

export function CartPage() {
  const navigate = useNavigate();
  const {
    cart,
    cartSubtotal,
    settings,
    updateCartQty,
    removeFromCart,
    formatPrice,
    pushToast,
  } = useStore();

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);

  const activeCoupon = appliedCoupon
    ? SEED_COUPONS.find((c) => c.code === appliedCoupon && c.active)
    : undefined;

  const discount =
    activeCoupon && cartSubtotal >= activeCoupon.min_order_amount
      ? activeCoupon.type === 'percentage'
        ? (cartSubtotal * activeCoupon.value) / 100
        : Math.min(cartSubtotal, activeCoupon.value)
      : 0;

  const discountedSubtotal = Math.max(0, cartSubtotal - discount);
  const shippingEstimate =
    discountedSubtotal === 0
      ? 0
      : discountedSubtotal >= settings.free_shipping_threshold
        ? 0
        : settings.standard_shipping_fee;
  const estimatedVat = ((discountedSubtotal + shippingEstimate) * settings.vat_rate_percent) / 100;
  const estimatedTotal = discountedSubtotal + shippingEstimate + estimatedVat;

  const handleApplyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    const found = SEED_COUPONS.find((c) => c.code === code && c.active);
    if (!found) {
      pushToast('Invalid coupon code. Try PETDROP10 or WELLNESS25.', 'error');
      return;
    }
    if (cartSubtotal < found.min_order_amount) {
      pushToast(`Minimum spend of ${formatPrice(found.min_order_amount)} required for ${code}.`, 'error');
      return;
    }
    setAppliedCoupon(code);
    pushToast(`Coupon ${code} applied.`);
  };

  if (cart.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <ShoppingBag className="w-12 h-12 text-[#8A928C] mx-auto" />
        <h1 className="text-2xl font-bold text-[#303A34]">Your shopping cart is empty</h1>
        <p className="text-sm text-[#8A928C]">
          Add dog or cat nutrition, supplements, or everyday gear to continue.
        </p>
        <Link
          to="/shop"
          className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#285943] text-white text-sm font-semibold hover:bg-[#1E4433]"
        >
          Explore Catalog
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-[#303A34]">Shopping Cart</h1>
        <p className="text-sm text-[#8A928C] mt-1">
          Final totals, stock availability, and UAE VAT are re-verified on the server at checkout.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 bg-white border border-[#E5E9E3] rounded-2xl divide-y divide-[#E5E9E3]">
          {cart.map((item) => (
            <div
              key={`${item.product_id}:${item.variant_id || ''}`}
              className="p-5 flex flex-col sm:flex-row sm:items-center gap-4"
            >
              <div className="w-24 h-20 rounded-xl overflow-hidden bg-[#EEF4ED] shrink-0">
                <SafeImage src={item.image} alt={item.name} />
              </div>
              <div className="flex-1 min-w-0 space-y-1">
                <p className="text-base font-bold text-[#303A34] truncate">{item.name}</p>
                <p className="text-xs text-[#8A928C]">
                  SKU: {item.sku} {item.variant_label ? `· ${item.variant_label}` : ''}
                  {item.prescription_required ? ' · Prescription Required' : ''}
                </p>
                <p className="text-sm font-semibold text-[#285943] tabular-nums">
                  {formatPrice(item.unit_price)} each
                </p>
              </div>
              <div className="flex items-center justify-between sm:justify-end gap-4">
                <div className="inline-flex items-center border border-[#E5E9E3] rounded-lg">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() => updateCartQty(item.product_id, item.variant_id, item.quantity - 1)}
                    className="p-2 hover:bg-[#EEF4ED]"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-3 text-sm font-semibold tabular-nums">{item.quantity}</span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() => updateCartQty(item.product_id, item.variant_id, item.quantity + 1)}
                    className="p-2 hover:bg-[#EEF4ED]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                <span className="text-base font-bold tabular-nums w-24 text-right">
                  {formatPrice(item.unit_price * item.quantity)}
                </span>
                <button
                  type="button"
                  aria-label="Remove item"
                  onClick={() => removeFromCart(item.product_id, item.variant_id)}
                  className="p-2 text-[#8A928C] hover:text-red-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <aside className="lg:col-span-4 bg-white border border-[#E5E9E3] rounded-2xl p-6 space-y-5">
          <h2 className="text-lg font-bold text-[#303A34]">Order Summary</h2>

          <div className="flex gap-2">
            <div className="relative flex-1">
              <Tag className="w-4 h-4 text-[#8A928C] absolute left-3 top-2.5" />
              <input
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                placeholder="Coupon (e.g. PETDROP10)"
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#E5E9E3] text-sm"
              />
            </div>
            <button
              type="button"
              onClick={handleApplyCoupon}
              className="px-4 py-2 rounded-lg bg-[#EEF4ED] text-[#285943] text-sm font-semibold hover:bg-[#A8C99A]/40"
            >
              Apply
            </button>
          </div>

          <dl className="space-y-2.5 text-sm border-t border-[#E5E9E3] pt-4 tabular-nums">
            <div className="flex justify-between">
              <dt className="text-[#8A928C]">Subtotal</dt>
              <dd className="font-semibold">{formatPrice(cartSubtotal)}</dd>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-[#285943]">
                <dt>Discount ({appliedCoupon})</dt>
                <dd className="font-semibold">-{formatPrice(discount)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-[#8A928C]">Estimated Standard Delivery</dt>
              <dd className="font-semibold">
                {shippingEstimate === 0 ? 'Complimentary' : formatPrice(shippingEstimate)}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#8A928C]">UAE VAT ({settings.vat_rate_percent}%)</dt>
              <dd className="font-semibold">{formatPrice(estimatedVat)}</dd>
            </div>
            <div className="flex justify-between text-base font-extrabold text-[#303A34] pt-3 border-t border-[#E5E9E3]">
              <dt>Estimated Total</dt>
              <dd className="text-[#285943]">{formatPrice(estimatedTotal)}</dd>
            </div>
          </dl>

          <button
            type="button"
            onClick={() =>
              navigate(`/checkout${appliedCoupon ? `?coupon=${encodeURIComponent(appliedCoupon)}` : ''}`)
            }
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-lg bg-[#285943] text-white text-sm font-semibold hover:bg-[#1E4433]"
          >
            Proceed to Checkout
            <ArrowRight className="w-4 h-4" />
          </button>
        </aside>
      </div>
    </div>
  );
}
