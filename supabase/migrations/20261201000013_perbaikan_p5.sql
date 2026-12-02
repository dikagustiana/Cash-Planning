-- Perbaikan tinjauan P5 (lihat docs/NASIHAT.md bagian P5).

-- ---------- P5 #3 jadwal kembali diatur ulang sesudah pembayaran sebagian ----------
-- Sebelumnya baris 'rencana' yang sudah terbayar sebagian tidak dihapus, sehingga sisa pokoknya
-- direncanakan dua kali (sisa baris lama + jadwal baru yang totalnya sama dengan sisa).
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
  -- P5 #3: baris yang sudah terbayar sebagian ditutup sebesar yang diterima; sisanya hanya ada di jadwal baru.
  update public.pencairan_kembali set pokok = pokok_diterima, bunga = bunga_diterima, status = 'diterima_pusat'
  where pencairan_id = c.id and status = 'rencana' and pokok_diterima > 0;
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
