# Rancangan lebih — Kas Grup

Tujuan pengukur: Senin pagi, dua menit, Dika tahu (a) minggu mana PT mana merah, (b) berapa Dana Pusat dicairkan minggu ini dan ke mana, (c) pekerjaan apa yang paling banyak mengurangi ketidakpastian, (d) apakah proyeksi minggu lalu bisa dipercaya.

Pertanyaan di tiap bagian: *versi terbaik seperti apa, dan apa yang menghalangi membangunnya sekarang?*

## 0. Bentuk sistem

```
packages/engine   murni TS, bilangan bulat: minggu, uang, kas, driver, dana pusat,
                  akurasi, air terjun, pengoptimal, DSCR, pekerjaan, gerbang, cocok mutasi
supabase/         migrasi (skema + RLS + fungsi security definer), seed REKAAN,
                  uji RLS sungguhan di Postgres (peran authenticated + request.jwt.claims)
apps/web          Next.js 15 App Router, @supabase/ssr, antarmuka SumberData
                  (Supabase | demo REKAAN), layar per alamat
alat/             pemindai rahasia & angka asli, pembuat templat paket impor
```

Model data inti (skema lengkap di `supabase/migrations/`):

- `pt` (GJP, WINATA, GASTRON) + entitas `PUSAT` untuk Dana Pusat.
- `anggota` (pengguna → peran: pemilik / kontroler / keuangan_pt / pengamat) + `anggota_pt` (PT yang boleh diakses). Satu pemilik, dipaksa indeks unik.
- `rekening`, `saldo_awal` (tanggal + status rekening_koran/tb/perkiraan).
- `lawan` (customer, pemasok, bank, pihak terkait, PT grup, PUSAT).
- `kategori` (baris; kelompok, arah masuk/keluar, prioritas bayar, lawan, fasilitas, pemilik baris).
- `versi_rencana` (per PT, per W1; aktif/arsip) → `sel` (kategori × minggu: nilai, rendah, tinggi, keyakinan, asal, USD sen + kurs, persetujuan).
- `driver` (versi × kode driver × parameter JSON) → sel asal `driver`.
- `impor`, `mutasi` (baris rekening koran), `aturan_cocok` (belajar dari koreksi), `kunci_minggu`.
- `aging_ar` (dari Accurate).
- `fasilitas` + `jadwal_fasilitas` (bank, leasing, pemegang saham, Dana Pusat).
- `pusat_setoran`, `pusat_pengaturan` (cadangan), `pencairan` + `pencairan_peristiwa` (jejak) + `pencairan_kembali`.
- `persetujuan_terkait` (izin keluar ke pihak terkait).
- `ic_saldo` (saldo antarperusahaan per sisi).
- `pekerjaan` (kunci unik untuk tidak menggandakan diri, bukti wajib untuk selesai).
- `skenario` (Lab), `audit_log` (pemicu umum pada semua tabel angka).

## 1. Grid 13 minggu

| | |
| --- | --- |
| Lantai | Baris kategori × 13 kolom, saldo awal/akhir |
| Versi terbaik | Tiap sel membawa nilai, rendah, tinggi, keyakinan A/B/C, asal (kontrak/jadwal bank/driver/tebakan/aktual), pemilik baris. Tiga lintasan saldo (dasar/pesimis/optimis). Baris bisa dari driver atau ketik langsung. Klik sel → laci asal: rumus driver dengan angka, siapa terakhir ubah (audit), aktual yang sudah masuk. Warna latar sel = keyakinan (C bergaris), sel aktual dikunci tampak abu. "Peta panas ketidakpastian": baris diurutkan menurut lebar rentang |
| Penghalang | Tidak ada. Dibangun |
| Rentang bawaan | A ±0%, B ±10%, C ±30% bila tidak diisi |

## 2. Aktual dan bergulir

| | |
| --- | --- |
| Lantai | Minggu lewat dikunci dengan aktual |
| Versi terbaik | Impor rekening koran BCA/BNI/Mandiri/OCBC (CSV/Excel) dengan pengurai per bank di balik satu antarmuka `MutasiMentah`. Pencocokan: aturan pola (dipelajari dari koreksi manual: koreksi sekali → aturan baru dengan bobot), lalu kecocokan jumlah ±1% ke sel rencana minggu itu, lalu nama lawan. Tiap mutasi menyimpan "kenapa cocok". Duplikat terdeteksi (tanggal+jumlah+keterangan+saldo). Gulir Senin: versi lama dibekukan, W1 dikunci, W14 baru dari driver atau salin rata-rata 4 minggu. Skor akurasi per PT dan per pemilik baris: MAPE + bias, "pola meleset" (≥3 dari 4 minggu terakhir bias searah >10%) |
| Penghalang | Format ekspor bank asli tidak tersedia di repo (dilarang data asli). Pengurai dibangun dari tata letak umum tiap bank dan diuji dengan berkas REKAAN; penyesuaian kolom dicatat sebagai pekerjaan "kirim contoh ekspor <bank>" |

## 3. Dana Pusat 15M

| | |
| --- | --- |
| Lantai | Buku besar pencairan |
| Versi terbaik | PUSAT sebagai entitas: setoran awal, cadangan terkunci sampai tanggal, pencairan (diusulkan → disetujui Dika → dicatat keluar → diterima PT), bentuk + bunga + jadwal kembali, saldo utang tiap PT ke Pusat beserta bunga berjalan. Gerbang diperiksa otomatis saat persetujuan dan hasilnya dibekukan di peristiwa. Persetujuan mencatat siapa, kapan, dari mana (IP + agen), versi rencana. Pemicu basis data menolak status cair tanpa peristiwa persetujuan oleh Pemilik, termasuk lewat kunci layanan. "Tersedia" = saldo − cadangan − terikat |
| Penghalang | Tanda tangan perjanjian di luar aplikasi: aplikasi hanya menyimpan unggahan perjanjian sebagai bukti, menjadi syarat `dicatat_keluar` bila bentuk pinjaman |

## 4. Lab alokasi

| | |
| --- | --- |
| Lantai | Ubah alokasi lihat dampak |
| Versi terbaik | Penggeser per PT (alokasi) dan per tuas driver (GJP trip/hari, margin, termin; Winata harga telur, harga pakan, HDP; Gastron volume, kurs, keterlambatan tagih). Dampak seketika (mesin jalan di peramban) ke saldo terendah pesimis/dasar, sisa Dana Pusat, dan **rupiah laba per rupiah dana**. **Pengoptimal tertutup**: untuk tiap PT, injeksi minimum per minggu = kenaikan maksimum berjalan dari kekurangan `max(0, minimum − saldo_pesimis[w])` — tepat, bukan coba-coba; bila jumlah melampaui Dana Pusat tersedia, alokasi menurut rupiah laba per rupiah dana lalu urutan keselamatan. Skenario disimpan, diberi nama, dibandingkan berdampingan, dan bisa diubah jadi usulan pencairan sekali klik |
| Penghalang | Tidak ada |

## 5. Pekerjaan

| | |
| --- | --- |
| Lantai | Daftar tugas dengan PIC dan tenggat |
| Versi terbaik | Mesin pembangkit murni `bangkitkanPekerjaan(potret)` → daftar dengan `kunci` stabil. Sinkronisasi: kunci baru dibuat, kunci yang hilang dan asal otomatis → `ditutup_otomatis`, kunci lama tidak digandakan. Aturan: saldo basi, aging lewat ambang, selisih antarperusahaan, sel C besar, gerbang gagal, cicilan tanpa jadwal, mutasi belum cocok, keluar terkait tanpa izin, minggu merah tanpa rencana penutup. Diurutkan menurut **rupiah dibuka** (rupiah rencana yang naik keyakinannya bila selesai). Bukti wajib untuk `selesai` (pemicu basis data). Register awal (bagian 6) dimuat asal `register` |
| Penghalang | Tidak ada |

## 6. Antarperusahaan

| | |
| --- | --- |
| Lantai | Matriks utang-piutang |
| Versi terbaik | Matriks 3×3 + kolom pihak terkait di luar grup sebagai lawan. Dua sisi (`ic_saldo` per pencatat) dicocokkan, selisih → pekerjaan rekon. Arus antarperusahaan rencana dicocokkan per minggu (GJP terima dari Gastron W3 vs Gastron bayar GJP W3) dan selisihnya muncul di konsolidasi. Keluar ke pihak terkait butuh `persetujuan_terkait` dari Pemilik |
| Penghalang | Tidak ada |

## 7. Prioritas bayar

| | |
| --- | --- |
| Lantai | Tanda minggu merah |
| Versi terbaik | Air terjun per minggu merah: kas tersedia = saldo awal + masuk − minimum; bayar menurut `prioritas` (aturan bisnis bagian 1 + keputusan 6 untuk Gastron), sisa ditunda dan **digulir ke minggu berikutnya** (dampak berantai terlihat). Banding berdampingan: "tunda" (berapa ditunda, siapa yang tidak dibayar, berapa minggu) vs "cairkan Dana Pusat" (berapa, kapan) |
| Penghalang | Tidak ada |

## 8. Utang

| | |
| --- | --- |
| Lantai | Daftar fasilitas |
| Versi terbaik | Jadwal pokok/bunga per fasilitas dengan keyakinan per jadwal (perjanjian/model/tebakan), generator jadwal anuitas/pokok tetap untuk yang belum punya jadwal (bertanda C), DSCR bergulir 13 minggu per PT (arus operasi / layanan utang), tanda covenant terhadap ambang. Utang ke Pusat masuk otomatis dari pencairan |
| Penghalang | Jadwal asli tidak ada (register pekerjaan) |

## 9. Menara Kontrol

| | |
| --- | --- |
| Lantai | Ringkasan |
| Versi terbaik | Satu layar: kartu per PT (strip 13 minggu merah/kuning/hijau, saldo terendah pesimis–dasar–optimis, satu kalimat putusan), baris Dana Pusat (tersedia, cadangan, usulan menunggu), keputusan menunggu Dika, 5 pekerjaan teratas menurut rupiah, skor akurasi minggu lalu, peringatan basi. Kalimat putusan dibuat mesin dari angka ("GJP merah di W3 kecuali Rp… dicairkan sebelum Senin 21 Des"). Ringkasan mingguan satu halaman per PT, cetak/PDF |
| Penghalang | Tidak ada |

## 10. Akses

| | |
| --- | --- |
| Lantai | Login |
| Versi terbaik | Peran di basis data; semua tabel RLS dengan fungsi `boleh_baca_pt`/`boleh_tulis_pt`; Storage dengan prefiks `<pt>/`; audit_log pada tiap ubahan angka; satu pemilik dipaksa indeks; fungsi sensitif `security definer` dengan `search_path` terkunci. Uji RLS sungguhan per peran |
| Penghalang | Tidak ada |

## 11. Data

| | |
| --- | --- |
| Lantai | Data rekaan |
| Versi terbaik | Data REKAAN yang bentuknya sama dengan bagian 1 (GJP trip ayam, Winata telur/pakan, Gastron Sm3 × USD × kurs), nama karangan. Paket impor awal: templat JSON + XLSX (sheet per tabel) yang diisi Dika di laptop, divalidasi di layar impor dengan pratinjau dan laporan kesalahan per baris sebelum disimpan |
| Penghalang | Tidak ada |

## Tabel penutup

Status tiap gagasan "versi terbaik" pada akhir pembangunan. **Dibangun** = ada di kode dan diuji (bukti di `docs/HASIL.md`); **diusulkan** = menunggu keputusan atau data Dika; **dibuang** = tidak dibangun, dengan alasan.

| Bagian | Gagasan | Status | Bukti / alasan |
| --- | --- | --- | --- |
| 1 Grid | Sel dengan rendah/tinggi, keyakinan A/B/C, asal, pemilik baris; tiga lintasan saldo | dibangun | `engine/kas.ts`; uji "rentang pesimis/optimis"; uji layar grid |
| 1 Grid | Laci sel: rumus driver, audit, aktual; sel aktual terkunci | dibangun | uji layar "sel berstatus aktual tidak punya form ubah", "panel driver tampil dan tersimpan" |
| 1 Grid | Peta ketidakpastian (urut menurut lebar rentang) | dibangun | kotak "Peta ketidakpastian" di grid (`docs/layar/grid-gjp-*`) |
| 2 Aktual | Pengurai 4 bank di balik `MutasiMentah`, pencocokan aturan → jumlah ±1% → nama lawan, alasan cocok, deteksi ganda lewat `sidik` | dibangun | uji pengurai (engine), uji layar Aktual (impor, ganda dilewati, OCBC ke rekening BCA ditolak) |
| 2 Aktual | Belajar aturan dari koreksi manual | dibangun | uji layar "kategorikan mutasi … menambah aturan" |
| 2 Aktual | Tata letak ekspor bank ASLI | diusulkan | pengurai dibangun dari tata letak umum + berkas REKAAN; perlu contoh ekspor asli dari Dika (pekerjaan "kirim contoh ekspor <bank>") |
| 2 Aktual | Kunci minggu dan gulir yang membawa sisa minggu terkunci; minggu ke-13 dari driver/jadwal | dibangun | uji RLS "gulir membawa sisa minggu yang dikunci (P2 #7)", `lib/isiMinggu13.test.ts` |
| 3 Dana Pusat | Buku besar Pusat, cadangan terkunci, alur usul → setujui Dika → catat keluar → terima, gerbang dibekukan, siapa/kapan/IP | dibangun | uji RLS "Dana Pusat: tidak ada uang tercatat cair tanpa persetujuan Pemilik" (12 kasus); IP di tabel rahasia (P3 #3) |
| 3 Dana Pusat | Tanda tangan perjanjian di dalam aplikasi | dibuang | di luar aplikasi; aplikasi menyimpan unggahan perjanjian/bukti sebagai syarat catat keluar |
| 4 Lab | Penggeser alokasi & tuas driver, dampak seketika, laba per rupiah dana | dibangun | uji layar Lab |
| 4 Lab | Pengoptimal tertutup → jadikan usulan pencairan | dibangun | uji layar "pengoptimal lalu jadikan usulan pencairan" |
| 5 Pekerjaan | Pembangkit murni dengan kunci stabil, tutup otomatis, tidak menggandakan, urut rupiah dibuka, bukti wajib | dibangun | uji engine pekerjaan; uji RLS "pekerjaan" (bukti harus ada di penyimpanan, sinkron) |
| 6 Antarperusahaan | Matriks dua sisi + pihak terkait, selisih → pekerjaan rekon, keluar terkait butuh izin | dibangun | uji engine "saling hapus", uji RLS "keluar ke pihak terkait butuh persetujuan Pemilik" |
| 7 Prioritas | Air terjun per minggu merah, tunda digulir, banding tunda vs cairkan Dana Pusat | dibangun | uji layar "air terjun GASTRON" |
| 8 Utang | Generator jadwal anuitas/pokok tetap (keyakinan C), DSCR bergulir, covenant, utang ke Pusat otomatis | dibangun | `engine/utang.ts`; uji layar "DSCR Gastron dengan covenant" |
| 8 Utang | Jadwal fasilitas ASLI | diusulkan | data asli dimuat Dika lewat Impor awal |
| 9 Menara | Kartu per PT + kalimat putusan dari mesin, Dana Pusat, keputusan menunggu, 5 pekerjaan teratas, akurasi, peringatan basi | dibangun | uji layar Menara; `docs/layar/menara-*` |
| 10 Akses | RLS semua tabel, storage per prefiks PT, audit, satu pemilik, fungsi `security definer` | dibangun | 66 uji RLS di Postgres sungguhan |
| 10 Akses | MFA untuk Pemilik, matikan pendaftaran publik | diusulkan | pengaturan proyek Supabase milik Dika (`docs/PASANG.md`) |
| 11 Data | Data REKAAN berbentuk sama dengan bagian 1; paket impor awal JSON + XLSX dengan pratinjau dan galat per baris | dibangun | uji `packages/data`; uji layar impor awal & templat |

Setiap bagian punya setidaknya satu hal di atas lantainya yang dibangun.
