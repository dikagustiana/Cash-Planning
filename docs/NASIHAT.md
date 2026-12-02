# Nasihat penasihat (Fable) dan tindak lanjut mandor

Tanda: **diikuti**, **sebagian**, **tidak diikuti** (+ alasan). Nasihat `wajib` yang tidak diikuti menahan PR sebagai draf.

## P1 — rancangan & skema (sebelum kode pertama)

Pertanyaan: "Apakah rancangan dan skema ini bisa menjadi fondasi yang benar? Cari celah (uang cair tanpa persetujuan Pemilik, kebocoran antar-PT, angka kas salah) dan bagian rancangan yang kurang dari lantai."
Catatan urutan: mesin kas mulai ditulis bersamaan dengan P1 berjalan (mesin tidak bergantung skema); semua perbaikan P1 masuk sebelum layar pertama.

| # | Tingkat | Ringkas | Tanda | Tindak lanjut / bukti |
| --- | --- | --- | --- | --- |
| 1 | wajib | Persetujuan pihak terkait di mutasi tidak mengikat lawan/jumlah/masa; g3 hanya mutasi berkategori; kuota hanya versi aktif | diikuti | `0009`: `jaga_mutasi` cek PT+lawan+tanggal+arah+kuota; `terpakai_persetujuan` = sel aktif (minggu tak terkunci) + mutasi; g3 juga mencari nama pihak terkait di keterangan. Uji: `rls.test.ts` "persetujuan untuk lawan lain…", "melebihi kuota (rencana + aktual)" |
| 2 | wajib | Keuangan PT bisa melepas label pihak terkait | diikuti | `jaga_lawan`: lawan pihak_terkait/pt_grup/pusat hanya Pemilik; jenis beku bila dipakai; kategori beku bila ada sel ATAU mutasi. Uji: "keuangan PT tidak bisa membuat atau mengubah lawan pihak terkait", "jenis lawan… bahkan oleh Pemilik", "kategori yang sudah berisi mutasi…" |
| 3 | wajib | Data Pusat bocor lewat `pencairan_peristiwa.gerbang` | diikuti | Angka Pusat, potret versi, dan dari_mana dipindah ke `pencairan_rahasia` (hanya grup). Uji: "jejak persetujuan… tidak memuat angka Pusat atau IP" |
| 4 | wajib | `pengaturan` dibaca semua anggota | diikuti | kolom `pt_id` + RLS per PT; `0010` kunci unik (kunci, pt_id). Uji: "pengaturan milik PT lain tidak terlihat" |
| 5 | wajib | Rata-rata gulir salah untuk sel jarang; USD hilang; kontrak/driver ikut dirata | diikuti | jumlah/4, hanya asal tebakan/gulir, USD dirata. Uji: "gulir: minggu ke-13 baru = jumlah 4 minggu / 4" (40 → 10) |
| 6 | sebaiknya | cast `keyakinan_t` di catat_keluar | diikuti | dibetulkan; uji alur penuh sampai `dicatat_keluar` + fasilitas + jadwal kembali |
| 7 | sebaiknya | fasilitas Dana Pusat bisa diubah peminjam | diikuti | `jaga_fasilitas`, `jaga_jadwal_fasilitas`. Uji ada |
| 8 | sebaiknya | jadwal kembali kurang | sebagian | `atur_jadwal_kembali`, `catat_kembali_diterima` (sebagian, tanggal aktual, saldo fasilitas turun), `tanggal_keluar`. Pembalikan `dicatat_keluar` salah catat **tidak** dibuat: koreksi lewat jurnal manual di luar aplikasi; diusulkan di RANCANGAN |
| 9 | sebaiknya | cadangan bisa dinolkan diam-diam | diikuti | `atur_cadangan` menolak penurunan efektif & tanggal null. Uji ada |
| 10 | sebaiknya | dua persetujuan serentak | diikuti | `pg_advisory_xact_lock` |
| 11 | sebaiknya | urutan status tidak dipaksa | diikuti | peta perpindahan sah + peristiwa terakhir harus sama |
| 12 | sebaiknya | klaim T11 terlalu kuat; service_role bisa pindah pemilik / sisip audit | diikuti | `jaga_anggota`, `jaga_audit_tambah`; T11 dibatasi: pemilik basis data (SQL editor) tetap bisa segalanya — dicatat di KEPUTUSAN |
| 13 | sebaiknya | fungsi privat terbuka | diikuti | execute dicabut untuk fungsi yang hanya dipanggil fungsi definer; uji anon tanpa hak |
| 14 | sebaiknya | hapus kaskade oleh keuangan PT; mutasi minggu terkunci bebas | diikuti | hapus versi/rekening/kategori/saldo hanya Pemilik; mutasi minggu terkunci beku; hapus mutasi hanya Pemilik. Uji ada |
| 15 | sebaiknya | status versi tidak dijaga | diikuti | peta status, W1 beku, potret md5 versi disimpan saat persetujuan |
| 16 | sebaiknya | gulir terlalu longgar | diikuti | satu minggu per langkah, tidak ke minggu yang belum mulai, tanpa menelan galat |
| 17 | sebaiknya | pagar sel | diikuti | jendela 13 minggu, nilai dinormalkan dari USD, asal aktual tidak diketik. Tanda mutasi vs arah: **tidak diikuti** — pengembalian dana (refund) sah memberi tanda berlawanan; mesin menangani aktual negatif |
| 18 | sebaiknya | aturan saldo & sidik | diikuti | saldo = akhir hari; rekening koran > TB > perkiraan pada tanggal sama (uji mesin); sidik memakai urutan bila tanpa saldo berjalan (K01) |
| 19 | sebaiknya | g1/g2 bisa dipenuhi tanpa data bank | diikuti | g1 hanya saldo rekening koran ber-`impor_id`; menonaktifkan rekening hanya Pemilik; hapus mutasi hanya Pemilik |
| 20 | sebaiknya | pekerjaan ditutup tanpa bukti / sinkron kosong | diikuti | batal & tutup otomatis hanya grup; sinkron hanya grup + daftar jenis; kunci unik per PT; bukti berawalan folder PT. Uji ada |
| 21 | sebaiknya | persetujuan dicabut tetap dirujuk | diikuti | pembangkit pekerjaan `persetujuan_dicabut` |
| 22 | sebaiknya | ekspor CSV | diikuti | `UnduhCsv` dari baris yang sudah tampil (sesi pengguna) |
| 23 | catatan | FK lawan biasa | tidak diikuti | hanya keberadaan UUID; nama tetap disaring RLS |
| 24 | catatan | rekon membuka saldo sisi lain | diikuti | `pasanganIc` hanya bila dua sisi terlihat; pekerjaan rekon ber-PT null (grup) |
| 25 | catatan | zona waktu | diikuti | `privat.hari_ini()` WIB |
| 26 | catatan | kolom pembuat bisa diisi klien; IP terbaca | sebagian | IP ke tabel rahasia; `audit_log.oleh` sumber tepercaya |
| 27 | catatan | TRUNCATE | diikuti | dicabut |
| 28 | catatan | shim foldername | tidak diikuti | hanya uji lokal; kebijakan memakai elemen pertama yang sama |
| 29 | catatan | id tidak ada diam-diam | diikuti | `P0002` |
| 30 | catatan | W1 per PT vs pengaturan | sebagian | pandangan memakai satu W1 grup (`pengaturan.w1`); gulir per PT satu minggu per langkah |

## P2–P4 — mesin kas, jalan lewat, pekerjaan

Teks asli nasihat P2, P3, dan P4 hilang bersama sesi pertama, yang terputus sebelum bagian ini sempat ditulis. Penasihat P5 benar menandai kekurangan ini (P5 #5). Di bawah hanya tercatat yang terbukti di repo: commit `b4725cd`, komentar migrasi 0011/0012, dan nama uji. Isinya bukan salinan nasihat. Nomor mengikuti penanda di kode.

| Nasihat | Tanda | Bukti |
| --- | --- | --- |
| P2 #1–#2 Dana Pusat: lewat jadwal, netting lintas minggu, kembali diterima | diikuti | `kas.ts`; uji "perbaikan P2 (Dana Pusat lintas minggu, lewat jadwal, kembali diterima)" #1, #2 |
| P2 #4 termin pecahan menghilangkan uang | diikuti | `driver.ts:57`: parameter hari/minggu wajib bulat, dengan uji driver |
| P2 #7 gulir membawa sisa minggu terkunci | diikuti | `0011`; uji RLS "gulir membawa sisa minggu yang dikunci (P2 #7)"; cermin demo |
| P2 #8 minggu ke-13 dari driver/jadwal | diikuti | `lib/isiMinggu13.ts` + uji |
| P2 #9, #11, #12 lapisan pandangan (W1 bergulir, kategori nonaktif, akurasi) | diikuti | penanda di `pandangan.ts`/`akurasi.ts`. Nomor lain yang dirujuk sesi pertama (#10, #17) tidak punya penanda di kode, jadi tidak bisa dibuktikan |
| P3 #1 demo gagal-tertutup di produksi; #2 status versi; #3 IP rahasia; #4 impor tanpa berkas; #8 bukti pekerjaan grup; #9 label Dana Pusat; #10 hak fungsi privat; #11 fasilitas | diikuti | `sesi.ts`, `0012`; uji RLS "perbaikan P3 (jalan lewat)" |
| P4 #1–#4, #7, #8, #10, #13, #14 pekerjaan: bukti harus ada, kolom inti hanya grup, PIC diwarisi, batal dihormati 30 hari | diikuti | `0011`, `engine/pekerjaan.ts`; uji RLS "pekerjaan", uji mesin "pembangkit pekerjaan" |

## P5 — tinjauan terpisah seluruh diff (sebelum PR tidak lagi draf)

Pertanyaan: "Di seluruh kode ini, adakah jalan agar (a) uang tercatat cair atau keluar ke pihak terkait tanpa persetujuan Dika, (b) pengguna PT A membaca data PT B, (c) angka kas salah tapi uji lulus, atau (d) angka/nama asli masuk repo? Juga: kode mati, uji yang dilonggarkan, penyimpangan dari PROMPT-MULAI dan KEPUTUSAN."

Penasihat (Fable) membaca diff `c02ba78..419b254`. Untuk (a), (b), dan (d) tidak ditemukan jalan lewat. Ada tiga temuan `wajib`, semuanya kelas (c), dan ketiganya sudah ditutup dengan uji yang gagal sebelum perbaikan.

| # | Tingkat | Ringkas | Tanda | Tindak lanjut / bukti |
| --- | --- | --- | --- | --- |
| 1 | wajib | Pencairan yang sudah keluar sebelum W1 direncanakan lagi sebagai masuk PT bila mutasinya tidak berlabel Dana Pusat; saldo jangkar sudah memuatnya | diikuti | `kas.ts`: pencairan `dicatat_keluar`/`diterima_pt` yang tanggal keluarnya sudah tercakup data bank PT (jangkar atau mutasi terimpor) tidak direncanakan lagi; label Dana Pusat dinetralkan ke pencairan itu lebih dulu; bila data bank belum mencakup, rencana tetap ada (saldo basi). 3 uji "P5 #1"; uji pertama gagal sebelum perbaikan (1.400 vs 1.000) |
| 2 | wajib | Versi yang belum digulir: sisa minggu lalu hilang dan minggu ekor kosong tanpa peringatan | diikuti | `lib/gulirSementara.ts`: gulir di memori, langkah sama dengan Gulir (sisa dibawa keyakinan C, rata-rata 4 minggu, driver/jadwal); dipakai pandangan dan Lab; temuan "rencana belum digulir". Uji: hasil = persis sama dengan Gulir sungguhan untuk 3 PT (tanpa perbaikan, GJP tampak ±64 jt terlalu bagus) |
| 3 | wajib | Atur ulang jadwal kembali sesudah bayar sebagian: sisa pokok dihitung dua kali | diikuti | migrasi `0013`: baris terbayar sebagian ditutup sebesar yang diterima; cermin demo. Uji RLS + demo "P5 #3" (sebelum: 1.200, sesudah: 600) |
| 4 | sebaiknya | Jalur Supabase belum bisa dipakai apa adanya dan tidak diuji: PT tidak bisa dibuat lewat impor awal (RLS `pt` tanpa insert), gerbang tidak pernah dibuat di luar seed, setoran Dana Pusat tanpa layar, register awal hanya di rekaan, `muat()` tanpa `order` | sebagian | Ditutup: migrasi `0014` (Pemilik boleh membuat PT), impor awal PT baru membawa gerbang bawaan (keputusan 5) + register bagian 6 (`lib/paket.ts`), layar & fungsi setoran Dana Pusat (`setorPusat`), `muat()` berurut kunci utama. Uji: RLS "pemasangan (P5 #4)", demo "pemasangan (P5 #4)". **Belum**: uji ujung-ke-ujung `SumberSupabase` terhadap PostgREST + GoTrue (CI tanpa Docker) — dicatat di `STATUS.md` |
| 5 | sebaiknya | NASIHAT hanya memuat P1 | diikuti | bagian P2–P4 (rekonstruksi, ditandai) dan bagian P5 ini |
| 6 | sebaiknya | Minggu berjalan/depan bisa dikunci keuangan PT | tidak diikuti (belum) | dicatat di STATUS; perbaikan: pemicu menolak kunci minggu yang Minggunya belum lewat |
| 7 | sebaiknya | Bukti transfer pencairan hanya dicek awalannya | tidak diikuti (belum) | hanya Pemilik yang memanggil; disamakan dengan cek keberadaan berkas di pekerjaan/impor pada gelombang berikutnya |
| 8 | sebaiknya | Rekening nonaktif: saldo dibuang, arus tetap dihitung | tidak diikuti (belum) | muncul sebagai peringatan "tanpa saldo jangkar"; dicatat di STATUS |
| 9 | sebaiknya | Uji longgar: `test.skip` bersyarat di grid, `retries: 1` di CI, lint paket = tsc | sebagian | Uji yang dilewati terlihat di keluaran (HASIL mencatatnya). Retry CI dipertahankan; kegagalan pertama tetap terlihat di log. Tidak ada uji yang dilonggarkan untuk mendapatkan hijau |
| 10 | catatan | Kode mati (`demoBolehDataAsli` ganda, `jumlahkan`, `jadwalAnuitas` tidak dipanggil, `ringkasan_pusat`/`periksa_gerbang` SQL tidak dipanggil aplikasi) | tidak diikuti | `jadwalAnuitas` dipakai di tabel penutup sebagai generator yang sudah diuji, tetapi belum ada layar yang memanggilnya: tercatat jujur di sini. Fungsi SQL dipertahankan untuk jalur Supabase (#4) |
| 11 | catatan | Label Dana Pusat tidak diikat jumlah | tidak diikuti | kelebihan tampak sebagai `selisihDanaPusat` |
| 12 | catatan | Kuota pihak terkait tidak menghitung versi draf | tidak diikuti | pengaktifan draf hanya Pemilik |
| 13 | catatan | Lawan bersama terbaca semua anggota | tidak diikuti | data Dika: pemegang saham/pihak terkait milik satu PT sebaiknya dimuat dengan `ptId` (PASANG) |
| 14 | catatan | Pemindai tidak menilai angka; CI memakai daftar contoh | tidak diikuti | dikenal; Dika menjalankan pemindai dengan daftar asli di laptop; angka REKAAN tidak bulat disengaja agar tampak realistis |
| 15 | catatan | KEPUTUSAN T1 menyebut cabang lama | diikuti | T1 diperbarui |
| 16 | catatan | Impor rekening koran tidak atomik | tidak diikuti | dicatat; baris yang tak terbaca muncul sebagai peringatan |
| 17 | catatan | `muat()` memuat semua tabel tiap permintaan | tidak diikuti | cukup untuk volume grup tiga PT; dioptimalkan bila lambat |

Tidak ada nasihat `wajib` yang tidak diikuti. Namun PR tetap draf, karena jalur produksi (#4) belum siap dan tidak menggabung ke `main` sesuai bagian 7.
