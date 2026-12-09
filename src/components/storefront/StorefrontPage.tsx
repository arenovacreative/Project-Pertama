import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Flame,
  Loader2,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { useStorefrontData } from '../../hooks/useStorefrontData';
import { formatRupiah } from '../../lib/format';
import type { CartItem, Product } from '../../types/database';
import { SupabaseSetupGuard } from '../SupabaseSetupGuard';
import { CartCheckoutDrawer } from './CartCheckoutDrawer';
import { ProductCustomizationModal } from './ProductCustomizationModal';
import { QueueStatusModal } from './QueueStatusModal';
import { StorefrontHeader } from './StorefrontHeader';
import { SupportReportModal } from './SupportReportModal';

export function StorefrontPage() {
  const { loading, error, outlet, settings, categories, products, liveQueue } =
    useStorefrontData();

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);

  const [customizingProduct, setCustomizingProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [queueModalOpen, setQueueModalOpen] = useState(false);
  const [queueInitialQuery, setQueueInitialQuery] = useState('');
  const [reportModalOpen, setReportModalOpen] = useState(false);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const matchCat = selectedCategoryId === 'ALL' || p.category_id === selectedCategoryId;
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [products, selectedCategoryId, searchQuery]);

  const totalCartItems = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );
  const totalCartAmount = useMemo(
    () => cart.reduce((sum, item) => sum + item.lineTotal, 0),
    [cart]
  );

  const handleAddToCart = (newItem: CartItem) => {
    setCart((prev) => {
      const existingIdx = prev.findIndex((i) => i.cartItemId === newItem.cartItemId);
      if (existingIdx >= 0) {
        const updated = [...prev];
        const existing = updated[existingIdx];
        const qty = existing.quantity + newItem.quantity;
        updated[existingIdx] = {
          ...existing,
          quantity: qty,
          lineTotal: existing.unitPrice * qty,
        };
        return updated;
      }
      return [...prev, newItem];
    });
  };

  const handleUpdateQty = (cartItemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.cartItemId !== cartItemId) return item;
          const nextQty = item.quantity + delta;
          if (nextQty <= 0) return null;
          return { ...item, quantity: nextQty, lineTotal: item.unitPrice * nextQty };
        })
        .filter((x): x is CartItem => x !== null)
    );
  };

  const handleRemoveItem = (cartItemId: string) => {
    setCart((prev) => prev.filter((i) => i.cartItemId !== cartItemId));
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-amber-50/40">
        <div className="flex flex-col items-center gap-3 text-amber-700">
          <Loader2 className="w-8 h-8 animate-spin" />
          <p className="text-sm font-semibold">Memuat menu Takoyaki Sultan...</p>
        </div>
      </div>
    );
  }

  if (error || !outlet || !settings) {
    return <SupabaseSetupGuard errorMessage={error} />;
  }

  const isClosed = settings.status === 'CLOSED';

  return (
    <div className="min-h-screen flex flex-col bg-[#fffaf0] pb-24">
      <StorefrontHeader
        outlet={outlet}
        settings={settings}
        liveQueue={liveQueue}
        onOpenQueueLookup={() => {
          setQueueInitialQuery('');
          setQueueModalOpen(true);
        }}
      />

      {/* Sticky Category Tabs & Search */}
      <div className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-stone-200 shadow-xs">
        <div className="max-w-6xl mx-auto px-4 py-3 space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari takoyaki, isian keju, gurita, minuman..."
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-[#ffb84d]/40 bg-[#fffaf0] text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#ff9100]"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('ALL')}
              className={`min-h-[44px] px-4 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                selectedCategoryId === 'ALL'
                  ? 'bg-[#ff6e00] text-white shadow-xs'
                  : 'bg-[#ffb84d]/20 text-stone-800 hover:bg-[#ffad42]/35'
              }`}
            >
              Semua Menu
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategoryId(cat.id)}
                className={`min-h-[44px] px-4 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                  selectedCategoryId === cat.id
                    ? 'bg-[#ff6e00] text-white shadow-xs'
                    : 'bg-[#ffb84d]/20 text-stone-800 hover:bg-[#ffad42]/35'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Product Grid */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-5">
        {filteredProducts.length === 0 ? (
          <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center space-y-2">
            <Utensils className="w-10 h-10 text-stone-300 mx-auto" />
            <p className="font-bold text-stone-700">Belum ada menu tersedia</p>
            <p className="text-xs text-stone-500">
              Admin dapat menambahkan kategori & menu melalui halaman{' '}
              <Link to="/admin" className="text-amber-700 font-semibold underline">
                Admin POS
              </Link>
              .
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {filteredProducts.map((product) => {
              const unavailable = !product.is_available || isClosed;
              return (
                <div
                  key={product.id}
                  className={`bg-white rounded-2xl border border-stone-200 overflow-hidden flex flex-col shadow-xs transition hover:shadow-md ${
                    !product.is_available ? 'opacity-75' : ''
                  }`}
                >
                  <div className="relative aspect-square bg-stone-100 overflow-hidden">
                    {product.image_url ? (
                      <img
                        src={product.image_url}
                        alt={product.name}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-stone-300">
                        <Utensils className="w-10 h-10" />
                      </div>
                    )}

                    <div className="absolute top-2 left-2 flex flex-col gap-1">
                      {product.is_best_seller && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#ffc105] text-stone-950 text-[10px] font-extrabold shadow-xs">
                          <Flame className="w-3 h-3" />
                          Best Seller
                        </span>
                      )}
                      {!product.is_available && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-extrabold shadow-xs">
                          Habis
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-3 sm:p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                    <div>
                      <h3 className="text-sm font-bold text-stone-900 line-clamp-2">
                        {product.name}
                      </h3>
                      {product.description ? (
                        <p className="text-xs text-stone-500 mt-1 line-clamp-2">
                          {product.description}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-sm font-extrabold text-[#ff6e00]">
                        {formatRupiah(product.base_price)}
                      </span>
                      <button
                        type="button"
                        disabled={unavailable}
                        onClick={() => setCustomizingProduct(product)}
                        className={`min-h-[44px] min-w-[44px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 transition ${
                          unavailable
                            ? 'bg-stone-200 text-stone-400 cursor-not-allowed'
                            : 'bg-[#ff6e00] hover:bg-[#ff9100] text-white cursor-pointer'
                        }`}
                      >
                        <Plus className="w-4 h-4" />
                        <span className="hidden sm:inline">Pilih</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-stone-200 bg-white mt-8">
        <div className="max-w-6xl mx-auto px-4 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone-600">
          <div className="flex flex-wrap items-center justify-center gap-4 font-semibold">
            <a href="#" className="hover:text-amber-700 py-1">
              Home
            </a>
            <button
              type="button"
              onClick={() => {
                setQueueInitialQuery('');
                setQueueModalOpen(true);
              }}
              className="hover:text-amber-700 py-1 cursor-pointer"
            >
              Cek Status Antrian Saya
            </button>
            <button
              type="button"
              onClick={() => setReportModalOpen(true)}
              className="inline-flex items-center gap-1 hover:text-amber-700 py-1 cursor-pointer"
            >
              <AlertCircle className="w-3.5 h-3.5" />
              Report Something
            </button>
            <Link to="/admin" className="hover:text-amber-700 py-1">
              Admin POS
            </Link>
          </div>
          <div className="flex items-center gap-1.5 text-stone-500 text-center">
            <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span>Create your digital menu with Takoyaki Sultan Digital POS</span>
          </div>
        </div>
      </footer>

      {/* Floating Report Something Button (Bottom-Right Corner) */}
      <button
        type="button"
        onClick={() => setReportModalOpen(true)}
        aria-label="Report Something"
        className={`fixed right-4 z-40 min-h-[44px] px-4 py-2.5 rounded-full bg-white hover:bg-[#ff6e00] text-[#ff6e00] hover:text-white border-2 border-[#ff6e00] shadow-lg flex items-center gap-2 text-xs sm:text-sm font-extrabold transition cursor-pointer ${
          totalCartItems > 0 ? 'bottom-20 sm:bottom-5' : 'bottom-4 sm:bottom-5'
        }`}
      >
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span>Report / Laporan</span>
      </button>

      {/* Floating Cart Bar */}
      {totalCartItems > 0 && (
        <div className="fixed bottom-4 inset-x-4 z-40 max-w-lg mx-auto">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="w-full min-h-[52px] px-5 py-3 rounded-2xl bg-gradient-to-r from-[#ff6e00] to-[#ff9100] hover:opacity-95 text-white shadow-xl flex items-center justify-between gap-3 cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-[#ffc105] text-stone-950 font-extrabold text-xs flex items-center justify-center">
                {totalCartItems}
              </span>
              <span className="text-sm font-bold">Lihat Keranjang</span>
            </div>
            <div className="flex items-center gap-2 font-extrabold text-sm text-white">
              <span>{formatRupiah(totalCartAmount)}</span>
              <ShoppingBag className="w-4 h-4" />
            </div>
          </button>
        </div>
      )}

      {/* Modals & Drawers */}
      {customizingProduct && (
        <ProductCustomizationModal
          product={customizingProduct}
          onClose={() => setCustomizingProduct(null)}
          onAddToCart={handleAddToCart}
        />
      )}

      <CartCheckoutDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        outlet={outlet}
        settings={settings}
        cart={cart}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={() => setCart([])}
        onTrackTicket={(ticket) => {
          setQueueInitialQuery(ticket);
          setQueueModalOpen(true);
        }}
      />

      {queueModalOpen && (
        <QueueStatusModal
          outletId={outlet.id}
          initialQuery={queueInitialQuery}
          onClose={() => setQueueModalOpen(false)}
        />
      )}

      {reportModalOpen && (
        <SupportReportModal outletId={outlet.id} onClose={() => setReportModalOpen(false)} />
      )}
    </div>
  );
}
