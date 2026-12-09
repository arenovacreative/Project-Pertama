import type { OrderStatus, OutletStatus, PaymentMethod, PaymentStatus, ServiceType } from '../types/database';

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(safe);
}

export function getJakartaDateString(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

export function formatJakartaDateTime(iso: string): string {
  if (!iso) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function formatJakartaTime(iso: string): string {
  if (!iso) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function normalizeWhatsappNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export function isValidWhatsappNumber(raw: string): boolean {
  const normalized = normalizeWhatsappNumber(raw);
  return /^628\d{7,12}$/.test(normalized);
}

export function getOutletStatusLabel(status: OutletStatus): string {
  switch (status) {
    case 'OPEN':
      return 'BUKA';
    case 'PRE_ORDER':
      return 'PRE-ORDER WA';
    case 'CLOSED':
      return 'TUTUP';
  }
}

export function getServiceTypeLabel(service: ServiceType): string {
  switch (service) {
    case 'PICKUP':
      return 'Pickup (Ambil di Booth)';
    case 'DINE_IN':
      return 'Dine-In (Makan di Tempat)';
    case 'DELIVERY':
      return 'Delivery Jagakarsa';
  }
}

export function getPaymentMethodLabel(method: PaymentMethod): string {
  switch (method) {
    case 'QRIS':
      return 'QRIS';
    case 'CASH':
      return 'Tunai / Cash';
    case 'TRANSFER':
      return 'Transfer Bank';
  }
}

export function getPaymentStatusLabel(status: PaymentStatus): string {
  switch (status) {
    case 'UNPAID':
      return 'Belum Dibayar';
    case 'PENDING_VERIFICATION':
      return 'Menunggu Verifikasi';
    case 'PAID':
      return 'Lunas';
    case 'REJECTED':
      return 'Ditolak';
  }
}

export function getOrderStatusLabel(status: OrderStatus): string {
  switch (status) {
    case 'AWAITING_PAYMENT':
      return 'Menunggu Pembayaran';
    case 'NEW':
      return 'Pesanan Baru';
    case 'COOKING':
      return 'Dimasak / Diproses';
    case 'READY':
      return 'Siap Diambil / Diantar';
    case 'COMPLETED':
      return 'Selesai';
    case 'CANCELLED':
      return 'Dibatalkan';
  }
}
