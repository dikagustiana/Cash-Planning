-- Kas Grup — 0006 Row Level Security: pagar akses per PT dan per peran.
-- Aturan umum:
--   baca  : privat.boleh_baca_pt(pt_id)
--   tulis : privat.boleh_tulis_pt(pt_id)  (pemilik, atau keuangan_pt PT itu)
--   PUSAT : hanya pemilik & kontroler membaca; tulis hanya lewat fungsi security definer.
-- Tabel tanpa kebijakan tulis = tidak bisa ditulis langsung oleh peran API.

do $$
declare t text;
begin
  foreach t in array array[
    'pt', 'anggota', 'anggota_pt', 'pengaturan', 'lawan', 'rekening', 'saldo_awal', 'kategori', 'versi_rencana',
    'persetujuan_terkait', 'sel', 'driver', 'kunci_minggu', 'impor', 'aturan_cocok', 'mutasi', 'aging_ar',
    'fasilitas', 'jadwal_fasilitas', 'pusat_setoran', 'pusat_pengaturan', 'pusat_lepas_cadangan', 'pencairan',
    'pencairan_peristiwa', 'pencairan_kembali', 'gerbang', 'ic_saldo', 'pekerjaan', 'skenario', 'audit_log'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- pt
create policy baca on public.pt for select to authenticated using (privat.boleh_baca_pt(id));
create policy ubah on public.pt for update to authenticated using (privat.is_pemilik()) with check (privat.is_pemilik());

-- anggota: tiap orang melihat dirinya; pemilik & kontroler melihat semua; hanya pemilik mengubah.
create policy baca on public.anggota for select to authenticated using (user_id = auth.uid() or privat.is_grup());
create policy tulis on public.anggota for all to authenticated using (privat.is_pemilik()) with check (privat.is_pemilik());
create policy baca on public.anggota_pt for select to authenticated using (user_id = auth.uid() or privat.is_grup());
create policy tulis on public.anggota_pt for all to authenticated using (privat.is_pemilik()) with check (privat.is_pemilik());

-- pengaturan: dibaca semua anggota aktif, ditulis pemilik.
create policy baca on public.pengaturan for select to authenticated using (privat.peran() is not null);
create policy tulis on public.pengaturan for all to authenticated using (privat.is_pemilik()) with check (privat.is_pemilik());

-- lawan: milik PT -> per PT; bersama (pt_id null) -> semua anggota membaca, pemilik menulis.
create policy baca on public.lawan for select to authenticated
  using ((pt_id is null and privat.peran() is not null) or (pt_id is not null and privat.boleh_baca_pt(pt_id)));
create policy tulis on public.lawan for all to authenticated
  using ((pt_id is null and privat.is_pemilik()) or (pt_id is not null and privat.boleh_tulis_pt(pt_id)))
  with check ((pt_id is null and privat.is_pemilik()) or (pt_id is not null and privat.boleh_tulis_pt(pt_id)));

-- Tabel per PT standar: baca boleh_baca_pt, tulis boleh_tulis_pt.
do $$
declare t text;
begin
  foreach t in array array[
    'rekening', 'saldo_awal', 'kategori', 'versi_rencana', 'sel', 'driver', 'impor', 'aturan_cocok',
    'mutasi', 'aging_ar', 'fasilitas', 'jadwal_fasilitas', 'ic_saldo'
  ] loop
    execute format('create policy baca on public.%I for select to authenticated using (privat.boleh_baca_pt(pt_id))', t);
    execute format('create policy tambah on public.%I for insert to authenticated with check (privat.boleh_tulis_pt(pt_id))', t);
    execute format('create policy ubah on public.%I for update to authenticated using (privat.boleh_tulis_pt(pt_id)) with check (privat.boleh_tulis_pt(pt_id))', t);
    execute format('create policy hapus on public.%I for delete to authenticated using (privat.boleh_tulis_pt(pt_id))', t);
  end loop;
end $$;

-- kunci_minggu: mengunci boleh penulis PT; membuka (hapus) hanya pemilik.
create policy baca on public.kunci_minggu for select to authenticated using (privat.boleh_baca_pt(pt_id));
create policy tambah on public.kunci_minggu for insert to authenticated with check (privat.boleh_tulis_pt(pt_id));
create policy hapus on public.kunci_minggu for delete to authenticated using (privat.is_pemilik());

-- gerbang: dibaca per PT, diatur pemilik.
create policy baca on public.gerbang for select to authenticated using (privat.boleh_baca_pt(pt_id));
create policy tulis on public.gerbang for all to authenticated using (privat.is_pemilik()) with check (privat.is_pemilik());

-- persetujuan_terkait & pencairan: dibaca per PT; ditulis hanya lewat fungsi.
create policy baca on public.persetujuan_terkait for select to authenticated using (privat.boleh_baca_pt(pt_id));
create policy baca on public.pencairan for select to authenticated using (privat.boleh_baca_pt(pt_id));
create policy baca on public.pencairan_peristiwa for select to authenticated using (privat.boleh_baca_pt(pt_id));
create policy baca on public.pencairan_kembali for select to authenticated using (privat.boleh_baca_pt(pt_id));

-- Buku Pusat: hanya pemilik & kontroler.
create policy baca on public.pusat_setoran for select to authenticated using (privat.is_grup());
create policy baca on public.pusat_pengaturan for select to authenticated using (privat.is_grup());
create policy baca on public.pusat_lepas_cadangan for select to authenticated using (privat.is_grup());
create policy baca on public.skenario for select to authenticated using (privat.is_grup());
create policy tulis on public.skenario for all to authenticated using (privat.is_grup()) with check (privat.is_grup());

-- pekerjaan: baca per PT (grup -> pemilik/kontroler); tulis pemilik, kontroler, keuangan PT itu.
create policy baca on public.pekerjaan for select to authenticated
  using ((pt_id is null and privat.is_grup()) or (pt_id is not null and privat.boleh_baca_pt(pt_id)));
create policy tambah on public.pekerjaan for insert to authenticated
  with check ((pt_id is null and privat.is_grup()) or (pt_id is not null and privat.boleh_kerja_pt(pt_id)));
create policy ubah on public.pekerjaan for update to authenticated
  using ((pt_id is null and privat.is_grup()) or (pt_id is not null and privat.boleh_kerja_pt(pt_id)))
  with check ((pt_id is null and privat.is_grup()) or (pt_id is not null and privat.boleh_kerja_pt(pt_id)));

-- audit_log: pemilik & kontroler semua; anggota PT hanya baris PT-nya.
create policy baca on public.audit_log for select to authenticated
  using (privat.is_grup() or (pt_id is not null and pt_id <> 'PUSAT' and privat.boleh_baca_pt(pt_id)));

-- Hak dasar: anon tidak punya apa-apa; authenticated dibatasi RLS.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
-- audit_log & peristiwa ditulis pemicu/fungsi; tidak ada hak tulis langsung.
revoke insert, update, delete on public.audit_log, public.pencairan_peristiwa, public.pusat_lepas_cadangan from authenticated;
