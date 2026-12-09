import { describe, expect, it } from 'vitest';
import {
  calculateItemPricing,
  calculateOrderTotals,
  validateAndCalculateCoupon,
  validateCheckoutInput,
  validateOptionGroupSelections,
} from './pricing';
import { buildCsvContent, escapeCsvCell } from './csv';
import { isValidWhatsappNumber, normalizeWhatsappNumber } from './format';
import type { Coupon, ProductOptionGroup } from '../types/database';

describe('pricing & business rules', () => {
  it('computes (base_price + sum(addons)) * quantity', () => {
    const res = calculateItemPricing(15000, [{ extra_price: 3000 }, { extra_price: 5000 }], 3);
    expect(res.unitPrice).toBe(23000);
    expect(res.lineTotal).toBe(69000);
  });

  it('validates PERCENT and FIXED coupons against min_order, quota, and expiry', () => {
    const baseCoupon: Coupon = {
      id: 'c1',
      outlet_id: 'o1',
      code: 'SULTAN10',
      discount_type: 'PERCENT',
      discount_value: 10,
      min_order: 20000,
      quota_limit: 5,
      used_count: 2,
      valid_until: '2027-01-01T00:00:00Z',
      is_active: true,
      created_at: '2026-12-01T00:00:00Z',
    };

    expect(
      validateAndCalculateCoupon(baseCoupon, 30000, new Date('2026-12-07T00:00:00Z'))
    ).toEqual({ valid: true, discountAmount: 3000 });

    expect(
      validateAndCalculateCoupon(baseCoupon, 15000, new Date('2026-12-07T00:00:00Z')).valid
    ).toBe(false);

    expect(
      validateAndCalculateCoupon(
        { ...baseCoupon, used_count: 5 },
        30000,
        new Date('2026-12-07T00:00:00Z')
      ).valid
    ).toBe(false);

    expect(
      validateAndCalculateCoupon(
        { ...baseCoupon, discount_type: 'FIXED', discount_value: 50000 },
        30000,
        new Date('2026-12-07T00:00:00Z')
      )
    ).toEqual({ valid: true, discountAmount: 30000 });
  });

  it('adds flat delivery fee only when serviceType is DELIVERY', () => {
    expect(
      calculateOrderTotals({
        subtotal: 40000,
        discountAmount: 5000,
        serviceType: 'DELIVERY',
        deliveryFeeFlat: 8000,
      })
    ).toEqual({
      subtotal: 40000,
      discountAmount: 5000,
      deliveryFee: 8000,
      grandTotal: 43000,
    });

    expect(
      calculateOrderTotals({
        subtotal: 40000,
        discountAmount: 5000,
        serviceType: 'PICKUP',
        deliveryFeeFlat: 8000,
      }).deliveryFee
    ).toBe(0);
  });

  it('validates required option groups', () => {
    const groups: ProductOptionGroup[] = [
      {
        id: 'g1',
        outlet_id: 'o1',
        product_id: 'p1',
        name: 'Pilihan Isian',
        group_type: 'REQUIRED',
        is_required: true,
        min_select: 1,
        max_select: 1,
        sort_order: 0,
        options: [
          {
            id: 'opt1',
            outlet_id: 'o1',
            group_id: 'g1',
            name: 'Gurita',
            extra_price: 0,
            is_available: true,
            sort_order: 0,
          },
        ],
      },
    ];

    expect(validateOptionGroupSelections(groups, [])).toContain('Pilihan Isian');
    expect(validateOptionGroupSelections(groups, ['opt1'])).toBeNull();
  });

  it('validates checkout inputs including WA and DELIVERY address', () => {
    expect(
      validateCheckoutInput({
        itemCount: 0,
        customerName: 'Budi',
        customerWhatsapp: '08123456789',
        serviceType: 'PICKUP',
        deliveryAddress: '',
      })
    ).toContain('kosong');

    expect(
      validateCheckoutInput({
        itemCount: 1,
        customerName: 'Budi',
        customerWhatsapp: '08123456789',
        serviceType: 'DELIVERY',
        deliveryAddress: '',
      })
    ).toContain('Alamat');

    expect(
      validateCheckoutInput({
        itemCount: 1,
        customerName: 'Budi',
        customerWhatsapp: '08123456789',
        serviceType: 'DELIVERY',
        deliveryAddress: 'Jl. Kahfi II',
      })
    ).toBeNull();
  });
});

describe('format & csv helpers', () => {
  it('normalizes and validates Indonesian WhatsApp numbers', () => {
    expect(normalizeWhatsappNumber('0812-3456-7890')).toBe('6281234567890');
    expect(isValidWhatsappNumber('08123456789')).toBe(true);
    expect(isValidWhatsappNumber('12345')).toBe(false);
  });

  it('escapes CSV cells properly with BOM', () => {
    expect(escapeCsvCell('Takoyaki, "Keju"')).toBe('"Takoyaki, ""Keju"""');
    const csv = buildCsvContent(['Menu', 'Total'], [['Takoyaki', 15000]]);
    expect(csv.startsWith('\uFEFFMenu,Total')).toBe(true);
  });
});
