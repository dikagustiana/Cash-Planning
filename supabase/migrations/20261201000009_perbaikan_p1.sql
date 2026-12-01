-- Kas Grup — 0009 perbaikan sesudah nasihat P1 (lihat docs/NASIHAT.md).
-- Nomor di komentar = nomor temuan P1.

-- Hari kerja di WIB, bukan UTC server (#25).
create or replace function privat.hari_ini() returns date
language sql stable as $$ select (now() at time zone 'Asia/Jakarta')::date $$;

-- ---------- #4 pengaturan per PT ----------
alter table public.pengaturan add column pt_id text references public.pt (id) on delete cascade;
drop policy baca on public.pengaturan;
drop policy tulis on public.pengaturan;
create policy baca on public.pengaturan for select to authenticated
  using ((pt_id is null and privat.peran() is not null) or (pt_id is not null and privat.boleh_baca_pt(pt_id)));
create policy tulis on public.pengaturan for all to authenticated using (privat.is_pemilik()) with check (privat.is_pemilik());

-- ---------- #3 #26 data Pusat & "dari mana" hanya untuk pemilik/kontroler ----------
create table public.pencairan_rahasia (
  peristiwa_id bigint primary key references public.pencairan_peristiwa (id),
  pencairan_id uuid not null references public.pencairan (id),
  dari_mana jsonb,
  pusat_sebelum jsonb,
  potret_rencana jsonb
);
alter table public.pencairan_rahasia enable row level security;
create policy baca on public.pencairan_rahasia for select to authenticated using (privat.is_grup());
create trigger jaga before insert or update or delete on public.pencairan_rahasia
for each row execute function privat.jaga_tambah_saja();
revoke insert, update, delete, truncate on public.pencairan_rahasia from authenticated, anon;
revoke all on public.pencairan_rahasia from anon;
grant select on public.pencairan_rahasia to authenticated;

-- Peristiwa publik (dibaca PT) tidak lagi memuat dari_mana; rahasia di tabel terpisah.
create or replace function privat.peristiwa(p_id uuid, p_dari public.status_pencairan_t, p_ke public.status_pencairan_t,
  p_dari_mana jsonb, p_versi uuid, p_gerbang jsonb, p_catatan text,
  p_pusat jsonb default null, p_potret jsonb default null) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  insert into public.pencairan_peristiwa (pencairan_id, pt_id, dari_status, ke_status, oleh, peran_oleh, dari_mana, versi_rencana_id, gerbang, catatan)
  select p_id, c.pt_id, p_dari, p_ke, auth.uid(), privat.peran(), null, p_versi, p_gerbang, p_catatan
  from public.pencairan c where c.id = p_id
  returning id into v;
  if v is null then raise exception 'pencairan tidak ada' using errcode = 'P0002'; end if;
  insert into public.pencairan_rahasia (peristiwa_id, pencairan_id, dari_mana, pusat_sebelum, potret_rencana)
  values (v, p_id, privat.dari_mana(p_dari_mana), p_pusat, p_potret);
  return v;
end $$;
drop function privat.peristiwa(uuid, public.status_pencairan_t, public.status_pencairan_t, jsonb, uuid, jsonb, text);

-- ---------- #2 lawan pihak terkait / PT grup / Pusat hanya ditulis Pemilik; jenis beku ----------
create or replace function privat.jaga_lawan() returns trigger
language plpgsql set search_path = '' as $$
declare api boolean := current_user in ('authenticated', 'anon', 'service_role');
begin
  if api and not privat.is_pemilik() and (
       (tg_op <> 'INSERT' and old.jenis in ('pihak_terkait', 'pt_grup', 'pusat'))
    or (tg_op <> 'DELETE' and new.jenis in ('pihak_terkait', 'pt_grup', 'pusat'))
  ) then
    raise exception 'lawan pihak terkait / PT grup / Pusat hanya diatur Pemilik' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.jenis is distinct from old.jenis and exists (
    select 1 from public.kategori k where k.lawan_id = old.id
  ) then
    raise exception 'jenis lawan yang sudah dipakai kategori tidak boleh diganti' using errcode = '23514';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger jaga before insert or update or delete on public.lawan
for each row execute function privat.jaga_lawan();

-- Kategori: arah/kelompok/lawan beku bila sudah berisi sel ATAU mutasi.
create or replace function privat.jaga_kategori() returns trigger
language plpgsql set search_path = '' as $$
declare j public.jenis_lawan_t;
begin
  if new.lawan_id is not null then
    select jenis into j from public.lawan where id = new.lawan_id;
  end if;
  if new.kelompok = 'antarperusahaan' and (j is null or j not in ('pihak_terkait', 'pt_grup')) then
    raise exception 'kategori antarperusahaan wajib punya lawan pihak terkait atau PT grup' using errcode = '23514';
  end if;
  if new.kelompok in ('dana_pusat_masuk', 'dana_pusat_kembali') and (j is null or j <> 'pusat') then
    raise exception 'kategori Dana Pusat wajib berlawan PUSAT' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' and (new.lawan_id, new.arah, new.kelompok) is distinct from (old.lawan_id, old.arah, old.kelompok)
     and (exists (select 1 from public.sel s where s.kategori_id = old.id)
          or exists (select 1 from public.mutasi m where m.kategori_id = old.id)) then
    raise exception 'arah, kelompok, dan lawan kategori yang sudah dipakai tidak boleh diganti; buat kategori baru' using errcode = '23514';
  end if;
  return new;
end $$;

-- ---------- #1 persetujuan pihak terkait mengikat lawan, masa berlaku, dan kuota (rencana + aktual) ----------
create or replace function privat.terpakai_persetujuan(p_id uuid, p_kecuali_sel jsonb default null, p_kecuali_mutasi uuid default null) returns bigint
language sql stable security definer set search_path = '' as $$
  select
    coalesce((
      select sum(greatest(s.nilai, coalesce(s.tinggi, s.nilai)))
      from public.sel s join public.versi_rencana vr on vr.id = s.versi_id and vr.status = 'aktif'
      where s.persetujuan_id = p_id
        and not exists (select 1 from public.kunci_minggu km where km.pt_id = s.pt_id and km.minggu = s.minggu)
        and (p_kecuali_sel is null or not (s.versi_id = (p_kecuali_sel ->> 'versi_id')::uuid
             and s.kategori_id = (p_kecuali_sel ->> 'kategori_id')::uuid and s.minggu = (p_kecuali_sel ->> 'minggu')::date))
    ), 0)
    + coalesce((
      select sum(-m.jumlah) from public.mutasi m
      where m.persetujuan_id = p_id and m.jumlah < 0 and m.id is distinct from p_kecuali_mutasi
    ), 0)
$$;

create or replace function privat.jaga_sel() returns trigger
language plpgsql set search_path = '' as $$
declare
  r record;
  vr public.versi_rencana;
  k record;
  p record;
  terpakai bigint;
  api boolean := current_user in ('authenticated', 'anon', 'service_role');
begin
  r := case when tg_op = 'DELETE' then old else new end;
  select * into vr from public.versi_rencana where id = r.versi_id;
  if vr.status = 'arsip' then
    raise exception 'versi rencana yang diarsip tidak boleh diubah' using errcode = '42501';
  end if;
  if api and exists (select 1 from public.kunci_minggu km where km.pt_id = r.pt_id and km.minggu = r.minggu) then
    raise exception 'minggu % sudah dikunci untuk %', r.minggu, r.pt_id using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then return old; end if;

  -- #17 minggu harus di jendela 13 minggu versinya; nilai USD dinormalkan; asal aktual tidak diketik.
  if new.minggu < vr.w1 or new.minggu > vr.w1 + 84 then
    raise exception 'minggu % di luar jendela versi (W1 %)', new.minggu, vr.w1 using errcode = '23514';
  end if;
  if new.usd_sen is not null then
    new.nilai := round(new.usd_sen::numeric * new.kurs_x100 / 10000)::bigint;
    if new.rendah is not null and new.rendah > new.nilai then new.rendah := new.nilai; end if;
    if new.tinggi is not null and new.tinggi < new.nilai then new.tinggi := new.nilai; end if;
  end if;
  if api and new.asal = 'aktual' then
    raise exception 'aktual hanya dari mutasi rekening koran, tidak diketik di sel' using errcode = '23514';
  end if;

  select kt.arah, kt.kelompok, l.jenis as jenis_lawan, kt.lawan_id
    into k from public.kategori kt left join public.lawan l on l.id = kt.lawan_id
    where kt.id = new.kategori_id;

  if k.kelompok in ('dana_pusat_masuk', 'dana_pusat_kembali') and api then
    raise exception 'baris Dana Pusat diturunkan dari pencairan yang disetujui, tidak diketik' using errcode = '42501';
  end if;

  if k.arah = 'keluar' and k.jenis_lawan in ('pihak_terkait', 'pt_grup') and greatest(new.nilai, coalesce(new.tinggi, 0)) > 0 then
    if new.persetujuan_id is null then
      raise exception 'keluar ke pihak terkait butuh persetujuan Pemilik' using errcode = '42501';
    end if;
    select * into p from public.persetujuan_terkait where id = new.persetujuan_id;
    if p.status <> 'disetujui' or p.lawan_id <> k.lawan_id or p.pt_id <> new.pt_id
       or new.minggu + 6 < p.berlaku_mulai or new.minggu > p.berlaku_sampai then
      raise exception 'persetujuan pihak terkait tidak berlaku untuk sel ini' using errcode = '42501';
    end if;
    terpakai := privat.terpakai_persetujuan(new.persetujuan_id,
      jsonb_build_object('versi_id', new.versi_id, 'kategori_id', new.kategori_id, 'minggu', new.minggu));
    if terpakai + greatest(new.nilai, coalesce(new.tinggi, new.nilai)) > p.jumlah_maks then
      raise exception 'jumlah melampaui persetujuan pihak terkait (sisa %)', p.jumlah_maks - terpakai using errcode = '42501';
    end if;
  end if;
  new.diubah := now();
  new.diubah_oleh := auth.uid();
  return new;
end $$;

-- Mutasi: persetujuan harus cocok PT, lawan kategori, tanggal, dan kuota; minggu terkunci beku (#1, #14).
create or replace function privat.jaga_mutasi() returns trigger
language plpgsql set search_path = '' as $$
declare
  r record;
  p public.persetujuan_terkait;
  lawan_kat uuid;
  api boolean := current_user in ('authenticated', 'anon', 'service_role');
begin
  r := case when tg_op = 'DELETE' then old else new end;
  if api and tg_op in ('UPDATE', 'DELETE') and exists (
    select 1 from public.kunci_minggu km
    where km.pt_id = old.pt_id and old.tanggal between km.minggu and km.minggu + 6
  ) then
    raise exception 'mutasi di minggu terkunci tidak boleh diubah atau dihapus' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then
    if api and not privat.is_pemilik() then
      raise exception 'mutasi rekening koran hanya dihapus Pemilik' using errcode = '42501';
    end if;
    return old;
  end if;
  if new.persetujuan_id is not null then
    select * into p from public.persetujuan_terkait where id = new.persetujuan_id;
    select lawan_id into lawan_kat from public.kategori where id = new.kategori_id;
    if p.status is distinct from 'disetujui' or p.pt_id <> new.pt_id or lawan_kat is distinct from p.lawan_id
       or new.tanggal < p.berlaku_mulai or new.tanggal > p.berlaku_sampai or new.jumlah >= 0 then
      raise exception 'persetujuan tidak berlaku untuk mutasi ini (lawan, PT, tanggal, atau arah tidak cocok)' using errcode = '42501';
    end if;
    if privat.terpakai_persetujuan(p.id, null, new.id) + (-new.jumlah) > p.jumlah_maks then
      raise exception 'mutasi melampaui kuota persetujuan pihak terkait' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
drop trigger jaga on public.mutasi;
create trigger jaga before insert or update or delete on public.mutasi
for each row execute function privat.jaga_mutasi();

-- g3 juga menghitung mutasi keluar yang keterangannya memuat nama pihak terkait,
-- walau belum dicocokkan / dicocokkan ke kategori lain (#1).
create or replace function privat.periksa_gerbang(p_pt text, p_hari date default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  g record;
  hasil jsonb := '[]'::jsonb;
  lulus boolean;
  rinci text;
  n_total int; n_cocok int;
  hari date := coalesce(p_hari, privat.hari_ini());
  senin date := hari - (extract(isodow from hari)::int - 1);
  tgl date;
begin
  for g in select * from public.gerbang where pt_id = p_pt and aktif order by kode loop
    lulus := false; rinci := '';
    if g.kode = 'g1_rekening_koran' then
      -- #19: hanya saldo rekening koran yang berasal dari impor yang dihitung.
      select min(t) into tgl from (
        select (select max(s.tanggal) from public.saldo_awal s
                where s.rekening_id = r.id and s.status = 'rekening_koran' and s.impor_id is not null) as t
        from public.rekening r where r.pt_id = p_pt and r.aktif and r.bank <> 'KAS'
      ) x;
      lulus := tgl is not null and tgl >= hari - coalesce((g.parameter ->> 'maks_hari')::int, 7);
      rinci := coalesce('rekening koran tertua ' || tgl::text, 'ada rekening tanpa rekening koran hasil impor');
    elsif g.kode = 'g2_aktual_cocok' then
      select count(*), count(kategori_id) into n_total, n_cocok from public.mutasi
        where pt_id = p_pt and tanggal >= senin - 7 and tanggal < senin;
      lulus := n_total > 0 and n_cocok * 100 >= n_total * coalesce((g.parameter ->> 'min_persen')::int, 80);
      rinci := n_cocok || ' dari ' || n_total || ' mutasi minggu lalu cocok';
    elsif g.kode = 'g3_tanpa_keluar_terkait' then
      select count(*) into n_total from public.mutasi m
        left join public.kategori k on k.id = m.kategori_id
        left join public.lawan lk on lk.id = k.lawan_id
        where m.pt_id = p_pt and m.jumlah < 0 and m.persetujuan_id is null
          and m.tanggal >= hari - coalesce((g.parameter ->> 'hari')::int, 14)
          and (lk.jenis in ('pihak_terkait', 'pt_grup')
               or exists (select 1 from public.lawan l
                          where l.jenis in ('pihak_terkait', 'pt_grup') and (l.pt_id is null or l.pt_id = p_pt)
                            and length(l.nama) >= 4 and m.keterangan ilike '%' || l.nama || '%'));
      lulus := n_total = 0;
      rinci := n_total || ' keluar ke pihak terkait tanpa persetujuan';
    elsif g.kode = 'g4_aging_ar' then
      select max(tanggal_laporan) into tgl from public.aging_ar where pt_id = p_pt;
      lulus := tgl is not null and tgl >= hari - coalesce((g.parameter ->> 'maks_hari')::int, 7);
      rinci := coalesce('aging terakhir ' || tgl::text, 'aging AR belum pernah dikirim');
    elsif g.kode = 'g5_pertanyaan' then
      select (nilai ->> 'jawaban') into rinci from public.pengaturan
        where kunci = g.parameter ->> 'kunci' and (pt_id = p_pt or pt_id is null)
        order by pt_id nulls last limit 1;
      lulus := rinci is not null and length(trim(rinci)) > 0;
      rinci := coalesce(g.parameter ->> 'pertanyaan', g.parameter ->> 'kunci') || ': ' || coalesce(rinci, 'belum dijawab');
    end if;
    hasil := hasil || jsonb_build_array(jsonb_build_object('kode', g.kode, 'lulus', lulus, 'rincian', rinci));
  end loop;
  return hasil;
end $$;
drop function if exists privat.periksa_gerbang(text);

alter table public.saldo_awal add column impor_id uuid;
alter table public.saldo_awal add constraint saldo_awal_impor_fk foreign key (impor_id, pt_id) references public.impor (id, pt_id) on delete set null (impor_id);

-- ---------- #7 fasilitas Dana Pusat hanya lewat fungsi ----------
create or replace function privat.jaga_fasilitas() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (tg_op <> 'INSERT' and old.jenis = 'dana_pusat') or (tg_op <> 'DELETE' and new.jenis = 'dana_pusat') then
    perform privat.tolak_bila_peran_api('fasilitas Dana Pusat hanya diubah lewat fungsi Pusat');
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger jaga before insert or update or delete on public.fasilitas
for each row execute function privat.jaga_fasilitas();

create or replace function privat.jaga_jadwal_fasilitas() returns trigger
language plpgsql set search_path = '' as $$
declare j public.jenis_fasilitas_t;
begin
  select jenis into j from public.fasilitas where id = coalesce(new.fasilitas_id, old.fasilitas_id);
  if j = 'dana_pusat' then
    perform privat.tolak_bila_peran_api('jadwal Dana Pusat hanya diubah lewat fungsi Pusat');
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger jaga before insert or update or delete on public.jadwal_fasilitas
for each row execute function privat.jaga_jadwal_fasilitas();

-- ---------- #11 urutan status pencairan dipaksa ----------
create or replace function privat.jaga_pencairan() returns trigger
language plpgsql set search_path = '' as $$
declare akhir public.pencairan_peristiwa;
begin
  perform privat.tolak_bila_peran_api('pencairan hanya bisa diubah lewat fungsi persetujuan');
  if tg_op = 'DELETE' then
    raise exception 'pencairan tidak boleh dihapus' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' then
    if new.status <> 'diusulkan' then
      raise exception 'pencairan baru harus berstatus diusulkan' using errcode = '23514';
    end if;
    return new;
  end if;
  if (new.pt_id, new.jumlah, new.minggu, new.bentuk, new.bunga_bps) is distinct from
     (old.pt_id, old.jumlah, old.minggu, old.bentuk, old.bunga_bps) then
    raise exception 'jumlah, PT, minggu, bentuk, dan bunga pencairan tidak boleh diubah; batalkan dan usulkan ulang' using errcode = '23514';
  end if;
  if new.status is distinct from old.status then
    if not ((old.status = 'diusulkan' and new.status in ('disetujui', 'ditolak', 'dibatalkan'))
         or (old.status = 'disetujui' and new.status in ('dicatat_keluar', 'ditolak'))
         or (old.status = 'dicatat_keluar' and new.status = 'diterima_pt')) then
      raise exception 'perpindahan status % -> % tidak sah', old.status, new.status using errcode = '23514';
    end if;
    select * into akhir from public.pencairan_peristiwa where pencairan_id = new.id order by id desc limit 1;
    if akhir.ke_status is distinct from new.status or akhir.dari_status is distinct from old.status then
      raise exception 'perpindahan status harus didahului peristiwa yang sama' using errcode = '42501';
    end if;
  end if;
  if new.status in ('disetujui', 'dicatat_keluar', 'diterima_pt') then
    if not exists (
      select 1 from public.pencairan_peristiwa e
      join public.anggota a on a.user_id = e.oleh
      where e.pencairan_id = new.id and e.ke_status = 'disetujui' and a.peran = 'pemilik' and e.peran_oleh = 'pemilik'
    ) then
      raise exception 'pencairan belum disetujui Pemilik' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

-- ---------- #12 peran pemilik & audit_log tidak bisa dipalsukan lewat API (termasuk kunci layanan) ----------
create or replace function privat.jaga_anggota() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon', 'service_role') and (
       (tg_op <> 'INSERT' and old.peran = 'pemilik')
    or (tg_op <> 'DELETE' and new.peran = 'pemilik')
  ) then
    raise exception 'peran Pemilik hanya diatur lewat SQL oleh pemilik basis data (docs/PASANG.md)' using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger jaga before insert or update or delete on public.anggota
for each row execute function privat.jaga_anggota();

create or replace function privat.jaga_audit_tambah() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform privat.tolak_bila_peran_api('audit_log hanya ditulis pemicu');
  return new;
end $$;
create trigger jaga_tambah before insert on public.audit_log
for each row execute function privat.jaga_audit_tambah();

-- ---------- #14 #15 hapus & status versi ----------
drop policy hapus on public.versi_rencana;
create policy hapus on public.versi_rencana for delete to authenticated using (privat.is_pemilik() and status = 'draf');
drop policy hapus on public.rekening;
create policy hapus on public.rekening for delete to authenticated using (privat.is_pemilik());
drop policy hapus on public.kategori;
create policy hapus on public.kategori for delete to authenticated using (privat.is_pemilik());
drop policy hapus on public.saldo_awal;
create policy hapus on public.saldo_awal for delete to authenticated using (privat.is_pemilik());

create or replace function privat.jaga_versi() returns trigger
language plpgsql set search_path = '' as $$
declare api boolean := current_user in ('authenticated', 'anon', 'service_role');
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draf' then raise exception 'hanya versi draf yang boleh dihapus' using errcode = '42501'; end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if new.status = 'arsip' then raise exception 'versi tidak boleh dibuat langsung sebagai arsip' using errcode = '23514'; end if;
    if api and new.status = 'aktif' and exists (select 1 from public.versi_rencana v where v.pt_id = new.pt_id and v.status = 'arsip') then
      raise exception 'versi aktif baru dibuat lewat gulir_rencana' using errcode = '42501';
    end if;
    return new;
  end if;
  if old.status = 'arsip' then
    raise exception 'versi arsip tidak boleh diubah' using errcode = '42501';
  end if;
  if new.w1 is distinct from old.w1 or new.pt_id is distinct from old.pt_id then
    raise exception 'W1 dan PT versi tidak boleh diubah' using errcode = '23514';
  end if;
  if new.status is distinct from old.status and not (
       (old.status = 'draf' and new.status = 'aktif') or (old.status = 'aktif' and new.status = 'arsip')
  ) then
    raise exception 'status versi % -> % tidak sah', old.status, new.status using errcode = '23514';
  end if;
  if new.status = 'arsip' then new.dibekukan := now(); end if;
  return new;
end $$;

-- Rekening: menonaktifkan hanya Pemilik (#19).
create or replace function privat.jaga_rekening() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.aktif is distinct from old.aktif and current_user in ('authenticated', 'anon', 'service_role') and not privat.is_pemilik() then
    raise exception 'mengaktifkan/menonaktifkan rekening hanya Pemilik' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger jaga before update on public.rekening
for each row execute function privat.jaga_rekening();

-- ---------- #20 pekerjaan ----------
drop index public.pekerjaan_kunci_terbuka;
create unique index pekerjaan_kunci_terbuka on public.pekerjaan (coalesce(pt_id, 'GRUP'), kunci) where status in ('terbuka', 'proses');
alter table public.pekerjaan add constraint pekerjaan_bukti_awalan
  check (bukti_path is null or bukti_path like coalesce(pt_id, 'PUSAT') || '/%');

create or replace function privat.jaga_pekerjaan() returns trigger
language plpgsql set search_path = '' as $$
declare api boolean := current_user in ('authenticated', 'anon', 'service_role');
begin
  if tg_op = 'UPDATE' and api and new.status = 'batal' and old.status <> 'batal' and not privat.is_grup() then
    raise exception 'membatalkan pekerjaan hanya pemilik/kontroler' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and api and new.status = 'ditutup_otomatis' and old.status <> 'ditutup_otomatis' and not privat.is_grup() then
    raise exception 'tutup otomatis hanya lewat sinkron pemilik/kontroler' using errcode = '42501';
  end if;
  if new.status in ('selesai', 'ditutup_otomatis', 'batal') and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    new.ditutup := now();
    new.ditutup_oleh := auth.uid();
  end if;
  if tg_op = 'UPDATE' and old.status in ('selesai', 'ditutup_otomatis', 'batal') and new.status in ('terbuka', 'proses')
     and not privat.is_grup() then
    raise exception 'pekerjaan yang sudah ditutup hanya dibuka lagi oleh pemilik/kontroler' using errcode = '42501';
  end if;
  return new;
end $$;

-- Sinkron otomatis: hanya pemilik/kontroler, dan hanya menutup jenis yang dicakup pembangkit.
create or replace function public.sinkron_pekerjaan(p_pt text, p_daftar jsonb, p_jenis text[] default null) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  it jsonb;
  dibuat int := 0; diperbarui int := 0; ditutup int := 0;
  kunci_ada text[] := '{}';
begin
  if not privat.is_grup() then
    raise exception 'sinkron pekerjaan otomatis hanya pemilik/kontroler' using errcode = '42501';
  end if;
  for it in select * from jsonb_array_elements(coalesce(p_daftar, '[]'::jsonb)) loop
    kunci_ada := kunci_ada || (it ->> 'kunci');
    update public.pekerjaan set
      judul = it ->> 'judul', rincian = it ->> 'rincian',
      rupiah_dibuka = coalesce((it ->> 'rupiah_dibuka')::bigint, 0), data = coalesce(it -> 'data', '{}')
    where kunci = it ->> 'kunci' and pt_id is not distinct from p_pt and status in ('terbuka', 'proses');
    if found then
      diperbarui := diperbarui + 1;
    else
      insert into public.pekerjaan (pt_id, kunci, jenis, judul, rincian, kategori_id, rupiah_dibuka, pic, tenggat, asal, data)
      values (p_pt, it ->> 'kunci', it ->> 'jenis', it ->> 'judul', it ->> 'rincian', nullif(it ->> 'kategori_id', '')::uuid,
              coalesce((it ->> 'rupiah_dibuka')::bigint, 0), it ->> 'pic', nullif(it ->> 'tenggat', '')::date, 'otomatis',
              coalesce(it -> 'data', '{}'));
      dibuat := dibuat + 1;
    end if;
  end loop;
  update public.pekerjaan set status = 'ditutup_otomatis'
    where asal = 'otomatis' and status in ('terbuka', 'proses') and pt_id is not distinct from p_pt
      and not (kunci = any (kunci_ada))
      and (p_jenis is null or jenis = any (p_jenis));
  get diagnostics ditutup = row_count;
  return jsonb_build_object('dibuat', dibuat, 'diperbarui', diperbarui, 'ditutup', ditutup);
end $$;
drop function public.sinkron_pekerjaan(text, jsonb);

-- ---------- Fungsi Pusat yang diperbaiki (#6 #8 #9 #10 #15 #29) ----------
alter table public.pencairan add column tanggal_keluar date;
alter table public.pencairan_kembali add column pokok_diterima bigint not null default 0 check (pokok_diterima >= 0);
alter table public.pencairan_kembali add column bunga_diterima bigint not null default 0 check (bunga_diterima >= 0);
alter table public.pencairan_kembali add column tanggal_diterima date;

create or replace function privat.hitung_pusat() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  setoran bigint; komitmen bigint; keluar bigint; kembali bigint;
  cad bigint; cad_sampai date; lepas bigint; cad_efektif bigint;
begin
  select coalesce(sum(jumlah), 0) into setoran from public.pusat_setoran;
  select coalesce(sum(jumlah) filter (where status in ('disetujui', 'dicatat_keluar', 'diterima_pt')), 0),
         coalesce(sum(jumlah) filter (where status in ('dicatat_keluar', 'diterima_pt')), 0)
    into komitmen, keluar from public.pencairan;
  select coalesce(sum(pokok_diterima + bunga_diterima), 0) into kembali from public.pencairan_kembali;
  select cadangan, cadangan_sampai into cad, cad_sampai from public.pusat_pengaturan where id;
  select coalesce(sum(jumlah), 0) into lepas from public.pusat_lepas_cadangan;
  cad_efektif := case when cad_sampai is not null and privat.hari_ini() <= cad_sampai then greatest(0, coalesce(cad, 0) - lepas) else 0 end;
  return jsonb_build_object(
    'setoran', setoran, 'komitmen', komitmen, 'keluar', keluar, 'kembali', kembali,
    'saldo_bank', setoran - keluar + kembali, 'terikat', komitmen - keluar,
    'cadangan', cad_efektif, 'cadangan_sampai', cad_sampai,
    'tersedia', setoran + kembali - komitmen - cad_efektif
  );
end $$;

create or replace function public.periksa_gerbang(p_pt text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privat.boleh_baca_pt(p_pt) then
    raise exception 'tidak boleh membaca PT %', p_pt using errcode = '42501';
  end if;
  return privat.periksa_gerbang(p_pt, null);
end $$;

create or replace function privat.potret_versi(p_versi uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'versi_id', p_versi,
    'jumlah_sel', count(*),
    'jumlah_nilai', coalesce(sum(nilai), 0),
    'md5', md5(coalesce(string_agg(kategori_id::text || minggu::text || nilai::text || coalesce(rendah, -1)::text || coalesce(tinggi, -1)::text, ',' order by kategori_id, minggu), ''))
  ) from public.sel where versi_id = p_versi
$$;

create or replace function public.usul_pencairan(
  p_pt text, p_jumlah bigint, p_minggu date, p_bentuk public.bentuk_dana_t, p_bunga_bps int,
  p_jatuh_tempo date, p_alasan text, p_skenario uuid default null, p_dari_mana jsonb default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_versi uuid;
begin
  if privat.peran() is null or privat.peran() = 'pengamat' or not (privat.is_grup() or privat.boleh_tulis_pt(p_pt)) then
    raise exception 'tidak boleh mengusulkan pencairan untuk %', p_pt using errcode = '42501';
  end if;
  if p_alasan is null or length(trim(p_alasan)) < 5 then
    raise exception 'alasan pencairan wajib diisi' using errcode = '23514';
  end if;
  select id into v_versi from public.versi_rencana where pt_id = p_pt and status = 'aktif';
  insert into public.pencairan (pt_id, jumlah, minggu, bentuk, bunga_bps, jatuh_tempo, alasan, versi_rencana_id, skenario_id, diusulkan_oleh)
  values (p_pt, p_jumlah, p_minggu, p_bentuk, coalesce(p_bunga_bps, 0), p_jatuh_tempo, p_alasan, v_versi, p_skenario, auth.uid())
  returning id into v_id;
  perform privat.peristiwa(v_id, null, 'diusulkan', p_dari_mana, v_versi, null, p_alasan);
  return v_id;
end $$;

create or replace function public.setujui_pencairan(
  p_id uuid, p_versi_rencana_id uuid, p_alasan_timpa text default null, p_dari_mana jsonb default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c public.pencairan;
  g jsonb;
  gagal int;
  pusat jsonb;
begin
  if not privat.is_pemilik() then
    raise exception 'hanya Pemilik yang menyetujui pencairan' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('kas_grup_pusat')); -- #10 satu persetujuan pada satu waktu
  select * into c from public.pencairan where id = p_id for update;
  if not found then raise exception 'pencairan tidak ada' using errcode = 'P0002'; end if;
  if c.status <> 'diusulkan' then
    raise exception 'pencairan berstatus %, bukan diusulkan', c.status using errcode = '23514';
  end if;
  if p_versi_rencana_id is null or not exists (
    select 1 from public.versi_rencana v where v.id = p_versi_rencana_id and v.pt_id = c.pt_id and v.status = 'aktif'
  ) then
    raise exception 'versi rencana aktif yang dilihat saat menyetujui wajib disebut' using errcode = '23514';
  end if;
  pusat := privat.hitung_pusat();
  if c.jumlah > (pusat ->> 'tersedia')::bigint then
    raise exception 'Dana Pusat tersedia % kurang dari %', pusat ->> 'tersedia', c.jumlah using errcode = '23514';
  end if;
  g := privat.periksa_gerbang(c.pt_id, null);
  select count(*) into gagal from jsonb_array_elements(g) e where not (e ->> 'lulus')::boolean;
  if gagal > 0 and (p_alasan_timpa is null or length(trim(p_alasan_timpa)) < 10) then
    raise exception '% gerbang gagal; tulis alasan menimpa (min. 10 huruf)', gagal using errcode = '23514';
  end if;
  perform privat.peristiwa(p_id, 'diusulkan', 'disetujui', p_dari_mana, p_versi_rencana_id,
    jsonb_build_object('hasil', g, 'gagal', gagal), p_alasan_timpa, pusat, privat.potret_versi(p_versi_rencana_id));
  update public.pencairan set status = 'disetujui', versi_rencana_id = p_versi_rencana_id where id = p_id;
  return jsonb_build_object('status', 'disetujui', 'gerbang', g);
end $$;

create or replace function public.tolak_pencairan(p_id uuid, p_catatan text, p_dari_mana jsonb default null) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.pencairan;
begin
  if not privat.is_pemilik() then
    raise exception 'hanya Pemilik yang menolak pencairan' using errcode = '42501';
  end if;
  select * into c from public.pencairan where id = p_id for update;
  if not found then raise exception 'pencairan tidak ada' using errcode = 'P0002'; end if;
  if c.status not in ('diusulkan', 'disetujui') then
    raise exception 'pencairan berstatus % tidak bisa ditolak', c.status using errcode = '23514';
  end if;
  perform privat.peristiwa(p_id, c.status, 'ditolak', p_dari_mana, null, null, p_catatan);
  update public.pencairan set status = 'ditolak' where id = p_id;
end $$;

create or replace function public.batalkan_pencairan(p_id uuid, p_catatan text, p_dari_mana jsonb default null) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.pencairan;
begin
  select * into c from public.pencairan where id = p_id for update;
  if not found or not (privat.is_pemilik() or (c.diusulkan_oleh = auth.uid() and privat.boleh_baca_pt(c.pt_id))) then
    raise exception 'tidak boleh membatalkan pencairan ini' using errcode = '42501';
  end if;
  if c.status <> 'diusulkan' then
    raise exception 'hanya usulan yang bisa dibatalkan' using errcode = '23514';
  end if;
  perform privat.peristiwa(p_id, c.status, 'dibatalkan', p_dari_mana, null, null, p_catatan);
  update public.pencairan set status = 'dibatalkan' where id = p_id;
end $$;

drop function public.catat_keluar_pencairan(uuid, text, text, jsonb);
create or replace function public.catat_keluar_pencairan(
  p_id uuid, p_bukti_transfer text, p_bukti_perjanjian text default null, p_tanggal date default null, p_dari_mana jsonb default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.pencairan;
  v_fas uuid;
  v_lawan uuid;
  v_hari int;
  v_bunga bigint;
begin
  if not privat.is_pemilik() then
    raise exception 'hanya Pemilik yang mencatat dana keluar' using errcode = '42501';
  end if;
  select * into c from public.pencairan where id = p_id for update;
  if not found then raise exception 'pencairan tidak ada' using errcode = 'P0002'; end if;
  if c.status <> 'disetujui' then
    raise exception 'pencairan harus disetujui dulu (status %)', c.status using errcode = '23514';
  end if;
  if p_bukti_transfer is null or p_bukti_transfer not like 'PUSAT/%' then
    raise exception 'bukti transfer wajib (berkas di folder PUSAT/)' using errcode = '23514';
  end if;
  perform privat.peristiwa(p_id, 'disetujui', 'dicatat_keluar', p_dari_mana, null, null, null);
  update public.pencairan set status = 'dicatat_keluar', bukti_transfer = p_bukti_transfer,
    bukti_perjanjian = coalesce(p_bukti_perjanjian, bukti_perjanjian),
    tanggal_keluar = coalesce(p_tanggal, privat.hari_ini()) where id = p_id;

  if c.bentuk <> 'setoran_modal' then
    select id into v_lawan from public.lawan where jenis = 'pusat' and pt_id is null limit 1;
    insert into public.fasilitas (pt_id, lawan_id, jenis, nama, plafon, saldo, saldo_tanggal, bunga_bps, mulai, keyakinan_jadwal, pencairan_id)
    values (c.pt_id, v_lawan, 'dana_pusat', 'Dana Pusat ' || to_char(c.minggu, 'DD-MM-YYYY'), c.jumlah, c.jumlah, privat.hari_ini(),
            c.bunga_bps, c.minggu, (case when c.jatuh_tempo is null then 'C' else 'B' end)::public.keyakinan_t, c.id)
    returning id into v_fas;
    if c.jatuh_tempo is not null then
      v_hari := greatest(0, c.jatuh_tempo - c.minggu);
      v_bunga := round(c.jumlah::numeric * c.bunga_bps * v_hari / 3650000)::bigint;
      insert into public.pencairan_kembali (pencairan_id, pt_id, tanggal, pokok, bunga)
      values (c.id, c.pt_id, c.jatuh_tempo, c.jumlah, v_bunga);
      insert into public.jadwal_fasilitas (fasilitas_id, pt_id, tanggal, pokok, bunga, keyakinan)
      values (v_fas, c.pt_id, c.jatuh_tempo, c.jumlah, v_bunga, 'B');
    end if;
  end if;
end $$;

-- Jadwal kembali diatur Pemilik (cicilan, bukan hanya sekaligus) (#8).
create or replace function public.atur_jadwal_kembali(p_pencairan uuid, p_jadwal jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.pencairan; it jsonb; total bigint := 0; v_fas uuid;
begin
  if not privat.is_pemilik() then raise exception 'hanya Pemilik' using errcode = '42501'; end if;
  select * into c from public.pencairan where id = p_pencairan;
  if not found or c.status not in ('dicatat_keluar', 'diterima_pt') or c.bentuk = 'setoran_modal' then
    raise exception 'jadwal kembali hanya untuk pinjaman yang sudah keluar' using errcode = '23514';
  end if;
  for it in select * from jsonb_array_elements(p_jadwal) loop total := total + (it ->> 'pokok')::bigint; end loop;
  if total <> c.jumlah - coalesce((select sum(pokok_diterima) from public.pencairan_kembali where pencairan_id = c.id), 0) then
    raise exception 'jumlah pokok jadwal (%) harus sama dengan sisa pokok', total using errcode = '23514';
  end if;
  delete from public.pencairan_kembali where pencairan_id = c.id and status = 'rencana' and pokok_diterima = 0;
  select id into v_fas from public.fasilitas where pencairan_id = c.id;
  delete from public.jadwal_fasilitas where fasilitas_id = v_fas;
  for it in select * from jsonb_array_elements(p_jadwal) loop
    insert into public.pencairan_kembali (pencairan_id, pt_id, tanggal, pokok, bunga)
    values (c.id, c.pt_id, (it ->> 'tanggal')::date, (it ->> 'pokok')::bigint, coalesce((it ->> 'bunga')::bigint, 0));
    if v_fas is not null then
      insert into public.jadwal_fasilitas (fasilitas_id, pt_id, tanggal, pokok, bunga, keyakinan)
      values (v_fas, c.pt_id, (it ->> 'tanggal')::date, (it ->> 'pokok')::bigint, coalesce((it ->> 'bunga')::bigint, 0), 'B')
      on conflict (fasilitas_id, tanggal) do update set pokok = excluded.pokok, bunga = excluded.bunga;
    end if;
  end loop;
  update public.fasilitas set keyakinan_jadwal = 'B' where id = v_fas;
end $$;

-- Pengembalian diterima dengan jumlah & tanggal aktual; sebagian boleh (#8).
drop function public.catat_kembali_diterima(uuid);
create or replace function public.catat_kembali_diterima(p_kembali_id uuid, p_pokok bigint, p_bunga bigint, p_tanggal date) returns void
language plpgsql security definer set search_path = '' as $$
declare k public.pencairan_kembali;
begin
  if not privat.is_pemilik() then raise exception 'hanya Pemilik' using errcode = '42501'; end if;
  select * into k from public.pencairan_kembali where id = p_kembali_id for update;
  if not found or k.status <> 'rencana' then raise exception 'jadwal kembali tidak ada atau sudah lunas' using errcode = '23514'; end if;
  if p_pokok < 0 or p_bunga < 0 or k.pokok_diterima + p_pokok > k.pokok then
    raise exception 'pokok diterima melebihi jadwal' using errcode = '23514';
  end if;
  update public.pencairan_kembali set
    pokok_diterima = pokok_diterima + p_pokok, bunga_diterima = bunga_diterima + p_bunga, tanggal_diterima = p_tanggal,
    status = case when pokok_diterima + p_pokok >= pokok then 'diterima_pusat' else 'rencana' end
  where id = p_kembali_id;
  update public.fasilitas set saldo = saldo - p_pokok, saldo_tanggal = p_tanggal where pencairan_id = k.pencairan_id;
end $$;

-- Cadangan tidak bisa dinolkan diam-diam (#9).
create or replace function public.atur_cadangan(p_jumlah bigint, p_sampai date, p_alasan text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare lama bigint; baru bigint; lepas bigint;
begin
  if not privat.is_pemilik() then raise exception 'hanya Pemilik' using errcode = '42501'; end if;
  if p_sampai is null or p_jumlah is null or p_jumlah < 0 then
    raise exception 'jumlah dan tanggal cadangan wajib' using errcode = '23514';
  end if;
  lama := (privat.hitung_pusat() ->> 'cadangan')::bigint;
  baru := case when privat.hari_ini() <= p_sampai then p_jumlah else 0 end;
  if baru < lama then
    raise exception 'cadangan aktif % tidak boleh turun lewat atur_cadangan; pakai lepas_cadangan dengan alasan tertulis', lama using errcode = '23514';
  end if;
  select coalesce(sum(jumlah), 0) into lepas from public.pusat_lepas_cadangan;
  insert into public.pusat_pengaturan (id, cadangan, cadangan_sampai, diubah_oleh)
  values (true, p_jumlah + lepas, p_sampai, auth.uid())
  on conflict (id) do update set cadangan = excluded.cadangan, cadangan_sampai = excluded.cadangan_sampai,
    diubah_oleh = excluded.diubah_oleh, diubah = now();
  return privat.hitung_pusat();
end $$;

-- ---------- #5 #16 gulir: satu minggu per langkah, rata-rata 4 minggu yang benar, tanpa menelan galat ----------
create or replace function public.gulir_rencana(p_pt text, p_w1_baru date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  lama public.versi_rencana;
  baru uuid;
  w13 date := p_w1_baru + 84;
  s record;
  disalin int := 0; dilewati int := 0;
begin
  if not privat.boleh_tulis_pt(p_pt) then
    raise exception 'tidak boleh menggulir %', p_pt using errcode = '42501';
  end if;
  if not privat.cek_senin(p_w1_baru) then
    raise exception 'W1 harus Senin' using errcode = '23514';
  end if;
  if p_w1_baru > privat.hari_ini() - (extract(isodow from privat.hari_ini())::int - 1) then
    raise exception 'tidak boleh menggulir ke minggu yang belum dimulai' using errcode = '23514';
  end if;
  select * into lama from public.versi_rencana where pt_id = p_pt and status = 'aktif' for update;
  if found and p_w1_baru <> lama.w1 + 7 then
    raise exception 'gulir satu minggu per langkah: W1 baru harus %', lama.w1 + 7 using errcode = '23514';
  end if;
  if found then
    update public.versi_rencana set status = 'arsip' where id = lama.id;
  end if;
  insert into public.versi_rencana (pt_id, w1, status, catatan, dibuat_oleh)
  values (p_pt, p_w1_baru, 'aktif', 'gulir dari ' || coalesce(lama.w1::text, '-'), auth.uid()) returning id into baru;

  if lama.id is not null then
    for s in
      select x.*, k.arah, l.jenis as jenis_lawan, k.lawan_id as k_lawan, p.status as p_status, p.lawan_id as p_lawan,
             p.berlaku_mulai, p.berlaku_sampai
      from public.sel x
      join public.kategori k on k.id = x.kategori_id
      left join public.lawan l on l.id = k.lawan_id
      left join public.persetujuan_terkait p on p.id = x.persetujuan_id
      where x.versi_id = lama.id and x.minggu >= p_w1_baru and x.minggu < w13
        and k.kelompok not in ('dana_pusat_masuk', 'dana_pusat_kembali')
    loop
      -- Sel keluar ke pihak terkait yang persetujuannya sudah tidak berlaku tidak disalin (harus diajukan ulang).
      if s.arah = 'keluar' and s.jenis_lawan in ('pihak_terkait', 'pt_grup') and greatest(s.nilai, coalesce(s.tinggi, 0)) > 0
         and (s.p_status is distinct from 'disetujui' or s.minggu > s.berlaku_sampai or s.minggu + 6 < s.berlaku_mulai) then
        dilewati := dilewati + 1;
        continue;
      end if;
      insert into public.sel (versi_id, pt_id, kategori_id, minggu, nilai, rendah, tinggi, keyakinan, asal, usd_sen, kurs_x100, catatan, persetujuan_id)
      values (baru, s.pt_id, s.kategori_id, s.minggu, s.nilai, s.rendah, s.tinggi, s.keyakinan, s.asal, s.usd_sen, s.kurs_x100, s.catatan, s.persetujuan_id);
      disalin := disalin + 1;
    end loop;
    -- Minggu ke-13 baru: jumlah 4 minggu terakhir / 4 (minggu tanpa sel = 0), hanya untuk baris
    -- tebakan/gulir. Baris kontrak/jadwal bank/driver diisi dari sumbernya oleh aplikasi.
    for s in
      select x.kategori_id,
             round(sum(x.nilai)::numeric / 4)::bigint as rata,
             case when count(x.usd_sen) > 0 then round(sum(coalesce(x.usd_sen, 0))::numeric / 4)::bigint end as usd,
             max(x.kurs_x100) as kurs
      from public.sel x join public.kategori k on k.id = x.kategori_id
      where x.versi_id = lama.id and x.minggu >= w13 - 28 and x.minggu < w13
        and x.asal in ('tebakan', 'gulir')
        and k.kelompok not in ('dana_pusat_masuk', 'dana_pusat_kembali')
        and not (k.arah = 'keluar' and exists (select 1 from public.lawan l where l.id = k.lawan_id and l.jenis in ('pihak_terkait', 'pt_grup')))
      group by x.kategori_id
    loop
      insert into public.sel (versi_id, pt_id, kategori_id, minggu, nilai, keyakinan, asal, usd_sen, kurs_x100, catatan)
      values (baru, p_pt, s.kategori_id, w13, s.rata, 'C', 'gulir',
              case when s.usd is not null and s.kurs is not null then s.usd end,
              case when s.usd is not null and s.kurs is not null then s.kurs end,
              'rata-rata 4 minggu (gulir otomatis)')
      on conflict do nothing;
    end loop;
    insert into public.driver (versi_id, pt_id, kode, parameter)
      select baru, pt_id, kode, parameter from public.driver where versi_id = lama.id;
  end if;

  insert into public.kunci_minggu (pt_id, minggu) values (p_pt, p_w1_baru - 7) on conflict do nothing;
  return jsonb_build_object('versi_baru', baru, 'disalin', disalin, 'dilewati', dilewati);
end $$;

-- ---------- #13 #27 hak ----------
revoke truncate on all tables in schema public from authenticated, anon, service_role;
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
grant select, insert, update, delete on public.pencairan_rahasia to authenticated;
revoke insert, update, delete on public.pencairan_rahasia from authenticated;

do $$
declare f text;
begin
  for f in
    select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f' and p.proname in (
      'ringkasan_pusat', 'periksa_gerbang', 'usul_pencairan', 'setujui_pencairan', 'tolak_pencairan',
      'batalkan_pencairan', 'catat_keluar_pencairan', 'terima_pencairan', 'catat_kembali_diterima', 'setor_pusat',
      'atur_cadangan', 'lepas_cadangan', 'ajukan_keluar_terkait', 'putuskan_keluar_terkait', 'cabut_keluar_terkait',
      'gulir_rencana', 'sinkron_pekerjaan', 'atur_jadwal_kembali')
  loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- Fungsi privat yang hanya dipanggil dari fungsi definer: tidak bisa dieksekusi peran API.
revoke all on function privat.peristiwa(uuid, public.status_pencairan_t, public.status_pencairan_t, jsonb, uuid, jsonb, text, jsonb, jsonb) from public, authenticated, anon, service_role;
revoke all on function privat.hitung_pusat() from public, authenticated, anon, service_role;
revoke all on function privat.periksa_gerbang(text, date) from public, authenticated, anon, service_role;
revoke all on function privat.potret_versi(uuid) from public, authenticated, anon, service_role;
revoke all on function privat.dari_mana(jsonb) from public, authenticated, anon, service_role;
revoke all on function privat.catat_audit() from public, authenticated, anon, service_role;
-- terpakai_persetujuan dipanggil pemicu (sebagai pemanggil) -> tetap boleh dieksekusi authenticated.
