# HASIL — Kas Grup

Bukti uji untuk PR draf. Semua angka dan nama di repo adalah REKAAN. Keluaran di bawah dijalankan ulang oleh mandor (Opus) pada 1 Des 2026, bukan disalin dari laporan kuli.

## Ringkas

| Rangkaian | Perintah | Sebelum → sesudah | Keterangan |
| --- | --- | --- | --- |
| Mesin kas (`packages/engine`) | `pnpm --filter @kas/engine test` | 143 (sebelum perbaikan P2) → 154 → **157 lulus** | +11 uji untuk P2/P4; +3 uji P5 #1 (pencairan yang sudah tercakup saldo bank) |
| Skema + RLS di Postgres 16 sungguhan | `pnpm test:db` | 58 (sebelum perbaikan P3/P4) → 66 → 67 → **69 lulus** | +8 uji P3/P4; +1 uji P5 #3 (jadwal kembali sesudah bayar sebagian); +2 uji P5 #4 (Pemilik membuat PT, setoran hanya Pemilik); dijalankan sebagai `authenticated`, `anon`, `service_role` |
| Data REKAAN & seed (`packages/data`) | `pnpm --filter @kas/data test` | **40 lulus** | termasuk identitas konsolidasi: saldo PT + Pusat = konsolidasi + selisih |
| Web, uji unit (`apps/web`) | `pnpm --filter @kas/web test` | 34 (awal sesi penutup) → 43 → **44 lulus** | +5 uji format metrik driver; +3 uji gulir sementara (P5 #2); +1 uji cermin demo P5 #3; +1 uji P5 #4 (setoran & impor PT baru dengan gerbang) |
| Uji layar (Playwright, mode demo) | `pnpm test:e2e` | 43 (commit b708c2e) → **44 lulus, 1 dilewati** | +1 uji ponsel 390 px untuk 14 halaman; yang dilewati: uji sel aktual di grid, dilewati bila data demo tidak punya sel aktual |
| Tipe + lint + pemindai | `pnpm typecheck && pnpm lint` | bersih | pemindai: 188 berkas, tanpa rahasia/angka asli |
| CI GitHub (`pnpm check` + Postgres) | workflow `CI` | gagal → **hijau** | gagal sebelumnya: uji Lab 390 px (+21 px di font CI). Hijau pertama di commit 419b254 |

## Uji wajib bagian 10

Mesin kas (`packages/engine/test/kas.test.ts`, keluaran verbose):

```
✓ rentang pesimis/optimis > pita bawaan B=10%, C=30%; pesimis = masuk rendah + keluar tinggi
✓ rentang pesimis/optimis > rendah/tinggi eksplisit dipakai apa adanya; pita dibulatkan setengah menjauhi nol
✓ aktual sebagian dan minggu terkunci > minggu berjalan: nilai = aktual + sisa rencana, tidak dihitung dua kali
✓ aktual sebagian dan minggu terkunci > aktual melebihi rencana: nilai = aktual (tidak menambah sisa negatif)
✓ aktual sebagian dan minggu terkunci > minggu terkunci: hanya aktual, rentang nol, rencana tetap dicatat untuk akurasi
✓ aktual sebagian dan minggu terkunci > mutasi tanpa kategori tetap mengubah saldo lewat baris "belum dikategorikan"
✓ USD + kurs (Gastron) > nilai sel = USD sen × kurs×100 / 10.000, dibulatkan sekali
✓ USD + kurs (Gastron) > USD besar tidak meluap (BigInt)
✓ antarperusahaan dan konsolidasi > arus antarperusahaan saling hapus; selisih dua sisi dilaporkan
✓ Dana Pusat dua sisi > pencairan disetujui muncul sebagai masuk PT dan keluar Pusat, saling hapus di konsolidasi
✓ Dana Pusat dua sisi > pencairan yang sudah diterima dan tampak di mutasi tidak dihitung dua kali
✓ Dana Pusat dua sisi > cadangan berhenti sesudah tanggalnya; lepas cadangan mengurangi cadangan
Tests  157 passed (157)
```

Uji tolak di Postgres (`supabase/tests/rls.test.ts`, cuplikan):

```
✓ baca lintas PT ditolak > keuangan GJP tidak melihat baris WINATA di {pt, rekening, saldo_awal, kategori,
  versi_rencana, sel, mutasi, aging_ar, fasilitas, pekerjaan, ic_saldo, impor, pengaturan, audit_log}
✓ baca lintas PT ditolak > buku Pusat tertutup bagi keuangan PT (tabel & fungsi)
✓ baca lintas PT ditolak > berkas storage: hanya folder PT sendiri
✓ tulis lintas PT ditolak > keuangan GJP tidak bisa menyisipkan sel WINATA
✓ Dana Pusat: tidak ada uang tercatat cair tanpa persetujuan Pemilik > keuangan PT dan kontroler tidak bisa menyetujui
✓ Dana Pusat: tidak ada uang tercatat cair tanpa persetujuan Pemilik > ubah status langsung ditolak untuk authenticated (tanpa kebijakan) dan service_role
✓ Dana Pusat: tidak ada uang tercatat cair tanpa persetujuan Pemilik > catat keluar sebelum disetujui ditolak; alur penuh oleh Pemilik berhasil …
✓ Dana Pusat: tidak ada uang tercatat cair tanpa persetujuan Pemilik > gerbang gagal tanpa alasan menimpa ditolak; dengan alasan tercatat
✓ keluar ke pihak terkait butuh persetujuan Pemilik > sel keluar ke pihak terkait tanpa persetujuan ditolak
✓ keluar ke pihak terkait butuh persetujuan Pemilik > sesudah disetujui: boleh sampai kuota; melebihi kuota (rencana + aktual) ditolak (#1)
✓ perbaikan P3 (jalan lewat) > #9 mutasi tidak bisa diberi label Dana Pusat tanpa pencairan yang sudah keluar
Tests  67 passed (67)
```

Uji layar ikut menguji tolakan lewat antarmuka: keuangan WINATA membuka GJP → 404, keuangan GJP tanpa tombol Setujui, keluar ke pihak terkait dari grid ditolak, catat keluar tanpa bukti ditolak, lepas cadangan dengan alasan pendek ditolak.

## Perbaikan penutup (sesi ini)

- **Tampilan ponsel**: Menara, Akurasi, dan Ringkasan meluap di 390 px. Sekarang kolom grid memakai `minmax(min(Npx, 100%), 1fr)`, tabel bergulir di dalam wadahnya, dan kepala halaman serta lencana membungkus. Uji layar baru `ponsel.spec.ts` memeriksa 14 halaman di 390 px.
- **Metrik driver** sebelumnya semuanya tampil sebagai rupiah, termasuk persen dan rasio berupa pecahan panjang. Sekarang tiap metrik punya label dan format sendiri (`lib/metrikDriver.ts`, 5 uji). Lab dan DSCR memakai koma desimal.
- **Uji RLS rapuh terhadap jam**: uji memakai `current_date` (UTC), sedangkan seed memakai `privat.hari_ini()` (WIB). Akibatnya uji gagal setiap hari pukul 17.00–24.00 UTC karena bentrok kunci unik `saldo_awal`. Uji kini memakai tanggal WIB. Tidak ada fungsi atau default skema yang masih memakai `current_date`; sudah dicek lewat `pg_proc` dan `information_schema`.

## Tangkapan layar

`docs/layar/`: 9 layar (Menara, grid GJP, Aktual GJP, Dana Pusat, Lab, Pekerjaan, Utang, Akurasi, Ringkasan GJP) × lebar 1440 dan 390 × terang dan gelap = 36 berkas, mode demo REKAAN. Di kedua lebar tidak ada halaman yang bergulir horizontal.

## Siapa mengerjakan apa

| Pekerjaan | Dikerjakan | Ditinjau |
| --- | --- | --- |
| Rancangan, skema + RLS + migrasi 0001–0012, mesin kas inti, Dana Pusat & persetujuan & audit, mesin pekerjaan, pencocokan impor, CI, pemindai, perbaikan P1–P4, perbaikan penutup | Opus (mandor) | uji sendiri + penasihat Fable |
| K01 pengurai rekening koran 4 bank | Sonnet | Opus |
| K02 data REKAAN + seed | Sonnet | Opus |
| K03 grid 13 minggu · K04 Aktual & impor · K05 Dana Pusat · K06 Lab · K07 Pekerjaan/Antarperusahaan/Utang/Akurasi · K08 prioritas, ringkasan, pengaturan, impor awal | Sonnet | Opus (diff dibaca, uji dijalankan ulang) |
| P1–P4 dan P5 | Fable (penasihat, hanya membaca) | disposisi di `docs/NASIHAT.md` |

## P5 — tinjauan seluruh diff

Penasihat Fable tidak menemukan jalan lewat untuk uang tanpa persetujuan Dika, kebocoran antar-PT, atau angka asli. Ada tiga temuan `wajib` tentang angka kas yang salah padahal uji lulus. Ketiganya sudah ditutup, masing-masing dengan uji yang **gagal sebelum perbaikan** dan lulus sesudahnya:

| Temuan | Sebelum | Sesudah |
| --- | --- | --- |
| #1 pencairan keluar 9 Des, sudah ada di jangkar 13 Des, mutasi belum berlabel | saldo W1 1.400 | **1.000** |
| #2 Senin berikutnya tanpa Gulir (data demo, GJP) | saldo ±64 jt terlalu bagus, tanpa peringatan | **sama persis dengan sesudah Gulir** + peringatan |
| #3 pinjaman 1.000, terima 400, jadwal ulang 600 | sisa rencana 1.200 | **600** |

Disposisi semua 17 temuan, termasuk yang belum dikerjakan sebelum produksi, ada di `docs/NASIHAT.md` bagian P5.
