-- Kas Grup — 0007 fungsi: satu-satunya jalan untuk mengubah status uang.
-- Semua fungsi security definer memeriksa peran sendiri dan mengunci search_path.

-- "Dari mana": gabungan konteks dari aplikasi + header permintaan PostgREST (bila ada).
create or replace function privat.dari_mana(p jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
declare h jsonb;
begin
  begin
    h := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then h := null;
  end;
  return coalesce(p, '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object(
    'ip_header', h ->> 'x-forwarded-for',
    'agen_header', h ->> 'user-agent'
  ));
end $$;

-- ---------- Ringkasan Pusat ----------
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
  select coalesce(sum(pokok + bunga), 0) into kembali from public.pencairan_kembali where status = 'diterima_pusat';
  select cadangan, cadangan_sampai into cad, cad_sampai from public.pusat_pengaturan where id;
  select coalesce(sum(jumlah), 0) into lepas from public.pusat_lepas_cadangan;
  cad_efektif := case when cad_sampai is not null and current_date <= cad_sampai then greatest(0, coalesce(cad, 0) - lepas) else 0 end;
  return jsonb_build_object(
    'setoran', setoran,
    'komitmen', komitmen,
    'keluar', keluar,
    'kembali', kembali,
    'saldo_bank', setoran - keluar + kembali,
    'terikat', komitmen - keluar,
    'cadangan', cad_efektif,
    'cadangan_sampai', cad_sampai,
    'tersedia', setoran + kembali - komitmen - cad_efektif
  );
end $$;

create or replace function public.ringkasan_pusat() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privat.is_grup() then
    raise exception 'hanya pemilik dan kontroler' using errcode = '42501';
  end if;
  return privat.hitung_pusat();
end $$;

-- ---------- Gerbang ----------
create or replace function privat.periksa_gerbang(p_pt text, p_hari date default current_date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  g record;
  hasil jsonb := '[]'::jsonb;
  lulus boolean;
  rinci text;
  n_total int; n_cocok int;
  senin date := p_hari - (extract(isodow from p_hari)::int - 1);
  tgl date;
begin
  for g in select * from public.gerbang where pt_id = p_pt and aktif order by kode loop
    lulus := false; rinci := '';
    if g.kode = 'g1_rekening_koran' then
      select min(t) into tgl from (
        select (select max(s.tanggal) from public.saldo_awal s where s.rekening_id = r.id and s.status = 'rekening_koran') as t
        from public.rekening r where r.pt_id = p_pt and r.aktif and r.bank <> 'KAS'
      ) x;
      lulus := tgl is not null and tgl >= p_hari - coalesce((g.parameter ->> 'maks_hari')::int, 7);
      rinci := coalesce('rekening koran tertua ' || tgl::text, 'ada rekening tanpa rekening koran');
    elsif g.kode = 'g2_aktual_cocok' then
      select count(*), count(kategori_id) into n_total, n_cocok from public.mutasi
        where pt_id = p_pt and tanggal >= senin - 7 and tanggal < senin;
      lulus := n_total > 0 and n_cocok * 100 >= n_total * coalesce((g.parameter ->> 'min_persen')::int, 80);
      rinci := n_cocok || ' dari ' || n_total || ' mutasi minggu lalu cocok';
    elsif g.kode = 'g3_tanpa_keluar_terkait' then
      select count(*) into n_total from public.mutasi m
        join public.kategori k on k.id = m.kategori_id
        join public.lawan l on l.id = k.lawan_id
        where m.pt_id = p_pt and m.jumlah < 0 and l.jenis in ('pihak_terkait', 'pt_grup')
          and m.persetujuan_id is null and m.tanggal >= p_hari - coalesce((g.parameter ->> 'hari')::int, 14);
      lulus := n_total = 0;
      rinci := n_total || ' keluar ke pihak terkait tanpa persetujuan';
    elsif g.kode = 'g4_aging_ar' then
      select max(tanggal_laporan) into tgl from public.aging_ar where pt_id = p_pt;
      lulus := tgl is not null and tgl >= p_hari - coalesce((g.parameter ->> 'maks_hari')::int, 7);
      rinci := coalesce('aging terakhir ' || tgl::text, 'aging AR belum pernah dikirim');
    elsif g.kode = 'g5_pertanyaan' then
      select (nilai ->> 'jawaban') into rinci from public.pengaturan where kunci = g.parameter ->> 'kunci';
      lulus := rinci is not null and length(trim(rinci)) > 0;
      rinci := coalesce(g.parameter ->> 'pertanyaan', g.parameter ->> 'kunci') || ': ' || coalesce(rinci, 'belum dijawab');
    end if;
    hasil := hasil || jsonb_build_array(jsonb_build_object('kode', g.kode, 'lulus', lulus, 'rincian', rinci));
  end loop;
  return hasil;
end $$;

create or replace function public.periksa_gerbang(p_pt text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privat.boleh_baca_pt(p_pt) then
    raise exception 'tidak boleh membaca PT %', p_pt using errcode = '42501';
  end if;
  return privat.periksa_gerbang(p_pt);
end $$;

-- ---------- Pencairan ----------
create or replace function privat.peristiwa(p_id uuid, p_dari public.status_pencairan_t, p_ke public.status_pencairan_t,
  p_dari_mana jsonb, p_versi uuid, p_gerbang jsonb, p_catatan text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.pencairan_peristiwa (pencairan_id, pt_id, dari_status, ke_status, oleh, peran_oleh, dari_mana, versi_rencana_id, gerbang, catatan)
  select p_id, c.pt_id, p_dari, p_ke, auth.uid(), privat.peran(), privat.dari_mana(p_dari_mana), p_versi, p_gerbang, p_catatan
  from public.pencairan c where c.id = p_id;
end $$;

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
  select * into c from public.pencairan where id = p_id for update;
  if not found then raise exception 'pencairan tidak ada' using errcode = 'P0002'; end if;
  if c.status <> 'diusulkan' then
    raise exception 'pencairan berstatus %, bukan diusulkan', c.status using errcode = '23514';
  end if;
  if p_versi_rencana_id is null or not exists (select 1 from public.versi_rencana v where v.id = p_versi_rencana_id and v.pt_id = c.pt_id) then
    raise exception 'versi rencana yang dilihat saat menyetujui wajib disebut' using errcode = '23514';
  end if;
  pusat := privat.hitung_pusat();
  if c.jumlah > (pusat ->> 'tersedia')::bigint then
    raise exception 'Dana Pusat tersedia % kurang dari %', pusat ->> 'tersedia', c.jumlah using errcode = '23514';
  end if;
  g := privat.periksa_gerbang(c.pt_id);
  select count(*) into gagal from jsonb_array_elements(g) e where not (e ->> 'lulus')::boolean;
  if gagal > 0 and (p_alasan_timpa is null or length(trim(p_alasan_timpa)) < 10) then
    raise exception '% gerbang gagal; tulis alasan menimpa (min. 10 huruf)', gagal using errcode = '23514';
  end if;
  perform privat.peristiwa(p_id, 'diusulkan', 'disetujui', p_dari_mana, p_versi_rencana_id,
    jsonb_build_object('hasil', g, 'gagal', gagal, 'pusat_sebelum', pusat), p_alasan_timpa);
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

-- Dicatat keluar dari rekening Pusat: hanya Pemilik (persetujuan akhir e-banking).
create or replace function public.catat_keluar_pencairan(
  p_id uuid, p_bukti_transfer text, p_bukti_perjanjian text default null, p_dari_mana jsonb default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.pencairan;
  v_fas uuid;
  v_lawan uuid;
  v_hari int;
begin
  if not privat.is_pemilik() then
    raise exception 'hanya Pemilik yang mencatat dana keluar' using errcode = '42501';
  end if;
  select * into c from public.pencairan where id = p_id for update;
  if c.status <> 'disetujui' then
    raise exception 'pencairan harus disetujui dulu (status %)', c.status using errcode = '23514';
  end if;
  if p_bukti_transfer is null or length(trim(p_bukti_transfer)) = 0 then
    raise exception 'bukti transfer wajib' using errcode = '23514';
  end if;
  perform privat.peristiwa(p_id, 'disetujui', 'dicatat_keluar', p_dari_mana, null, null, null);
  update public.pencairan set status = 'dicatat_keluar', bukti_transfer = p_bukti_transfer,
    bukti_perjanjian = coalesce(p_bukti_perjanjian, bukti_perjanjian) where id = p_id;

  -- Utang PT ke Pusat (bila bentuk pinjaman) + jadwal kembali sekaligus di jatuh tempo.
  if c.bentuk <> 'setoran_modal' then
    select id into v_lawan from public.lawan where jenis = 'pusat' and pt_id is null limit 1;
    insert into public.fasilitas (pt_id, lawan_id, jenis, nama, plafon, saldo, saldo_tanggal, bunga_bps, mulai, keyakinan_jadwal, pencairan_id)
    values (c.pt_id, v_lawan, 'dana_pusat', 'Dana Pusat ' || to_char(c.minggu, 'DD-MM-YYYY'), c.jumlah, c.jumlah, current_date,
            c.bunga_bps, c.minggu, case when c.jatuh_tempo is null then 'C' else 'B' end, c.id)
    returning id into v_fas;
    if c.jatuh_tempo is not null then
      v_hari := greatest(0, c.jatuh_tempo - c.minggu);
      insert into public.pencairan_kembali (pencairan_id, pt_id, tanggal, pokok, bunga)
      values (c.id, c.pt_id, c.jatuh_tempo, c.jumlah,
              round(c.jumlah::numeric * c.bunga_bps / 10000 * v_hari / 365)::bigint);
      insert into public.jadwal_fasilitas (fasilitas_id, pt_id, tanggal, pokok, bunga, keyakinan)
      values (v_fas, c.pt_id, c.jatuh_tempo, c.jumlah,
              round(c.jumlah::numeric * c.bunga_bps / 10000 * v_hari / 365)::bigint, 'B');
    end if;
  end if;
end $$;

create or replace function public.terima_pencairan(p_id uuid, p_dari_mana jsonb default null) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.pencairan;
begin
  select * into c from public.pencairan where id = p_id for update;
  if not found or not privat.boleh_tulis_pt(c.pt_id) then
    raise exception 'hanya keuangan PT penerima atau Pemilik' using errcode = '42501';
  end if;
  if c.status <> 'dicatat_keluar' then
    raise exception 'pencairan belum dicatat keluar (status %)', c.status using errcode = '23514';
  end if;
  perform privat.peristiwa(p_id, 'dicatat_keluar', 'diterima_pt', p_dari_mana, null, null, null);
  update public.pencairan set status = 'diterima_pt' where id = p_id;
end $$;

create or replace function public.catat_kembali_diterima(p_kembali_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not privat.is_pemilik() then
    raise exception 'hanya Pemilik' using errcode = '42501';
  end if;
  update public.pencairan_kembali set status = 'diterima_pusat' where id = p_kembali_id and status = 'rencana';
  if not found then raise exception 'jadwal kembali tidak ada atau sudah diterima' using errcode = '23514'; end if;
end $$;

create or replace function public.setor_pusat(p_tanggal date, p_jumlah bigint, p_keterangan text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if not privat.is_pemilik() then
    raise exception 'hanya Pemilik' using errcode = '42501';
  end if;
  insert into public.pusat_setoran (tanggal, jumlah, keterangan, dicatat_oleh)
  values (p_tanggal, p_jumlah, p_keterangan, auth.uid()) returning id into v;
  return v;
end $$;

-- Menaikkan cadangan bebas; menurunkan sebelum tanggalnya = lepas cadangan dengan alasan.
create or replace function public.atur_cadangan(p_jumlah bigint, p_sampai date, p_alasan text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare lama jsonb;
begin
  if not privat.is_pemilik() then
    raise exception 'hanya Pemilik' using errcode = '42501';
  end if;
  lama := privat.hitung_pusat();
  if p_jumlah < (lama ->> 'cadangan')::bigint then
    raise exception 'menurunkan cadangan sebelum tanggalnya memakai lepas_cadangan dengan alasan tertulis' using errcode = '23514';
  end if;
  insert into public.pusat_pengaturan (id, cadangan, cadangan_sampai, diubah_oleh)
  values (true, p_jumlah + coalesce((select sum(jumlah) from public.pusat_lepas_cadangan), 0), p_sampai, auth.uid())
  on conflict (id) do update set cadangan = excluded.cadangan, cadangan_sampai = excluded.cadangan_sampai,
    diubah_oleh = excluded.diubah_oleh, diubah = now();
  return privat.hitung_pusat();
end $$;

create or replace function public.lepas_cadangan(p_jumlah bigint, p_alasan text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare cad bigint;
begin
  if not privat.is_pemilik() then
    raise exception 'hanya Pemilik' using errcode = '42501';
  end if;
  cad := (privat.hitung_pusat() ->> 'cadangan')::bigint;
  if p_jumlah > cad then
    raise exception 'cadangan aktif hanya %', cad using errcode = '23514';
  end if;
  insert into public.pusat_lepas_cadangan (jumlah, alasan, oleh) values (p_jumlah, p_alasan, auth.uid());
  return privat.hitung_pusat();
end $$;

-- ---------- Keluar ke pihak terkait ----------
create or replace function public.ajukan_keluar_terkait(
  p_pt text, p_lawan uuid, p_jumlah bigint, p_mulai date, p_sampai date, p_alasan text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; j public.jenis_lawan_t;
begin
  if not (privat.boleh_tulis_pt(p_pt) or privat.is_grup()) or privat.peran() = 'pengamat' then
    raise exception 'tidak boleh mengajukan untuk %', p_pt using errcode = '42501';
  end if;
  select jenis into j from public.lawan where id = p_lawan;
  if j is null or j not in ('pihak_terkait', 'pt_grup') then
    raise exception 'lawan bukan pihak terkait / PT grup' using errcode = '23514';
  end if;
  insert into public.persetujuan_terkait (pt_id, lawan_id, jumlah_maks, berlaku_mulai, berlaku_sampai, alasan, diajukan_oleh)
  values (p_pt, p_lawan, p_jumlah, p_mulai, p_sampai, p_alasan, auth.uid()) returning id into v;
  return v;
end $$;

create or replace function public.putuskan_keluar_terkait(p_id uuid, p_setuju boolean, p_catatan text default null, p_dari_mana jsonb default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not privat.is_pemilik() then
    raise exception 'hanya Pemilik yang memutuskan keluar ke pihak terkait' using errcode = '42501';
  end if;
  update public.persetujuan_terkait
    set status = case when p_setuju then 'disetujui' else 'ditolak' end,
        diputuskan_oleh = auth.uid(), waktu_putus = now(), catatan_putus = p_catatan, dari_mana = privat.dari_mana(p_dari_mana)
    where id = p_id and status = 'diajukan';
  if not found then raise exception 'pengajuan tidak ada atau sudah diputuskan' using errcode = '23514'; end if;
end $$;

create or replace function public.cabut_keluar_terkait(p_id uuid, p_catatan text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not privat.is_pemilik() then
    raise exception 'hanya Pemilik' using errcode = '42501';
  end if;
  update public.persetujuan_terkait set status = 'dicabut', catatan_putus = p_catatan, waktu_putus = now()
    where id = p_id and status = 'disetujui';
  if not found then raise exception 'persetujuan tidak aktif' using errcode = '23514'; end if;
end $$;

-- ---------- Gulir rencana (Senin) ----------
-- Versi aktif dibekukan; versi baru mulai p_w1_baru; minggu sebelum p_w1_baru dikunci.
-- Minggu ke-13 baru diisi rata-rata 4 minggu terakhir per kategori (keyakinan C, asal gulir).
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
  select * into lama from public.versi_rencana where pt_id = p_pt and status = 'aktif' for update;
  if found and p_w1_baru <= lama.w1 then
    raise exception 'W1 baru harus sesudah W1 lama (%)', lama.w1 using errcode = '23514';
  end if;
  if found then
    update public.versi_rencana set status = 'arsip' where id = lama.id;
  end if;
  insert into public.versi_rencana (pt_id, w1, status, catatan, dibuat_oleh)
  values (p_pt, p_w1_baru, 'aktif', 'gulir dari ' || coalesce(lama.w1::text, '-'), auth.uid()) returning id into baru;

  if lama.id is not null then
    for s in
      select x.* from public.sel x join public.kategori k on k.id = x.kategori_id
      where x.versi_id = lama.id and x.minggu >= p_w1_baru and x.minggu < w13
        and k.kelompok not in ('dana_pusat_masuk', 'dana_pusat_kembali')
    loop
      begin
        insert into public.sel (versi_id, pt_id, kategori_id, minggu, nilai, rendah, tinggi, keyakinan, asal, usd_sen, kurs_x100, catatan, persetujuan_id)
        values (baru, s.pt_id, s.kategori_id, s.minggu, s.nilai, s.rendah, s.tinggi, s.keyakinan, s.asal, s.usd_sen, s.kurs_x100, s.catatan, s.persetujuan_id);
        disalin := disalin + 1;
      exception when others then
        dilewati := dilewati + 1; -- mis. persetujuan pihak terkait sudah habis: harus diajukan ulang
      end;
    end loop;
    -- minggu ke-13 baru: rata-rata 4 minggu terakhir yang tersedia (dibulatkan setengah menjauhi nol)
    for s in
      select x.kategori_id, round(avg(x.nilai))::bigint as rata
      from public.sel x join public.kategori k on k.id = x.kategori_id
      where x.versi_id = lama.id and x.minggu >= w13 - 28 and x.minggu < w13
        and k.kelompok not in ('dana_pusat_masuk', 'dana_pusat_kembali')
        and not (k.arah = 'keluar' and exists (select 1 from public.lawan l where l.id = k.lawan_id and l.jenis in ('pihak_terkait', 'pt_grup')))
      group by x.kategori_id
    loop
      insert into public.sel (versi_id, pt_id, kategori_id, minggu, nilai, keyakinan, asal, catatan)
      values (baru, p_pt, s.kategori_id, w13, s.rata, 'C', 'gulir', 'rata-rata 4 minggu (gulir otomatis)')
      on conflict do nothing;
    end loop;
    insert into public.driver (versi_id, pt_id, kode, parameter)
      select baru, pt_id, kode, parameter from public.driver where versi_id = lama.id;
  end if;

  insert into public.kunci_minggu (pt_id, minggu)
    select p_pt, d::date from generate_series(coalesce(lama.w1, p_w1_baru - 7), p_w1_baru - 7, interval '7 days') d
    on conflict do nothing;
  return jsonb_build_object('versi_baru', baru, 'disalin', disalin, 'dilewati', dilewati);
end $$;

-- ---------- Sinkron pekerjaan otomatis ----------
-- p_daftar: [{kunci, jenis, judul, rincian, kategori_id, rupiah_dibuka, pic, tenggat, data}]
-- Security invoker: RLS pemanggil berlaku.
create or replace function public.sinkron_pekerjaan(p_pt text, p_daftar jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  it jsonb;
  dibuat int := 0; diperbarui int := 0; ditutup int := 0;
  kunci_ada text[] := '{}';
begin
  for it in select * from jsonb_array_elements(coalesce(p_daftar, '[]'::jsonb)) loop
    kunci_ada := kunci_ada || (it ->> 'kunci');
    update public.pekerjaan set
      judul = it ->> 'judul', rincian = it ->> 'rincian',
      rupiah_dibuka = coalesce((it ->> 'rupiah_dibuka')::bigint, 0), data = coalesce(it -> 'data', '{}')
    where kunci = it ->> 'kunci' and status in ('terbuka', 'proses');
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
      and not (kunci = any (kunci_ada));
  get diagnostics ditutup = row_count;
  return jsonb_build_object('dibuat', dibuat, 'diperbarui', diperbarui, 'ditutup', ditutup);
end $$;

-- Hak eksekusi: bukan untuk anon.
do $$
declare f text;
begin
  for f in
    select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in (
      'ringkasan_pusat', 'periksa_gerbang', 'usul_pencairan', 'setujui_pencairan', 'tolak_pencairan',
      'batalkan_pencairan', 'catat_keluar_pencairan', 'terima_pencairan', 'catat_kembali_diterima', 'setor_pusat',
      'atur_cadangan', 'lepas_cadangan', 'ajukan_keluar_terkait', 'putuskan_keluar_terkait', 'cabut_keluar_terkait',
      'gulir_rencana', 'sinkron_pekerjaan')
  loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
revoke all on all functions in schema privat from public, anon;
grant execute on all functions in schema privat to authenticated;
