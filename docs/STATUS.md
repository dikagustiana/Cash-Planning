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
Semua gelombang 1–4 dan penutup selesai: mesin 154, RLS 66 (Postgres sungguhan), data 40, web 39, uji layar 44 lulus; CI GitHub hijau. Tangkapan 1440/390 terang/gelap di `docs/layar/`. Bukti di `docs/HASIL.md`, tabel penutup di `docs/RANCANGAN-LEBIH.md`, nasihat P1–P5 di `docs/NASIHAT.md`.

Cabang: pekerjaan awal di `claude/compassionate-cannon-65ptag` (PR #1); penutup dilanjutkan di `claude/gallant-goldberg-avyxq5` setelah sesi pertama terputus, berbasis commit terakhir cabang itu.
