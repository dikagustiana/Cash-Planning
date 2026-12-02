-- Kas Grup — 0012 perbaikan sesudah nasihat P3 (jalan lewat uang & akses). Lihat docs/NASIHAT.md.

-- ---------- #2 status versi: peran API hanya lewat Pemilik atau fungsi gulir ----------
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
  if new.status is distinct from old.status then
    if not ((old.status = 'draf' and new.status = 'aktif') or (old.status = 'aktif' and new.status = 'arsip')) then
      raise exception 'status versi % -> % tidak sah', old.status, new.status using errcode = '23514';
    end if;
    if api and not privat.is_pemilik() then
      raise exception 'status versi hanya diubah Pemilik atau lewat gulir_rencana' using errcode = '42501';
    end if;
  end if;
  if new.status = 'arsip' then new.dibekukan := now(); end if;
  return new;
end $$;

-- ---------- #3 IP/agen Dika tidak terbaca pengguna PT: persetujuan_terkait & audit_log ----------
create table public.persetujuan_rahasia (
  persetujuan_id uuid primary key references public.persetujuan_terkait (id),
  dari_mana jsonb,
  waktu timestamptz not null default now()
);
alter table public.persetujuan_rahasia enable row level security;
create policy baca on public.persetujuan_rahasia for select to authenticated using (privat.is_grup());
create trigger jaga before insert or update or delete on public.persetujuan_rahasia
for each row execute function privat.jaga_tambah_saja();
revoke all on public.persetujuan_rahasia from anon;
revoke insert, update, delete, truncate on public.persetujuan_rahasia from authenticated;
grant select on public.persetujuan_rahasia to authenticated;
update public.persetujuan_terkait set dari_mana = null where dari_mana is not null;

create or replace function public.putuskan_keluar_terkait(p_id uuid, p_setuju boolean, p_catatan text default null, p_dari_mana jsonb default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not privat.is_pemilik() then
    raise exception 'hanya Pemilik yang memutuskan keluar ke pihak terkait' using errcode = '42501';
  end if;
  update public.persetujuan_terkait
    set status = case when p_setuju then 'disetujui' else 'ditolak' end,
        diputuskan_oleh = auth.uid(), waktu_putus = now(), catatan_putus = p_catatan, dari_mana = null
    where id = p_id and status = 'diajukan';
  if not found then raise exception 'pengajuan tidak ada atau sudah diputuskan' using errcode = '23514'; end if;
  insert into public.persetujuan_rahasia (persetujuan_id, dari_mana) values (p_id, privat.dari_mana(p_dari_mana))
    on conflict (persetujuan_id) do nothing;
end $$;

-- Jejak audit tidak menyalin kolom "dari_mana" (IP/agen) ke baris yang dibaca PT.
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
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) - 'dari_mana' end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) - 'dari_mana' end,
    auth.uid()
  );
  return null;
end $$;
revoke all on function privat.catat_audit() from public, authenticated, anon, service_role;
update public.audit_log set lama = lama - 'dari_mana', baru = baru - 'dari_mana'
  where (lama ? 'dari_mana') or (baru ? 'dari_mana');

-- ---------- #4 gerbang g1: impor rekening koran harus menunjuk berkas yang benar-benar diunggah ----------
create or replace function privat.jaga_impor() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon', 'service_role') and new.jenis = 'rekening_koran' and (
    new.storage_path is null
    or split_part(new.storage_path, '/', 1) <> new.pt_id
    or not exists (select 1 from storage.objects o where o.bucket_id = 'rekening-koran' and o.name = new.storage_path)
  ) then
    raise exception 'impor rekening koran wajib menunjuk berkas yang sudah diunggah ke folder % (rekening-koran)', new.pt_id using errcode = '23514';
  end if;
  return new;
end $$;
create trigger jaga before insert or update on public.impor
for each row execute function privat.jaga_impor();

create or replace function privat.jaga_saldo_awal() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon', 'service_role') and new.status = 'rekening_koran' and (
    new.impor_id is null or not exists (select 1 from public.impor i where i.id = new.impor_id and i.jenis = 'rekening_koran' and i.storage_path is not null)
  ) then
    raise exception 'saldo berstatus rekening koran hanya dari impor rekening koran (pakai status tb/perkiraan untuk saldo manual)' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger jaga before insert or update on public.saldo_awal
for each row execute function privat.jaga_saldo_awal();

-- ---------- #9 mutasi berlabel Dana Pusat hanya bila memang ada pencairan yang sudah keluar ke PT itu ----------
create or replace function privat.jaga_mutasi_dana() returns trigger
language plpgsql set search_path = '' as $$
declare k public.kelompok_t;
begin
  if new.kategori_id is null then return new; end if;
  select kelompok into k from public.kategori where id = new.kategori_id;
  if k = 'dana_pusat_masuk' and (new.jumlah <= 0 or not exists (
       select 1 from public.pencairan c where c.pt_id = new.pt_id and c.status in ('dicatat_keluar', 'diterima_pt'))) then
    raise exception 'mutasi hanya boleh berlabel Dana Pusat masuk bila ada pencairan yang sudah dicatat keluar ke PT ini' using errcode = '23514';
  end if;
  if k = 'dana_pusat_kembali' and (new.jumlah >= 0 or not exists (
       select 1 from public.pencairan c where c.pt_id = new.pt_id and c.status in ('dicatat_keluar', 'diterima_pt') and c.bentuk <> 'setoran_modal')) then
    raise exception 'mutasi hanya boleh berlabel kembali ke Dana Pusat bila PT punya pinjaman Dana Pusat' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger jaga_dana before insert or update on public.mutasi
for each row execute function privat.jaga_mutasi_dana();

-- ---------- #11 fasilitas biasa tidak boleh ditempel ke pencairan ----------
create or replace function privat.jaga_fasilitas() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (tg_op <> 'INSERT' and old.jenis = 'dana_pusat') or (tg_op <> 'DELETE' and new.jenis = 'dana_pusat')
     or (tg_op <> 'DELETE' and new.pencairan_id is not null) then
    perform privat.tolak_bila_peran_api('fasilitas Dana Pusat hanya diubah lewat fungsi Pusat');
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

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
  select id into v_fas from public.fasilitas where pencairan_id = c.id and jenis = 'dana_pusat';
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
  update public.fasilitas set saldo = saldo - p_pokok, saldo_tanggal = p_tanggal where pencairan_id = k.pencairan_id and jenis = 'dana_pusat';
end $$;

-- ---------- #8 kontroler boleh mengunggah bukti pekerjaan grup (PUSAT/pekerjaan/...) ----------
drop policy kas_tambah on storage.objects;
create policy kas_tambah on storage.objects for insert to authenticated
  with check (
    bucket_id in ('rekening-koran', 'bukti') and (
      privat.boleh_tulis_pt((storage.foldername(name))[1])
      or (bucket_id = 'bukti' and (storage.foldername(name))[1] <> 'PUSAT' and privat.boleh_kerja_pt((storage.foldername(name))[1]))
      or (bucket_id = 'bukti' and (storage.foldername(name))[1] = 'PUSAT' and privat.is_pemilik())
      or (bucket_id = 'bukti' and (storage.foldername(name))[1] = 'PUSAT' and (storage.foldername(name))[2] = 'pekerjaan' and privat.is_grup())
    )
  );

-- ---------- #10 hak eksekusi fungsi privat: tidak untuk anon/public ----------
revoke all on all functions in schema privat from public, anon;
grant execute on function privat.peran(), privat.is_pemilik(), privat.is_grup(), privat.boleh_baca_pt(text), privat.boleh_tulis_pt(text),
  privat.boleh_kerja_pt(text), privat.tolak_bila_peran_api(text), privat.cek_senin(date), privat.hari_ini(),
  privat.terpakai_persetujuan(uuid, jsonb, uuid) to authenticated;
revoke all on function privat.peristiwa(uuid, public.status_pencairan_t, public.status_pencairan_t, jsonb, uuid, jsonb, text, jsonb, jsonb) from authenticated, service_role;
revoke all on function privat.hitung_pusat() from authenticated, service_role;
revoke all on function privat.periksa_gerbang(text, date) from authenticated, service_role;
revoke all on function privat.potret_versi(uuid) from authenticated, service_role;
revoke all on function privat.dari_mana(jsonb) from authenticated, service_role;
