import { useState } from 'react';
import { Printer, X } from 'lucide-react';
import {
  formatJakartaDateTime,
  formatRupiah,
  getPaymentMethodLabel,
  getServiceTypeLabel,
} from '../../lib/format';
import type { Order, Outlet } from '../../types/database';

interface ThermalReceiptModalProps {
  order: Order;
  outlet: Outlet;
  onClose: () => void;
}

export function ThermalReceiptModal({ order, outlet, onClose }: ThermalReceiptModalProps) {
  const [paperWidth, setPaperWidth] = useState<'58mm' | '80mm'>('58mm');

  const handlePrint = () => {
    document.body.classList.add('printing-receipt');
    window.print();
    setTimeout(() => {
      document.body.classList.remove('printing-receipt');
    }, 500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="bg-white rounded-2xl max-w-md w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between p-4 border-b border-stone-200 no-print">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-stone-900">Struk Termal #{order.ticket_code}</h3>
            <div className="flex rounded-lg border border-stone-200 overflow-hidden text-xs font-bold">
              <button
                type="button"
                onClick={() => setPaperWidth('58mm')}
                className={`px-2.5 py-1 cursor-pointer ${
                  paperWidth === '58mm' ? 'bg-stone-900 text-white' : 'bg-white text-stone-600'
                }`}
              >
                58mm
              </button>
              <button
                type="button"
                onClick={() => setPaperWidth('80mm')}
                className={`px-2.5 py-1 cursor-pointer ${
                  paperWidth === '80mm' ? 'bg-stone-900 text-white' : 'bg-white text-stone-600'
                }`}
              >
                80mm
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-stone-500 hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 bg-stone-100 flex justify-center">
          <div
            id="thermal-receipt-area"
            style={{ width: paperWidth === '58mm' ? '220px' : '300px' }}
            className="bg-white p-3 font-mono text-[11px] leading-snug text-black shadow-sm border border-stone-200"
          >
            <div className="text-center border-b border-dashed border-black pb-2 mb-2">
              <div className="font-bold text-sm">{outlet.name}</div>
              <div>{outlet.area}</div>
              <div className="text-[10px]">{outlet.address}</div>
            </div>

            <div className="space-y-0.5 border-b border-dashed border-black pb-2 mb-2">
              <div className="flex justify-between font-bold text-xs">
                <span>TIKET:</span>
                <span>#{order.ticket_code}</span>
              </div>
              <div className="flex justify-between">
                <span>Waktu:</span>
                <span>{formatJakartaDateTime(order.created_at)}</span>
              </div>
              <div className="flex justify-between">
                <span>Pelanggan:</span>
                <span>{order.customer_name}</span>
              </div>
              <div className="flex justify-between">
                <span>Layanan:</span>
                <span>{getServiceTypeLabel(order.service_type)}</span>
              </div>
              <div className="flex justify-between">
                <span>Bayar:</span>
                <span>{getPaymentMethodLabel(order.payment_method)}</span>
              </div>
            </div>

            <div className="space-y-1.5 border-b border-dashed border-black pb-2 mb-2">
              {(order.order_items || []).map((item) => (
                <div key={item.id}>
                  <div className="flex justify-between font-bold">
                    <span>
                      {item.quantity}x {item.product_name}
                    </span>
                    <span>{formatRupiah(item.line_total)}</span>
                  </div>
                  {item.selected_options?.length > 0 && (
                    <div className="text-[10px] pl-2">
                      {item.selected_options.map((o) => o.name).join(', ')}
                    </div>
                  )}
                  {item.special_notes && (
                    <div className="text-[10px] pl-2 italic">Note: {item.special_notes}</div>
                  )}
                </div>
              ))}
            </div>

            <div className="space-y-0.5 border-b border-dashed border-black pb-2 mb-2">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatRupiah(order.subtotal)}</span>
              </div>
              {order.discount_amount > 0 && (
                <div className="flex justify-between">
                  <span>Diskon ({order.coupon_code})</span>
                  <span>-{formatRupiah(order.discount_amount)}</span>
                </div>
              )}
              {order.delivery_fee > 0 && (
                <div className="flex justify-between">
                  <span>Ongkir</span>
                  <span>{formatRupiah(order.delivery_fee)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-xs pt-1">
                <span>TOTAL</span>
                <span>{formatRupiah(order.grand_total)}</span>
              </div>
              {order.cash_tendered !== null && (
                <>
                  <div className="flex justify-between">
                    <span>Tunai</span>
                    <span>{formatRupiah(order.cash_tendered)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Kembali</span>
                    <span>{formatRupiah(order.cash_change ?? 0)}</span>
                  </div>
                </>
              )}
            </div>

            <div className="text-center text-[10px] pt-1">
              <div>Terima kasih telah memesan!</div>
              <div>Takoyaki Sultan — Jagakarsa</div>
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-stone-200 flex gap-2 no-print">
          <button
            type="button"
            onClick={handlePrint}
            className="flex-1 min-h-[44px] rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Cetak Struk ({paperWidth})
          </button>
        </div>
      </div>
    </div>
  );
}
