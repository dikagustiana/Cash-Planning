-- Kas Grup — 0010: pengaturan boleh berkunci sama untuk PT berbeda (temuan K02).
alter table public.pengaturan drop constraint pengaturan_pkey;
alter table public.pengaturan add column id bigserial primary key;
create unique index pengaturan_kunci_pt on public.pengaturan (kunci, coalesce(pt_id, ''));
grant usage, select on all sequences in schema public to authenticated;
revoke all on all sequences in schema public from anon;
