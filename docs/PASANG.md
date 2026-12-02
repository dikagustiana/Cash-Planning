# Memasang Kas Grup (untuk Dika)

Aplikasi berjalan tanpa Supabase dalam **mode demo** (data REKAAN). Langkah di bawah membuatnya memakai data sungguhan. Tidak ada kunci atau ref proyek di repo; semuanya variabel lingkungan.

## 1. Buat proyek Supabase (akun yang Dika pilih)
1. Buat proyek baru di dasbor Supabase. Catat: URL proyek dan kunci `anon`. Kunci `service_role` **tidak dipakai** aplikasi — jangan disalin ke hosting/laptop tim.
2. Dasbor → Authentication → Providers/Settings: **matikan pendaftaran publik** (sign-ups), dan **nyalakan MFA** untuk akun Pemilik. Pemegang kunci layanan atau akun Pemilik bisa menyetujui pencairan; jaga keduanya.
3. Pasang Supabase CLI di laptop, lalu dari akar repo:
```bash
supabase login
```
```bash
supabase link --project-ref <ref-proyek-Dika>
```
```bash
supabase db push
```
`db push` menerapkan `supabase/migrations/*.sql` berurutan (0001–0012): skema, RLS, fungsi persetujuan, pemicu penjaga, bucket penyimpanan `rekening-koran` & `bukti` (privat).
**Jangan** menjalankan `supabase/seed.sql` di proyek sungguhan — itu data REKAAN untuk uji lokal.

## 2. Buat pengguna pertama sebagai Pemilik
1. Dasbor → Authentication → Users → *Add user* (surel + kata sandi) untuk Dika.
2. Dasbor → SQL Editor (berjalan sebagai pemilik basis data — satu-satunya jalan mengatur peran Pemilik):
```sql
insert into public.anggota (user_id, nama, peran)
select id, 'Dika', 'pemilik' from auth.users where email = '<surel-dika>';
```
3. Pengguna lain (kontroler, keuangan PT, pengamat): buat di Authentication, lalu dari SQL Editor atau sebagai Pemilik di aplikasi:
```sql
insert into public.anggota (user_id, nama, peran) select id, '<nama>', 'keuangan_pt' from auth.users where email = '<surel>';
insert into public.anggota_pt (user_id, pt_id) select id, 'GJP' from auth.users where email = '<surel>';
```
Hanya satu Pemilik yang diizinkan basis data.

## 3. Jalankan aplikasi web
```bash
cp apps/web/.env.example apps/web/.env.local
```
Isi `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Kunci `service_role` tidak diperlukan aplikasi (semua baca/tulis memakai sesi pengguna supaya RLS berlaku). Bila dua variabel itu kosong, build produksi **menolak berjalan** (tidak diam-diam jatuh ke mode demo). Mode demo di produksi hanya bila `KAS_MODE=demo` diset sadar, dan mode itu menolak paket angka asli.
```bash
pnpm install
```
```bash
pnpm --filter @kas/web dev
```
Hosting: usul Vercel (seperti Winata OS) — menunggu keputusan Dika; isi dua variabel yang sama di Vercel.

## 4. Muat angka asli dari laptop (paket impor awal)
1. Masuk sebagai Pemilik → **Impor awal** → unduh templat XLSX atau JSON.
2. Isi di laptop dari berkas sumber (TB, model, rekening koran). Berkas berisi angka asli **tidak pernah** masuk repo (`.gitignore` sudah menolak `paket-asli*` dan `FAKTA-AWAL-LOKAL.md`).
3. Unggah → aplikasi memvalidasi per baris (jalur + pesan) → pratinjau → **Muat**.
4. Isi PT, rekening, saldo awal (status `tb` untuk TB 30 Jun = basi), kategori, fasilitas, jadwal, sel rencana awal, driver, aging, saldo antarperusahaan.
5. Setelah itu: impor rekening koran terbaru per rekening (layar Aktual) — gerbang g1 dan pekerjaan "saldo basi" menutup sendiri.

## 5. Isi daftar larangan di laptop
Buat `alat/larangan.txt` (satu nama asli per baris: customer, pemegang saham, pihak terkait, potongan nomor rekening). Berkas ini di `.gitignore`. Jalankan sebelum commit:
```bash
node alat/pindai.mjs
```

## 6. Uji di laptop (opsional)
Butuh Postgres 16 lokal (`postgres:postgres@localhost:5432`):
```bash
pnpm check
```
