import type { CartItem, CreatedOrderResult, ServiceType } from '../types/database';
import { formatRupiah, getPaymentMethodLabel, getServiceTypeLabel, normalizeWhatsappNumber } from './format';

export function buildWhatsappUrl(adminPhone: string, message: string): string {
  const normalized = normalizeWhatsappNumber(adminPhone);
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export function buildPreOrderWhatsappMessage(params: {
  outletName: string;
  customerName: string;
  customerWhatsapp: string;
  serviceType: ServiceType;
  deliveryAddress?: string;
  deliveryLandmark?: string;
  notes?: string;
  items: CartItem[];
  subtotal: number;
  discountAmount: number;
  deliveryFee: number;
  grandTotal: number;
  couponCode?: string;
}): string {
  const lines: string[] = [
    `*PRE-ORDER — ${params.outletName}*`,
    `Nama: ${params.customerName}`,
    `No. WA: ${params.customerWhatsapp}`,
    `Layanan: ${getServiceTypeLabel(params.serviceType)}`,
  ];

  if (params.serviceType === 'DELIVERY') {
    lines.push(`Alamat: ${params.deliveryAddress || '-'}`);
    if (params.deliveryLandmark) {
      lines.push(`Patokan: ${params.deliveryLandmark}`);
    }
  }

  lines.push('', '*Detail Pesanan:*');
  params.items.forEach((item, idx) => {
    const opts = item.selectedOptionSnapshots.map((o) => o.name).join(', ');
    lines.push(`${idx + 1}. ${item.product.name} (${item.quantity}x) — ${formatRupiah(item.lineTotal)}`);
    if (opts) lines.push(`   Opsi: ${opts}`);
    if (item.specialNotes) lines.push(`   Catatan: ${item.specialNotes}`);
  });

  lines.push('', `Subtotal: ${formatRupiah(params.subtotal)}`);
  if (params.discountAmount > 0) {
    lines.push(`Diskon (${params.couponCode || 'Promo'}): -${formatRupiah(params.discountAmount)}`);
  }
  if (params.deliveryFee > 0) {
    lines.push(`Ongkir Delivery: ${formatRupiah(params.deliveryFee)}`);
  }
  lines.push(`*Total: ${formatRupiah(params.grandTotal)}*`);

  if (params.notes) {
    lines.push(`Catatan Tambahan: ${params.notes}`);
  }

  return lines.join('\n');
}

export function buildOrderConfirmationWhatsappMessage(params: {
  outletName: string;
  order: CreatedOrderResult;
  customerName: string;
  serviceType: ServiceType;
}): string {
  return [
    `*KONFIRMASI PESANAN — ${params.outletName}*`,
    `No. Antrian: *#${params.order.ticket_code}*`,
    `Nama: ${params.customerName}`,
    `Layanan: ${getServiceTypeLabel(params.serviceType)}`,
    `Metode Bayar: ${getPaymentMethodLabel(params.order.payment_method)}`,
    `Total: *${formatRupiah(params.order.grand_total)}*`,
    '',
    params.order.payment_method === 'CASH'
      ? 'Saya akan melakukan pembayaran Tunai di kasir.'
      : 'Saya sudah mengunggah bukti pembayaran melalui website. Mohon diverifikasi ya Kak!',
  ].join('\n');
}
