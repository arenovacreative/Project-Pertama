import { useState } from 'react';
import { CheckCircle2, Loader2, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';

interface SupportReportModalProps {
  outletId: string;
  onClose: () => void;
}

export function SupportReportModal({ outletId, onClose }: SupportReportModalProps) {
  const [reporterName, setReporterName] = useState('');
  const [reporterWhatsapp, setReporterWhatsapp] = useState('');
  const [ticketCode, setTicketCode] = useState('');
  const [category, setCategory] = useState('PESANAN');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    if (!reporterName.trim() || !message.trim()) {
      setError('Nama dan isi laporan wajib diisi.');
      return;
    }

    setSubmitting(true);
    setError(null);
    const { error: insertErr } = await supabase.from('support_reports').insert({
      outlet_id: outletId,
      reporter_name: reporterName.trim(),
      reporter_whatsapp: reporterWhatsapp.trim(),
      ticket_code: ticketCode.trim().toUpperCase(),
      category,
      message: message.trim(),
    });
    setSubmitting(false);

    if (insertErr) {
      setError(insertErr.message);
      return;
    }
    setSubmitted(true);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="bg-white w-full max-w-md rounded-2xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between p-4 border-b border-stone-200">
          <h2 className="text-lg font-bold text-stone-900">Report Something</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-stone-500 hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {submitted ? (
          <div className="p-6 text-center space-y-4">
            <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
            <div>
              <h3 className="text-base font-bold text-stone-900">Laporan Terkirim</h3>
              <p className="text-sm text-stone-600 mt-1">
                Terima kasih! Laporan Anda telah masuk ke sistem Admin Takoyaki Sultan Jagakarsa.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[44px] rounded-xl bg-amber-600 text-white font-bold text-sm cursor-pointer"
            >
              Tutup
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-4 space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">Nama Anda *</label>
              <input
                type="text"
                required
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
                placeholder="Nama lengkap"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">No. WhatsApp</label>
                <input
                  type="tel"
                  value={reporterWhatsapp}
                  onChange={(e) => setReporterWhatsapp(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
                  placeholder="0812..."
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  No. Tiket (Opsional)
                </label>
                <input
                  type="text"
                  value={ticketCode}
                  onChange={(e) => setTicketCode(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm uppercase"
                  placeholder="TS-001"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">Kategori</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm bg-white"
              >
                <option value="PESANAN">Kendala Pesanan</option>
                <option value="PEMBAYARAN">Kendala Pembayaran</option>
                <option value="APLIKASI">Bug / Kendala Website</option>
                <option value="LAINNYA">Saran & Lainnya</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">Detail Laporan *</label>
              <textarea
                required
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full p-3 rounded-xl border border-stone-300 text-sm"
                placeholder="Jelaskan kendala atau masukan Anda..."
              />
            </div>

            {error ? (
              <div className="p-2.5 rounded-xl bg-red-50 text-red-700 text-xs">{error}</div>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              Kirim Laporan
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
