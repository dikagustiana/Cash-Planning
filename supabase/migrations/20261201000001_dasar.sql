-- Kas Grup — 0001 dasar: jenis, PT, anggota, fungsi peran.
-- Semua uang bigint rupiah. Tidak ada angka asli di berkas ini.

create schema if not exists privat;

create type public.peran_t as enum ('pemilik', 'kontroler', 'keuangan_pt', 'pengamat');
create type public.keyakinan_t as enum ('A', 'B', 'C');
create type public.asal_sel_t as enum ('kontrak', 'jadwal_bank', 'driver', 'tebakan', 'aktual', 'gulir');
create type public.arah_t as enum ('masuk', 'keluar');
create type public.kelompok_t as enum (
  'penerimaan', 'pembelian_utama', 'deposit', 'uang_jalan', 'gaji', 'biaya_tetap', 'pajak',
  'cicilan_pokok', 'cicilan_bunga', 'capex', 'antarperusahaan', 'dana_pusat_masuk',
  'dana_pusat_kembali', 'pindah_buku', 'lainnya'
);
create type public.status_saldo_t as enum ('rekening_koran', 'tb', 'perkiraan');
create type public.jenis_lawan_t as enum ('customer', 'pemasok', 'bank', 'pihak_terkait', 'pt_grup', 'pusat', 'karyawan', 'pemerintah', 'lainnya');

-- PT grup. Entitas PUSAT (Dana Pusat) bukan baris di sini; ia punya tabel sendiri.
create table public.pt (
  id text primary key check (id ~ '^[A-Z]{2,12}$' and id <> 'PUSAT'),
  nama text not null,
  saldo_minimum bigint not null default 0 check (saldo_minimum >= 0),
  saldo_minimum_otomatis boolean not null default true,
  urutan int not null default 0,
  dibuat timestamptz not null default now()
);

-- Anggota = pengguna aplikasi dengan peran. Satu pengguna satu peran.
create table public.anggota (
  user_id uuid primary key references auth.users (id) on delete cascade,
  nama text not null,
  peran public.peran_t not null,
  aktif boolean not null default true,
  dibuat timestamptz not null default now()
);
-- Hanya satu Pemilik (Dika) yang boleh ada: satu-satunya penyetuju.
create unique index anggota_satu_pemilik on public.anggota ((true)) where peran = 'pemilik';

-- PT yang boleh diakses keuangan_pt / pengamat. Pemilik & kontroler melihat semua.
create table public.anggota_pt (
  user_id uuid not null references public.anggota (user_id) on delete cascade,
  pt_id text not null references public.pt (id) on delete cascade,
  primary key (user_id, pt_id)
);

-- ---------- Fungsi peran (security definer, search_path terkunci) ----------

create or replace function privat.peran() returns public.peran_t
language sql stable security definer set search_path = '' as $$
  select a.peran from public.anggota a where a.user_id = auth.uid() and a.aktif
$$;

create or replace function privat.is_pemilik() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select a.peran = 'pemilik' from public.anggota a where a.user_id = auth.uid() and a.aktif), false)
$$;

create or replace function privat.is_grup() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select a.peran in ('pemilik', 'kontroler') from public.anggota a where a.user_id = auth.uid() and a.aktif), false)
$$;

-- Boleh membaca data PT p. 'PUSAT' hanya untuk pemilik & kontroler.
create or replace function privat.boleh_baca_pt(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case
      when a.peran in ('pemilik', 'kontroler') then true
      when p = 'PUSAT' then false
      else exists (select 1 from public.anggota_pt x where x.user_id = a.user_id and x.pt_id = p)
    end
    from public.anggota a where a.user_id = auth.uid() and a.aktif
  ), false)
$$;

-- Boleh menulis rencana/aktual PT p: pemilik, atau keuangan_pt yang ditugaskan ke p.
create or replace function privat.boleh_tulis_pt(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case
      when a.peran = 'pemilik' then true
      when a.peran = 'keuangan_pt' and p <> 'PUSAT' then
        exists (select 1 from public.anggota_pt x where x.user_id = a.user_id and x.pt_id = p)
      else false
    end
    from public.anggota a where a.user_id = auth.uid() and a.aktif
  ), false)
$$;

-- Boleh mengurus pekerjaan PT p (kontroler boleh di semua PT).
create or replace function privat.boleh_kerja_pt(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select privat.is_grup() or (p is not null and privat.boleh_tulis_pt(p))
$$;

-- Penjaga: dipanggil pemicu tabel yang hanya boleh diubah lewat fungsi security definer.
-- Di dalam fungsi security definer current_user = pemilik fungsi (bukan peran API).
create or replace function privat.tolak_bila_peran_api(pesan text) returns void
language plpgsql stable set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon', 'service_role') then
    raise exception '%', pesan using errcode = '42501';
  end if;
end $$;

create or replace function privat.cek_senin(d date) returns boolean
language sql immutable as $$ select extract(isodow from d) = 1 $$;

grant usage on schema privat to authenticated, anon, service_role;
grant execute on all functions in schema privat to authenticated, service_role;
