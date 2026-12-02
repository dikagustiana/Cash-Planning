-- Kas Grup — 0008 penyimpanan berkas: bucket privat, kebijakan per PT.
-- Jalur berkas wajib berawalan "<PT>/" (mis. "GJP/2026-12-07/rek-bca.csv"); "PUSAT/" untuk bukti Pusat.

insert into storage.buckets (id, name, public)
values ('rekening-koran', 'rekening-koran', false), ('bukti', 'bukti', false)
on conflict (id) do nothing;

create policy kas_baca on storage.objects for select to authenticated
  using (bucket_id in ('rekening-koran', 'bukti') and privat.boleh_baca_pt((storage.foldername(name))[1]));

create policy kas_tambah on storage.objects for insert to authenticated
  with check (
    bucket_id in ('rekening-koran', 'bukti') and (
      privat.boleh_tulis_pt((storage.foldername(name))[1])
      or (bucket_id = 'bukti' and privat.boleh_kerja_pt((storage.foldername(name))[1]) and (storage.foldername(name))[1] <> 'PUSAT')
      or (bucket_id = 'bukti' and (storage.foldername(name))[1] = 'PUSAT' and privat.is_pemilik())
    )
  );
-- Tidak ada kebijakan update/delete: bukti tidak bisa ditimpa atau dihapus lewat API.
