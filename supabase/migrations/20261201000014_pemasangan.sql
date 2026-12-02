-- Kas Grup — 0014: jalur pemasangan Supabase (P5 #4). Pemilik boleh membuat PT baru lewat impor awal.
create policy tambah on public.pt for insert to authenticated with check (privat.is_pemilik());

-- P5 #6: minggu hanya boleh dikunci sesudah minggu itu berakhir (hari ini WIB > Minggu-nya).
create or replace function privat.jaga_kunci_minggu() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon', 'service_role') and new.minggu + 6 >= privat.hari_ini() then
    raise exception 'minggu % belum lewat; kunci sesudah Minggu %', new.minggu, new.minggu + 6 using errcode = '23514';
  end if;
  return new;
end $$;
create trigger jaga before insert on public.kunci_minggu
for each row execute function privat.jaga_kunci_minggu();

-- P5 #7: bukti transfer harus benar-benar ada di bucket bukti saat dana dicatat keluar.
create or replace function privat.jaga_bukti_transfer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'dicatat_keluar' and old.status is distinct from 'dicatat_keluar'
     and not exists (select 1 from storage.objects o where o.bucket_id = 'bukti' and o.name = new.bukti_transfer) then
    raise exception 'bukti transfer % tidak ada di penyimpanan bukti', coalesce(new.bukti_transfer, '(kosong)') using errcode = '23514';
  end if;
  return new;
end $$;
revoke all on function privat.jaga_bukti_transfer() from public, anon, authenticated, service_role;
create trigger jaga_bukti before update on public.pencairan
for each row execute function privat.jaga_bukti_transfer();
