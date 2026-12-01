-- Kas Grup — 0011 perbaikan sesudah nasihat P2 (mesin kas) & P4 (pekerjaan). Lihat docs/NASIHAT.md.

-- ---------- P4 #13: bukti harus benar-benar ada; kolom inti pekerjaan hanya diubah grup ----------
-- Berjalan sebagai pemanggil: peran API terdeteksi lewat current_user, dan cek bukti tunduk RLS storage
-- (pengguna hanya bisa merujuk berkas di folder yang boleh ia baca).
create or replace function privat.jaga_pekerjaan() returns trigger
language plpgsql set search_path = '' as $$
declare api boolean := current_user in ('authenticated', 'anon', 'service_role');
begin
  if tg_op = 'UPDATE' and api and not privat.is_grup() and (
       (new.judul, new.rupiah_dibuka, new.jenis, new.asal, new.kunci, new.pt_id, coalesce(new.kategori_id::text, ''), coalesce(new.rincian, ''))
       is distinct from (old.judul, old.rupiah_dibuka, old.jenis, old.asal, old.kunci, old.pt_id, coalesce(old.kategori_id::text, ''), coalesce(old.rincian, ''))
  ) then
    raise exception 'keuangan PT hanya boleh mengubah status, PIC, tenggat, dan bukti pekerjaan' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and api and new.status = 'batal' and old.status <> 'batal' and not privat.is_grup() then
    raise exception 'membatalkan pekerjaan hanya pemilik/kontroler' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and api and new.status = 'ditutup_otomatis' and old.status <> 'ditutup_otomatis' and not privat.is_grup() then
    raise exception 'tutup otomatis hanya lewat sinkron pemilik/kontroler' using errcode = '42501';
  end if;
  if new.status = 'selesai' and (tg_op = 'INSERT' or old.status is distinct from 'selesai' or new.bukti_path is distinct from old.bukti_path) then
    if new.bukti_path is null or not exists (select 1 from storage.objects o where o.bucket_id = 'bukti' and o.name = new.bukti_path) then
      raise exception 'bukti wajib: berkas % tidak ada di penyimpanan bukti', coalesce(new.bukti_path, '(kosong)') using errcode = '23514';
    end if;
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

-- ---------- P4 #10: sinkron menyalin PIC & tenggat dari pekerjaan terakhir berkunci sama, dan menghormati 'batal' 30 hari ----------
create or replace function public.sinkron_pekerjaan(p_pt text, p_daftar jsonb, p_jenis text[] default null) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  it jsonb;
  dibuat int := 0; diperbarui int := 0; n_tutup int := 0;
  kunci_ada text[] := '{}';
  lama public.pekerjaan;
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
      continue;
    end if;
    -- dibatalkan grup dalam 30 hari terakhir: jangan dibangkitkan lagi
    if exists (select 1 from public.pekerjaan where kunci = it ->> 'kunci' and pt_id is not distinct from p_pt
               and status = 'batal' and public.pekerjaan.ditutup > now() - interval '30 days') then
      continue;
    end if;
    select * into lama from public.pekerjaan where kunci = it ->> 'kunci' and pt_id is not distinct from p_pt order by dibuat desc limit 1;
    insert into public.pekerjaan (pt_id, kunci, jenis, judul, rincian, kategori_id, rupiah_dibuka, pic, tenggat, asal, data)
    values (p_pt, it ->> 'kunci', it ->> 'jenis', it ->> 'judul', it ->> 'rincian', nullif(it ->> 'kategori_id', '')::uuid,
            coalesce((it ->> 'rupiah_dibuka')::bigint, 0), lama.pic, nullif(it ->> 'tenggat', '')::date, 'otomatis',
            coalesce(it -> 'data', '{}'));
    dibuat := dibuat + 1;
  end loop;
  update public.pekerjaan set status = 'ditutup_otomatis'
    where asal = 'otomatis' and status in ('terbuka', 'proses') and pt_id is not distinct from p_pt
      and not (kunci = any (kunci_ada))
      and (p_jenis is null or jenis = any (p_jenis));
  get diagnostics n_tutup = row_count;
  return jsonb_build_object('dibuat', dibuat, 'diperbarui', diperbarui, 'ditutup', n_tutup);
end $$;

-- ---------- P2 #7: gulir membawa sisa rencana minggu yang dikunci (rencana - aktual) ke W1 baru ----------
create or replace function public.gulir_rencana(p_pt text, p_w1_baru date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  lama public.versi_rencana;
  baru uuid;
  w13 date := p_w1_baru + 84;
  dikunci date := p_w1_baru - 7;
  s record;
  disalin int := 0; dilewati int := 0; dibawa int := 0;
  akt bigint;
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
      select x.*, k.arah, l.jenis as jenis_lawan, p.status as p_status, p.berlaku_mulai, p.berlaku_sampai
      from public.sel x
      join public.kategori k on k.id = x.kategori_id
      left join public.lawan l on l.id = k.lawan_id
      left join public.persetujuan_terkait p on p.id = x.persetujuan_id
      where x.versi_id = lama.id and x.minggu >= p_w1_baru and x.minggu < w13
        and k.kelompok not in ('dana_pusat_masuk', 'dana_pusat_kembali')
    loop
      if s.arah = 'keluar' and s.jenis_lawan in ('pihak_terkait', 'pt_grup') and greatest(s.nilai, coalesce(s.tinggi, 0)) > 0
         and (s.p_status is distinct from 'disetujui' or s.minggu > s.berlaku_sampai or s.minggu + 6 < s.berlaku_mulai) then
        dilewati := dilewati + 1;
        continue;
      end if;
      insert into public.sel (versi_id, pt_id, kategori_id, minggu, nilai, rendah, tinggi, keyakinan, asal, usd_sen, kurs_x100, catatan, persetujuan_id)
      values (baru, s.pt_id, s.kategori_id, s.minggu, s.nilai, s.rendah, s.tinggi, s.keyakinan, s.asal, s.usd_sen, s.kurs_x100, s.catatan, s.persetujuan_id);
      disalin := disalin + 1;
    end loop;

    -- Sisa minggu yang dikunci: rencana yang belum terjadi tidak boleh lenyap (utang pemasok tetap utang).
    for s in
      select x.kategori_id, x.nilai, k.arah, l.jenis as jenis_lawan
      from public.sel x join public.kategori k on k.id = x.kategori_id left join public.lawan l on l.id = k.lawan_id
      where x.versi_id = lama.id and x.minggu = dikunci and x.nilai > 0
        and k.kelompok not in ('dana_pusat_masuk', 'dana_pusat_kembali', 'pindah_buku')
        and not (k.arah = 'keluar' and coalesce(l.jenis in ('pihak_terkait', 'pt_grup'), false))
    loop
      select coalesce(sum(case when s.arah = 'masuk' then m.jumlah else -m.jumlah end), 0) into akt
        from public.mutasi m where m.kategori_id = s.kategori_id and m.tanggal between dikunci and dikunci + 6;
      if s.nilai - akt > 0 then
        insert into public.sel (versi_id, pt_id, kategori_id, minggu, nilai, keyakinan, asal, catatan)
        values (baru, p_pt, s.kategori_id, p_w1_baru, s.nilai - akt, 'C', 'gulir', 'sisa minggu ' || dikunci::text || ' yang belum terjadi')
        on conflict (versi_id, kategori_id, minggu) do update
          set nilai = public.sel.nilai + excluded.nilai, rendah = null, tinggi = null, keyakinan = 'C',
              usd_sen = null, kurs_x100 = null,
              catatan = coalesce(public.sel.catatan || '; ', '') || excluded.catatan;
        dibawa := dibawa + 1;
      end if;
    end loop;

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

  insert into public.kunci_minggu (pt_id, minggu) values (p_pt, dikunci) on conflict do nothing;
  return jsonb_build_object('versi_baru', baru, 'disalin', disalin, 'dilewati', dilewati, 'dibawa', dibawa);
end $$;

revoke all on function public.gulir_rencana(text, date) from public, anon;
grant execute on function public.gulir_rencana(text, date) to authenticated;
revoke all on function public.sinkron_pekerjaan(text, jsonb, text[]) from public, anon;
grant execute on function public.sinkron_pekerjaan(text, jsonb, text[]) to authenticated;
