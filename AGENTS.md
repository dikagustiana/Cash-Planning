# AGENTS.md — aturan repo Kas Grup

Baca juga `docs/PROMPT-MULAI.md` (sumber kebenaran), `docs/KEPUTUSAN.md`, `docs/RANCANGAN-LEBIH.md`.

## Tim
| Peran | Model | Tugas |
| --- | --- | --- |
| Penasihat | Fable | Hanya membaca dan menasihati (`.claude/agents/penasihat.md`) |
| Mandor | Opus | Rancangan, kartu tugas, tinjauan diff + menjalankan uji sendiri, pekerjaan rawan |
| Kuli | Sonnet | Satu kartu tugas, uji dulu (`.claude/agents/kuli.md`) |

Dikerjakan mandor sendiri: skema & RLS (`supabase/migrations`), mesin kas inti (`packages/engine/src/{uang,minggu,kas,driver,pusat,...}.ts`), Dana Pusat & persetujuan & audit, mesin pekerjaan, pencocokan impor, `docs/STATUS.md`, `docs/KEPUTUSAN.md`, `docs/HASIL.md`, `docs/RANCANGAN-LEBIH.md`, `docs/NASIHAT.md`.

## Larangan (bagian 7)
- Tidak ada angka, nama orang, nama customer, atau nomor rekening ASLI di repo. Semua contoh rekaan, bertanda `REKAAN`.
- Tidak ada jalur uang tercatat cair atau keluar ke pihak terkait tanpa persetujuan Pemilik (Dika) di aplikasi.
- Tidak ada pengguna PT yang bisa membaca data PT lain lewat layar, API, ekspor, atau pencarian.
- Tidak menggabung ke `main`; PR draf. Tidak membuat/mengubah proyek Supabase cloud, tidak deploy, tidak layanan berbayar.
- Tidak menyebut/menebak ref proyek Supabase mana pun; semua alamat & kunci dari variabel lingkungan.

## Uang
- Rupiah = bilangan bulat (`number`, `Number.isSafeInteger`). USD = sen (×100), kurs ×100. Perkalian USD×kurs pakai BigInt (`usdKeRupiah`).
- Pembulatan: setengah menjauhi nol (`bulatkan`), sekali per sel.
- Tampilan: rata kanan, `font-variant-numeric: tabular-nums`, negatif dalam kurung, nol "-" (`rp()` di `@kas/engine`).

## Perintah
- `pnpm check` = tipe + lint (+ pemindai `alat/pindai.mjs`) + uji unit + uji layar. Harus keluar 0.
- `pnpm test:db` = uji RLS di Postgres sungguhan (butuh Postgres; lihat `supabase/tests/terapkan.sh`).
- Uji: angka harapan dari hitungan tangan di komentar, bukan disalin dari keluaran program. Uji tolak wajib.

## Bahasa
Dokumen, komentar, dan teks antarmuka: bahasa Indonesia. Nama berkas/kode boleh Indonesia.

## Commit
Pesan commit menyebut nomor tugas (mis. `K03: pengurai BCA`). Jangan menyunting berkas di luar kartu.
