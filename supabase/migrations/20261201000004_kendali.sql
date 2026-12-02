-- Kas Grup — 0004 kendali: pekerjaan, skenario, jejak audit.

create type public.status_kerja_t as enum ('terbuka', 'proses', 'selesai', 'ditutup_otomatis', 'batal');
create type public.asal_kerja_t as enum ('otomatis', 'manual', 'register');

create table public.pekerjaan (
  id uuid primary key default gen_random_uuid(),
  pt_id text references public.pt (id) on delete cascade, -- null = grup
  kunci text not null, -- penanda stabil: pekerjaan tidak menggandakan diri
  jenis text not null,
  judul text not null,
  rincian text,
  kategori_id uuid,
  rupiah_dibuka bigint not null default 0 check (rupiah_dibuka >= 0),
  pic text,
  tenggat date,
  status public.status_kerja_t not null default 'terbuka',
  asal public.asal_kerja_t not null,
  bukti_path text,
  dibuat timestamptz not null default now(),
  ditutup timestamptz,
  ditutup_oleh uuid,
  data jsonb not null default '{}',
  foreign key (kategori_id, pt_id) references public.kategori (id, pt_id) on delete set null (kategori_id),
  check (status <> 'selesai' or bukti_path is not null),
  check (status <> 'ditutup_otomatis' or asal = 'otomatis')
);
create unique index pekerjaan_kunci_terbuka on public.pekerjaan (kunci) where status in ('terbuka', 'proses');
create index on public.pekerjaan (pt_id, status);

create table public.skenario (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  data jsonb not null,
  hasil jsonb,
  dibuat_oleh uuid default auth.uid(),
  dibuat timestamptz not null default now()
);

alter table public.pencairan
  add constraint pencairan_skenario_fk foreign key (skenario_id) references public.skenario (id) on delete set null;

create table public.audit_log (
  id bigserial primary key,
  tabel text not null,
  aksi text not null,
  pt_id text,
  baris jsonb, -- kunci baris
  lama jsonb,
  baru jsonb,
  oleh uuid,
  waktu timestamptz not null default now()
);
create index on public.audit_log (pt_id, waktu desc);
create index on public.audit_log (tabel, waktu desc);

-- Pemicu audit umum: dijalankan sebagai pemilik fungsi supaya peran API bisa menulis log
-- tanpa punya hak INSERT langsung ke audit_log.
create or replace function privat.catat_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r jsonb;
  pt text;
begin
  r := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  pt := coalesce(r ->> 'pt_id', case when tg_table_name in ('pusat_setoran', 'pusat_pengaturan', 'pusat_lepas_cadangan') then 'PUSAT' end);
  if tg_table_name = 'pt' then pt := r ->> 'id'; end if;
  insert into public.audit_log (tabel, aksi, pt_id, baris, lama, baru, oleh)
  values (
    tg_table_name, tg_op, pt,
    jsonb_strip_nulls(jsonb_build_object('id', r -> 'id', 'versi_id', r -> 'versi_id', 'kategori_id', r -> 'kategori_id', 'minggu', r -> 'minggu')),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end,
    auth.uid()
  );
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'pt', 'anggota', 'anggota_pt', 'pengaturan', 'rekening', 'saldo_awal', 'kategori', 'versi_rencana', 'sel', 'driver',
    'kunci_minggu', 'mutasi', 'aturan_cocok', 'aging_ar', 'fasilitas', 'jadwal_fasilitas', 'pusat_setoran',
    'pusat_pengaturan', 'pusat_lepas_cadangan', 'pencairan', 'pencairan_kembali', 'gerbang', 'ic_saldo',
    'persetujuan_terkait', 'pekerjaan', 'lawan'
  ] loop
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function privat.catat_audit()', t);
  end loop;
end $$;
