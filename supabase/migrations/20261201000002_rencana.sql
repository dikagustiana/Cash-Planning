-- Kas Grup — 0002 rencana & aktual.
-- Tiap tabel anak menyimpan pt_id dan memakai FK komposit (id, pt_id) ke induk,
-- sehingga baris anak tidak mungkin menunjuk induk milik PT lain.

create table public.pengaturan (
  kunci text primary key,
  nilai jsonb not null,
  diubah timestamptz not null default now()
);

create table public.lawan (
  id uuid primary key default gen_random_uuid(),
  pt_id text references public.pt (id) on delete cascade, -- null = lawan bersama grup (mis. pihak terkait)
  nama text not null,
  jenis public.jenis_lawan_t not null,
  pt_grup_id text references public.pt (id), -- bila jenis = pt_grup
  catatan text,
  check ((jenis = 'pt_grup') = (pt_grup_id is not null)),
  -- customer/pemasok/karyawan selalu milik satu PT agar namanya tidak terlihat PT lain
  check (pt_id is not null or jenis in ('pihak_terkait', 'pt_grup', 'pusat', 'bank', 'pemerintah'))
);
create index on public.lawan (pt_id);

create table public.rekening (
  id uuid primary key default gen_random_uuid(),
  pt_id text not null references public.pt (id) on delete cascade,
  bank text not null check (bank in ('BCA', 'BNI', 'MANDIRI', 'OCBC', 'KAS', 'LAIN')),
  nama_tampil text not null,
  akhiran text check (akhiran is null or akhiran ~ '^[0-9]{2,4}$'), -- hanya 2-4 digit terakhir
  aktif boolean not null default true,
  unique (id, pt_id)
);

create table public.saldo_awal (
  id uuid primary key default gen_random_uuid(),
  pt_id text not null,
  rekening_id uuid not null,
  tanggal date not null,
  saldo bigint not null,
  status public.status_saldo_t not null,
  sumber text,
  dibuat_oleh uuid default auth.uid(),
  dibuat timestamptz not null default now(),
  foreign key (rekening_id, pt_id) references public.rekening (id, pt_id) on delete cascade,
  unique (rekening_id, tanggal, status)
);

create table public.kategori (
  id uuid primary key default gen_random_uuid(),
  pt_id text not null references public.pt (id) on delete cascade,
  kode text not null,
  nama text not null,
  arah public.arah_t not null,
  kelompok public.kelompok_t not null,
  prioritas int not null default 50, -- urutan air terjun: kecil dibayar dulu
  lawan_id uuid references public.lawan (id),
  fasilitas_id uuid, -- FK ditambah di 0003
  pemilik_baris text, -- nama/peran penanggung jawab angka baris
  urutan int not null default 0,
  aktif boolean not null default true,
  unique (pt_id, kode),
  unique (id, pt_id),
  check (kelompok not in ('dana_pusat_masuk') or arah = 'masuk'),
  check (kelompok not in ('dana_pusat_kembali') or arah = 'keluar')
);

create type public.status_versi_t as enum ('aktif', 'arsip', 'draf');

create table public.versi_rencana (
  id uuid primary key default gen_random_uuid(),
  pt_id text not null references public.pt (id) on delete cascade,
  w1 date not null check (privat.cek_senin(w1)),
  status public.status_versi_t not null default 'aktif',
  catatan text,
  dibuat_oleh uuid default auth.uid(),
  dibuat timestamptz not null default now(),
  dibekukan timestamptz,
  unique (id, pt_id)
);
create unique index versi_satu_aktif on public.versi_rencana (pt_id) where status = 'aktif';

create table public.persetujuan_terkait (
  id uuid primary key default gen_random_uuid(),
  pt_id text not null references public.pt (id) on delete cascade,
  lawan_id uuid not null references public.lawan (id),
  jumlah_maks bigint not null check (jumlah_maks > 0),
  berlaku_mulai date not null,
  berlaku_sampai date not null,
  alasan text not null,
  status text not null default 'diajukan' check (status in ('diajukan', 'disetujui', 'ditolak', 'dicabut')),
  diajukan_oleh uuid not null,
  diputuskan_oleh uuid,
  waktu_putus timestamptz,
  dari_mana jsonb,
  catatan_putus text,
  dibuat timestamptz not null default now(),
  unique (id, pt_id),
  check (berlaku_sampai >= berlaku_mulai)
);

create table public.sel (
  versi_id uuid not null,
  pt_id text not null,
  kategori_id uuid not null,
  minggu date not null check (privat.cek_senin(minggu)),
  nilai bigint not null check (nilai >= 0),
  rendah bigint check (rendah >= 0),
  tinggi bigint,
  keyakinan public.keyakinan_t not null default 'C',
  asal public.asal_sel_t not null default 'tebakan',
  usd_sen bigint,
  kurs_x100 bigint check (kurs_x100 > 0),
  catatan text,
  persetujuan_id uuid,
  diubah_oleh uuid default auth.uid(),
  diubah timestamptz not null default now(),
  primary key (versi_id, kategori_id, minggu),
  foreign key (versi_id, pt_id) references public.versi_rencana (id, pt_id) on delete cascade,
  foreign key (kategori_id, pt_id) references public.kategori (id, pt_id) on delete cascade,
  foreign key (persetujuan_id, pt_id) references public.persetujuan_terkait (id, pt_id),
  check (rendah is null or rendah <= nilai),
  check (tinggi is null or tinggi >= nilai),
  check ((usd_sen is null) = (kurs_x100 is null))
);
create index on public.sel (pt_id, minggu);

create table public.driver (
  id uuid primary key default gen_random_uuid(),
  versi_id uuid not null,
  pt_id text not null,
  kode text not null check (kode in ('gjp_trip', 'winata_telur', 'gastron_gas')),
  parameter jsonb not null,
  diubah_oleh uuid default auth.uid(),
  diubah timestamptz not null default now(),
  foreign key (versi_id, pt_id) references public.versi_rencana (id, pt_id) on delete cascade,
  unique (versi_id, kode)
);

create table public.kunci_minggu (
  pt_id text not null references public.pt (id) on delete cascade,
  minggu date not null check (privat.cek_senin(minggu)),
  dikunci_oleh uuid default auth.uid(),
  waktu timestamptz not null default now(),
  primary key (pt_id, minggu)
);

create type public.jenis_impor_t as enum ('rekening_koran', 'aging_ar', 'paket_awal');

create table public.impor (
  id uuid primary key default gen_random_uuid(),
  pt_id text not null references public.pt (id) on delete cascade,
  jenis public.jenis_impor_t not null,
  bank text,
  nama_berkas text not null,
  storage_path text,
  ringkasan jsonb,
  diunggah_oleh uuid default auth.uid(),
  waktu timestamptz not null default now(),
  unique (id, pt_id)
);

create table public.aturan_cocok (
  id uuid primary key default gen_random_uuid(),
  pt_id text not null references public.pt (id) on delete cascade,
  pola text not null, -- potongan teks keterangan (huruf kecil)
  arah public.arah_t not null,
  kategori_id uuid not null,
  bobot int not null default 1,
  dibuat_dari text not null default 'koreksi_manual',
  dibuat timestamptz not null default now(),
  foreign key (kategori_id, pt_id) references public.kategori (id, pt_id) on delete cascade,
  unique (pt_id, pola, arah),
  unique (id, pt_id)
);

create table public.mutasi (
  id uuid primary key default gen_random_uuid(),
  pt_id text not null,
  rekening_id uuid not null,
  impor_id uuid,
  tanggal date not null,
  keterangan text not null,
  jumlah bigint not null check (jumlah <> 0), -- + masuk, - keluar
  saldo bigint,
  sidik text not null, -- penanda duplikat
  kategori_id uuid,
  cara_cocok text check (cara_cocok in ('aturan', 'jumlah', 'lawan', 'manual')),
  aturan_id uuid,
  alasan_cocok text,
  persetujuan_id uuid,
  dibuat timestamptz not null default now(),
  foreign key (rekening_id, pt_id) references public.rekening (id, pt_id) on delete cascade,
  foreign key (impor_id, pt_id) references public.impor (id, pt_id) on delete set null (impor_id),
  foreign key (kategori_id, pt_id) references public.kategori (id, pt_id) on delete set null (kategori_id),
  foreign key (aturan_id, pt_id) references public.aturan_cocok (id, pt_id) on delete set null (aturan_id),
  foreign key (persetujuan_id, pt_id) references public.persetujuan_terkait (id, pt_id),
  unique (rekening_id, sidik)
);
create index on public.mutasi (pt_id, tanggal);

create table public.aging_ar (
  id uuid primary key default gen_random_uuid(),
  pt_id text not null references public.pt (id) on delete cascade,
  impor_id uuid,
  tanggal_laporan date not null,
  nama_customer text not null,
  lawan_id uuid references public.lawan (id),
  belum_jt bigint not null default 0,
  h1_30 bigint not null default 0,
  h31_60 bigint not null default 0,
  h61_90 bigint not null default 0,
  h90_lebih bigint not null default 0,
  umur_tertua int not null default 0,
  foreign key (impor_id, pt_id) references public.impor (id, pt_id) on delete set null (impor_id)
);
create index on public.aging_ar (pt_id, tanggal_laporan);
