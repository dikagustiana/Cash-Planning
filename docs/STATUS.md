# STATUS — Kas Grup

Diperbarui mandor (Opus) tiap gelombang.

## Menunggu pemilik (Dika)
1. **Buat proyek Supabase** di akun pilihan Dika dan terapkan migrasi (`supabase db push`) — langkah di `docs/PASANG.md`. Mandor tidak membuat proyek cloud, tidak menaruh kunci.
2. **Buat pengguna pertama sebagai Pemilik** (SQL di PASANG §2) dan pengguna per PT.
3. **Muat angka asli dari laptop** lewat layar Impor awal (templat XLSX/JSON). Angka asli tidak pernah masuk repo.
4. **Hosting aplikasi web** — usul Vercel; belum di-deploy.
5. **Jawaban bagian 8** — mandor sudah memutuskan sementara (docs/KEPUTUSAN.md bagian A); semuanya bisa diubah di Pengaturan/Dana Pusat. Yang paling perlu ditinjau: saldo minimum per PT, cadangan 30% s.d. W4, bentuk & bunga dana per PT, ambang aging.
6. **Isi `alat/larangan.txt`** di laptop (nama asli yang dilarang masuk repo) dan jalankan `node alat/pindai.mjs`.
7. Repo: pekerjaan dibangun di `dikagustiana/Cash-Planning` (bukan `kas-grup` — repo itu tidak tersedia di sesi). Pindahkan bila perlu.

## Keadaan
Lihat `docs/HASIL.md` untuk bukti uji dan `docs/RANCANGAN-LEBIH.md` tabel penutup.
