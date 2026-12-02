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

## Sebelum produksi
1. **Uji ujung-ke-ujung `SumberSupabase` terhadap PostgREST + GoTrue** (sisa P5 #4). Skema, RLS, dan fungsi sudah diuji di Postgres sungguhan; lapisan aplikasi Supabase belum dijalankan terhadap tumpukan Supabase lengkap (CI tanpa Docker). Jalankan sekali di proyek Supabase uji sebelum data asli: masuk sebagai Pemilik → impor awal → setor Dana Pusat → impor rekening koran → usul & setujui pencairan.
2. Sudah ditutup dari daftar P5 sebelumnya: Pemilik membuat PT lewat impor (migrasi 0014), gerbang bawaan + register awal ikut impor PT baru, layar setoran Dana Pusat, `muat()` berurut, minggu belum lewat tidak bisa dikunci (P5 #6), bukti transfer harus ada (P5 #7). Masih terbuka: arus rekening nonaktif (P5 #8, catatan).

## Keadaan
Semua gelombang 1–4 dan penutup selesai: mesin 157, RLS 69 (Postgres sungguhan), data 40, web 44, uji layar 44 lulus. Tiga temuan `wajib` P5 sudah ditutup. Tangkapan 1440/390 terang/gelap di `docs/layar/`. Bukti di `docs/HASIL.md`, tabel penutup di `docs/RANCANGAN-LEBIH.md`, nasihat P1–P5 di `docs/NASIHAT.md`.

Cabang: pekerjaan awal di `claude/compassionate-cannon-65ptag` (PR #1); penutup dilanjutkan di `claude/gallant-goldberg-avyxq5` setelah sesi pertama terputus, berbasis commit terakhir cabang itu.
