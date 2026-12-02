-- Kas Grup — 0003 uang: utang, Dana Pusat, antarperusahaan, gerbang.

create type public.jenis_fasilitas_t as enum (
  'bank_kmk', 'bank_ki', 'leasing', 'pemegang_saham', 'dana_pusat', 'antarperusahaan', 'lainnya'
);

create table public.fasilitas (
  id uuid primary key default gen_random_uuid(),
  pt_id text not null references public.pt (id) on delete cascade,
  lawan_id uuid references public.lawan (id),
  jenis public.jenis_fasilitas_t not null,
  nama text not null,
  plafon bigint check (plafon >= 0),
  saldo bigint not null default 0,
  saldo_tanggal date,
  bunga_bps int not null default 0 check (bunga_bps between 0 and 10000),
  mulai date,
  tenor_bulan int check (tenor_bulan > 0),
  keyakinan_jadwal public.keyakinan_t not null default 'C',
  covenant_dscr_x100 int check (covenant_dscr_x100 > 0), -- 120 = 1,20x
  pencairan_id uuid, -- bila jenis dana_pusat
  catatan text,
  unique (id, pt_id)
);

alter table public.kategori
  add constraint kategori_fasilitas_fk foreign key (fasilitas_id, pt_id)
  references public.fasilitas (id, pt_id) on delete set null (fasilitas_id);

create table public.jadwal_fasilitas (
  fasilitas_id uuid not null,
  pt_id text not null,
  tanggal date not null,
  pokok bigint not null default 0 check (pokok >= 0),
  bunga bigint not null default 0 check (bunga >= 0),
  keyakinan public.keyakinan_t not null default 'C',
  primary key (fasilitas_id, tanggal),
  foreign key (fasilitas_id, pt_id) references public.fasilitas (id, pt_id) on delete cascade
);

-- ---------- Dana Pusat ----------

create table public.pusat_setoran (
  id uuid primary key default gen_random_uuid(),
  tanggal date not null,
  jumlah bigint not null check (jumlah <> 0),
  keterangan text not null,
  dicatat_oleh uuid not null,
  waktu timestamptz not null default now()
);

create table public.pusat_pengaturan (
  id boolean primary key default true check (id), -- satu baris
  cadangan bigint not null default 0 check (cadangan >= 0),
  cadangan_sampai date,
  diubah_oleh uuid,
  diubah timestamptz not null default now()
);

-- Pelepasan sebagian cadangan sebelum tanggalnya: wajib alasan tertulis.
create table public.pusat_lepas_cadangan (
  id uuid primary key default gen_random_uuid(),
  jumlah bigint not null check (jumlah > 0),
  alasan text not null check (length(trim(alasan)) >= 10),
  oleh uuid not null,
  waktu timestamptz not null default now()
);

create type public.status_pencairan_t as enum (
  'diusulkan', 'disetujui', 'dicatat_keluar', 'diterima_pt', 'ditolak', 'dibatalkan'
);
create type public.bentuk_dana_t as enum (
  'pinjaman_pemegang_saham', 'pinjaman_antarperusahaan', 'setoran_modal'
);

create table public.pencairan (
  id uuid primary key default gen_random_uuid(),
  pt_id text not null references public.pt (id),
  jumlah bigint not null check (jumlah > 0),
  minggu date not null check (privat.cek_senin(minggu)),
  bentuk public.bentuk_dana_t not null,
  bunga_bps int not null default 0 check (bunga_bps between 0 and 5000),
  jatuh_tempo date,
  alasan text not null,
  status public.status_pencairan_t not null default 'diusulkan',
  versi_rencana_id uuid,
  skenario_id uuid,
  diusulkan_oleh uuid not null,
  dibuat timestamptz not null default now(),
  bukti_perjanjian text,
  bukti_transfer text,
  unique (id, pt_id)
);

-- Jejak tak terhapus: tiap perubahan status pencairan.
create table public.pencairan_peristiwa (
  id bigserial primary key,
  pencairan_id uuid not null references public.pencairan (id),
  pt_id text not null,
  dari_status public.status_pencairan_t,
  ke_status public.status_pencairan_t not null,
  oleh uuid not null,
  peran_oleh public.peran_t not null,
  waktu timestamptz not null default now(),
  dari_mana jsonb,
  versi_rencana_id uuid,
  gerbang jsonb,
  catatan text
);
create index on public.pencairan_peristiwa (pencairan_id);

-- Pengembalian dari PT ke Pusat (jadwal + aktual).
create table public.pencairan_kembali (
  id uuid primary key default gen_random_uuid(),
  pencairan_id uuid not null,
  pt_id text not null,
  tanggal date not null,
  pokok bigint not null default 0 check (pokok >= 0),
  bunga bigint not null default 0 check (bunga >= 0),
  status text not null default 'rencana' check (status in ('rencana', 'diterima_pusat')),
  foreign key (pencairan_id, pt_id) references public.pencairan (id, pt_id) on delete cascade
);

-- Gerbang pencairan per PT (diperiksa otomatis saat persetujuan).
create table public.gerbang (
  pt_id text not null references public.pt (id) on delete cascade,
  kode text not null check (kode in ('g1_rekening_koran', 'g2_aktual_cocok', 'g3_tanpa_keluar_terkait', 'g4_aging_ar', 'g5_pertanyaan')),
  aktif boolean not null default true,
  parameter jsonb not null default '{}',
  primary key (pt_id, kode)
);

-- ---------- Antarperusahaan ----------

-- Saldo antarperusahaan menurut buku pencatat. + piutang, - utang.
create table public.ic_saldo (
  id uuid primary key default gen_random_uuid(),
  pt_id text not null references public.pt (id) on delete cascade,
  lawan_id uuid not null references public.lawan (id),
  tanggal date not null,
  saldo bigint not null,
  sumber text,
  dibuat timestamptz not null default now(),
  unique (pt_id, lawan_id, tanggal)
);
