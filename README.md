# Takoyaki Sultan — Jagakarsa, Jakarta Selatan (Live Production POS & Storefront)

Aplikasi pemesanan online (`/`), kasir POS walk-in, dan manajemen antrian digital (`/admin`) berbasis **Vite + React + TypeScript + Tailwind CSS + Supabase** dengan **100% Live Cloud Persistence** (tanpa mode demo/mock data).

## 1. Persiapan Supabase (Wajib)

1. Buat project baru di [Supabase](https://supabase.com).
2. Buka **SQL Editor** di dashboard Supabase, lalu jalankan seluruh isi file [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql).
   - Migrasi ini membuat 12 tabel inti, fungsi RPC atomik `create_live_order`, `attach_payment_proof`, `get_live_queue_board`, `lookup_customer_order`, RLS policies, storage buckets (`menu-images` & `payment-proofs`), serta mengaktifkan Supabase Realtime.
3. Buat akun Admin/Kasir resmi di **Authentication → Users → Add User** (Email & Password).

## 2. Menjalankan Secara Lokal

1. Salin `.env.example` menjadi `.env`:
   ```bash
   cp .env.example .env
   ```
2. Isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` dari **Project Settings → API** di Supabase.
3. Jalankan aplikasi:
   ```bash
   npm install
   npm run dev
   ```
4. Buka:
   - Storefront Pelanggan: `http://localhost:5173/`
   - Admin & Kasir POS: `http://localhost:5173/admin`

## 3. Deploy ke GitHub Pages / Vercel / Netlify

### GitHub Pages (Otomatis via GitHub Actions)
1. Buka **Settings → Secrets and variables → Actions** di repositori GitHub Anda.
2. Tambahkan repository secrets:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. Buka **Settings → Pages → Source**, pilih **GitHub Actions**.
4. Push ke branch `main` atau `master`; workflow `.github/workflows/deploy-pages.yml` akan otomatis mengatur `VITE_BASE_PATH` dan membuat `404.html` untuk SPA routing `/admin`.

### Vercel / Netlify
- **Vercel:** Hubungkan repo, tambahkan Environment Variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`), `vercel.json` sudah menangani SPA routing.
- **Netlify:** Hubungkan repo, tambahkan Environment Variables, `netlify.toml` sudah menangani SPA routing.
