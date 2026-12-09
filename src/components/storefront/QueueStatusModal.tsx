import { useCallback, useEffect, useState } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import {
  formatJakartaDateTime,
  formatRupiah,
  getOrderStatusLabel,
  getPaymentStatusLabel,
  getServiceTypeLabel,
} from '../../lib/format';
import { supabase } from '../../lib/supabase';
import type { OrderStatus, PaymentMethod, PaymentStatus, SelectedOptionSnapshot, ServiceType } from '../../types/database';

interface LookupOrder {
  id: string;
  ticket_code: string;
  order_date: string;
  queue_number: number;
  customer_name: string;
  service_type: ServiceType;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  order_status: OrderStatus;
  cancel_reason: string;
  grand_total: number;
  created_at: string;
  updated_at: string;
  items: Array<{
    product_name: string;
    quantity: number;
    line_total: number;
    selected_options: SelectedOptionSnapshot[];
    special_notes: string;
  }>;
}

interface QueueStatusModalProps {
  outletId: string;
  initialQuery?: string;
  onClose: () => void;
}

export function QueueStatusModal({ outletId, initialQuery = '', onClose }: QueueStatusModalProps) {
  const [query, setQuery] = useState(initialQuery);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<LookupOrder[]>([]);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const performLookup = useCallback(
    async (searchText: string) => {
      if (!supabase || !searchText.trim()) return;
      setLoading(true);
      setError(null);
      const { data, error: rpcErr } = await supabase.rpc('lookup_customer_order', {
        p_outlet_id: outletId,
        p_query: searchText.trim(),
      });
      setLoading(false);
      setSearched(true);
      if (rpcErr) {
        setError(rpcErr.message);
        return;
      }
      setResults(Array.isArray(data) ? (data as LookupOrder[]) : []);
    },
    [outletId]
  );

  useEffect(() => {
    if (initialQuery.trim()) {
      performLookup(initialQuery);
    }
  }, [initialQuery, performLookup]);

  // Realtime auto-refresh when any order in this outlet changes
  useEffect(() => {
    if (!supabase || !query.trim() || !searched) return;
    const channel = supabase
      .channel(`queue-lookup-${outletId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'orders', filter: `outlet_id=eq.${outletId}` },
        () => {
          performLookup(query);
        }
      )
      .subscribe();

    return () => {
      supabase?.removeChannel(channel);
    };
  }, [outletId, query, searched, performLookup]);

  const statusBadgeClass = (status: OrderStatus) => {
    switch (status) {
      case 'AWAITING_PAYMENT':
        return 'bg-amber-100 text-amber-800';
      case 'NEW':
        return 'bg-sky-100 text-sky-800';
      case 'COOKING':
        return 'bg-orange-100 text-orange-800';
      case 'READY':
        return 'bg-emerald-100 text-emerald-800';
      case 'COMPLETED':
        return 'bg-stone-200 text-stone-700';
      case 'CANCELLED':
        return 'bg-red-100 text-red-700';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="bg-white w-full max-w-lg rounded-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between p-4 border-b border-stone-200">
          <div>
            <h2 className="text-lg font-bold text-stone-900">Cek Status Antrian Saya</h2>
            <p className="text-xs text-stone-500">
              Update otomatis secara real-time tanpa perlu refresh.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-stone-500 hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            performLookup(query);
          }}
          className="p-4 border-b border-stone-100 flex gap-2"
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nomor tiket (TS-001) atau No. WhatsApp..."
            className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="min-h-[44px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold text-sm inline-flex items-center gap-1.5 cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            Cari
          </button>
        </form>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {error ? (
            <div className="p-3 rounded-xl bg-red-50 text-red-700 text-xs">{error}</div>
          ) : null}

          {searched && !loading && results.length === 0 ? (
            <div className="text-center py-8 text-sm text-stone-500">
              Pesanan tidak ditemukan. Periksa kembali nomor tiket atau nomor WhatsApp Anda.
            </div>
          ) : null}

          {results.map((order) => (
            <div
              key={order.id}
              className="rounded-xl border border-stone-200 p-4 space-y-3 bg-stone-50/50"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-lg font-extrabold text-stone-900">#{order.ticket_code}</div>
                  <div className="text-xs text-stone-500">
                    {order.customer_name} • {getServiceTypeLabel(order.service_type)}
                  </div>
                  <div className="text-[11px] text-stone-400">
                    {formatJakartaDateTime(order.created_at)} WIB
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-bold ${statusBadgeClass(
                    order.order_status
                  )}`}
                >
                  {getOrderStatusLabel(order.order_status)}
                </span>
              </div>

              {order.order_status === 'CANCELLED' && order.cancel_reason ? (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
                  Alasan Pembatalan: {order.cancel_reason}
                </div>
              ) : null}

              <div className="border-t border-stone-200 pt-2 space-y-1">
                {order.items.map((item, idx) => (
                  <div key={idx} className="flex justify-between text-xs text-stone-700">
                    <span>
                      {item.quantity}x {item.product_name}
                      {item.selected_options?.length
                        ? ` (${item.selected_options.map((o) => o.name).join(', ')})`
                        : ''}
                    </span>
                    <span className="font-semibold">{formatRupiah(item.line_total)}</span>
                  </div>
                ))}
              </div>

              <div className="border-t border-stone-200 pt-2 flex items-center justify-between text-xs">
                <span className="text-stone-500">
                  Pembayaran: <strong>{order.payment_method}</strong> (
                  {getPaymentStatusLabel(order.payment_status)})
                </span>
                <span className="text-sm font-extrabold text-stone-900">
                  {formatRupiah(order.grand_total)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
