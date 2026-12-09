import { useMemo, useState } from 'react';
import { Check, Minus, Plus, X } from 'lucide-react';
import { formatRupiah } from '../../lib/format';
import { calculateItemPricing, validateOptionGroupSelections } from '../../lib/pricing';
import type { CartItem, Product, ProductOption, ProductOptionGroup } from '../../types/database';

interface ProductCustomizationModalProps {
  product: Product;
  onClose: () => void;
  onAddToCart: (item: CartItem) => void;
}

const GROUP_BADGE_MAP: Record<ProductOptionGroup['group_type'], { label: string; cls: string }> = {
  REQUIRED: { label: 'Wajib Pilih', cls: 'bg-red-100 text-red-700' },
  PREFERENCE: { label: 'Preferensi', cls: 'bg-sky-100 text-sky-700' },
  ADDON: { label: 'Add-On Berbayar', cls: 'bg-amber-100 text-amber-800' },
};

export function ProductCustomizationModal({
  product,
  onClose,
  onAddToCart,
}: ProductCustomizationModalProps) {
  const groups = useMemo(() => product.option_groups || [], [product.option_groups]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [specialNotes, setSpecialNotes] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [error, setError] = useState<string | null>(null);

  const selectedOptions = useMemo(() => {
    const idSet = new Set(selectedIds);
    const list: ProductOption[] = [];
    for (const g of groups) {
      for (const o of g.options || []) {
        if (idSet.has(o.id)) list.push(o);
      }
    }
    return list;
  }, [groups, selectedIds]);

  const { unitPrice, lineTotal } = useMemo(
    () => calculateItemPricing(product.base_price, selectedOptions, quantity),
    [product.base_price, selectedOptions, quantity]
  );

  const toggleOption = (group: ProductOptionGroup, option: ProductOption) => {
    if (!option.is_available) return;
    setError(null);

    setSelectedIds((prev) => {
      const groupOptionIds = new Set((group.options || []).map((o) => o.id));
      const isSelected = prev.includes(option.id);

      if (group.max_select === 1) {
        const withoutGroup = prev.filter((id) => !groupOptionIds.has(id));
        if (isSelected && !group.is_required && group.min_select === 0) {
          return withoutGroup;
        }
        return [...withoutGroup, option.id];
      }

      if (isSelected) {
        return prev.filter((id) => id !== option.id);
      }

      const currentCount = prev.filter((id) => groupOptionIds.has(id)).length;
      if (currentCount >= group.max_select) {
        setError(`Maksimal ${group.max_select} pilihan untuk "${group.name}".`);
        return prev;
      }
      return [...prev, option.id];
    });
  };

  const handleConfirm = () => {
    const validationErr = validateOptionGroupSelections(groups, selectedIds);
    if (validationErr) {
      setError(validationErr);
      return;
    }

    const snapshots = groups.flatMap((g) =>
      (g.options || [])
        .filter((o) => selectedIds.includes(o.id))
        .map((o) => ({
          option_id: o.id,
          group_name: g.name,
          group_type: g.group_type,
          name: o.name,
          extra_price: o.extra_price,
        }))
    );

    const cartKey = `${product.id}-${selectedIds.slice().sort().join(',')}-${specialNotes.trim()}`;
    onAddToCart({
      cartItemId: cartKey,
      product,
      selectedOptions,
      selectedOptionSnapshots: snapshots,
      specialNotes: specialNotes.trim(),
      quantity,
      unitPrice,
      lineTotal,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Top bar */}
        <div className="flex items-start justify-between gap-3 p-4 border-b border-stone-200">
          <div className="flex gap-3">
            {product.image_url ? (
              <img
                src={product.image_url}
                alt={product.name}
                className="w-16 h-16 rounded-xl object-cover shrink-0 bg-stone-100"
              />
            ) : null}
            <div>
              <h2 className="text-lg font-bold text-stone-900">{product.name}</h2>
              <p className="text-sm font-semibold text-amber-700">
                Harga Dasar: {formatRupiah(product.base_price)}
              </p>
              {product.description ? (
                <p className="text-xs text-stone-500 mt-0.5 line-clamp-2">{product.description}</p>
              ) : null}
            </div>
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

        {/* Scrollable options */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {groups.map((group) => {
            const badge = GROUP_BADGE_MAP[group.group_type];
            return (
              <div key={group.id} className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-stone-900">{group.name}</h3>
                    <p className="text-xs text-stone-500">
                      {group.max_select === 1
                        ? 'Pilih 1 opsi'
                        : `Pilih hingga ${group.max_select} opsi`}
                    </p>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${badge.cls}`}>
                    {badge.label}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2">
                  {(group.options || []).map((opt) => {
                    const isSelected = selectedIds.includes(opt.id);
                    const disabled = !opt.is_available;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => toggleOption(group, opt)}
                        className={`min-h-[44px] w-full px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition ${
                          disabled
                            ? 'bg-stone-100 border-stone-200 text-stone-400 cursor-not-allowed'
                            : isSelected
                            ? 'bg-amber-50 border-amber-500 text-stone-900 ring-1 ring-amber-500 cursor-pointer'
                            : 'bg-white border-stone-200 hover:border-amber-300 text-stone-800 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                              isSelected
                                ? 'bg-amber-600 border-amber-600 text-white'
                                : 'border-stone-300 bg-white'
                            }`}
                          >
                            {isSelected ? <Check className="w-3.5 h-3.5" /> : null}
                          </span>
                          <span className="text-sm font-medium">{opt.name}</span>
                          {disabled ? (
                            <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[11px] font-bold">
                              Habis
                            </span>
                          ) : null}
                        </div>

                        {opt.extra_price > 0 ? (
                          <span className="text-xs font-semibold text-amber-700 shrink-0">
                            +{formatRupiah(opt.extra_price)}
                          </span>
                        ) : (
                          <span className="text-xs text-stone-400 shrink-0">Gratis</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div>
            <label className="block text-sm font-bold text-stone-900 mb-1.5">
              Catatan Khusus (Opsional)
            </label>
            <input
              type="text"
              value={specialNotes}
              onChange={(e) => setSpecialNotes(e.target.value)}
              placeholder="Contoh: saus dipisah, tanpa daun bawang..."
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          {error ? (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
              {error}
            </div>
          ) : null}
        </div>

        {/* Footer action */}
        <div className="p-4 border-t border-stone-200 bg-stone-50 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              aria-label="Kurangi"
              className="min-w-[44px] min-h-[44px] rounded-xl border border-stone-300 bg-white flex items-center justify-center hover:bg-stone-100 cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="w-8 text-center font-bold text-sm">{quantity}</span>
            <button
              type="button"
              onClick={() => setQuantity((q) => q + 1)}
              aria-label="Tambah"
              className="min-w-[44px] min-h-[44px] rounded-xl border border-stone-300 bg-white flex items-center justify-center hover:bg-stone-100 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleConfirm}
            className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm shadow-sm transition cursor-pointer"
          >
            Tambah • {formatRupiah(lineTotal)}
          </button>
        </div>
      </div>
    </div>
  );
}
