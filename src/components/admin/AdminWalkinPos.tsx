import { useMemo, useState } from 'react';
import { Loader2, Minus, Plus, Printer, Trash2 } from 'lucide-react';
import { formatRupiah } from '../../lib/format';
import { calculateOrderTotals, validateAndCalculateCoupon, validateCheckoutInput } from '../../lib/pricing';
import { supabase } from '../../lib/supabase';
import type {
  CartItem,
  Coupon,
  CreatedOrderResult,
  Order,
  Outlet,
  OutletSettings,
  PaymentMethod,
  Product,
  ServiceType,
} from '../../types/database';
import { ProductCustomizationModal } from '../storefront/ProductCustomizationModal';
import { ThermalReceiptModal } from './ThermalReceiptModal';

interface AdminWalkinPosProps {
  outlet: Outlet;
  settings: OutletSettings;
  products: Product[];
  actorEmail: string;
  onOrderCreated: () => void;
}

export function AdminWalkinPos({
  outlet,
  settings,
  products,
  actorEmail,
  onOrderCreated,
}: AdminWalkinPosProps) {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customizing, setCustomizing] = useState<Product | null>(null);
  const [customerName, setCustomerName] = useState('Walk-In');
  const [customerWhatsapp, setCustomerWhatsapp] = useState('');
  const [serviceType, setServiceType] = useState<ServiceType>('DINE_IN');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [cashTendered, setCashTendered] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [couponMsg, setCouponMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);

  const subtotal = useMemo(() => cart.reduce((s, i) => s + i.lineTotal, 0), [cart]);
  const discountAmount = useMemo(() => {
    if (!appliedCoupon) return 0;
    const res = validateAndCalculateCoupon(appliedCoupon, subtotal);
    return res.valid ? res.discountAmount : 0;
  }, [appliedCoupon, subtotal]);

  const totals = useMemo(
    () =>
      calculateOrderTotals({
        subtotal,
        discountAmount,
        serviceType,
        deliveryFeeFlat: settings.delivery_fee_flat,
      }),
    [subtotal, discountAmount, serviceType, settings.delivery_fee_flat]
  );

  const cashNum = parseInt(cashTendered.replace(/\D/g, ''), 10) || 0;
  const cashChange = paymentMethod === 'CASH' && cashTendered ? Math.max(0, cashNum - totals.grandTotal) : 0;

  const handleAddToCart = (newItem: CartItem) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.cartItemId === newItem.cartItemId);
      if (idx >= 0) {
        const next = [...prev];
        const qty = next[idx].quantity + newItem.quantity;
        next[idx] = { ...next[idx], quantity: qty, lineTotal: next[idx].unitPrice * qty };
        return next;
      }
      return [...prev, newItem];
    });
  };

  const handleApplyCoupon = async () => {
    if (!supabase || !couponCode.trim()) return;
    setCouponMsg(null);
    const { data } = await supabase
      .from('coupons')
      .select('*')
      .eq('outlet_id', outlet.id)
      .ilike('code', couponCode.trim())
      .maybeSingle();

    const coupon = (data as Coupon | null) || null;
    const res = validateAndCalculateCoupon(coupon, subtotal);
    if (!res.valid || !coupon) {
      setAppliedCoupon(null);
      setCouponMsg(res.reason || 'Kupon tidak valid');
      return;
    }
    setAppliedCoupon(coupon);
    setCouponMsg(`Diskon ${formatRupiah(res.discountAmount)} diterapkan`);
  };

  const handleCreateWalkinOrder = async () => {
    setError(null);
    const err = validateCheckoutInput({
      itemCount: cart.length,
      customerName,
      customerWhatsapp,
      serviceType,
      deliveryAddress,
      isWalkinPos: true,
    });
    if (err) {
      setError(err);
      return;
    }
    if (paymentMethod === 'CASH' && cashTendered && cashNum < totals.grandTotal) {
      setError('Uang tunai diterima kurang dari Grand Total.');
      return;
    }
    if (!supabase) return;

    setSubmitting(true);
    const { data, error: rpcErr } = await supabase.rpc('create_live_order', {
      p_outlet_id: outlet.id,
      p_customer_name: customerName.trim(),
      p_customer_whatsapp: customerWhatsapp.trim(),
      p_service_type: serviceType,
      p_delivery_address: deliveryAddress.trim(),
      p_delivery_landmark: '',
      p_notes: '',
      p_payment_method: paymentMethod,
      p_coupon_code: appliedCoupon?.code || '',
      p_cash_tendered: paymentMethod === 'CASH' && cashTendered ? cashNum : null,
      p_is_walkin_pos: true,
      p_items: cart.map((i) => ({
        product_id: i.product.id,
        quantity: i.quantity,
        selected_option_ids: i.selectedOptions.map((o) => o.id),
        special_notes: i.specialNotes,
      })),
    });
    setSubmitting(false);

    if (rpcErr) {
      setError(rpcErr.message);
      return;
    }

    const created = data as CreatedOrderResult;
    await supabase.from('activity_logs').insert({
      outlet_id: outlet.id,
      actor_email: actorEmail,
      action: 'CREATE_WALKIN_POS',
      entity_type: 'order',
      entity_id: created.id,
      details: { ticket_code: created.ticket_code, grand_total: created.grand_total },
    });

    // Fetch full order with items for instant thermal receipt
    const { data: fullOrder } = await supabase
      .from('orders')
      .select('*, order_items(*)')
      .eq('id', created.id)
      .single();

    if (fullOrder) {
      setReceiptOrder(fullOrder as Order);
    }

    setCart([]);
    setCashTendered('');
    setAppliedCoupon(null);
    setCouponCode('');
    setCouponMsg(null);
    onOrderCreated();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left: Menu Grid */}
      <div className="lg:col-span-7 space-y-3">
        <h2 className="text-base font-bold text-stone-900">Pilih Menu (Kasir Walk-In)</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {products.map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={!p.is_available}
              onClick={() => setCustomizing(p)}
              className={`min-h-[84px] p-3 rounded-2xl border text-left flex flex-col justify-between transition ${
                p.is_available
                  ? 'bg-white border-stone-200 hover:border-amber-500 cursor-pointer'
                  : 'bg-stone-100 border-stone-200 text-stone-400 cursor-not-allowed'
              }`}
            >
              <div className="text-sm font-bold line-clamp-2">{p.name}</div>
              <div className="flex items-center justify-between pt-2">
                <span className="text-xs font-extrabold text-amber-700">
                  {formatRupiah(p.base_price)}
                </span>
                {!p.is_available && (
                  <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-[10px] font-bold">
                    Habis
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Right: POS Cart & Payment */}
      <div className="lg:col-span-5 bg-white rounded-2xl border border-stone-200 p-4 space-y-4 h-fit">
        <h2 className="text-base font-bold text-stone-900">Ringkasan Kasir</h2>

        {cart.length === 0 ? (
          <p className="text-xs text-stone-500 py-6 text-center">
            Klik menu di sebelah kiri untuk menambahkan ke pesanan.
          </p>
        ) : (
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {cart.map((item) => (
              <div
                key={item.cartItemId}
                className="p-2.5 rounded-xl border border-stone-200 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-stone-900 truncate">
                    {item.product.name}
                  </div>
                  {item.selectedOptionSnapshots.length > 0 && (
                    <div className="text-[11px] text-stone-500 truncate">
                      {item.selectedOptionSnapshots.map((o) => o.name).join(', ')}
                    </div>
                  )}
                  <div className="text-xs font-semibold text-amber-700">
                    {formatRupiah(item.lineTotal)}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setCart((prev) =>
                        prev
                          .map((i) =>
                            i.cartItemId === item.cartItemId
                              ? i.quantity <= 1
                                ? null
                                : { ...i, quantity: i.quantity - 1, lineTotal: i.unitPrice * (i.quantity - 1) }
                              : i
                          )
                          .filter((x): x is CartItem => x !== null)
                      )
                    }
                    className="min-w-[36px] min-h-[36px] rounded-lg border border-stone-200 flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-6 text-center text-xs font-bold">{item.quantity}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setCart((prev) =>
                        prev.map((i) =>
                          i.cartItemId === item.cartItemId
                            ? { ...i, quantity: i.quantity + 1, lineTotal: i.unitPrice * (i.quantity + 1) }
                            : i
                        )
                      )
                    }
                    className="min-w-[36px] min-h-[36px] rounded-lg border border-stone-200 flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCart((prev) => prev.filter((i) => i.cartItemId !== item.cartItemId))}
                    className="min-w-[36px] min-h-[36px] rounded-lg text-red-500 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-bold text-stone-600 mb-1">Nama Pelanggan</label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-stone-600 mb-1">No. WA (Opsional)</label>
            <input
              type="tel"
              value={customerWhatsapp}
              onChange={(e) => setCustomerWhatsapp(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {(['DINE_IN', 'PICKUP', 'DELIVERY'] as const).map((svc) => (
            <button
              key={svc}
              type="button"
              onClick={() => setServiceType(svc)}
              className={`min-h-[44px] rounded-xl border text-xs font-bold cursor-pointer ${
                serviceType === svc
                  ? 'bg-amber-600 border-amber-600 text-white'
                  : 'bg-white border-stone-300 text-stone-700'
              }`}
            >
              {svc === 'DINE_IN' ? 'Dine-In' : svc === 'PICKUP' ? 'Pickup' : 'Delivery'}
            </button>
          ))}
        </div>

        {serviceType === 'DELIVERY' && (
          <input
            type="text"
            value={deliveryAddress}
            onChange={(e) => setDeliveryAddress(e.target.value)}
            placeholder="Alamat delivery..."
            className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-xs"
          />
        )}

        <div className="flex gap-2">
          <input
            type="text"
            value={couponCode}
            onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
            placeholder="Kode Kupon (Opsional)"
            className="flex-1 min-h-[44px] px-3 rounded-xl border border-stone-300 text-xs uppercase"
          />
          <button
            type="button"
            onClick={handleApplyCoupon}
            className="min-h-[44px] px-3 rounded-xl bg-stone-800 text-white text-xs font-bold cursor-pointer"
          >
            Terapkan
          </button>
        </div>
        {couponMsg ? <p className="text-[11px] text-amber-700">{couponMsg}</p> : null}

        <div className="grid grid-cols-3 gap-2">
          {(['CASH', 'QRIS', 'TRANSFER'] as const).map((pm) => (
            <button
              key={pm}
              type="button"
              onClick={() => setPaymentMethod(pm)}
              className={`min-h-[44px] rounded-xl border text-xs font-bold cursor-pointer ${
                paymentMethod === pm
                  ? 'bg-stone-900 border-stone-900 text-white'
                  : 'bg-white border-stone-300 text-stone-700'
              }`}
            >
              {pm}
            </button>
          ))}
        </div>

        {paymentMethod === 'CASH' && (
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-stone-600">Uang Diterima (Rp)</label>
            <input
              type="number"
              min={0}
              value={cashTendered}
              onChange={(e) => setCashTendered(e.target.value)}
              placeholder={String(totals.grandTotal)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm font-bold"
            />
            {cashTendered ? (
              <p className="text-xs font-bold text-emerald-700">
                Kembalian: {formatRupiah(cashChange)}
              </p>
            ) : null}
          </div>
        )}

        <div className="border-t border-stone-200 pt-3 flex justify-between items-center text-base font-extrabold">
          <span>Total</span>
          <span className="text-amber-700">{formatRupiah(totals.grandTotal)}</span>
        </div>

        {error ? <p className="text-xs text-red-600 font-medium">{error}</p> : null}

        <button
          type="button"
          disabled={submitting || cart.length === 0}
          onClick={handleCreateWalkinOrder}
          className="w-full min-h-[48px] rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
        >
          {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
          Simpan & Cetak Struk
        </button>
      </div>

      {customizing && (
        <ProductCustomizationModal
          product={customizing}
          onClose={() => setCustomizing(null)}
          onAddToCart={handleAddToCart}
        />
      )}

      {receiptOrder && (
        <ThermalReceiptModal
          order={receiptOrder}
          outlet={outlet}
          onClose={() => setReceiptOrder(null)}
        />
      )}
    </div>
  );
}
