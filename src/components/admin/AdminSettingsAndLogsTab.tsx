import { useState } from 'react';
import { Loader2, Save, Upload } from 'lucide-react';
import { formatJakartaDateTime } from '../../lib/format';
import { compressImageToWebP } from '../../lib/image';
import { supabase } from '../../lib/supabase';
import type { ActivityLog, Outlet, OutletSettings, SupportReport, SupportReportStatus } from '../../types/database';

interface AdminSettingsAndLogsTabProps {
  outlet: Outlet;
  settings: OutletSettings;
  logs: ActivityLog[];
  reports: SupportReport[];
  actorEmail: string;
  canViewAuditLogs?: boolean;
  onRefresh: () => void;
}

export function AdminSettingsAndLogsTab({
  outlet,
  settings,
  logs,
  reports,
  actorEmail,
  canViewAuditLogs = true,
  onRefresh,
}: AdminSettingsAndLogsTabProps) {
  const [address, setAddress] = useState(outlet.address);
  const [mapsUrl, setMapsUrl] = useState(outlet.maps_url);
  const [openTime, setOpenTime] = useState(settings.open_time);
  const [closeTime, setCloseTime] = useState(settings.close_time);
  const [whatsapp, setWhatsapp] = useState(settings.whatsapp_number);
  const [deliveryFee, setDeliveryFee] = useState(String(settings.delivery_fee_flat));
  const [bankName, setBankName] = useState(settings.bank_info.bank_name || '');
  const [accountNumber, setAccountNumber] = useState(settings.bank_info.account_number || '');
  const [accountHolder, setAccountHolder] = useState(settings.bank_info.account_holder || '');
  const [qrisUrl, setQrisUrl] = useState(settings.qris_image_url);
  const [preorderNotice, setPreorderNotice] = useState(settings.preorder_notice);
  const [closedNotice, setClosedNotice] = useState(settings.closed_notice);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleUploadQris = async (file: File) => {
    if (!supabase) return;
    setSaving(true);
    const webp = await compressImageToWebP(file, 150 * 1024);
    const path = `${outlet.id}/qris-${Date.now()}.webp`;
    const { error } = await supabase.storage
      .from('menu-images')
      .upload(path, webp, { contentType: 'image/webp', upsert: true });
    if (!error) {
      const { data } = supabase.storage.from('menu-images').getPublicUrl(path);
      setQrisUrl(data.publicUrl);
    }
    setSaving(false);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setSaving(true);
    setSavedMsg(null);
    setErrorMsg(null);

    const { error: outletErr } = await supabase
      .from('outlets')
      .update({
        address: address.trim(),
        maps_url: mapsUrl.trim(),
      })
      .eq('id', outlet.id);

    if (outletErr) {
      setSaving(false);
      setErrorMsg(`Gagal memperbarui alamat/maps: ${outletErr.message}`);
      return;
    }

    const { error: settingsErr } = await supabase
      .from('outlet_settings')
      .update({
        open_time: openTime,
        close_time: closeTime,
        whatsapp_number: whatsapp.trim(),
        delivery_fee_flat: Math.max(0, parseInt(deliveryFee, 10) || 0),
        qris_image_url: qrisUrl,
        bank_info: {
          bank_name: bankName.trim(),
          account_number: accountNumber.trim(),
          account_holder: accountHolder.trim(),
        },
        preorder_notice: preorderNotice.trim(),
        closed_notice: closedNotice.trim(),
      })
      .eq('outlet_id', outlet.id);

    if (settingsErr) {
      setSaving(false);
      setErrorMsg(`Gagal memperbarui pengaturan: ${settingsErr.message}`);
      return;
    }

    await supabase.from('activity_logs').insert({
      outlet_id: outlet.id,
      actor_email: actorEmail,
      action: 'UPDATE_SETTINGS',
      entity_type: 'outlet_settings',
      entity_id: settings.id,
      details: { open_time: openTime, close_time: closeTime },
    });

    setSaving(false);
    setSavedMsg('Pengaturan toko berhasil disimpan.');
    onRefresh();
  };

  const updateReportStatus = async (reportId: string, status: SupportReportStatus) => {
    if (!supabase) return;
    await supabase.from('support_reports').update({ status }).eq('id', reportId);
    onRefresh();
  };

  return (
    <div className="space-y-6">
      {/* Settings Form */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-5 space-y-4"
      >
        <h2 className="text-base font-bold text-stone-900">Pengaturan Outlet Jagakarsa</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">Alamat Outlet</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Jl. Moh. Kahfi II, Jagakarsa, Jakarta Selatan"
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">
              Link Google Maps
            </label>
            <input
              type="url"
              value={mapsUrl}
              onChange={(e) => setMapsUrl(e.target.value)}
              placeholder="https://maps.google.com/?q=..."
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">Jam Buka</label>
            <input
              type="text"
              value={openTime}
              onChange={(e) => setOpenTime(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">Jam Tutup</label>
            <input
              type="text"
              value={closeTime}
              onChange={(e) => setCloseTime(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">No. WhatsApp Admin</label>
            <input
              type="text"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">Ongkir Flat (Rp)</label>
            <input
              type="number"
              min={0}
              value={deliveryFee}
              onChange={(e) => setDeliveryFee(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">Nama Bank</label>
            <input
              type="text"
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">No. Rekening</label>
            <input
              type="text"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">Atas Nama</label>
            <input
              type="text"
              value={accountHolder}
              onChange={(e) => setAccountHolder(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">Pesan Banner Pre-Order</label>
            <input
              type="text"
              value={preorderNotice}
              onChange={(e) => setPreorderNotice(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">Pesan Banner Tutup</label>
            <input
              type="text"
              value={closedNotice}
              onChange={(e) => setClosedNotice(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {qrisUrl ? (
            <img
              src={qrisUrl}
              alt="QRIS"
              className="w-20 h-20 object-contain rounded-xl border border-stone-200"
            />
          ) : null}
          <label className="min-h-[44px] px-4 rounded-xl border border-stone-300 text-xs font-bold inline-flex items-center gap-2 cursor-pointer hover:bg-stone-50">
            <Upload className="w-4 h-4" />
            Unggah Gambar QRIS (WebP)
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleUploadQris(file);
              }}
            />
          </label>
        </div>

        {errorMsg ? <p className="text-xs font-bold text-red-600">{errorMsg}</p> : null}
        {savedMsg ? <p className="text-xs font-bold text-emerald-700">{savedMsg}</p> : null}

        <button
          type="submit"
          disabled={saving}
          className="min-h-[44px] px-5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Simpan Pengaturan
        </button>
      </form>

      {/* Support Reports Inbox */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-5 space-y-3">
        <h2 className="text-base font-bold text-stone-900">
          Inbox Laporan Pelanggan ({reports.length})
        </h2>
        {reports.length === 0 ? (
          <p className="text-xs text-stone-500">Belum ada laporan masuk.</p>
        ) : (
          <div className="space-y-2.5">
            {reports.map((rep) => (
              <div
                key={rep.id}
                className="p-3.5 rounded-xl border border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <span>{rep.reporter_name}</span>
                    {rep.ticket_code ? (
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800">
                        #{rep.ticket_code}
                      </span>
                    ) : null}
                    <span className="text-stone-400">• {rep.category}</span>
                  </div>
                  <p className="text-sm text-stone-700">{rep.message}</p>
                  <p className="text-[11px] text-stone-400">
                    {formatJakartaDateTime(rep.created_at)} WIB • WA: {rep.reporter_whatsapp || '-'}
                  </p>
                </div>

                <select
                  value={rep.status}
                  onChange={(e) => updateReportStatus(rep.id, e.target.value as SupportReportStatus)}
                  className="min-h-[40px] px-3 rounded-xl border border-stone-300 text-xs font-bold bg-white"
                >
                  <option value="OPEN">OPEN</option>
                  <option value="IN_PROGRESS">DIPROSES</option>
                  <option value="RESOLVED">SELESAI</option>
                </select>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Audit Logs (Super Admin Only for full visibility) */}
      {canViewAuditLogs && (
        <div className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-5 space-y-3">
          <h2 className="text-base font-bold text-stone-900">Audit Log Aktivitas (Semua Role)</h2>
        {logs.length === 0 ? (
          <p className="text-xs text-stone-500">Belum ada catatan aktivitas.</p>
        ) : (
          <div className="divide-y divide-stone-100 max-h-80 overflow-y-auto">
            {logs.slice(0, 50).map((log) => (
              <div key={log.id} className="py-2 text-xs flex flex-wrap justify-between gap-2">
                <div>
                  <span className="font-bold text-stone-900">{log.action}</span>{' '}
                  <span className="text-stone-500">oleh {log.actor_email}</span>
                </div>
                <span className="text-stone-400">{formatJakartaDateTime(log.created_at)} WIB</span>
              </div>
            ))}
          </div>
        )}
      </div>
      )}
    </div>
  );
}
