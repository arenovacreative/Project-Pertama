import { useCallback, useEffect, useMemo, useState } from 'react';
import { Clock, DoorClosed, DoorOpen, Loader2 } from 'lucide-react';
import {
  formatJakartaDateTime,
  formatJakartaTime,
  formatRupiah,
  getJakartaDateString,
  getOrderStatusLabel,
  getPaymentMethodLabel,
} from '../../lib/format';
import { supabase } from '../../lib/supabase';
import type { AppUser, KasirShift, Order, Outlet } from '../../types/database';

interface AdminShiftTabProps {
  outlet: Outlet;
  currentUser: AppUser;
  orders: Order[];
}

export function AdminShiftTab({ outlet, currentUser, orders }: AdminShiftTabProps) {
  const [shifts, setShifts] = useState<KasirShift[]>([]);
  const [loading, setLoading] = useState(true);
  const [openingCash, setOpeningCash] = useState('0');
  const [closingCash, setClosingCash] = useState('');
  const [shiftNotes, setShiftNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const today = getJakartaDateString();

  const fetchShifts = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    const { data } = await supabase
      .from('kasir_shifts')
      .select('*')
      .eq('outlet_id', outlet.id)
      .eq('user_id', currentUser.id)
      .order('opened_at', { ascending: false })
      .limit(15);
    setShifts((data || []) as KasirShift[]);
    setLoading(false);
  }, [outlet.id, currentUser.id]);

  useEffect(() => {
    fetchShifts();
  }, [fetchShifts]);

  const activeShift = useMemo(() => shifts.find((s) => s.status === 'OPEN') || null, [shifts]);

  // Cashier's own daily transactions
  const myTodayOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.order_date === today &&
          (o.created_by_user_id === currentUser.id || o.is_walkin_pos)
      ),
    [orders, today, currentUser.id]
  );

  const myTodayTotal = useMemo(
    () =>
      myTodayOrders
        .filter((o) => o.order_status !== 'CANCELLED')
        .reduce((sum, o) => sum + o.grand_total, 0),
    [myTodayOrders]
  );

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    await supabase.from('kasir_shifts').insert({
      outlet_id: outlet.id,
      user_id: currentUser.id,
      user_name: currentUser.name,
      shift_date: today,
      opening_cash: Math.max(0, parseInt(openingCash, 10) || 0),
      notes: shiftNotes.trim(),
      status: 'OPEN',
    });
    setShiftNotes('');
    setBusy(false);
    fetchShifts();
  };

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !activeShift) return;
    setBusy(true);
    await supabase
      .from('kasir_shifts')
      .update({
        closing_cash: Math.max(0, parseInt(closingCash, 10) || 0),
        notes: shiftNotes.trim() || activeShift.notes,
        status: 'CLOSED',
        closed_at: new Date().toISOString(),
      })
      .eq('id', activeShift.id);
    setClosingCash('');
    setShiftNotes('');
    setBusy(false);
    fetchShifts();
  };

  return (
    <div className="space-y-5">
      {/* Shift Open / Close Card */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-stone-900">
              Shift Kasir: {currentUser.name}
            </h2>
            <p className="text-xs text-stone-500">Tanggal WIB: {today}</p>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold ${
              activeShift
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-stone-100 text-stone-600'
            }`}
          >
            {activeShift ? 'Shift Sedang Buka' : 'Shift Belum Dibuka'}
          </span>
        </div>

        {loading ? (
          <Loader2 className="w-5 h-5 animate-spin text-amber-600" />
        ) : activeShift ? (
          <form onSubmit={handleCloseShift} className="space-y-3 bg-amber-50/60 border border-amber-200 rounded-xl p-4">
            <div className="text-xs text-stone-700">
              Dibuka pada <strong>{formatJakartaDateTime(activeShift.opened_at)}</strong> • Modal
              Awal: <strong>{formatRupiah(activeShift.opening_cash)}</strong>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Total Kas Akhir di Laci (Rp) *
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  value={closingCash}
                  onChange={(e) => setClosingCash(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Catatan Tutup Shift
                </label>
                <input
                  type="text"
                  value={shiftNotes}
                  onChange={(e) => setShiftNotes(e.target.value)}
                  placeholder="Catatan serah terima..."
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm bg-white"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <DoorClosed className="w-4 h-4" />
              Tutup Shift Sekarang
            </button>
          </form>
        ) : (
          <form onSubmit={handleOpenShift} className="space-y-3 bg-stone-50 border border-stone-200 rounded-xl p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Modal Awal Laci Kasir (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  value={openingCash}
                  onChange={(e) => setOpeningCash(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Catatan Buka Shift
                </label>
                <input
                  type="text"
                  value={shiftNotes}
                  onChange={(e) => setShiftNotes(e.target.value)}
                  placeholder="Opsional..."
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm bg-white"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <DoorOpen className="w-4 h-4" />
              Buka Shift Kasir
            </button>
          </form>
        )}
      </div>

      {/* Cashier's Own Daily Transactions */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-stone-900">
            Riwayat Transaksi Harian Saya ({myTodayOrders.length})
          </h3>
          <span className="text-sm font-extrabold text-amber-700">
            Total: {formatRupiah(myTodayTotal)}
          </span>
        </div>

        {myTodayOrders.length === 0 ? (
          <p className="text-xs text-stone-500 py-4 text-center">
            Belum ada transaksi hari ini.
          </p>
        ) : (
          <div className="divide-y divide-stone-100">
            {myTodayOrders.map((o) => (
              <div key={o.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-extrabold text-stone-900">#{o.ticket_code}</span>{' '}
                  <span className="text-stone-600">• {o.customer_name}</span>
                  <div className="text-[11px] text-stone-400 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {formatJakartaTime(o.created_at)} WIB • {getPaymentMethodLabel(o.payment_method)} •{' '}
                    {getOrderStatusLabel(o.order_status)}
                  </div>
                </div>
                <span className="font-bold text-stone-900">{formatRupiah(o.grand_total)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
