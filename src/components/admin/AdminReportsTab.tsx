import { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { buildCsvContent, downloadCsvFile } from '../../lib/csv';
import { formatJakartaDateTime, formatRupiah, getJakartaDateString } from '../../lib/format';
import type { Order } from '../../types/database';

interface AdminReportsTabProps {
  orders: Order[];
}

type DateFilter = 'TODAY' | '7D' | 'MONTH' | 'CUSTOM';

export function AdminReportsTab({ orders }: AdminReportsTabProps) {
  const today = getJakartaDateString();
  const [filter, setFilter] = useState<DateFilter>('TODAY');
  const [customStart, setCustomStart] = useState(today);
  const [customEnd, setCustomEnd] = useState(today);

  const filteredOrders = useMemo(() => {
    const now = new Date();
    const startOf7D = getJakartaDateString(new Date(now.getTime() - 6 * 86400000));
    const startOfMonth = `${today.slice(0, 7)}-01`;

    return orders.filter((o) => {
      if (o.order_status === 'CANCELLED') return false;
      if (filter === 'TODAY') return o.order_date === today;
      if (filter === '7D') return o.order_date >= startOf7D && o.order_date <= today;
      if (filter === 'MONTH') return o.order_date >= startOfMonth && o.order_date <= today;
      return o.order_date >= customStart && o.order_date <= customEnd;
    });
  }, [orders, filter, today, customStart, customEnd]);

  const summary = useMemo(() => {
    let gross = 0;
    let discount = 0;
    let delivery = 0;
    let net = 0;
    let cash = 0;
    let qris = 0;
    let transfer = 0;

    const itemStats = new Map<string, { name: string; qty: number; revenue: number }>();

    for (const o of filteredOrders) {
      gross += o.subtotal;
      discount += o.discount_amount;
      delivery += o.delivery_fee;
      net += o.grand_total;

      if (o.payment_method === 'CASH') cash += o.grand_total;
      else if (o.payment_method === 'QRIS') qris += o.grand_total;
      else transfer += o.grand_total;

      for (const item of o.order_items || []) {
        const cur = itemStats.get(item.product_name) || {
          name: item.product_name,
          qty: 0,
          revenue: 0,
        };
        cur.qty += item.quantity;
        cur.revenue += item.line_total;
        itemStats.set(item.product_name, cur);
      }
    }

    const topItems = Array.from(itemStats.values()).sort((a, b) => b.qty - a.qty);
    return { gross, discount, delivery, net, cash, qris, transfer, topItems };
  }, [filteredOrders]);

  const handleExportCsv = () => {
    const headers = [
      'Tiket',
      'Tanggal',
      'Waktu',
      'Pelanggan',
      'Layanan',
      'Metode Bayar',
      'Status Bayar',
      'Status Order',
      'Subtotal',
      'Diskon',
      'Ongkir',
      'Grand Total',
    ];
    const rows = filteredOrders.map((o) => [
      o.ticket_code,
      o.order_date,
      formatJakartaDateTime(o.created_at),
      o.customer_name,
      o.service_type,
      o.payment_method,
      o.payment_status,
      o.order_status,
      o.subtotal,
      o.discount_amount,
      o.delivery_fee,
      o.grand_total,
    ]);
    const csv = buildCsvContent(headers, rows);
    downloadCsvFile(`laporan-takoyaki-sultan-${today}.csv`, csv);
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { key: 'TODAY', label: 'Hari Ini' },
              { key: '7D', label: '7 Hari Terakhir' },
              { key: 'MONTH', label: 'Bulan Ini' },
              { key: 'CUSTOM', label: 'Kustom' },
            ] as const
          ).map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold cursor-pointer ${
                filter === f.key
                  ? 'bg-stone-900 text-white'
                  : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {filter === 'CUSTOM' && (
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="min-h-[44px] px-3 rounded-xl border border-stone-300 text-xs"
            />
            <span className="text-xs text-stone-500">s/d</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="min-h-[44px] px-3 rounded-xl border border-stone-300 text-xs"
            />
          </div>
        )}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Ekspor CSV/Excel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[44px] px-4 rounded-xl border border-stone-300 text-stone-800 hover:bg-stone-50 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Cetak PDF
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-stone-200 p-4">
          <p className="text-xs text-stone-500 font-semibold">Omzet Kotor</p>
          <p className="text-xl font-extrabold text-stone-900 mt-1">{formatRupiah(summary.gross)}</p>
        </div>
        <div className="bg-white rounded-2xl border border-stone-200 p-4">
          <p className="text-xs text-stone-500 font-semibold">Total Diskon</p>
          <p className="text-xl font-extrabold text-red-600 mt-1">
            -{formatRupiah(summary.discount)}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-stone-200 p-4">
          <p className="text-xs text-stone-500 font-semibold">Total Ongkir</p>
          <p className="text-xl font-extrabold text-stone-900 mt-1">
            {formatRupiah(summary.delivery)}
          </p>
        </div>
        <div className="bg-amber-50 rounded-2xl border border-amber-200 p-4">
          <p className="text-xs text-amber-800 font-bold">
            Omzet Bersih ({filteredOrders.length} Transaksi)
          </p>
          <p className="text-xl font-extrabold text-amber-700 mt-1">{formatRupiah(summary.net)}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-2.5">
          <h3 className="text-sm font-bold text-stone-900">Rincian Metode Pembayaran</h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-stone-600">Tunai / Cash</span>
              <span className="font-bold">{formatRupiah(summary.cash)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-600">QRIS</span>
              <span className="font-bold">{formatRupiah(summary.qris)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-600">Transfer Bank</span>
              <span className="font-bold">{formatRupiah(summary.transfer)}</span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-2.5">
          <h3 className="text-sm font-bold text-stone-900">Menu Terlaris</h3>
          {summary.topItems.length === 0 ? (
            <p className="text-xs text-stone-500">Belum ada data penjualan pada periode ini.</p>
          ) : (
            <div className="space-y-2 text-sm">
              {summary.topItems.slice(0, 8).map((item) => (
                <div key={item.name} className="flex justify-between">
                  <span className="text-stone-700">
                    {item.name} <span className="text-xs text-stone-400">({item.qty}x)</span>
                  </span>
                  <span className="font-bold">{formatRupiah(item.revenue)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
