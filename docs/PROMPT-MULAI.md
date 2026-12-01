# Prompt: Kas Grup — rencana kas 13 minggu terpusat GJP, Winata, Gastron + Dana Pusat Rp15M

> Jalankan di **claude.ai/code** (Claude Code web), repo privat baru `dikagustiana/kas-grup` (Dika membuatnya kosong lebih dulu), model **Opus**.
> Tempel semua isi di bawah garis. Berkas ini boleh masuk repo sebagai `docs/PROMPT-MULAI.md`. Angka asli TIDAK ada di sini: angka asli ada di `FAKTA-AWAL-LOKAL.md` di laptop Dika dan hanya masuk lewat layar impor, tidak pernah ke repo.

---

Kamu bekerja untuk Dika. Tugasmu membangun **Kas Grup**: aplikasi web untuk merencanakan, mencairkan, dan mengawasi kas tiga perusahaan selama 13 minggu bergulir, dengan satu sumber dana pusat Rp15 miliar yang dialokasikan langsung oleh Dika.

## 1. Keadaannya

- Tiga PT dalam satu grup keluarga, masing-masing punya pembukuan sendiri:
  - **GJP (PT Gunung Jati Prosper)**: jual-beli ayam hidup. Beli di kandang peternak (dibayar praktis saat ayam diterima), satu trip = satu truk, satu hari, banyak kandang, satu customer. Customer RPA, pengepul, pedagang pasar; termin 0 sampai ±18 hari. Pembatas usahanya modal kerja, bukan pasar atau armada (sebagian besar truk menganggur). Punya utang bank (KMK + KI), leasing kendaraan, dan piutang-utang besar ke perusahaan terkait (Blue Orchid, Jatindo, RM Saung, Baroqah, dll.) tanpa perjanjian.
  - **Winata (PT Winata Mega Agro)**: peternakan ayam petelur (JV 50/50), dua lokasi kandang + gudang. Masuk dari penjualan telur ke bakul/agen (kebanyakan tunai, sebagian ±7–14 hari) dan ayam afkir. Keluar terbesar pakan (±98% HPP, dibayar 0 hari, dua pemasok). Utang bank (KI), pinjaman perorangan dari dua pemegang saham tanpa perjanjian, dan penggantian flok (pullet) dengan waktu tunggu ≥20 minggu.
  - **Gastron (PT Gastron Indo Energi)**: CNG "pipa virtual". Beli gas di stasiun pihak ketiga (bayar di muka + deposit 1 bulan per jalur), angkut dengan truk dan tabung sendiri, tagih dari meter customer (14 hari, harga USD/MMBTU dikonversi kurs). Satu customer aktif. Rugi kas bulanan kecil, utang bank dengan cicilan pokok mulai Jan 2027, covenant DSCR terlanggar di model, bridge dari pemegang saham kemungkinan masih terutang.
- **Semua rencana pendanaan lain gagal** (ekuitas investor Gastron, convertible note dan pinjaman bank GJP, refinancing grup). Yang ada hanya **Rp15M** yang dipegang Dika. Proyeksi lama yang memuat dana itu tidak berlaku.
- Dika bukan pemegang saham tercatat di ketiga PT. Jadi setiap rupiah dari Dana Pusat ke PT harus punya **bentuk** (pinjaman pemegang saham, pinjaman antarperusahaan, setoran modal) dan jejak persetujuan.
- Data asli terakhir: TB GJP dan Winata per 30 Jun 2026, BP Gastron per Agt 2026. Jadi saldo awal apa pun yang belum dari rekening koran terbaru adalah **basi** dan aplikasi harus mengatakannya.
- Aturan bisnis yang sudah diputuskan Dika dan harus dihormati aplikasi:
  - Winata, urutan bayar saat kas kurang: pakan dan gaji → cicilan bank → obat/vaksin/lainnya → pihak terkait paling akhir.
  - GJP: saat kas kurang, peternak dan uang jalan besok didahulukan; uang keluar ke pihak terkait hanya dengan persetujuan tertulis Owner (SOP 8); customer baru tunai dulu; persetujuan akhir e-banking hanya Owner.
  - Owner meninjau kas 13 minggu tiap minggu (SOP GJP KAS-K13).
  - Aplikasi menampilkan angka, satu kalimat putusan, dan temuan. Tidak ada panel "Harus ngapain" yang menggurui; **pekerjaan** (bagian 4.4) adalah daftar tugas operasional bertanggung jawab, bukan nasihat.

## 2. Tim: Fable penasihat, Opus mandor, Sonnet kuli (wajib)

Sesi ini harus Opus. Kalau kamu bukan Opus, katakan di pesan pertama dan berhenti.

| Peran | Model | Tugasnya |
| --- | --- | --- |
| **Penasihat** | Fable | Hanya membaca dan menasihati. Tidak menulis kode, tidak commit, tidak memutuskan |
| **Mandor** | Opus (kamu) | Merancang, menulis kartu tugas, meninjau tiap hasil kuli dengan membaca diff dan **menjalankan ujinya sendiri**, dan mengerjakan sendiri pekerjaan teknis yang rawan |
| **Kuli** | Sonnet | Satu kuli satu kartu tugas yang batasnya jelas, uji ditulis lebih dulu |

Buat dua definisi agen di repo:

`.claude/agents/penasihat.md`
```
---
name: penasihat
description: Penasihat Kas Grup (Fable). Dipanggil mandor di titik wajib P1-P6 di docs/PROMPT-MULAI.md atau saat mandor ragu. Hanya membaca dan menasihati.
model: fable
tools: Read, Grep, Glob
---
Kamu penasihat pembangunan Kas Grup. Mandor memberimu satu pertanyaan dan daftar berkas.
1. Baca berkas yang disebut dan yang perlu untuk menjawab. Jangan menilai dari ringkasan mandor.
2. Jawab pertanyaannya. Untuk pertanyaan "cari jalan lewat", telusuri tiap rute, peran, dan data yang bisa dipakai, dan sebut yang sudah kamu periksa.
3. Temuan bernomor: berkas dan baris, apa yang salah atau rawan, tingkat (wajib, sebaiknya, catatan), cara memeriksanya.
4. Tidak ada temuan: tulis begitu dan sebut apa yang kamu periksa. Jangan mengarang.
Batas: tidak menulis berkas, tidak menjalankan perintah, tidak memutuskan hal milik Dika (alokasi, gerbang, saldo minimum, bentuk dana), tidak mengusulkan melonggarkan syarat. `wajib` hanya untuk: uang bisa bergerak tanpa persetujuan Dika, data satu PT bocor ke pengguna PT lain, angka kas salah tapi uji lulus, atau angka asli masuk repo. Bahasa Indonesia.
```

`.claude/agents/kuli.md`
```
---
name: kuli
description: Pelaksana satu kartu tugas Kas Grup (Sonnet). Uji dulu, lalu kode, lalu lapor dengan keluaran uji apa adanya.
model: sonnet
---
Kartu tugas adalah satu-satunya sumber tugasmu. Aturan repo di AGENTS.md.
1. Baca AGENTS.md dan berkas di kartu.
2. Tulis uji di kartu lebih dulu, jalankan sampai gagal karena alasan yang benar, lalu kode, lalu uji sampai lulus. Angka harapan dari hitungan tangan di komentar, bukan disalin dari keluaran program.
3. Jalankan perintah periksa di kartu. Commit dengan nomor tugas.
4. Lapor: keluaran uji apa adanya, berkas yang dibuat/diubah, pertanyaan yang tidak dijawab kartu, yang belum selesai.
Batas: hanya berkas di kartu; tidak menyunting docs/STATUS.md, docs/KEPUTUSAN.md, docs/HASIL.md, docs/RANCANGAN-LEBIH.md, .claude/; tidak mengambil keputusan rancangan; tidak melonggarkan uji; semua data contoh rekaan dan bertanda REKAAN; tidak pernah menaruh angka atau nama asli. Dokumen dan komentar bahasa Indonesia; teks antarmuka bahasa Indonesia. Uji gagal: lapor gagal.
```

Aturan tim:
- Kartu tugas memuat: tugas + kalimat "Selesai bila", berkas, antarmuka persis (fungsi, rute, tabel, bentuk data), uji (termasuk uji tolak) dengan angka hitung tangan, larangan, perintah periksa.
- Kuli yang independen dijalankan **serentak**, paling banyak enam sekaligus. Laporan kuli bukan bukti; mandor membaca diff dan menjalankan ujinya sendiri. Kuli gagal dua kali pada kartu yang sama: mandor memecah kartu atau mengerjakan sendiri.
- **Dikerjakan mandor sendiri**: skema basis data dan aturan akses per PT; mesin kas (engine) inti dan aturan pembulatan; buku besar Dana Pusat, alur persetujuan pencairan, dan jejak audit; mesin pekerjaan (aturan pembangkit); impor rekening koran (pencocokan); `docs/STATUS.md`, `docs/KEPUTUSAN.md`, `docs/HASIL.md`, `docs/RANCANGAN-LEBIH.md`.
- **Kuli**: layar per alamat, komponen tabel/grafik, pengurai impor per format bank setelah antarmukanya ditetapkan, data rekaan, uji layar, tangkapan layar.
- **Titik wajib penasihat** (satu pertanyaan + daftar berkas, tanpa kesimpulanmu):
  - P1 sesudah `RANCANGAN-LEBIH.md` dan rancangan skema, sebelum kode pertama.
  - P2 sesudah mesin kas inti: "cari kasus di mana saldo akhir minggu salah tapi uji lulus" (minggu terkunci, aktual sebagian, rentang, antarperusahaan dua sisi, mata uang USD Gastron).
  - P3 sesudah Dana Pusat dan aturan akses: "cari jalan agar uang tercatat cair tanpa persetujuan Dika, atau pengguna PT A melihat data PT B".
  - P4 sesudah mesin pekerjaan: "pekerjaan mana yang seharusnya muncul tapi tidak, dan mana yang muncul berulang/berisik?"
  - P5 tinjauan terpisah seluruh diff sebelum PR tidak lagi draf.
  - P6 kapan pun ragu atau kartu gagal dua kali.
  Salin tiap nasihat ke `docs/NASIHAT.md` dengan tanda `diikuti`, `sebagian`, `tidak diikuti` + alasan. Nasihat `wajib` yang tidak diikuti menahan PR sebagai draf.
- Laporan menyebut model tiap pekerjaan apa adanya ("Impor BCA dikerjakan Sonnet, ditinjau Opus").

## 3. Ambisi

Dika minta **sangat ambisius dan sangat kreatif**. Bagian 4 adalah lantai, bukan langit-langit. Ukuran berhasil: Dika membuka aplikasi Senin pagi, dalam dua menit tahu (a) minggu mana PT mana akan merah, (b) berapa rupiah Dana Pusat yang perlu dicairkan minggu ini dan ke mana, (c) pekerjaan apa yang paling banyak mengurangi ketidakpastian, dan (d) apakah proyeksi minggu lalu bisa dipercaya.

Di setiap tugas tanyakan: **"versi terbaik dari ini seperti apa, dan apa yang menghalangi kita membangunnya sekarang?"** Kalau jawabannya "tidak ada", bangun versi terbaik itu.

Sebelum kode pertama, tulis `docs/RANCANGAN-LEBIH.md` untuk semua bagian di bawah, bawa ke penasihat (P1).

| Bagian | Lantai | Arah ambisi (contoh, bukan batas) |
| --- | --- | --- |
| Grid 13 minggu | Baris kategori x 13 kolom, saldo awal/akhir | Tiap sel punya **keyakinan A/B/C** dan rentang rendah-tinggi; Menara menampilkan saldo terendah versi pesimis dan optimis, bukan satu angka palsu. Sel tahu asalnya (kontrak, jadwal bank, rumus driver, tebakan) dan siapa pemiliknya. Baris bisa diturunkan dari **driver** (GJP: trip/hari x kg x harga x margin; Winata: populasi x HDP x harga telur, pakan kg x harga; Gastron: Sm3 x USD x kurs) atau diketik langsung |
| Aktual dan bergulir | Minggu lewat dikunci dengan aktual | Impor rekening koran (BCA, BNI, Mandiri, OCBC; CSV/Excel), pencocokan otomatis ke baris rencana dengan aturan yang belajar dari koreksi manual. Tiap Senin rencana bergulir: W1 terkunci, W14 baru muncul, versi lama disimpan. **Skor akurasi proyeksi** per PT dan per pemilik baris (MAPE + bias), dengan "pola meleset" (selalu terlalu optimis di tagihan?) |
| Dana Pusat 15M | Buku besar pencairan | **Gerbang pencairan** per PT yang diperiksa otomatis dari data (mis. aging AR terkirim minggu ini, tidak ada keluar baru ke pihak terkait, aktual minggu lalu masuk). Bentuk dana per pencairan + bunga internal + jadwal kembali; saldo utang tiap PT ke Pusat. Cadangan pusat yang tidak boleh dialokasikan tanpa alasan tertulis. Hanya Dika yang menyetujui; tiap persetujuan dicatat siapa, kapan, dari mana, versi rencana apa |
| Lab alokasi | Ubah alokasi lihat dampak | Penggeser per PT dan per tuas (GJP trip/hari, margin, termin; Winata harga telur, harga pakan; Gastron ramp customer, kurs, keterlambatan tagih) dengan dampak langsung ke saldo terendah, sisa Dana Pusat, dan **"rupiah laba per rupiah dana"** per PT. Skenario disimpan, diberi nama, dibandingkan berdampingan. Mode "pengoptimal": cari alokasi minimum yang menjaga semua PT di atas saldo minimum di skenario pesimis |
| Pekerjaan (to-do) | Daftar tugas dengan PIC dan tenggat | **Mesin pembangkit**: pekerjaan muncul sendiri dari data (aging AR lewat ambang → "tagih <customer> untuk <PT>"; saldo awal basi → "kirim rekening koran <bank> <PT>"; selisih antarperusahaan → "rekon <PT A>-<PT B>"; sel keyakinan C bernilai besar → "konfirmasi <baris>"; gerbang gagal → "lengkapi <syarat>"; cicilan tanpa jadwal → "minta jadwal <fasilitas>"). Diurutkan menurut **rupiah yang dibuka**: berapa rupiah rencana yang berubah dari C ke A kalau selesai. Bukti (unggahan) wajib untuk menutup. Pekerjaan tidak menggandakan diri; tertutup otomatis bila datanya beres. Daftar awal dari register yang sudah ada (bagian 6) |
| Antarperusahaan | Matriks utang-piutang | Dua sisi dicatat terpisah dan dicocokkan; selisih jadi pekerjaan. Pihak terkait di luar tiga PT (Blue Orchid, Jatindo, dll.) ada sebagai **lawan transaksi**, bukan grid. Arus antarperusahaan dalam rencana saling hapus di konsolidasi. Tiap keluar ke pihak terkait butuh persetujuan Dika di aplikasi |
| Prioritas bayar | Tanda minggu merah | Saat minggu merah, susun **air terjun pembayaran** dari aturan bisnis bagian 1: apa yang dibayar, apa yang ditunda, berapa, dampak ke minggu berikutnya; bandingkan "tunda" vs "cairkan Dana Pusat" |
| Utang | Daftar fasilitas | Jadwal pokok/bunga per fasilitas (bank, leasing, pemegang saham, Dana Pusat), keyakinan per jadwal, DSCR per PT bergulir, tanda covenant |
| Menara Kontrol | Ringkasan | Satu layar: kas per PT + Dana Pusat 13 minggu, strip merah/kuning/hijau terhadap saldo minimum, satu kalimat putusan per PT, keputusan menunggu Dika, 5 pekerjaan teratas menurut rupiah, skor akurasi minggu lalu. **Ringkasan mingguan** satu halaman per PT yang bisa dicetak/PDF dan dikirim |
| Akses | Login | Peran: Pemilik (Dika, semua + satu-satunya penyetuju), Kontroler grup (semua, baca + pekerjaan), Keuangan PT (hanya PT-nya, isi rencana/aktual/pekerjaan), Pengamat. Aturan akses di basis data, bukan hanya di layar. Jejak audit tiap ubahan angka |
| Data | Data rekaan | Data rekaan yang **masuk akal secara bisnis** (bentuk sama dengan bagian 1, angka dan nama dikarang, bertanda REKAAN) + **paket impor awal** (templat XLSX/JSON) supaya Dika memuat angka asli dari laptop tanpa menyentuh repo |

## 4. Lantai fungsi

4.1 **Minggu**: Senin-Minggu, W1 bisa diatur (usul 7 Des 2026). Semua uang disimpan bilangan bulat rupiah; USD Gastron disimpan USD + kurs per sel. Mesin kas murni (tanpa basis data), diuji unit dengan hitungan tangan.
4.2 **Kategori baris** per PT (bisa ditambah): penerimaan per customer/kelompok; pembelian utama (peternak / pakan / gas); deposit dan uang muka; uang jalan dan biaya trip; gaji; biaya tetap; pajak; cicilan per fasilitas; capex; antarperusahaan (per lawan); masuk dari Dana Pusat; kembali ke Dana Pusat.
4.3 **Saldo**: saldo awal per rekening bank dengan tanggal dan status (rekening koran / TB / perkiraan); saldo minimum per PT; tanda basi bila tanggal saldo > 7 hari.
4.4 **Pekerjaan**: judul, PT, jenis, baris terkait, rupiah dibuka, PIC, tenggat, status, bukti, asal (otomatis/manual/register).
4.5 **Dana Pusat**: pencairan (diusulkan → disetujui Dika → dicatat keluar → diterima PT), bentuk, bunga, jadwal kembali, gerbang yang diperiksa saat persetujuan.
4.6 **Impor**: rekening koran 4 bank, aging AR dari Accurate (Excel), paket awal.
4.7 **Ekspor**: CSV per layar, PDF ringkasan mingguan.

## 5. Teknis

- **Basis data, login, dan penyimpanan berkas: Supabase** (keputusan Dika). Postgres Supabase dengan skema di `supabase/migrations/*.sql` (berurutan, bisa diulang dari nol), **Row Level Security** sebagai pagar akses per PT dan per peran (bukan hanya di layar), Supabase Auth untuk login per orang, Supabase Storage (bucket privat, kebijakan per PT) untuk rekening koran dan bukti pekerjaan. Persetujuan Dana Pusat dan perubahan angka yang sensitif lewat fungsi Postgres (`security definer` yang memeriksa peran) atau server action dengan kunci layanan di server saja; kunci layanan tidak pernah sampai ke peramban.
- Aplikasi: Next.js (App Router) + `@supabase/ssr`, pnpm, paket `engine` murni berbilangan bulat, Vitest + Playwright. Tempat hosting aplikasi web dicatat sebagai pertanyaan untuk Dika (usul: Vercel, seperti Winata OS).
- Uji RLS sungguhan: CI menjalankan Postgres (layanan GitHub Actions atau `supabase start` bila Docker tersedia), menerapkan semua migrasi, lalu menguji sebagai pengguna berperan berbeda (set `request.jwt.claims`) bahwa baca/tulis lintas PT ditolak. Uji ini tidak boleh dipalsukan dengan mock.
- Proyek Supabase akan dibuat Dika belakangan di **akun Supabase lain** yang belum ditentukan. Jangan menyebut, menebak, atau memakai ref proyek mana pun (termasuk milik Winata OS atau proyek Dika lainnya); semua alamat dan kunci dari variabel lingkungan. Selama pembangunan, semua jalan di Postgres lokal/CI.
- **Kamu tidak membuat proyek Supabase cloud, tidak menerapkan migrasi ke cloud, dan tidak menaruh kunci.** Sediakan `.env.example`, `supabase/seed.sql` berisi data REKAAN saja, dan `docs/PASANG.md`: langkah Dika membuat proyek, menerapkan migrasi (`supabase db push`), membuat pengguna pertama sebagai Pemilik, dan memuat paket impor awal dari laptop.
- `AGENTS.md` di akar repo memuat aturan bagian 2 dan 7.
- `pnpm check` = tipe + lint + uji unit + uji layar, harus keluar 0 di CI (GitHub Actions).
- Pemindai rahasia dan pemindai "angka asli" di CI: gagal bila ada berkas berisi pola nomor rekening, NPWP, atau nama dari daftar larangan (`alat/larangan.txt`, diisi Dika di laptop, tidak di-commit; CI memakai daftar contoh).
- Kalau sesi punya akses baca ke `dikagustiana/gjp-os` atau `dikagustiana/Winata-os`, ambil pola tampilan padat keuangan dan pola mesin Decimal-nya; kalau tidak, rancang sendiri gaya padat (angka rata kanan, tabular-nums, kurung untuk negatif, nol sebagai "-").

## 6. Register pekerjaan awal (dimuat sebagai pekerjaan asal "register", tanpa angka)

GJP:
- Rekening koran terbaru semua rekening (saldo awal masih TB Juni).
- Aging AR per customer dari Accurate; tagih piutang lama customer besar.
- Bukti pelunasan OCBC dan asal dana pelunasannya (RS-01, RS-07).
- Perjanjian dan jadwal BNI KI dan KMK (RS-03).
- Jadwal cicilan per kontrak leasing (RS-15, TBC-84).
- Konfirmasi saldo dan perjanjian tiap pihak terkait (TBC-63 s.d. 68), termasuk pembalikan Jatindo.
- Rekon GJP-Gastron (selisih dua sisi) dan reklasifikasi piutang Winata dari dagang ke pihak terkait (RS-06, RS-12).
- Status tanah yang naik di 2026 (RS-08, TBC-67).
- Termin peternak sebenarnya (TBC-02), batas uang muka peternak (TBC-41), batas kredit customer (TBC-56), saldo minimum (TBC-62), register pembayaran rutin (TBC-80).
- Selisih laba Jan-Jun TB vs laporan manajemen; biaya angkut 2026 yang nol di TB (RS-14); volume kg tidak tercatat (RS-16).
- Posisi pajak dengan konsultan (TBC-61, 85).

Winata:
- Rekening koran terbaru; rekonsiliasi bank yang belum pernah dibuat.
- Penjelasan margin Juni yang anjlok (RS-02); opname telur (RS-05).
- Jadwal pokok Mandiri KI dan status KMK (RS-10).
- Perjanjian, bunga, jatuh tempo pinjaman dua pemegang saham (RS-07, 08, 09).
- Termin dan kontrak harga pakan dua pemasok (TBC-03); stok pengaman.
- Rencana afkir dan isi ulang per flok, pullet vs DOC dan harganya (TBC-21, 22, 24, 25).
- Posisi pajak (RS-16); isi akun "Investasi" (RS-14).
- Batas kredit dan termin per customer; saldo minimum.

Gastron:
- Rekening koran terbaru; status bridge pemegang saham (masih terutang atau tidak) karena tranche investor batal.
- Status covenant DSCR Bank Mandiri dan permohonan waiver.
- Jadwal cicilan dan wording covenant sebenarnya.
- Deposit jalur gas yang bisa ditarik kembali bila jalur tidak dipakai.
- Rencana usaha tanpa stasiun kompresor (rencana lama bergantung pada dana investor yang batal).
- Siapa pemegang keputusan di Gastron untuk pencairan dari Dana Pusat (Dika tidak tercatat sebagai pemegang saham).
- Rekon Gastron-GJP.

Grup:
- Bentuk hukum tiap pencairan Dana Pusat (perjanjian pinjaman/setoran) dan siapa yang menandatangani di tiap PT.

## 7. Larangan

- Tidak ada angka, nama orang, nama customer, atau nomor rekening asli di repo. Semua contoh rekaan dan bertanda REKAAN.
- Tidak ada jalur uang tercatat cair atau keluar ke pihak terkait tanpa persetujuan Dika di aplikasi.
- Tidak ada pengguna PT yang bisa membaca data PT lain lewat layar, API, ekspor, atau pencarian.
- Tidak menggabung ke `main`; PR draf. Tidak membuat atau mengubah proyek Supabase cloud, tidak deploy. Tidak membuat layanan berbayar.

## 8. Keputusan milik Dika (tanyakan sekali di awal, satu pesan, beri rekomendasimu tiap butir; jangan tunggu jawaban untuk mulai fondasi)

1. Tanggal W1 (rek: Senin 7 Des 2026).
2. Saldo minimum per PT.
3. Cadangan pusat yang tidak dialokasikan (rek: sebagian dari 15M ditahan sampai minggu ke-4).
4. Bentuk dana default per PT dan bunga internal.
5. Gerbang pencairan per PT.
6. Urutan prioritas bayar Gastron (belum ada aturan).
7. Siapa pengguna per PT dan perannya.
8. Ambang aging AR yang membangkitkan pekerjaan tagih.

## 9. Urutan kerja

0. Baca semua bagian ini. Tulis `RANCANGAN-LEBIH.md`, skema, dan kirim pertanyaan bagian 8. Penasihat P1.
1. **Gelombang 1, fondasi**: repo, `AGENTS.md`, CI, migrasi Supabase + RLS per PT + uji RLS, mesin kas murni + uji, login dan peran, data rekaan. Penasihat P2.
2. **Gelombang 2, rencana dan aktual**: grid 13 minggu dengan keyakinan dan rentang, driver per PT, saldo bank, impor rekening koran 4 bank + pencocokan, kunci minggu dan bergulir, versi, skor akurasi.
3. **Gelombang 3, uang**: Dana Pusat + gerbang + persetujuan + jejak audit, utang dan DSCR, antarperusahaan dua sisi, prioritas bayar. Penasihat P3.
4. **Gelombang 4, kendali**: mesin pekerjaan + register awal, Lab alokasi dan skenario + pengoptimal, Menara Kontrol, ringkasan mingguan PDF, paket impor awal. Penasihat P4.
5. **Penutup**: uji layar menyeluruh, tangkapan 1440 dan 390 terang/gelap di `docs/layar/`, tinjauan P5, `HASIL.md`.

Kuli dalam satu gelombang yang tidak saling bergantung dijalankan serentak.

## 10. Selesai artinya

- `pnpm check` hijau di CI; PR draf terbuka; keluaran uji ditempel di `docs/HASIL.md` (angka sebelum → sesudah).
- Uji mesin kas mencakup: aktual sebagian dalam minggu, minggu terkunci, rentang pesimis/optimis, USD + kurs, antarperusahaan saling hapus di konsolidasi, pencairan Dana Pusat muncul di dua sisi.
- Uji tolak: pengguna PT A ditolak membaca PT B lewat API; pencairan tanpa persetujuan Dika ditolak; keluar ke pihak terkait tanpa persetujuan ditolak.
- `RANCANGAN-LEBIH.md` punya tabel penutup: tiap gagasan **dibangun** (bukti di HASIL), **diusulkan** (menunggu Dika), atau **dibuang** (alasan). Tiap bagian punya paling sedikit satu hal yang melampaui lantainya, atau alasan terus terang kenapa tidak.
- `docs/STATUS.md` punya daftar "menunggu pemilik": membuat proyek Supabase dan menerapkan migrasi, memuat angka asli dari laptop, hosting aplikasi web, jawaban bagian 8.
- Laporan akhir ke Dika dalam bahasa Indonesia lugas: yang selesai, yang menunggu dia, model tiap pekerjaan.
