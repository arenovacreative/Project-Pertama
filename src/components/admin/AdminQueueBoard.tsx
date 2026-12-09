import { useState } from 'react';
import {
  Check,
  ChefHat,
  Eye,
  Printer,
  X,
  XCircle,
} from 'lucide-react';
import {
  formatJakartaTime,
  formatRupiah,
  getPaymentMethodLabel,
  getPaymentStatusLabel,
  getServiceTypeLabel,
} from '../../lib/format';
import { supabase } from '../../lib/supabase';
import type { Order, OrderStatus, Outlet } from '../../types/database';
import { ThermalReceiptModal } from './ThermalReceiptModal';

interface AdminQueueBoardProps {
  outlet: Outlet;
  orders: Order[];
  actorEmail: string;
  onRefresh: () => void;
}

type QueueTabKey =
  | 'VERIFY'
  | 'NEW'
  | 'COOKING'
  | 'READY'
  | 'COMPLETED'
  | 'CANCELLED';

const TABS: Array<{ key: QueueTabKey; label: string }> = [
  { key: 'VERIFY', label: 'Menunggu Verifikasi' },
  { key: 'NEW', label: 'Pesanan Baru' },
  { key: 'COOKING', label: 'Dimasak / Diproses' },
  { key: 'READY', label: 'Siap Diambil / Diantar' },
  { key: 'COMPLETED', label: 'Selesai' },
  { key: 'CANCELLED', label: 'Dibatalkan' },
];

export function AdminQueueBoard({
  outlet,
  orders,
  actorEmail,
  onRefresh,
}: AdminQueueBoardProps) {
  const [activeTab, setActiveTab] = useState<QueueTabKey>('NEW');
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [proofOrder, setProofOrder] = useState<Order | null>(null);
  const [cancellingOrder, setCancellingOrder] = useState<Order | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const filterOrders = (tab: QueueTabKey) => {
    switch (tab) {
      case 'VERIFY':
        return orders.filter(
          (o) =>
            o.order_status !== 'CANCELLED' &&
            (o.payment_status === 'PENDING_VERIFICATION' ||
              o.order_status === 'AWAITING_PAYMENT')
        );
      case 'NEW':
        return orders.filter((o) => o.order_status === 'NEW');
      case 'COOKING':
        return orders.filter((o) => o.order_status === 'COOKING');
      case 'READY':
        return orders.filter((o) => o.order_status === 'READY');
      case 'COMPLETED':
        return orders.filter((o) => o.order_status === 'COMPLETED');
      case 'CANCELLED':
        return orders.filter((o) => o.order_status === 'CANCELLED');
    }
  };

  const logActivity = async (action: string, entityId: string, details: Record<string, unknown>) => {
    if (!supabase) return;
    await supabase.from('activity_logs').insert({
      outlet_id: outlet.id,
      actor_email: actorEmail,
      action,
      entity_type: 'order',
      entity_id: entityId,
      details,
    });
  };

  const handleProgressStatus = async (order: Order, nextStatus: OrderStatus) => {
    if (!supabase) return;
    setBusyId(order.id);
    const updates: Partial<Order> = { order_status: nextStatus };
    if (nextStatus === 'COMPLETED' && order.payment_method === 'CASH') {
      updates.payment_status = 'PAID';
    }
    await supabase.from('orders').update(updates).eq('id', order.id);
    await logActivity('UPDATE_ORDER_STATUS', order.id, {
      ticket_code: order.ticket_code,
      from: order.order_status,
      to: nextStatus,
    });
    setBusyId(null);
    onRefresh();
  };

  const handleInspectProof = async (order: Order) => {
    if (!supabase || !order.payment_proof_url) return;
    const { data } = await supabase.storage
      .from('payment-proofs')
      .createSignedUrl(order.payment_proof_url, 300);
    setProofOrder(order);
    setProofPreviewUrl(data?.signedUrl || null);
  };

  const handleVerifyPayment = async (order: Order, approve: boolean) => {
    if (!supabase) return;
    setBusyId(order.id);
    if (approve) {
      await supabase
        .from('orders')
        .update({
          payment_status: 'PAID',
          order_status: order.order_status === 'AWAITING_PAYMENT' ? 'NEW' : order.order_status,
        })
        .eq('id', order.id);
      await logActivity('APPROVE_PAYMENT', order.id, { ticket_code: order.ticket_code });
    } else {
      await supabase
        .from('orders')
        .update({
          payment_status: 'REJECTED',
          order_status: 'CANCELLED',
          cancel_reason: 'Bukti pembayaran ditolak / tidak sesuai.',
        })
        .eq('id', order.id);
      await logActivity('REJECT_PAYMENT', order.id, { ticket_code: order.ticket_code });
    }
    setBusyId(null);
    setProofOrder(null);
    setProofPreviewUrl(null);
    onRefresh();
  };

  const handleConfirmCancel = async () => {
    if (!supabase || !cancellingOrder) return;
    setBusyId(cancellingOrder.id);
    await supabase
      .from('orders')
      .update({
        order_status: 'CANCELLED',
        cancel_reason: cancelReason.trim() || 'Dibatalkan oleh kasir.',
      })
      .eq('id', cancellingOrder.id);
    await logActivity('CANCEL_ORDER', cancellingOrder.id, {
      ticket_code: cancellingOrder.ticket_code,
      reason: cancelReason.trim(),
    });
    setBusyId(null);
    setCancellingOrder(null);
    setCancelReason('');
    onRefresh();
  };

  const displayedOrders = filterOrders(activeTab);

  return (
    <div className="space-y-4">
      {/* 6 Status Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {TABS.map((tab) => {
          const count = filterOrders(tab.key).length;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap inline-flex items-center gap-2 transition cursor-pointer ${
                activeTab === tab.key
                  ? 'bg-stone-900 text-white shadow-xs'
                  : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-50'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] ${
                  activeTab === tab.key
                    ? 'bg-amber-500 text-stone-950'
                    : 'bg-stone-100 text-stone-700'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Order Cards */}
      {displayedOrders.length === 0 ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center text-sm text-stone-500">
          Tidak ada pesanan pada tab ini.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {displayedOrders.map((order) => (
            <div
              key={order.id}
              className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-col justify-between gap-3 shadow-xs"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-lg font-extrabold text-stone-900">
                        #{order.ticket_code}
                      </span>
                      {order.is_walkin_pos && (
                        <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-bold">
                          Walk-In POS
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-semibold text-stone-700">
                      {order.customer_name}{' '}
                      {order.customer_whatsapp ? `• ${order.customer_whatsapp}` : ''}
                    </div>
                    <div className="text-[11px] text-stone-400">
                      {formatJakartaTime(order.created_at)} WIB •{' '}
                      {getServiceTypeLabel(order.service_type)}
                    </div>
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                      order.payment_status === 'PAID'
                        ? 'bg-emerald-100 text-emerald-800'
                        : order.payment_status === 'PENDING_VERIFICATION'
                        ? 'bg-amber-100 text-amber-800'
                        : order.payment_status === 'REJECTED'
                        ? 'bg-red-100 text-red-700'
                        : 'bg-stone-100 text-stone-700'
                    }`}
                  >
                    {getPaymentMethodLabel(order.payment_method)} •{' '}
                    {getPaymentStatusLabel(order.payment_status)}
                  </span>
                </div>

                {order.service_type === 'DELIVERY' && order.delivery_address ? (
                  <div className="text-xs bg-sky-50 border border-sky-200 rounded-xl p-2.5 text-sky-900">
                    <strong>Alamat:</strong> {order.delivery_address}
                    {order.delivery_landmark ? ` (${order.delivery_landmark})` : ''}
                  </div>
                ) : null}

                {/* Items */}
                <div className="border-t border-b border-stone-100 py-2 space-y-1.5">
                  {(order.order_items || []).map((item) => (
                    <div key={item.id} className="text-xs">
                      <div className="flex justify-between font-semibold text-stone-800">
                        <span>
                          {item.quantity}x {item.product_name}
                        </span>
                        <span>{formatRupiah(item.line_total)}</span>
                      </div>
                      {item.selected_options?.length > 0 && (
                        <div className="text-[11px] text-stone-500 pl-3">
                          {item.selected_options.map((o) => o.name).join(', ')}
                        </div>
                      )}
                      {item.special_notes && (
                        <div className="text-[11px] text-amber-700 italic pl-3">
                          Note: {item.special_notes}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex justify-between items-center text-sm font-extrabold text-stone-900">
                  <span>Total</span>
                  <span className="text-amber-700">{formatRupiah(order.grand_total)}</span>
                </div>

                {order.cancel_reason ? (
                  <div className="text-xs bg-red-50 text-red-700 p-2 rounded-lg">
                    Alasan batal: {order.cancel_reason}
                  </div>
                ) : null}
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-2 pt-2 border-t border-stone-100">
                {order.payment_proof_url && order.payment_status === 'PENDING_VERIFICATION' && (
                  <button
                    type="button"
                    onClick={() => handleInspectProof(order)}
                    className="flex-1 min-h-[44px] px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-4 h-4" />
                    Periksa Bukti
                  </button>
                )}

                {order.order_status === 'AWAITING_PAYMENT' && !order.payment_proof_url && (
                  <button
                    type="button"
                    disabled={busyId === order.id}
                    onClick={() => handleVerifyPayment(order, true)}
                    className="flex-1 min-h-[44px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    Tandai Lunas
                  </button>
                )}

                {order.order_status === 'NEW' && (
                  <button
                    type="button"
                    disabled={busyId === order.id}
                    onClick={() => handleProgressStatus(order, 'COOKING')}
                    className="flex-1 min-h-[44px] px-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ChefHat className="w-4 h-4" />
                    Proses / Masak
                  </button>
                )}

                {order.order_status === 'COOKING' && (
                  <button
                    type="button"
                    disabled={busyId === order.id}
                    onClick={() => handleProgressStatus(order, 'READY')}
                    className="flex-1 min-h-[44px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    Siap Diambil
                  </button>
                )}

                {order.order_status === 'READY' && (
                  <button
                    type="button"
                    disabled={busyId === order.id}
                    onClick={() => handleProgressStatus(order, 'COMPLETED')}
                    className="flex-1 min-h-[44px] px-3 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    Selesaikan
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setReceiptOrder(order)}
                  aria-label="Cetak Struk"
                  className="min-w-[44px] min-h-[44px] px-3 rounded-xl border border-stone-300 text-stone-700 hover:bg-stone-50 inline-flex items-center justify-center cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                </button>

                {order.order_status !== 'COMPLETED' && order.order_status !== 'CANCELLED' && (
                  <button
                    type="button"
                    onClick={() => setCancellingOrder(order)}
                    aria-label="Batalkan Pesanan"
                    className="min-w-[44px] min-h-[44px] px-3 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 inline-flex items-center justify-center cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Proof Inspection Modal */}
      {proofOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-stone-900">
                Verifikasi Pembayaran #{proofOrder.ticket_code}
              </h3>
              <button
                type="button"
                onClick={() => setProofOrder(null)}
                className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-stone-500 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-sm font-bold text-amber-700">
              Nominal Tagihan: {formatRupiah(proofOrder.grand_total)}
            </div>

            {proofPreviewUrl ? (
              <img
                src={proofPreviewUrl}
                alt="Bukti Bayar"
                className="w-full max-h-80 object-contain rounded-xl border border-stone-200 bg-stone-50"
              />
            ) : (
              <p className="text-xs text-stone-500">Memuat gambar bukti bayar...</p>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                disabled={busyId === proofOrder.id}
                onClick={() => handleVerifyPayment(proofOrder, false)}
                className="flex-1 min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs cursor-pointer"
              >
                Tolak
              </button>
              <button
                type="button"
                disabled={busyId === proofOrder.id}
                onClick={() => handleVerifyPayment(proofOrder, true)}
                className="flex-1 min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer"
              >
                Setujui (Lunas)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Reason Modal */}
      {cancellingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-stone-900">
              Batalkan Pesanan #{cancellingOrder.ticket_code}?
            </h3>
            <textarea
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Alasan pembatalan (misal: stok habis, dibatalkan pelanggan)..."
              className="w-full p-3 rounded-xl border border-stone-300 text-sm"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCancellingOrder(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-stone-300 text-stone-700 font-bold text-xs cursor-pointer"
              >
                Kembali
              </button>
              <button
                type="button"
                disabled={busyId === cancellingOrder.id}
                onClick={handleConfirmCancel}
                className="flex-1 min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs cursor-pointer"
              >
                Konfirmasi Batal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Thermal Receipt Modal */}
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
