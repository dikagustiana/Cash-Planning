-- Kas Grup — 0005 penjaga: pemicu yang menjaga aturan uang di basis data,
-- berlaku untuk semua jalur (layar, API, kunci layanan).

-- ---------- Pencairan Dana Pusat ----------
create or replace function privat.jaga_pencairan() returns trigger
language plpgsql set search_path = '' as $$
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
  -- UPDATE: data inti tidak boleh berubah sesudah diusulkan
  if (new.pt_id, new.jumlah, new.minggu, new.bentuk, new.bunga_bps) is distinct from
     (old.pt_id, old.jumlah, old.minggu, old.bentuk, old.bunga_bps) then
    raise exception 'jumlah, PT, minggu, bentuk, dan bunga pencairan tidak boleh diubah; batalkan dan usulkan ulang' using errcode = '23514';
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

create trigger jaga before insert or update or delete on public.pencairan
for each row execute function privat.jaga_pencairan();

create or replace function privat.jaga_tambah_saja() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    raise exception '% hanya boleh ditambah, tidak diubah atau dihapus', tg_table_name using errcode = '42501';
  end if;
  perform privat.tolak_bila_peran_api(tg_table_name || ' hanya ditulis lewat fungsi');
  return new;
end $$;

create trigger jaga before insert or update or delete on public.pencairan_peristiwa
for each row execute function privat.jaga_tambah_saja();
create trigger jaga before insert or update or delete on public.pusat_lepas_cadangan
for each row execute function privat.jaga_tambah_saja();
create trigger jaga before update or delete on public.audit_log
for each row execute function privat.jaga_tambah_saja();

create or replace function privat.jaga_lewat_fungsi() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform privat.tolak_bila_peran_api(tg_table_name || ' hanya ditulis lewat fungsi');
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create trigger jaga before insert or update or delete on public.pusat_setoran
for each row execute function privat.jaga_lewat_fungsi();
create trigger jaga before insert or update or delete on public.pusat_pengaturan
for each row execute function privat.jaga_lewat_fungsi();
create trigger jaga before insert or update or delete on public.pencairan_kembali
for each row execute function privat.jaga_lewat_fungsi();

-- Persetujuan keluar ke pihak terkait: pengajuan & keputusan lewat fungsi saja.
create trigger jaga before insert or update or delete on public.persetujuan_terkait
for each row execute function privat.jaga_lewat_fungsi();

-- ---------- Sel rencana ----------
create or replace function privat.jaga_sel() returns trigger
language plpgsql set search_path = '' as $$
declare
  r record;
  v public.status_versi_t;
  k record;
  p record;
  terpakai bigint;
begin
  r := case when tg_op = 'DELETE' then old else new end;
  select status into v from public.versi_rencana where id = r.versi_id;
  if v = 'arsip' then
    raise exception 'versi rencana yang diarsip tidak boleh diubah' using errcode = '42501';
  end if;
  if exists (select 1 from public.kunci_minggu km where km.pt_id = r.pt_id and km.minggu = r.minggu)
     and current_user in ('authenticated', 'anon', 'service_role') then
    raise exception 'minggu % sudah dikunci untuk %', r.minggu, r.pt_id using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then return old; end if;

  select kt.arah, kt.kelompok, l.jenis as jenis_lawan, kt.lawan_id
    into k from public.kategori kt left join public.lawan l on l.id = kt.lawan_id
    where kt.id = new.kategori_id;

  -- Dana Pusat masuk/kembali tidak boleh diketik: diturunkan dari pencairan yang disetujui.
  if k.kelompok in ('dana_pusat_masuk', 'dana_pusat_kembali') and current_user in ('authenticated', 'anon', 'service_role') then
    raise exception 'baris Dana Pusat diturunkan dari pencairan yang disetujui, tidak diketik' using errcode = '42501';
  end if;

  -- Keluar ke pihak terkait / PT grup wajib punya persetujuan Pemilik yang cukup.
  if k.arah = 'keluar' and k.jenis_lawan in ('pihak_terkait', 'pt_grup') and greatest(new.nilai, coalesce(new.tinggi, 0)) > 0 then
    if new.persetujuan_id is null then
      raise exception 'keluar ke pihak terkait butuh persetujuan Pemilik' using errcode = '42501';
    end if;
    select * into p from public.persetujuan_terkait where id = new.persetujuan_id;
    if p.status <> 'disetujui' or p.lawan_id <> k.lawan_id or p.pt_id <> new.pt_id
       or new.minggu + 6 < p.berlaku_mulai or new.minggu > p.berlaku_sampai then
      raise exception 'persetujuan pihak terkait tidak berlaku untuk sel ini' using errcode = '42501';
    end if;
    select coalesce(sum(greatest(s.nilai, coalesce(s.tinggi, s.nilai))), 0) into terpakai
      from public.sel s join public.versi_rencana vr on vr.id = s.versi_id and vr.status = 'aktif'
      where s.persetujuan_id = new.persetujuan_id
        and not (s.versi_id = new.versi_id and s.kategori_id = new.kategori_id and s.minggu = new.minggu);
    if terpakai + greatest(new.nilai, coalesce(new.tinggi, new.nilai)) > p.jumlah_maks then
      raise exception 'jumlah melampaui persetujuan pihak terkait (sisa %)', p.jumlah_maks - terpakai using errcode = '42501';
    end if;
  end if;
  new.diubah := now();
  new.diubah_oleh := auth.uid();
  return new;
end $$;

create trigger jaga before insert or update or delete on public.sel
for each row execute function privat.jaga_sel();

-- Versi arsip beku; status hanya maju aktif -> arsip.
create or replace function privat.jaga_versi() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.status = 'arsip' then raise exception 'versi arsip tidak boleh dihapus' using errcode = '42501'; end if;
    return old;
  end if;
  if tg_op = 'UPDATE' and old.status = 'arsip' then
    raise exception 'versi arsip tidak boleh diubah' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.status = 'arsip' then new.dibekukan := now(); end if;
  return new;
end $$;

create trigger jaga before insert or update or delete on public.versi_rencana
for each row execute function privat.jaga_versi();

create or replace function privat.jaga_driver() returns trigger
language plpgsql set search_path = '' as $$
declare r record;
begin
  r := case when tg_op = 'DELETE' then old else new end;
  if (select status from public.versi_rencana where id = r.versi_id) = 'arsip' then
    raise exception 'driver versi arsip tidak boleh diubah' using errcode = '42501';
  end if;
  return r;
end $$;
create trigger jaga before insert or update or delete on public.driver
for each row execute function privat.jaga_driver();

-- Kategori antarperusahaan wajib punya lawan grup/pihak terkait; arah/lawan tidak boleh
-- diganti bila sel sudah ada (supaya pemeriksaan pihak terkait tidak bisa dilewati).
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
     and exists (select 1 from public.sel s where s.kategori_id = old.id) then
    raise exception 'arah, kelompok, dan lawan kategori yang sudah berisi sel tidak boleh diganti; buat kategori baru' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger jaga before insert or update on public.kategori
for each row execute function privat.jaga_kategori();

-- Mutasi yang merujuk persetujuan harus merujuk persetujuan yang disetujui.
create or replace function privat.jaga_mutasi() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.persetujuan_id is not null and not exists (
    select 1 from public.persetujuan_terkait p where p.id = new.persetujuan_id and p.status = 'disetujui'
  ) then
    raise exception 'persetujuan yang dirujuk belum disetujui Pemilik' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger jaga before insert or update on public.mutasi
for each row execute function privat.jaga_mutasi();

-- Membuka kunci minggu hanya Pemilik (RLS juga), dicatat audit.
-- Pekerjaan: tanggal tutup otomatis.
create or replace function privat.jaga_pekerjaan() returns trigger
language plpgsql set search_path = '' as $$
begin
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
create trigger jaga before insert or update on public.pekerjaan
for each row execute function privat.jaga_pekerjaan();
