import { Clock, Flame, MapPin, Search, Utensils } from 'lucide-react';
import { getOutletStatusLabel } from '../../lib/format';
import type { LiveQueueTicket, Outlet, OutletSettings } from '../../types/database';

interface StorefrontHeaderProps {
  outlet: Outlet;
  settings: OutletSettings;
  liveQueue: LiveQueueTicket[];
  onOpenQueueLookup: () => void;
}

export function StorefrontHeader({
  outlet,
  settings,
  liveQueue,
  onOpenQueueLookup,
}: StorefrontHeaderProps) {
  const cookingTickets = liveQueue.filter((t) => t.order_status === 'COOKING');
  const readyTickets = liveQueue.filter((t) => t.order_status === 'READY');

  const statusStyles = {
    OPEN: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    PRE_ORDER: 'bg-amber-100 text-amber-800 border-amber-300',
    CLOSED: 'bg-red-100 text-red-800 border-red-300',
  }[settings.status];

  return (
    <header className="bg-gradient-to-br from-[#ffc105] via-[#ff9100] to-[#ff6e00] text-white">
      <div className="max-w-6xl mx-auto px-4 py-5 sm:py-7 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-black/15 backdrop-blur border border-white/30 flex items-center justify-center shrink-0 shadow-inner">
              <Utensils className="w-6 h-6 sm:w-7 sm:h-7 text-[#ffc105]" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight drop-shadow-xs">
                  {outlet.name}
                </h1>
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${statusStyles}`}
                >
                  {getOutletStatusLabel(settings.status)}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-white/90 font-semibold">{outlet.area}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenQueueLookup}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-black/20 hover:bg-black/30 border border-white/30 text-sm font-semibold transition cursor-pointer"
          >
            <Search className="w-4 h-4" />
            Cek Status Antrian Saya
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm text-white/95">
          <a
            href={outlet.maps_url || '#'}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 hover:text-white underline-offset-2 hover:underline"
          >
            <MapPin className="w-4 h-4 text-[#ffc105] shrink-0" />
            <span>{outlet.address}</span>
          </a>
          <span className="inline-flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-[#ffc105] shrink-0" />
            <span>
              Buka {settings.open_time} – {settings.close_time} WIB
            </span>
          </span>
        </div>

        {settings.status === 'PRE_ORDER' && (
          <div className="rounded-xl bg-amber-950/40 border border-amber-300/40 p-3 text-xs sm:text-sm text-amber-100">
            <strong className="text-white">Mode Pre-Order Aktif:</strong> {settings.preorder_notice}
          </div>
        )}

        {settings.status === 'CLOSED' && (
          <div className="rounded-xl bg-red-950/50 border border-red-300/40 p-3 text-xs sm:text-sm text-red-100">
            <strong className="text-white">Booth Tutup:</strong> {settings.closed_notice}
          </div>
        )}

        {/* Live Queue Board */}
        <div className="rounded-2xl bg-black/20 backdrop-blur border border-white/15 p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-200 mb-1.5">
              <Flame className="w-3.5 h-3.5" />
              Sedang Dimasak ({cookingTickets.length})
            </div>
            {cookingTickets.length === 0 ? (
              <p className="text-xs text-white/70">Belum ada antrian dimasak.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {cookingTickets.map((t) => (
                  <span
                    key={t.ticket_code}
                    className="px-2.5 py-1 rounded-lg bg-amber-500/30 border border-amber-300/40 text-xs font-bold"
                  >
                    #{t.ticket_code}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-200 mb-1.5">
              Siap Diambil / Diantar ({readyTickets.length})
            </div>
            {readyTickets.length === 0 ? (
              <p className="text-xs text-white/70">Belum ada pesanan siap ambil.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {readyTickets.map((t) => (
                  <span
                    key={t.ticket_code}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500 text-white text-xs font-extrabold shadow-sm animate-pulse"
                  >
                    #{t.ticket_code}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
