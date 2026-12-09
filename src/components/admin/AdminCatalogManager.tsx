import { useState } from 'react';
import { Loader2, Plus, Trash2, Upload } from 'lucide-react';
import { formatRupiah } from '../../lib/format';
import { compressImageToWebP } from '../../lib/image';
import { supabase } from '../../lib/supabase';
import type {
  Category,
  Coupon,
  DiscountType,
  OptionGroupType,
  Outlet,
  Product,
  ProductOption,
  ProductOptionGroup,
} from '../../types/database';

interface AdminCatalogManagerProps {
  outlet: Outlet;
  categories: Category[];
  products: Product[];
  coupons: Coupon[];
  actorEmail: string;
  onRefresh: () => void;
}

export function AdminCatalogManager({
  outlet,
  categories,
  products,
  coupons,
  actorEmail,
  onRefresh,
}: AdminCatalogManagerProps) {
  const [subTab, setSubTab] = useState<'STOCK' | 'PRODUCTS' | 'CATEGORIES' | 'COUPONS'>('STOCK');
  const [busy, setBusy] = useState(false);

  // Category Form
  const [catName, setCatName] = useState('');

  // Product Form
  const [prodName, setProdName] = useState('');
  const [prodCatId, setProdCatId] = useState('');
  const [prodPrice, setProdPrice] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodBestSeller, setProdBestSeller] = useState(false);
  const [prodImageFile, setProdImageFile] = useState<File | null>(null);

  // Option Group & Option Form
  const [selectedProdForGroup, setSelectedProdForGroup] = useState('');
  const [groupName, setGroupName] = useState('');
  const [groupType, setGroupType] = useState<OptionGroupType>('REQUIRED');
  const [groupMax, setGroupMax] = useState('1');

  const [selectedGroupForOpt, setSelectedGroupForOpt] = useState('');
  const [optName, setOptName] = useState('');
  const [optExtraPrice, setOptExtraPrice] = useState('0');

  // Coupon Form
  const [couponCode, setCouponCode] = useState('');
  const [couponType, setCouponType] = useState<DiscountType>('PERCENT');
  const [couponValue, setCouponValue] = useState('');
  const [couponMinOrder, setCouponMinOrder] = useState('0');
  const [couponQuota, setCouponQuota] = useState('');
  const [couponValidUntil, setCouponValidUntil] = useState('');

  const logActivity = async (action: string, entityType: string, entityId: string, details: Record<string, unknown>) => {
    if (!supabase) return;
    await supabase.from('activity_logs').insert({
      outlet_id: outlet.id,
      actor_email: actorEmail,
      action,
      entity_type: entityType,
      entity_id: entityId,
      details,
    });
  };

  const toggleProductStock = async (p: Product) => {
    if (!supabase) return;
    const next = !p.is_available;
    await supabase.from('products').update({ is_available: next }).eq('id', p.id);
    await logActivity('TOGGLE_PRODUCT_STOCK', 'product', p.id, { name: p.name, is_available: next });
    onRefresh();
  };

  const toggleOptionStock = async (opt: ProductOption) => {
    if (!supabase) return;
    const next = !opt.is_available;
    await supabase.from('product_options').update({ is_available: next }).eq('id', opt.id);
    await logActivity('TOGGLE_OPTION_STOCK', 'product_option', opt.id, { name: opt.name, is_available: next });
    onRefresh();
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !catName.trim()) return;
    setBusy(true);
    await supabase.from('categories').insert({
      outlet_id: outlet.id,
      name: catName.trim(),
      sort_order: categories.length,
    });
    setCatName('');
    setBusy(false);
    onRefresh();
  };

  const handleDeleteCategory = async (id: string) => {
    if (!supabase) return;
    await supabase.from('categories').delete().eq('id', id);
    onRefresh();
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !prodName.trim() || !prodPrice) return;
    setBusy(true);

    let imageUrl = '';
    if (prodImageFile) {
      const webpBlob = await compressImageToWebP(prodImageFile, 150 * 1024);
      const path = `${outlet.id}/products/${Date.now()}.webp`;
      const { error: upErr } = await supabase.storage
        .from('menu-images')
        .upload(path, webpBlob, { contentType: 'image/webp', upsert: true });
      if (!upErr) {
        const { data: pub } = supabase.storage.from('menu-images').getPublicUrl(path);
        imageUrl = pub.publicUrl;
      }
    }

    await supabase.from('products').insert({
      outlet_id: outlet.id,
      category_id: prodCatId || null,
      name: prodName.trim(),
      description: prodDesc.trim(),
      base_price: Math.max(0, parseInt(prodPrice, 10) || 0),
      image_url: imageUrl,
      is_best_seller: prodBestSeller,
      sort_order: products.length,
    });

    setProdName('');
    setProdDesc('');
    setProdPrice('');
    setProdBestSeller(false);
    setProdImageFile(null);
    setBusy(false);
    onRefresh();
  };

  const handleDeleteProduct = async (id: string) => {
    if (!supabase) return;
    await supabase.from('products').delete().eq('id', id);
    onRefresh();
  };

  const handleAddOptionGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !selectedProdForGroup || !groupName.trim()) return;
    setBusy(true);
    await supabase.from('product_option_groups').insert({
      outlet_id: outlet.id,
      product_id: selectedProdForGroup,
      name: groupName.trim(),
      group_type: groupType,
      is_required: groupType === 'REQUIRED',
      min_select: groupType === 'REQUIRED' ? 1 : 0,
      max_select: Math.max(1, parseInt(groupMax, 10) || 1),
    });
    setGroupName('');
    setBusy(false);
    onRefresh();
  };

  const handleAddOption = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !selectedGroupForOpt || !optName.trim()) return;
    setBusy(true);
    await supabase.from('product_options').insert({
      outlet_id: outlet.id,
      group_id: selectedGroupForOpt,
      name: optName.trim(),
      extra_price: Math.max(0, parseInt(optExtraPrice, 10) || 0),
    });
    setOptName('');
    setOptExtraPrice('0');
    setBusy(false);
    onRefresh();
  };

  const handleAddCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !couponCode.trim() || !couponValue) return;
    setBusy(true);
    await supabase.from('coupons').insert({
      outlet_id: outlet.id,
      code: couponCode.trim().toUpperCase(),
      discount_type: couponType,
      discount_value: Math.max(1, parseInt(couponValue, 10) || 0),
      min_order: Math.max(0, parseInt(couponMinOrder, 10) || 0),
      quota_limit: couponQuota ? Math.max(1, parseInt(couponQuota, 10)) : null,
      valid_until: couponValidUntil ? new Date(couponValidUntil).toISOString() : null,
      is_active: true,
    });
    setCouponCode('');
    setCouponValue('');
    setCouponMinOrder('0');
    setCouponQuota('');
    setCouponValidUntil('');
    setBusy(false);
    onRefresh();
  };

  const allGroups: Array<{ group: ProductOptionGroup; productName: string }> = products.flatMap((p) =>
    (p.option_groups || []).map((g) => ({ group: g, productName: p.name }))
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {(
          [
            { key: 'STOCK', label: 'Kontrol Stok 1-Klik' },
            { key: 'PRODUCTS', label: 'Produk & Varian' },
            { key: 'CATEGORIES', label: 'Kategori' },
            { key: 'COUPONS', label: 'Kupon Promo' },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setSubTab(t.key)}
            className={`min-h-[44px] px-4 rounded-xl text-xs font-bold cursor-pointer ${
              subTab === t.key
                ? 'bg-stone-900 text-white'
                : 'bg-white border border-stone-200 text-stone-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1-Click Stock Toggles */}
      {subTab === 'STOCK' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3">
            <h3 className="text-sm font-bold text-stone-900">Ketersediaan Menu Utama</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {products.map((p) => (
                <div
                  key={p.id}
                  className="p-3 rounded-xl border border-stone-200 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-sm font-bold text-stone-900">{p.name}</div>
                    <div className="text-xs text-stone-500">{formatRupiah(p.base_price)}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleProductStock(p)}
                    className={`min-h-[44px] px-3 rounded-xl text-xs font-bold cursor-pointer ${
                      p.is_available
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {p.is_available ? 'Tersedia' : 'Habis'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3">
            <h3 className="text-sm font-bold text-stone-900">Ketersediaan Varian Isian & Add-On</h3>
            <div className="space-y-3">
              {allGroups.map(({ group, productName }) => (
                <div key={group.id} className="border border-stone-200 rounded-xl p-3 space-y-2">
                  <div className="text-xs font-bold text-stone-700">
                    {productName} — {group.name}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(group.options || []).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => toggleOptionStock(opt)}
                        className={`min-h-[40px] px-3 rounded-lg text-xs font-bold border cursor-pointer ${
                          opt.is_available
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-red-50 border-red-200 text-red-700'
                        }`}
                      >
                        {opt.name} ({opt.is_available ? 'Ada' : 'Habis'})
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Categories CRUD */}
      {subTab === 'CATEGORIES' && (
        <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-4">
          <form onSubmit={handleAddCategory} className="flex gap-2">
            <input
              type="text"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="Nama kategori baru (misal: Takoyaki Original)"
              className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-stone-300 text-sm"
            />
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] px-4 rounded-xl bg-amber-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Tambah
            </button>
          </form>

          <div className="divide-y divide-stone-100">
            {categories.map((cat) => (
              <div key={cat.id} className="py-2.5 flex items-center justify-between">
                <span className="text-sm font-semibold text-stone-800">{cat.name}</span>
                <button
                  type="button"
                  onClick={() => handleDeleteCategory(cat.id)}
                  className="min-w-[44px] min-h-[44px] rounded-xl text-red-500 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Products & Options CRUD */}
      {subTab === 'PRODUCTS' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddProduct}
            className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3"
          >
            <h3 className="text-sm font-bold text-stone-900">Tambah Menu Baru (Auto WebP &lt;150KB)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={prodName}
                onChange={(e) => setProdName(e.target.value)}
                placeholder="Nama Menu"
                className="min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
              />
              <select
                value={prodCatId}
                onChange={(e) => setProdCatId(e.target.value)}
                className="min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm bg-white"
              >
                <option value="">Tanpa Kategori</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                type="number"
                required
                min={0}
                value={prodPrice}
                onChange={(e) => setProdPrice(e.target.value)}
                placeholder="Harga Dasar (Rp)"
                className="min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
              />
            </div>

            <input
              type="text"
              value={prodDesc}
              onChange={(e) => setProdDesc(e.target.value)}
              placeholder="Deskripsi singkat menu..."
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prodBestSeller}
                  onChange={(e) => setProdBestSeller(e.target.checked)}
                />
                Tandai Best Seller
              </label>

              <label className="min-h-[44px] px-3.5 rounded-xl border border-stone-300 text-xs font-bold inline-flex items-center gap-2 cursor-pointer hover:bg-stone-50">
                <Upload className="w-4 h-4" />
                {prodImageFile ? prodImageFile.name : 'Pilih Foto Menu'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => setProdImageFile(e.target.files?.[0] || null)}
                />
              </label>

              <button
                type="submit"
                disabled={busy}
                className="min-h-[44px] px-5 rounded-xl bg-amber-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                Simpan Menu
              </button>
            </div>
          </form>

          {/* Add Option Group & Option */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <form
              onSubmit={handleAddOptionGroup}
              className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3"
            >
              <h3 className="text-sm font-bold text-stone-900">Tambah Grup Varian</h3>
              <select
                required
                value={selectedProdForGroup}
                onChange={(e) => setSelectedProdForGroup(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm bg-white"
              >
                <option value="">Pilih Menu...</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Nama Grup (misal: Pilihan Isian, Ukuran Box, Ekstra Topping)"
                className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={groupType}
                  onChange={(e) => setGroupType(e.target.value as OptionGroupType)}
                  className="min-h-[44px] px-3 rounded-xl border border-stone-300 text-xs bg-white"
                >
                  <option value="REQUIRED">Wajib Pilih</option>
                  <option value="PREFERENCE">Preferensi</option>
                  <option value="ADDON">Add-On Berbayar</option>
                </select>
                <input
                  type="number"
                  min={1}
                  value={groupMax}
                  onChange={(e) => setGroupMax(e.target.value)}
                  placeholder="Maks pilih"
                  className="min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[44px] rounded-xl bg-stone-900 text-white text-xs font-bold cursor-pointer"
              >
                Tambah Grup Varian
              </button>
            </form>

            <form
              onSubmit={handleAddOption}
              className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3"
            >
              <h3 className="text-sm font-bold text-stone-900">Tambah Opsi ke Grup</h3>
              <select
                required
                value={selectedGroupForOpt}
                onChange={(e) => setSelectedGroupForOpt(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm bg-white"
              >
                <option value="">Pilih Grup Varian...</option>
                {allGroups.map(({ group, productName }) => (
                  <option key={group.id} value={group.id}>
                    {productName} — {group.name}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={optName}
                  onChange={(e) => setOptName(e.target.value)}
                  placeholder="Nama Opsi (misal: Gurita)"
                  className="min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
                />
                <input
                  type="number"
                  min={0}
                  value={optExtraPrice}
                  onChange={(e) => setOptExtraPrice(e.target.value)}
                  placeholder="Harga Tambahan (Rp)"
                  className="min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[44px] rounded-xl bg-stone-900 text-white text-xs font-bold cursor-pointer"
              >
                Tambah Opsi
              </button>
            </form>
          </div>

          <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-2">
            <h3 className="text-sm font-bold text-stone-900">Daftar Menu ({products.length})</h3>
            <div className="divide-y divide-stone-100">
              {products.map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-stone-900">{p.name}</div>
                    <div className="text-xs text-stone-500">
                      {formatRupiah(p.base_price)} • {(p.option_groups || []).length} grup varian
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteProduct(p.id)}
                    className="min-w-[44px] min-h-[44px] rounded-xl text-red-500 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Coupons CRUD */}
      {subTab === 'COUPONS' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddCoupon}
            className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3"
          >
            <h3 className="text-sm font-bold text-stone-900">Buat Kupon Promo</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                placeholder="Kode (misal: SULTAN10)"
                className="min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm uppercase"
              />
              <select
                value={couponType}
                onChange={(e) => setCouponType(e.target.value as DiscountType)}
                className="min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm bg-white"
              >
                <option value="PERCENT">Persen (%)</option>
                <option value="FIXED">Nominal (Rp)</option>
              </select>
              <input
                type="number"
                required
                min={1}
                value={couponValue}
                onChange={(e) => setCouponValue(e.target.value)}
                placeholder="Nilai Diskon"
                className="min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
              />
              <input
                type="number"
                min={0}
                value={couponMinOrder}
                onChange={(e) => setCouponMinOrder(e.target.value)}
                placeholder="Min. Belanja (Rp)"
                className="min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
              />
              <input
                type="number"
                min={1}
                value={couponQuota}
                onChange={(e) => setCouponQuota(e.target.value)}
                placeholder="Batas Kuota (Opsional)"
                className="min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
              />
              <input
                type="datetime-local"
                value={couponValidUntil}
                onChange={(e) => setCouponValidUntil(e.target.value)}
                className="min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] px-5 rounded-xl bg-amber-600 text-white text-xs font-bold cursor-pointer"
            >
              Simpan Kupon
            </button>
          </form>

          <div className="bg-white rounded-2xl border border-stone-200 p-4 divide-y divide-stone-100">
            {coupons.length === 0 ? (
              <p className="text-xs text-stone-500 py-4 text-center">Belum ada kupon.</p>
            ) : (
              coupons.map((c) => (
                <div key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-extrabold text-stone-900">{c.code}</div>
                    <div className="text-xs text-stone-500">
                      Diskon:{' '}
                      {c.discount_type === 'PERCENT'
                        ? `${c.discount_value}%`
                        : formatRupiah(c.discount_value)}{' '}
                      • Min: {formatRupiah(c.min_order)} • Terpakai: {c.used_count}
                      {c.quota_limit ? `/${c.quota_limit}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        if (!supabase) return;
                        await supabase
                          .from('coupons')
                          .update({ is_active: !c.is_active })
                          .eq('id', c.id);
                        onRefresh();
                      }}
                      className={`min-h-[40px] px-3 rounded-xl text-xs font-bold cursor-pointer ${
                        c.is_active
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-stone-100 text-stone-600'
                      }`}
                    >
                      {c.is_active ? 'Aktif' : 'Nonaktif'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!supabase) return;
                        await supabase.from('coupons').delete().eq('id', c.id);
                        onRefresh();
                      }}
                      className="min-w-[40px] min-h-[40px] rounded-xl text-red-500 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
