import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Minus,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { formatRupiah } from '../../lib/format';
import {
  calculateOrderTotals,
  validateAndCalculateCoupon,
  validateCheckoutInput,
} from '../../lib/pricing';
import { supabase } from '../../lib/supabase';
import {
  buildOrderConfirmationWhatsappMessage,
  buildPreOrderWhatsappMessage,
  buildWhatsappUrl,
} from '../../lib/whatsapp';
import type {
  CartItem,
  Coupon,
  CreatedOrderResult,
  Outlet,
  OutletSettings,
  PaymentMethod,
  ServiceType,
} from '../../types/database';

interface CartCheckoutDrawerProps {
  open: boolean;
  onClose: () => void;
  outlet: Outlet;
  settings: OutletSettings;
  cart: CartItem[];
  onUpdateQty: (cartItemId: string, delta: number) => void;
  onRemoveItem: (cartItemId: string) => void;
  onClearCart: () => void;
  onTrackTicket: (ticketCode: string) => void;
}

export function CartCheckoutDrawer({
  open,
  onClose,
  outlet,
  settings,
  cart,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onTrackTicket,
}: CartCheckoutDrawerProps) {
  const [serviceType, setServiceType] = useState<ServiceType>('PICKUP');
  const [customerName, setCustomerName] = useState('');
  const [customerWhatsapp, setCustomerWhatsapp] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryLandmark, setDeliveryLandmark] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('QRIS');
  const [cashTendered, setCashTendered] = useState('');

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [couponMessage, setCouponMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [createdOrder, setCreatedOrder] = useState<CreatedOrderResult | null>(null);
  const [createdCustomerName, setCreatedCustomerName] = useState('');
  const [createdServiceType, setCreatedServiceType] = useState<ServiceType>('PICKUP');
  const [uploadingProof, setUploadingProof] = useState(false);
  const [proofUploaded, setProofUploaded] = useState(false);
  const [copiedBank, setCopiedBank] = useState(false);
  const [countdownText, setCountdownText] = useState('');

  const subtotal = useMemo(() => cart.reduce((sum, i) => sum + i.lineTotal, 0), [cart]);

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

  // 15-minute payment countdown timer
  useEffect(() => {
    if (!createdOrder?.payment_expires_at) {
      setCountdownText('');
      return;
    }
    const tick = () => {
      const diff = new Date(createdOrder.payment_expires_at!).getTime() - Date.now();
      if (diff <= 0) {
        setCountdownText('Waktu konfirmasi habis');
        return;
      }
      const mins = Math.floor(diff / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      setCountdownText(`${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [createdOrder?.payment_expires_at]);

  if (!open) return null;

  const handleApplyCoupon = async () => {
    if (!supabase || !couponInput.trim()) return;
    setCheckingCoupon(true);
    setCouponMessage(null);

    const { data, error: qErr } = await supabase
      .from('coupons')
      .select('*')
      .eq('outlet_id', outlet.id)
      .ilike('code', couponInput.trim())
      .maybeSingle();

    setCheckingCoupon(false);
    if (qErr) {
      setCouponMessage({ ok: false, text: 'Gagal memeriksa kupon.' });
      return;
    }

    const coupon = (data as Coupon | null) || null;
    const result = validateAndCalculateCoupon(coupon, subtotal);
    if (!result.valid || !coupon) {
      setAppliedCoupon(null);
      setCouponMessage({ ok: false, text: result.reason || 'Kupon tidak valid.' });
      return;
    }

    setAppliedCoupon(coupon);
    setCouponMessage({
      ok: true,
      text: `Kupon ${coupon.code} aktif! Hemat ${formatRupiah(result.discountAmount)}`,
    });
  };

  const handleCheckout = async () => {
    setError(null);
    const validationErr = validateCheckoutInput({
      itemCount: cart.length,
      customerName,
      customerWhatsapp,
      serviceType,
      deliveryAddress,
    });
    if (validationErr) {
      setError(validationErr);
      return;
    }

    // PRE_ORDER mode redirects to WhatsApp Admin
    if (settings.status === 'PRE_ORDER') {
      const msg = buildPreOrderWhatsappMessage({
        outletName: `${outlet.name} — ${outlet.area}`,
        customerName: customerName.trim(),
        customerWhatsapp: customerWhatsapp.trim(),
        serviceType,
        deliveryAddress: deliveryAddress.trim(),
        deliveryLandmark: deliveryLandmark.trim(),
        notes: notes.trim(),
        items: cart,
        subtotal: totals.subtotal,
        discountAmount: totals.discountAmount,
        deliveryFee: totals.deliveryFee,
        grandTotal: totals.grandTotal,
        couponCode: appliedCoupon?.code,
      });
      window.open(buildWhatsappUrl(settings.whatsapp_number, msg), '_blank', 'noopener,noreferrer');
      return;
    }

    if (settings.status === 'CLOSED') {
      setError(settings.closed_notice);
      return;
    }

    if (!supabase) return;

    setSubmitting(true);
    const parsedCash =
      paymentMethod === 'CASH' && cashTendered.trim()
        ? Math.max(0, parseInt(cashTendered.replace(/\D/g, ''), 10) || 0)
        : null;

    const payloadItems = cart.map((item) => ({
      product_id: item.product.id,
      quantity: item.quantity,
      selected_option_ids: item.selectedOptions.map((o) => o.id),
      special_notes: item.specialNotes,
    }));

    const { data, error: rpcErr } = await supabase.rpc('create_live_order', {
      p_outlet_id: outlet.id,
      p_customer_name: customerName.trim(),
      p_customer_whatsapp: customerWhatsapp.trim(),
      p_service_type: serviceType,
      p_delivery_address: deliveryAddress.trim(),
      p_delivery_landmark: deliveryLandmark.trim(),
      p_notes: notes.trim(),
      p_payment_method: paymentMethod,
      p_coupon_code: appliedCoupon?.code || '',
      p_cash_tendered: parsedCash,
      p_is_walkin_pos: false,
      p_items: payloadItems,
    });

    setSubmitting(false);
    if (rpcErr) {
      setError(rpcErr.message);
      return;
    }

    setCreatedOrder(data as CreatedOrderResult);
    setCreatedCustomerName(customerName.trim());
    setCreatedServiceType(serviceType);
    setProofUploaded(false);
    onClearCart();
  };

  const handleUploadProof = async (file: File) => {
    if (!supabase || !createdOrder) return;
    setUploadingProof(true);
    setError(null);

    const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
    const filePath = `${outlet.id}/${createdOrder.order_date}/${createdOrder.ticket_code}-${Date.now()}.${ext}`;

    const { error: uploadErr } = await supabase.storage
      .from('payment-proofs')
      .upload(filePath, file, { upsert: true });

    if (uploadErr) {
      setUploadingProof(false);
      setError(`Gagal mengunggah bukti bayar: ${uploadErr.message}`);
      return;
    }

    const { error: rpcErr } = await supabase.rpc('attach_payment_proof', {
      p_order_id: createdOrder.id,
      p_proof_path: filePath,
    });

    setUploadingProof(false);
    if (rpcErr) {
      setError(rpcErr.message);
      return;
    }

    setProofUploaded(true);
    setCreatedOrder((prev) =>
      prev ? { ...prev, payment_status: 'PENDING_VERIFICATION' } : prev
    );
  };

  const resetAndClose = () => {
    setCreatedOrder(null);
    setError(null);
    onClose();
  };

  const cashEstimateChange =
    paymentMethod === 'CASH' && cashTendered.trim()
      ? Math.max(0, (parseInt(cashTendered.replace(/\D/g, ''), 10) || 0) - totals.grandTotal)
      : null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
      <div className="bg-white w-full max-w-lg h-full flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-stone-200">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-amber-600" />
            <h2 className="text-lg font-bold text-stone-900">
              {createdOrder ? `Tiket #${createdOrder.ticket_code}` : 'Keranjang & Checkout'}
            </h2>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Tutup"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-stone-500 hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        {createdOrder ? (
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
            <div className="rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-200 p-5 text-center space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-700">
                Nomor Antrian Anda
              </p>
              <div className="text-4xl font-extrabold text-stone-900 tracking-tight">
                #{createdOrder.ticket_code}
              </div>
              <p className="text-sm font-semibold text-stone-700">
                Total Tagihan: <span className="text-amber-700">{formatRupiah(createdOrder.grand_total)}</span>
              </p>
              {countdownText ? (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                  <Clock className="w-3.5 h-3.5" />
                  Batas konfirmasi: {countdownText}
                </div>
              ) : null}
            </div>

            {createdOrder.payment_method === 'QRIS' && (
              <div className="rounded-2xl border border-stone-200 p-4 space-y-4">
                <h3 className="text-sm font-bold text-stone-900">Pembayaran QRIS</h3>
                {settings.qris_image_url ? (
                  <div className="flex flex-col items-center gap-3">
                    <img
                      src={settings.qris_image_url}
                      alt="QRIS Takoyaki Sultan"
                      className="w-60 h-60 object-contain rounded-xl border border-stone-200 bg-white p-2"
                    />
                    <a
                      href={settings.qris_image_url}
                      download={`QRIS-${createdOrder.ticket_code}.png`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] px-4 py-2 rounded-xl border border-stone-300 text-sm font-semibold text-stone-700 hover:bg-stone-50 inline-flex items-center gap-2"
                    >
                      <Download className="w-4 h-4" />
                      Unduh QRIS
                    </a>
                  </div>
                ) : (
                  <p className="text-xs text-amber-700 bg-amber-50 p-3 rounded-xl">
                    Gambar QRIS belum diunggah oleh admin. Silakan konfirmasi via WhatsApp.
                  </p>
                )}
              </div>
            )}

            {createdOrder.payment_method === 'TRANSFER' && (
              <div className="rounded-2xl border border-stone-200 p-4 space-y-3">
                <h3 className="text-sm font-bold text-stone-900">Transfer Bank</h3>
                <div className="bg-stone-50 rounded-xl p-3.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-stone-500">
                      {settings.bank_info.bank_name}
                    </div>
                    <div className="text-base font-extrabold text-stone-900">
                      {settings.bank_info.account_number || '-'}
                    </div>
                    <div className="text-xs text-stone-600">
                      a.n. {settings.bank_info.account_holder}
                    </div>
                  </div>
                  {settings.bank_info.account_number ? (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(settings.bank_info.account_number);
                        setCopiedBank(true);
                        setTimeout(() => setCopiedBank(false), 2000);
                      }}
                      className="min-h-[44px] px-3 rounded-xl border border-stone-300 bg-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {copiedBank ? 'Tersalin!' : 'Salin'}
                    </button>
                  ) : null}
                </div>
              </div>
            )}

            {createdOrder.payment_method === 'CASH' && (
              <div className="rounded-2xl border border-stone-200 p-4 space-y-2 text-sm text-stone-700">
                <h3 className="font-bold text-stone-900">Pembayaran Tunai di Kasir</h3>
                <p className="text-xs text-stone-600">
                  Tunjukkan nomor tiket <strong>#{createdOrder.ticket_code}</strong> kepada kasir
                  booth Takoyaki Sultan Jagakarsa saat membayar.
                </p>
                {createdOrder.cash_change !== null ? (
                  <p className="text-xs font-semibold text-emerald-700">
                    Estimasi kembalian: {formatRupiah(createdOrder.cash_change)}
                  </p>
                ) : null}
              </div>
            )}

            {(createdOrder.payment_method === 'QRIS' ||
              createdOrder.payment_method === 'TRANSFER') && (
              <div className="rounded-2xl border border-stone-200 p-4 space-y-3">
                <h3 className="text-sm font-bold text-stone-900">Unggah Bukti Pembayaran</h3>
                {proofUploaded ? (
                  <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    Bukti pembayaran terunggah! Status: Menunggu Verifikasi Kasir.
                  </div>
                ) : (
                  <label className="min-h-[44px] w-full px-4 py-3 rounded-xl border-2 border-dashed border-amber-300 bg-amber-50/50 hover:bg-amber-50 flex items-center justify-center gap-2 text-sm font-semibold text-amber-800 cursor-pointer">
                    {uploadingProof ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Upload className="w-4 h-4" />
                    )}
                    {uploadingProof ? 'Mengunggah...' : 'Pilih Foto Bukti Bayar'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={uploadingProof}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleUploadProof(file);
                      }}
                    />
                  </label>
                )}
              </div>
            )}

            {error ? (
              <div className="p-3 rounded-xl bg-red-50 text-red-700 text-xs">{error}</div>
            ) : null}

            <div className="space-y-2.5 pt-2">
              <a
                href={buildWhatsappUrl(
                  settings.whatsapp_number,
                  buildOrderConfirmationWhatsappMessage({
                    outletName: `${outlet.name} — ${outlet.area}`,
                    order: createdOrder,
                    customerName: createdCustomerName,
                    serviceType: createdServiceType,
                  })
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] w-full px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-2"
              >
                <ExternalLink className="w-4 h-4" />
                {createdOrder.payment_method === 'CASH'
                  ? 'Salin Tiket ke WhatsApp'
                  : 'Konfirmasi Pembayaran via WhatsApp'}
              </a>

              <button
                type="button"
                onClick={() => {
                  const ticket = createdOrder.ticket_code;
                  resetAndClose();
                  onTrackTicket(ticket);
                }}
                className="min-h-[44px] w-full px-4 py-2.5 rounded-xl border border-stone-300 text-stone-800 font-bold text-sm hover:bg-stone-50 cursor-pointer"
              >
                Lacak Status Antrian (#{createdOrder.ticket_code})
              </button>
            </div>
          </div>
        ) : cart.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-stone-500 space-y-2">
            <ShoppingBag className="w-12 h-12 text-stone-300" />
            <p className="font-semibold text-stone-700">Keranjang Anda masih kosong</p>
            <p className="text-xs">Pilih menu takoyaki favorit Anda terlebih dahulu.</p>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              {/* Cart Items */}
              <div className="space-y-2.5">
                {cart.map((item) => (
                  <div
                    key={item.cartItemId}
                    className="rounded-xl border border-stone-200 p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-stone-900">{item.product.name}</h3>
                        {item.selectedOptionSnapshots.length > 0 ? (
                          <p className="text-xs text-stone-500">
                            {item.selectedOptionSnapshots.map((o) => o.name).join(', ')}
                          </p>
                        ) : null}
                        {item.specialNotes ? (
                          <p className="text-xs italic text-amber-700">
                            Catatan: {item.specialNotes}
                          </p>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.cartItemId)}
                        aria-label="Hapus item"
                        className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 rounded-xl flex items-center justify-center text-stone-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.cartItemId, -1)}
                          aria-label="Kurangi"
                          className="min-w-[44px] min-h-[44px] rounded-xl border border-stone-200 flex items-center justify-center hover:bg-stone-50 cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-7 text-center text-sm font-bold">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.cartItemId, 1)}
                          aria-label="Tambah"
                          className="min-w-[44px] min-h-[44px] rounded-xl border border-stone-200 flex items-center justify-center hover:bg-stone-50 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <span className="text-sm font-bold text-stone-900">
                        {formatRupiah(item.lineTotal)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Service Type */}
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-stone-500">
                  Pilihan Layanan
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'PICKUP', label: 'Pickup' },
                      { id: 'DINE_IN', label: 'Dine-In' },
                      { id: 'DELIVERY', label: 'Delivery' },
                    ] as const
                  ).map((svc) => (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => setServiceType(svc.id)}
                      className={`min-h-[44px] rounded-xl border text-xs font-bold transition cursor-pointer ${
                        serviceType === svc.id
                          ? 'bg-amber-600 border-amber-600 text-white'
                          : 'bg-white border-stone-300 text-stone-700 hover:border-amber-400'
                      }`}
                    >
                      {svc.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Customer Info */}
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    Nama Pemesan *
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Contoh: Budi Santoso"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    Nomor WhatsApp *
                  </label>
                  <input
                    type="tel"
                    value={customerWhatsapp}
                    onChange={(e) => setCustomerWhatsapp(e.target.value)}
                    placeholder="Contoh: 081234567890"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-300 text-sm"
                  />
                </div>

                {serviceType === 'DELIVERY' && (
                  <>
                    <div>
                      <label className="block text-xs font-bold text-stone-700 mb-1">
                        Alamat Pengiriman (Area Jagakarsa) *
                      </label>
                      <textarea
                        rows={2}
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        placeholder="Jalan, nomor rumah, RT/RW..."
                        className="w-full p-3 rounded-xl border border-stone-300 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-stone-700 mb-1">
                        Patokan Lokasi
                      </label>
                      <input
                        type="text"
                        value={deliveryLandmark}
                        onChange={(e) => setDeliveryLandmark(e.target.value)}
                        placeholder="Contoh: Dekat Indomaret Kahfi II, pagar hitam"
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-300 text-sm"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    Catatan Pesanan (Opsional)
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Catatan tambahan untuk kasir..."
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-300 text-sm"
                  />
                </div>
              </div>

              {/* Coupon */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-stone-700">Kode Kupon Promo</label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="Masukkan kode kupon"
                      className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-stone-300 text-sm uppercase"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={checkingCoupon || !couponInput.trim()}
                    onClick={handleApplyCoupon}
                    className="min-h-[44px] px-4 rounded-xl bg-stone-900 hover:bg-stone-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                  >
                    {checkingCoupon ? 'Cek...' : 'Pakai'}
                  </button>
                </div>
                {couponMessage ? (
                  <p
                    className={`text-xs font-medium ${
                      couponMessage.ok ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {couponMessage.text}
                  </p>
                ) : null}
              </div>

              {/* Payment Method (only shown for OPEN mode; PRE_ORDER goes to WA) */}
              {settings.status !== 'PRE_ORDER' && (
                <div className="space-y-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-stone-500">
                    Metode Pembayaran
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'QRIS', label: 'QRIS' },
                        { id: 'CASH', label: 'Tunai / Cash' },
                        { id: 'TRANSFER', label: 'Transfer Bank' },
                      ] as const
                    ).map((pm) => (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => setPaymentMethod(pm.id)}
                        className={`min-h-[44px] rounded-xl border text-xs font-bold transition cursor-pointer ${
                          paymentMethod === pm.id
                            ? 'bg-amber-600 border-amber-600 text-white'
                            : 'bg-white border-stone-300 text-stone-700 hover:border-amber-400'
                        }`}
                      >
                        {pm.label}
                      </button>
                    ))}
                  </div>

                  {paymentMethod === 'CASH' && (
                    <div className="pt-1">
                      <label className="block text-xs font-medium text-stone-600 mb-1">
                        Uang Tunai Disiapkan (Opsional, untuk estimasi kembalian)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={cashTendered}
                        onChange={(e) => setCashTendered(e.target.value)}
                        placeholder={`Contoh: ${Math.ceil(totals.grandTotal / 10000) * 10000}`}
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-300 text-sm"
                      />
                      {cashEstimateChange !== null && (
                        <p className="text-xs text-emerald-700 mt-1 font-medium">
                          Estimasi Kembalian: {formatRupiah(cashEstimateChange)}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Totals Summary */}
              <div className="rounded-xl bg-stone-50 border border-stone-200 p-3.5 space-y-1.5 text-sm">
                <div className="flex justify-between text-stone-600">
                  <span>Subtotal</span>
                  <span>{formatRupiah(totals.subtotal)}</span>
                </div>
                {totals.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-medium">
                    <span>Diskon ({appliedCoupon?.code})</span>
                    <span>-{formatRupiah(totals.discountAmount)}</span>
                  </div>
                )}
                {totals.deliveryFee > 0 && (
                  <div className="flex justify-between text-stone-600">
                    <span>Ongkir Delivery</span>
                    <span>{formatRupiah(totals.deliveryFee)}</span>
                  </div>
                )}
                <div className="flex justify-between font-extrabold text-stone-900 text-base pt-1.5 border-t border-stone-200">
                  <span>Grand Total</span>
                  <span className="text-amber-700">{formatRupiah(totals.grandTotal)}</span>
                </div>
              </div>

              {error ? (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                  {error}
                </div>
              ) : null}
            </div>

            <div className="p-4 border-t border-stone-200 bg-white">
              <button
                type="button"
                disabled={submitting || settings.status === 'CLOSED'}
                onClick={handleCheckout}
                className="min-h-[48px] w-full px-4 py-3 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                {settings.status === 'PRE_ORDER'
                  ? `Kirim Pre-Order ke WhatsApp (${formatRupiah(totals.grandTotal)})`
                  : settings.status === 'CLOSED'
                  ? 'Booth Sedang Tutup'
                  : `Buat Pesanan • ${formatRupiah(totals.grandTotal)}`}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
