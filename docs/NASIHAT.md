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
