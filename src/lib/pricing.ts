import type { Coupon, ProductOption, ProductOptionGroup, ServiceType } from '../types/database';
import { isValidWhatsappNumber } from './format';

export function calculateItemPricing(
  basePrice: number,
  selectedOptions: Pick<ProductOption, 'extra_price'>[],
  quantity: number
): { unitPrice: number; lineTotal: number } {
  const addonSum = selectedOptions.reduce((sum, opt) => sum + Math.max(0, opt.extra_price), 0);
  const unitPrice = Math.max(0, basePrice) + addonSum;
  const safeQty = Math.max(1, Math.floor(quantity));
  return {
    unitPrice,
    lineTotal: unitPrice * safeQty,
  };
}

export interface CouponValidationResult {
  valid: boolean;
  discountAmount: number;
  reason?: string;
}

export function validateAndCalculateCoupon(
  coupon: Coupon | null,
  subtotal: number,
  now: Date = new Date()
): CouponValidationResult {
  if (!coupon) {
    return { valid: false, discountAmount: 0, reason: 'Kode kupon tidak ditemukan.' };
  }
  if (!coupon.is_active) {
    return { valid: false, discountAmount: 0, reason: 'Kupon sedang tidak aktif.' };
  }
  if (coupon.valid_until && new Date(coupon.valid_until).getTime() < now.getTime()) {
    return { valid: false, discountAmount: 0, reason: 'Kupon sudah kedaluwarsa.' };
  }
  if (subtotal < coupon.min_order) {
    return {
      valid: false,
      discountAmount: 0,
      reason: `Minimal belanja Rp ${coupon.min_order.toLocaleString('id-ID')}.`,
    };
  }
  if (coupon.quota_limit !== null && coupon.used_count >= coupon.quota_limit) {
    return { valid: false, discountAmount: 0, reason: 'Kuota kupon sudah habis.' };
  }

  let discount =
    coupon.discount_type === 'PERCENT'
      ? Math.floor((subtotal * coupon.discount_value) / 100)
      : coupon.discount_value;

  discount = Math.min(Math.max(0, discount), subtotal);
  return { valid: true, discountAmount: discount };
}

export function calculateOrderTotals(params: {
  subtotal: number;
  discountAmount: number;
  serviceType: ServiceType;
  deliveryFeeFlat: number;
}): {
  subtotal: number;
  discountAmount: number;
  deliveryFee: number;
  grandTotal: number;
} {
  const subtotal = Math.max(0, params.subtotal);
  const discountAmount = Math.min(Math.max(0, params.discountAmount), subtotal);
  const deliveryFee = params.serviceType === 'DELIVERY' ? Math.max(0, params.deliveryFeeFlat) : 0;
  const grandTotal = Math.max(0, subtotal - discountAmount + deliveryFee);

  return { subtotal, discountAmount, deliveryFee, grandTotal };
}

export function validateOptionGroupSelections(
  groups: ProductOptionGroup[],
  selectedOptionIds: string[]
): string | null {
  const selectedSet = new Set(selectedOptionIds);
  for (const group of groups) {
    const options = group.options ?? [];
    const count = options.filter((o) => selectedSet.has(o.id)).length;
    const minReq = group.is_required ? Math.max(1, group.min_select) : group.min_select;

    if (count < minReq) {
      return `Pilih minimal ${minReq} opsi pada "${group.name}".`;
    }
    if (count > group.max_select) {
      return `Maksimal ${group.max_select} opsi pada "${group.name}".`;
    }
  }
  return null;
}

export function validateCheckoutInput(params: {
  itemCount: number;
  customerName: string;
  customerWhatsapp: string;
  serviceType: ServiceType;
  deliveryAddress: string;
  isWalkinPos?: boolean;
}): string | null {
  if (params.itemCount <= 0) {
    return 'Keranjang belanja masih kosong.';
  }
  if (!params.customerName.trim()) {
    return 'Nama pemesan wajib diisi.';
  }
  if (!params.isWalkinPos && !isValidWhatsappNumber(params.customerWhatsapp)) {
    return 'Nomor WhatsApp tidak valid (contoh: 08123456789).';
  }
  if (params.serviceType === 'DELIVERY' && !params.deliveryAddress.trim()) {
    return 'Alamat lengkap wajib diisi untuk layanan Delivery.';
  }
  return null;
}
