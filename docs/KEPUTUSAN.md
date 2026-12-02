# Keputusan

Dika meminta mandor memutuskan semuanya dulu ("kamu aja yang putusin dulu semuanya"). Semua butir di bawah adalah **nilai bawaan yang bisa diubah** di layar Pengaturan atau lewat paket impor awal. Tidak ada angka asli di sini; angka contoh di aplikasi bertanda REKAAN.

## A. Keputusan milik Dika (bagian 8) — diputuskan sementara oleh mandor

| # | Butir | Diputuskan | Alasan | Tempat mengubah |
| --- | --- | --- | --- | --- |
| 1 | Tanggal W1 | Senin 7 Des 2026 | Senin pertama sesudah sesi ini; data impor awal bisa masuk minggu ini | `pengaturan.w1` (Pengaturan) |
| 2 | Saldo minimum per PT | Rumus bawaan: 2 minggu rata-rata keluar tetap (gaji + biaya tetap + cicilan) dari rencana aktif, dibulatkan ke atas ke Rp10 jt. Angka tetap bisa ditimpa per PT | Aturan sama untuk tiga PT, mengikuti ukuran PT, tidak perlu menebak angka | `pt.saldo_minimum` (Pengaturan) |
| 3 | Cadangan pusat | 30% dari Dana Pusat ditahan sampai akhir W4. Melepas sebagian cadangan butuh alasan tertulis yang tercatat di buku besar | Rencana masih penuh keyakinan C; 4 minggu cukup untuk rekening koran + aging masuk dan skor akurasi pertama | `pusat_pengaturan` |
| 4 | Bentuk dana & bunga internal | GJP: pinjaman antarperusahaan berbunga 10%/th (di bawah KMK), kembali dari arus kas lebih. Winata: pinjaman pemegang saham 0% (JV 50/50; bunga bisa memicu tuntutan mitra). Gastron: pinjaman pemegang saham 0%, jatuh tempo sesudah cicilan bank (subordinasi) | Bentuk pinjaman, bukan setoran modal: Dika tidak tercatat sebagai pemegang saham, pinjaman lebih mudah ditagih kembali | Per pencairan (layar Dana Pusat) |
| 5 | Gerbang pencairan | Semua PT: (g1) saldo bank dari rekening koran ≤7 hari, (g2) aktual minggu lalu sudah dicocokkan ≥80%, (g3) tidak ada keluar ke pihak terkait tanpa persetujuan dalam 14 hari. GJP + Winata: (g4) aging AR ≤7 hari. Gastron: (g5) status bridge pemegang saham dijawab | Diperiksa otomatis dari data; gagal tidak memblokir mutlak, tapi Dika harus menulis alasan menimpa gerbang | `gerbang` per PT |
| 6 | Urutan bayar Gastron | 1 pembelian gas di muka (tanpa gas tidak ada pendapatan) → 2 gaji & kru → 3 uang jalan/BBM → 4 bunga bank → 5 pokok bank → 6 perawatan & biaya umum → 7 pihak terkait | Sama logikanya dengan Winata: input produksi dan orang dulu, lalu bank, pihak terkait terakhir | `kategori.prioritas` |
| 7 | Pengguna & peran | Dika = Pemilik (hanya satu pemilik, dipaksa basis data). Satu Keuangan PT per PT. Kontroler grup dan Pengamat dibuat bila perlu | Sesuai bagian 3 baris Akses | Supabase Auth + tabel `anggota` |
| 8 | Ambang aging AR | GJP 21 hari (termin 14–18 + 3 hari), Winata 14 hari, Gastron 21 hari (termin 14 + 7) | Termin + jeda wajar | `pengaturan.ambang_aging_*` |

## B. Keputusan teknis mandor

| # | Keputusan | Alasan |
| --- | --- | --- |
| T1 | Repo kerja `dikagustiana/Cash-Planning` cabang `claude/compassionate-cannon-65ptag` (PR #1), penutup di `claude/gallant-goldberg-avyxq5` (PR #2, berbasis #1) setelah sesi pertama terputus; bukan `kas-grup` | Hanya repo itu yang tersedia di sesi |
| T2 | Monorepo pnpm: `packages/engine` (murni), `apps/web` (Next.js 15 App Router), `supabase/` (migrasi, seed, uji RLS) | Mesin bisa diuji tanpa basis data |
| T3 | Uang = bilangan bulat rupiah (`number`, dijaga `Number.isSafeInteger`). Perkalian USD × kurs memakai `BigInt`. USD disimpan sen (USD×100), kurs disimpan ×100 | Rp15M jauh di bawah 9×10^15; BigInt hanya di perkalian yang bisa meluap |
| T4 | Pembulatan: setengah menjauhi nol, **sekali per sel**. Driver boleh menghitung pecahan, hasil sel dibulatkan sekali; jumlah, saldo, konsolidasi murni bilangan bulat | Satu aturan, bisa diuji, tidak ada selisih rupiah di total |
| T5 | Rentang bawaan bila sel tidak diberi rendah/tinggi: A ±0%, B ±10%, C ±30% | Pesimis/optimis tetap muncul walau pengisi hanya memberi satu angka |
| T6 | Pesimis = masuk di batas rendah + keluar di batas tinggi; optimis kebalikannya | Saldo terendah pesimis adalah batas bawah yang jujur |
| T7 | Strip warna: hijau bila saldo pesimis ≥ minimum di semua minggu; kuning bila saldo dasar ≥ minimum tapi pesimis tidak; merah bila saldo dasar < minimum | Tiga keadaan yang bisa dibedakan Dika dalam dua detik |
| T8 | Minggu terkunci memakai aktual penuh (rentang nol). Minggu berjalan dengan aktual sebagian: nilai = aktual + sisa rencana (bila sisa positif), dan berlaku juga untuk rendah/tinggi | Aktual tidak pernah dihitung dua kali |
| T9 | Antarperusahaan: konsolidasi = jumlah arus non-antarperusahaan; arus antarperusahaan yang tidak saling hapus dilaporkan sebagai **selisih** per minggu, bukan disembunyikan | Selisih dua sisi adalah temuan, bukan kas |
| T10 | Dana Pusat dimodelkan sebagai entitas keempat ("PUSAT") dengan saldo sendiri; pencairan muncul di dua sisi dan saling hapus di konsolidasi grup | Pencairan tampak di buku pusat dan di grid PT |
| T11 | Status pencairan hanya bisa berubah lewat fungsi Postgres `security definer`; pemicu menolak perubahan dari peran API (`authenticated`, `anon`, `service_role` = kunci layanan), memaksa urutan status, dan menolak `disetujui`/`dicatat_keluar`/`diterima_pt` tanpa peristiwa persetujuan oleh Pemilik. Peran Pemilik tidak bisa dipindah lewat API (termasuk kunci layanan). Batas jujur: pemilik basis data (SQL Editor Supabase) tetap bisa mengubah apa pun — jejak audit tetap mencatat | Tidak ada jalur lewat dari aplikasi/API; sisa risiko hanya akses admin basis data (P1 #12) |
| T12 | Keluar ke pihak terkait di rencana wajib merujuk persetujuan Pemilik yang jumlahnya cukup (pemicu basis data). Mutasi bank aktual ke pihak terkait tanpa persetujuan tidak bisa dicegah (sudah terjadi), maka jadi **temuan merah + pekerjaan** dan menggagalkan gerbang g3 | Rencana dijaga basis data; fakta bank dilaporkan |
| T13 | Mode demo: tanpa variabel Supabase, aplikasi jalan dengan data REKAAN di memori dan pemilih peran demo. Uji layar memakai mode ini; uji RLS memakai Postgres sungguhan | CI tidak punya Docker untuk tumpukan Supabase penuh; pagar akses tetap diuji di basis data sungguhan |
| T14 | Sumber data aplikasi lewat satu antarmuka `SumberData`; implementasi Supabase memanggil tabel/RPC yang sama yang diuji di uji SQL | Kode layar tidak tahu demo atau Supabase |
| T15 | Hosting: usul Vercel (seperti Winata OS), menunggu Dika | Tidak deploy di sesi ini |
| T16 | Tidak membaca repo `gjp-os`/`Winata-os` (di luar cakupan akses sesi); gaya padat dirancang sendiri: rata kanan, tabular-nums, negatif dalam kurung, nol sebagai "-" | Larangan menyentuh repo lain |
| T17 | Next.js 15.5 (bukan 16) | Versi stabil yang dikenal mandor; risiko perubahan API lebih kecil |
