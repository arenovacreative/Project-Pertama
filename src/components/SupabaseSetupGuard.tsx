import { AlertTriangle, Database, Terminal } from 'lucide-react';

interface SupabaseSetupGuardProps {
  title?: string;
  errorMessage?: string | null;
}

export function SupabaseSetupGuard({ title, errorMessage }: SupabaseSetupGuardProps) {
  return (
    <div className="min-h-screen bg-amber-50/50 flex items-center justify-center p-4">
      <div className="max-w-lg w-full bg-white rounded-2xl border border-amber-200 shadow-lg p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-3 text-amber-700">
          <div className="w-11 h-11 rounded-xl bg-amber-100 flex items-center justify-center shrink-0">
            <Database className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-stone-900">
              {title || 'Koneksi Supabase Live Diperlukan'}
            </h1>
            <p className="text-xs text-stone-500">
              Takoyaki Sultan — Jagakarsa (Live Production Mode)
            </p>
          </div>
        </div>

        {errorMessage ? (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        <div className="text-sm text-stone-600 space-y-3 leading-relaxed">
          <p>
            Aplikasi ini berjalan dalam <strong>Live Production Mode</strong> tanpa data dummy atau
            mode demo. Pastikan variabel lingkungan Supabase berikut sudah dikonfigurasi:
          </p>
          <div className="bg-stone-900 text-amber-200 rounded-xl p-4 font-mono text-xs space-y-1 overflow-x-auto">
            <div className="flex items-center gap-2 text-stone-400 mb-1">
              <Terminal className="w-3.5 h-3.5" />
              <span>.env / GitHub Secrets</span>
            </div>
            <div>VITE_SUPABASE_URL=https://&lt;project-id&gt;.supabase.co</div>
            <div>VITE_SUPABASE_ANON_KEY=&lt;anon-key&gt;</div>
          </div>
          <p className="text-xs text-stone-500">
            Jalankan migrasi <code className="bg-stone-100 px-1.5 py-0.5 rounded">supabase/migrations/001_initial_schema.sql</code> di SQL Editor Supabase Anda, lalu muat ulang halaman ini.
          </p>
        </div>
      </div>
    </div>
  );
}
