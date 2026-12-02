# Zyvora Enterprise ERP

Full-stack Enterprise ERP application (React + Vite + Express + Better Auth + PostgreSQL/Supabase + Cloudflare R2).

## Menjalankan Secara Lokal

1. Salin `.env.example` menjadi `.env`, lalu isi kredensial Supabase, `DATABASE_URL`, R2, dan `BETTER_AUTH_SECRET`.
2. Instal dependensi:
   ```bash
   npm install
   ```
3. Jalankan server pengembangan (port 3000):
   ```bash
   npm run dev
   ```

## Deploy Aman dari GitHub (Cloud Run / Railway / Render / VPS)

1. Pastikan file `.env`, `server/data/`, dan `server/uploads/` **tidak** ikut ter-commit ke GitHub (sudah diatur di `.gitignore`).
2. Hubungkan repositori GitHub ke layanan hosting pilihan Anda (**Cloud Run**, **Railway**, **Render**, atau **VPS Docker** menggunakan `Dockerfile` yang tersedia).
3. Masukkan seluruh Environment Variables dari `.env` ke dashboard hosting dengan `NODE_ENV=production`, `APP_URL=https://erp.zyvora.my.id`, `BETTER_AUTH_URL=https://erp.zyvora.my.id`, dan `BETTER_AUTH_SECRET` acak minimal 32 karakter.
4. Untuk custom domain via **Cloudflare**:
   - Tambahkan record `CNAME` & `TXT` sesuai panduan di menu **Platform → Manajemen Tenant → Domain**.
   - Jika origin memakai **Cloud Run (`*.run.app`)**, pasang rute **Cloudflare Worker** (`erp.zyvora.my.id/*`) menggunakan script Worker yang tersedia di halaman konfigurasi domain agar header `Host` dan `X-Zyvora-Host` diteruskan dengan benar.
