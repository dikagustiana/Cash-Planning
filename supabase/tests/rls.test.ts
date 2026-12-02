// Uji pagar akses & uang di Postgres SUNGGUHAN (bukan mock): tiap kasus berjalan sebagai peran
// `authenticated`/`anon`/`service_role` dengan `request.jwt.claims`, di dalam transaksi yang dibatalkan.
// Data REKAAN.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';

const URL = process.env.KAS_DB_URL ?? `postgres://postgres:postgres@localhost:5432/${process.env.KAS_DB ?? 'kas_rls'}`;
const pool = new pg.Pool({ connectionString: URL, max: 4 });

const U = {
  pemilik: '00000000-0000-4000-8000-000000000001',
  kontroler: '00000000-0000-4000-8000-000000000002',
  keuGJP: '00000000-0000-4000-8000-000000000003',
  keuWIN: '00000000-0000-4000-8000-000000000004',
  pengamat: '00000000-0000-4000-8000-000000000005',
  orangLuar: '00000000-0000-4000-8000-000000000006',
};
const ID = {
  lawanPusat: '10000000-0000-4000-8000-000000000001',
  terkait: '10000000-0000-4000-8000-000000000002',
  custGJP: '10000000-0000-4000-8000-000000000003',
  custWIN: '10000000-0000-4000-8000-000000000004',
  terkait2: '10000000-0000-4000-8000-000000000005',
  rekGJP: '20000000-0000-4000-8000-000000000001',
  rekWIN: '20000000-0000-4000-8000-000000000002',
  katTerimaGJP: '30000000-0000-4000-8000-000000000001',
  katKeTerkaitGJP: '30000000-0000-4000-8000-000000000002',
  katDanaGJP: '30000000-0000-4000-8000-000000000003',
  katTerimaWIN: '30000000-0000-4000-8000-000000000004',
  katBiayaGJP: '30000000-0000-4000-8000-000000000005',
  versiGJP: '40000000-0000-4000-8000-000000000001',
  versiWIN: '40000000-0000-4000-8000-000000000002',
  mutGJP: '50000000-0000-4000-8000-000000000001',
  mutWIN: '50000000-0000-4000-8000-000000000002',
  impGJP: '60000000-0000-4000-8000-000000000001',
};

/** Senin minggu ini & sekitarnya, dihitung di WIB seperti privat.hari_ini(). */
let SENIN = '';
/** Tanggal hari ini menurut WIB, sama dengan privat.hari_ini() yang dipakai skema & seed (bukan current_date UTC). */
let HARI = '';
const tambah = (t: string, n: number) => new Date(Date.parse(t + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

type Q = (sql: string, params?: unknown[]) => Promise<pg.QueryResult>;

async function sebagai<T>(uid: string | null, fn: (q: Q) => Promise<T>, peran: 'authenticated' | 'anon' | 'service_role' = 'authenticated'): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query('begin');
    await c.query(`select set_config('request.jwt.claims', $1, true)`, [uid ? JSON.stringify({ sub: uid, role: peran }) : '']);
    await c.query(`set local role ${peran}`);
    return await fn((sql, params) => c.query(sql, params));
  } finally {
    await c.query('rollback').catch(() => {});
    c.release();
  }
}

/** Harus ditolak (galat Postgres). Mengembalikan pesan galat. */
async function ditolak(uid: string | null, sql: string, params: unknown[] = [], peran: 'authenticated' | 'anon' | 'service_role' = 'authenticated'): Promise<string> {
  try {
    await sebagai(uid, (q) => q(sql, params), peran);
  } catch (e) {
    return (e as Error).message;
  }
  throw new Error(`seharusnya ditolak: ${sql}`);
}

async function admin(sql: string, params: unknown[] = []) {
  return pool.query(sql, params);
}

beforeAll(async () => {
  const r = await admin(`select (privat.hari_ini() - (extract(isodow from privat.hari_ini())::int - 1))::text as s`);
  SENIN = r.rows[0].s;
  HARI = (await admin(`select privat.hari_ini()::text as h`)).rows[0].h;
  const sql = `
  insert into auth.users (id, email) values
    ('${U.pemilik}','p@contoh.test'),('${U.kontroler}','k@contoh.test'),('${U.keuGJP}','g@contoh.test'),
    ('${U.keuWIN}','w@contoh.test'),('${U.pengamat}','o@contoh.test'),('${U.orangLuar}','x@contoh.test');
  insert into pt (id, nama, saldo_minimum) values ('GJP','GJP REKAAN',100),('WINATA','Winata REKAAN',100);
  insert into anggota (user_id, nama, peran) values
    ('${U.pemilik}','Pemilik REKAAN','pemilik'),('${U.kontroler}','Kontroler REKAAN','kontroler'),
    ('${U.keuGJP}','Keu GJP REKAAN','keuangan_pt'),('${U.keuWIN}','Keu WIN REKAAN','keuangan_pt'),
    ('${U.pengamat}','Pengamat REKAAN','pengamat');
  insert into anggota_pt values ('${U.keuGJP}','GJP'),('${U.keuWIN}','WINATA'),('${U.pengamat}','GJP');
  insert into pengaturan (kunci, pt_id, nilai) values ('w1', null, '"${SENIN}"'), ('rahasia_win', 'WINATA', '{"jawaban":"rahasia WINATA"}');
  insert into lawan (id, pt_id, nama, jenis) values
    ('${ID.lawanPusat}', null, 'Dana Pusat', 'pusat'),
    ('${ID.terkait}', null, 'PT Pihak Terkait REKAAN', 'pihak_terkait'),
    ('${ID.terkait2}', null, 'CV Lain REKAAN', 'pihak_terkait'),
    ('${ID.custGJP}', 'GJP', 'Customer GJP REKAAN', 'customer'),
    ('${ID.custWIN}', 'WINATA', 'Customer WINATA REKAAN', 'customer');
  insert into rekening (id, pt_id, bank, nama_tampil, akhiran) values
    ('${ID.rekGJP}','GJP','BCA','Operasional','1111'),('${ID.rekWIN}','WINATA','MANDIRI','Operasional','2222');
  insert into impor (id, pt_id, jenis, bank, nama_berkas) values ('${ID.impGJP}','GJP','rekening_koran','BCA','rek-rekaan.csv');
  insert into saldo_awal (pt_id, rekening_id, tanggal, saldo, status, impor_id) values
    ('GJP','${ID.rekGJP}', privat.hari_ini() - 1, 1000, 'rekening_koran', '${ID.impGJP}'),
    ('WINATA','${ID.rekWIN}','2026-06-30', 2000, 'tb', null);
  insert into kategori (id, pt_id, kode, nama, arah, kelompok, lawan_id) values
    ('${ID.katTerimaGJP}','GJP','TERIMA','Terima','masuk','penerimaan','${ID.custGJP}'),
    ('${ID.katKeTerkaitGJP}','GJP','KE_TERKAIT','Ke pihak terkait','keluar','antarperusahaan','${ID.terkait}'),
    ('${ID.katDanaGJP}','GJP','DANA','Dana Pusat','masuk','dana_pusat_masuk','${ID.lawanPusat}'),
    ('${ID.katBiayaGJP}','GJP','BIAYA','Biaya','keluar','biaya_tetap', null),
    ('${ID.katTerimaWIN}','WINATA','TERIMA','Terima','masuk','penerimaan','${ID.custWIN}');
  insert into versi_rencana (id, pt_id, w1) values ('${ID.versiGJP}','GJP','${SENIN}'),('${ID.versiWIN}','WINATA','${SENIN}');
  insert into sel (versi_id, pt_id, kategori_id, minggu, nilai, keyakinan, asal) values
    ('${ID.versiGJP}','GJP','${ID.katTerimaGJP}','${SENIN}', 500, 'B', 'tebakan'),
    ('${ID.versiWIN}','WINATA','${ID.katTerimaWIN}','${SENIN}', 700, 'B', 'tebakan');
  insert into mutasi (id, pt_id, rekening_id, tanggal, keterangan, jumlah, sidik) values
    ('${ID.mutGJP}','GJP','${ID.rekGJP}', '${SENIN}', 'SETORAN REKAAN', 100, 's1'),
    ('${ID.mutWIN}','WINATA','${ID.rekWIN}', '${SENIN}', 'SETORAN REKAAN', 100, 's2');
  insert into aging_ar (pt_id, tanggal_laporan, nama_customer, h1_30) values ('WINATA', '2026-11-01', 'Customer WINATA REKAAN', 10);
  insert into fasilitas (pt_id, jenis, nama, saldo) values ('WINATA','bank_ki','KI REKAAN', 5000);
  insert into pekerjaan (pt_id, kunci, jenis, judul, asal) values ('WINATA','k:win','manual','Kerja WINATA','manual'), ('GJP','k:gjp','manual','Kerja GJP','manual');
  insert into ic_saldo (pt_id, lawan_id, tanggal, saldo) values ('WINATA','${ID.terkait}','2026-06-30', 99);
  insert into storage.objects (bucket_id, name) values ('bukti','GJP/a.pdf'),('bukti','WINATA/b.pdf'),('bukti','PUSAT/c.pdf'),('bukti','PUSAT/tf.pdf');
  `;
  await admin(sql);
  // Pusat: setoran 10.000 lewat fungsi sebagai pemilik (dan cadangan 3.000 sampai 30 hari lagi)
  const c = await pool.connect();
  await c.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ sub: U.pemilik })]);
  await c.query('set role authenticated');
  await c.query(`select setor_pusat('${HARI}'::date, 10000, 'Dana Pusat REKAAN')`);
  await c.query(`select atur_cadangan(3000, privat.hari_ini() + 30)`);
  await c.query('reset role');
  await c.query(`select set_config('request.jwt.claims', '', false)`);
  c.release();
});

afterAll(async () => { await pool.end(); });

const TABEL_PT = ['pt', 'rekening', 'saldo_awal', 'kategori', 'versi_rencana', 'sel', 'mutasi', 'aging_ar', 'fasilitas', 'pekerjaan', 'ic_saldo', 'impor', 'pengaturan', 'audit_log'];

describe('baca lintas PT ditolak', () => {
  it.each(TABEL_PT)('keuangan GJP tidak melihat baris WINATA di %s', async (t) => {
    const kol = t === 'pt' ? 'id' : 'pt_id';
    const r = await sebagai(U.keuGJP, (q) => q(`select count(*)::int n from public.${t} where ${kol} = 'WINATA'`));
    expect(r.rows[0].n).toBe(0);
  });
  it('keuangan WINATA juga tidak melihat GJP (simetris)', async () => {
    const r = await sebagai(U.keuWIN, (q) => q(`select (select count(*) from sel where pt_id='GJP') + (select count(*) from mutasi where pt_id='GJP') + (select count(*) from rekening where pt_id='GJP') as n`));
    expect(Number(r.rows[0].n)).toBe(0);
  });
  it('customer PT lain tidak terlihat di lawan; lawan bersama terlihat', async () => {
    const r = await sebagai(U.keuGJP, (q) => q(`select nama from lawan order by nama`));
    const nama = r.rows.map((x) => x.nama);
    expect(nama).toContain('Customer GJP REKAAN');
    expect(nama).not.toContain('Customer WINATA REKAAN');
  });
  it('pengaturan milik PT lain tidak terlihat (#4)', async () => {
    const r = await sebagai(U.keuGJP, (q) => q(`select kunci from pengaturan`));
    expect(r.rows.map((x) => x.kunci)).toEqual(['w1']);
  });
  it('pemilik & kontroler melihat semua PT', async () => {
    for (const u of [U.pemilik, U.kontroler]) {
      const r = await sebagai(u, (q) => q(`select count(distinct pt_id)::int n from sel`));
      expect(r.rows[0].n).toBe(2);
    }
  });
  it('orang tanpa peran tidak melihat apa pun', async () => {
    const r = await sebagai(U.orangLuar, (q) => q(`select (select count(*) from sel) + (select count(*) from pt) + (select count(*) from lawan) n`));
    expect(Number(r.rows[0].n)).toBe(0);
  });
  it('anon ditolak membaca tabel', async () => {
    const e = await ditolak(null, 'select * from sel', [], 'anon');
    expect(e).toMatch(/permission denied/);
  });
  it('anon tidak bisa memanggil fungsi uang', async () => {
    const e = await ditolak(null, `select ringkasan_pusat()`, [], 'anon');
    expect(e).toMatch(/permission denied/);
  });
  it('buku Pusat tertutup bagi keuangan PT (tabel & fungsi)', async () => {
    const r = await sebagai(U.keuGJP, (q) => q(`select (select count(*) from pusat_setoran) + (select count(*) from pusat_pengaturan) + (select count(*) from skenario) + (select count(*) from pencairan_rahasia) n`));
    expect(Number(r.rows[0].n)).toBe(0);
    expect(await ditolak(U.keuGJP, `select ringkasan_pusat()`)).toMatch(/hanya pemilik/);
    expect(await ditolak(U.keuGJP, `select privat.hitung_pusat()`)).toMatch(/permission denied/);
  });
  it('periksa_gerbang PT lain ditolak', async () => {
    expect(await ditolak(U.keuGJP, `select periksa_gerbang('WINATA')`)).toMatch(/tidak boleh/);
  });
  it('berkas storage: hanya folder PT sendiri', async () => {
    const r = await sebagai(U.keuGJP, (q) => q(`select name from storage.objects order by name`));
    expect(r.rows.map((x) => x.name)).toEqual(['GJP/a.pdf']);
    expect(await ditolak(U.keuGJP, `insert into storage.objects (bucket_id, name) values ('bukti','WINATA/x.pdf')`)).toMatch(/row-level security/);
    expect(await ditolak(U.keuGJP, `insert into storage.objects (bucket_id, name) values ('bukti','PUSAT/x.pdf')`)).toMatch(/row-level security/);
    await sebagai(U.keuGJP, (q) => q(`insert into storage.objects (bucket_id, name) values ('rekening-koran','GJP/rek.csv')`));
  });
});

describe('tulis lintas PT ditolak', () => {
  it('keuangan GJP tidak bisa menyisipkan sel WINATA', async () => {
    const e = await ditolak(U.keuGJP, `insert into sel (versi_id, pt_id, kategori_id, minggu, nilai) values ($1,'WINATA',$2,$3,1)`, [ID.versiWIN, ID.katTerimaWIN, SENIN]);
    expect(e).toMatch(/row-level security/);
  });
  it('sel GJP yang menunjuk kategori WINATA ditolak FK komposit', async () => {
    const e = await ditolak(U.keuGJP, `insert into sel (versi_id, pt_id, kategori_id, minggu, nilai) values ($1,'GJP',$2,$3,1)`, [ID.versiGJP, ID.katTerimaWIN, tambah(SENIN, 7)]);
    expect(e).toMatch(/foreign key/);
  });
  it('ubah & hapus baris WINATA oleh keuangan GJP tidak mengenai apa pun', async () => {
    const r = await sebagai(U.keuGJP, async (q) => {
      const a = await q(`update sel set nilai = 1 where pt_id = 'WINATA'`);
      const b = await q(`delete from mutasi where pt_id = 'WINATA'`);
      return (a.rowCount ?? 0) + (b.rowCount ?? 0);
    });
    expect(r).toBe(0);
  });
  it('pengamat tidak bisa menulis di PT-nya', async () => {
    const e = await ditolak(U.pengamat, `insert into sel (versi_id, pt_id, kategori_id, minggu, nilai) values ($1,'GJP',$2,$3,1)`, [ID.versiGJP, ID.katBiayaGJP, SENIN]);
    expect(e).toMatch(/row-level security/);
  });
  it('kontroler tidak bisa mengubah rencana (hanya baca + pekerjaan)', async () => {
    const e = await ditolak(U.kontroler, `insert into sel (versi_id, pt_id, kategori_id, minggu, nilai) values ($1,'GJP',$2,$3,1)`, [ID.versiGJP, ID.katBiayaGJP, SENIN]);
    expect(e).toMatch(/row-level security/);
  });
  it('keuangan PT boleh menulis rencana PT-nya', async () => {
    await sebagai(U.keuGJP, (q) => q(`insert into sel (versi_id, pt_id, kategori_id, minggu, nilai, keyakinan) values ($1,'GJP',$2,$3,123,'C')`, [ID.versiGJP, ID.katBiayaGJP, SENIN]));
  });
  it('keuangan PT tidak bisa menghapus rekening, kategori, atau versi aktif (#14)', async () => {
    const n = await sebagai(U.keuGJP, async (q) => {
      const a = await q(`delete from rekening where id = $1`, [ID.rekGJP]);
      const b = await q(`delete from kategori where id = $1`, [ID.katBiayaGJP]);
      const c = await q(`delete from versi_rencana where id = $1`, [ID.versiGJP]);
      return (a.rowCount ?? 0) + (b.rowCount ?? 0) + (c.rowCount ?? 0);
    });
    expect(n).toBe(0);
  });
  it('mutasi rekening koran hanya dihapus Pemilik', async () => {
    expect(await ditolak(U.keuGJP, `delete from mutasi where id = $1`, [ID.mutGJP])).toMatch(/hanya dihapus Pemilik/);
  });
});

describe('Dana Pusat: tidak ada uang tercatat cair tanpa persetujuan Pemilik', () => {
  async function usul(q: Q, jumlah = 1000) {
    const r = await q(`select usul_pencairan('GJP', $1, $2, 'pinjaman_antarperusahaan', 1000, $3, 'kebutuhan modal kerja REKAAN') id`, [jumlah, tambah(SENIN, 7), tambah(SENIN, 97)]);
    return r.rows[0].id as string;
  }

  it('keuangan PT boleh mengusulkan untuk PT-nya, tidak untuk PT lain', async () => {
    await sebagai(U.keuGJP, async (q) => { await usul(q); });
    expect(await ditolak(U.keuGJP, `select usul_pencairan('WINATA', 1, $1, 'setoran_modal', 0, null, 'alasan REKAAN')`, [SENIN])).toMatch(/tidak boleh mengusulkan/);
    expect(await ditolak(U.pengamat, `select usul_pencairan('GJP', 1, $1, 'setoran_modal', 0, null, 'alasan REKAAN')`, [SENIN])).toMatch(/tidak boleh mengusulkan/);
  });

  it('keuangan PT dan kontroler tidak bisa menyetujui', async () => {
    for (const u of [U.keuGJP, U.kontroler]) {
      const e = await (async () => {
        try {
          await sebagai(u, async (q) => { const id = await usul(q); await q(`select setujui_pencairan($1, $2)`, [id, ID.versiGJP]); });
        } catch (x) { return (x as Error).message; }
        return 'lolos';
      })();
      expect(e).toMatch(/hanya Pemilik/);
    }
  });

  it('ubah status langsung ditolak untuk authenticated (tanpa kebijakan) dan service_role (pemicu)', async () => {
    // siapkan usulan nyata
    const id = await (async () => {
      const c = await pool.connect();
      try {
        await c.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ sub: U.keuGJP })]);
        await c.query('set role authenticated');
        const r = await c.query(`select usul_pencairan('GJP', 10, $1, 'setoran_modal', 0, null, 'uji ubah langsung REKAAN') id`, [SENIN]);
        return r.rows[0].id as string;
      } finally { await c.query('reset role'); c.release(); }
    })();
    const n = await sebagai(U.pemilik, async (q) => (await q(`update pencairan set status = 'disetujui' where id = $1`, [id])).rowCount);
    expect(n).toBe(0); // RLS: tidak ada kebijakan update
    expect(await ditolak(null, `update pencairan set status = 'disetujui' where id = $1`, [id], 'service_role')).toMatch(/hanya bisa diubah lewat fungsi/);
    expect(await ditolak(null, `insert into pencairan (pt_id, jumlah, minggu, bentuk, alasan, status, diusulkan_oleh) values ('GJP', 5, $1, 'setoran_modal', 'x', 'diterima_pt', $2)`, [SENIN, U.pemilik], 'service_role')).toMatch(/hanya bisa diubah lewat fungsi/);
    expect(await ditolak(null, `insert into pencairan_peristiwa (pencairan_id, pt_id, ke_status, oleh, peran_oleh) values ($1, 'GJP', 'disetujui', $2, 'pemilik')`, [id, U.pemilik], 'service_role')).toMatch(/hanya ditulis lewat fungsi/);
    expect(await ditolak(U.pemilik, `insert into pencairan_peristiwa (pencairan_id, pt_id, ke_status, oleh, peran_oleh) values ($1, 'GJP', 'disetujui', $2, 'pemilik')`, [id, U.pemilik])).toMatch(/permission denied|hanya/);
  });

  it('catat keluar sebelum disetujui ditolak; alur penuh oleh Pemilik berhasil dan membuat utang ke Pusat (#6)', async () => {
    await sebagai(U.pemilik, async (q) => {
      const id = await usul(q);
      await expect(q(`select catat_keluar_pencairan($1, 'PUSAT/tf.pdf')`, [id])).rejects.toThrow(/harus disetujui/);
    }).catch((e) => { if (!/harus disetujui/.test(String(e))) throw e; });

    await sebagai(U.pemilik, async (q) => {
      const id = await usul(q);
      const s = await q(`select setujui_pencairan($1, $2) h`, [id, ID.versiGJP]);
      expect(s.rows[0].h.status).toBe('disetujui');
      await q(`select catat_keluar_pencairan($1, 'PUSAT/tf.pdf', 'PUSAT/perjanjian.pdf')`, [id]);
      const f = await q(`select jenis, saldo, bunga_bps from fasilitas where pencairan_id = $1`, [id]);
      expect(f.rows[0]).toMatchObject({ jenis: 'dana_pusat', saldo: '1000', bunga_bps: 1000 });
      // bunga 1000 × 1000 bps × 90 hari / 3.650.000 = 24,66 -> 25
      const k = await q(`select pokok, bunga from pencairan_kembali where pencairan_id = $1`, [id]);
      expect(k.rows[0]).toMatchObject({ pokok: '1000', bunga: '25' });
      const ev = await q(`select array_agg(ke_status::text order by id) s from pencairan_peristiwa where pencairan_id = $1`, [id]);
      expect(ev.rows[0].s).toEqual(['diusulkan', 'disetujui', 'dicatat_keluar']);
      const rah = await q(`select count(*)::int n from pencairan_rahasia where pencairan_id = $1 and pusat_sebelum is not null and potret_rencana is not null`, [id]);
      expect(rah.rows[0].n).toBe(1);
    });
  });

  it('P5 #3 jadwal kembali diatur ulang sesudah bayar sebagian: sisa pokok tidak terhitung dua kali', async () => {
    await sebagai(U.pemilik, async (q) => {
      const id = await usul(q);
      await q(`select setujui_pencairan($1, $2)`, [id, ID.versiGJP]);
      await q(`select catat_keluar_pencairan($1, 'PUSAT/tf.pdf', 'PUSAT/perjanjian.pdf')`, [id]);
      const k = (await q(`select id from pencairan_kembali where pencairan_id = $1`, [id])).rows[0].id;
      // pinjaman 1.000, diterima 400 pokok + 10 bunga
      await q(`select catat_kembali_diterima($1, 400, 10, $2)`, [k, SENIN]);
      // sisa pokok 1.000 - 400 = 600, dijadwal ulang 2 × 300
      await q(`select atur_jadwal_kembali($1, $2::jsonb)`, [id, JSON.stringify([{ tanggal: tambah(SENIN, 28), pokok: 300, bunga: 5 }, { tanggal: tambah(SENIN, 56), pokok: 300, bunga: 5 }])]);
      const r = await q(`select coalesce(sum(pokok - pokok_diterima) filter (where status = 'rencana'), 0)::int sisa,
                                coalesce(sum(pokok_diterima), 0)::int diterima, count(*)::int n from pencairan_kembali where pencairan_id = $1`, [id]);
      // tangan: rencana tersisa = 300 + 300 = 600 (bukan 600 + 600 = 1.200); yang sudah diterima tetap 400
      expect(r.rows[0]).toMatchObject({ sisa: 600, diterima: 400, n: 3 });
      // baris lama ditutup sebesar yang diterima
      const lama = (await q(`select pokok, bunga, status from pencairan_kembali where id = $1`, [k])).rows[0];
      expect(lama).toMatchObject({ pokok: '400', bunga: '10', status: 'diterima_pusat' });
      // jadwal ulang berikutnya tetap konsisten: sisa masih 600
      await q(`select atur_jadwal_kembali($1, $2::jsonb)`, [id, JSON.stringify([{ tanggal: tambah(SENIN, 84), pokok: 600, bunga: 0 }])]);
      const r2 = await q(`select coalesce(sum(pokok - pokok_diterima) filter (where status = 'rencana'), 0)::int sisa from pencairan_kembali where pencairan_id = $1`, [id]);
      expect(r2.rows[0].sisa).toBe(600);
    });
  });

  it('jejak persetujuan yang dibaca keuangan PT tidak memuat angka Pusat atau IP (#3)', async () => {
    const c = await pool.connect();
    let id = '';
    try {
      await c.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ sub: U.pemilik })]);
      await c.query('set role authenticated');
      id = (await c.query(`select usul_pencairan('GJP', 50, $1, 'setoran_modal', 0, null, 'uji jejak REKAAN') id`, [SENIN])).rows[0].id;
      await c.query(`select setujui_pencairan($1, $2, null, '{"ip":"192.0.2.1"}')`, [id, ID.versiGJP]);
    } finally { await c.query('reset role'); c.release(); }
    const r = await sebagai(U.keuGJP, (q) => q(`select gerbang, dari_mana from pencairan_peristiwa where pencairan_id = $1`, [id]));
    const teks = JSON.stringify(r.rows);
    expect(teks).not.toMatch(/setoran|tersedia|cadangan|192\.0\.2\.1/);
    expect(r.rows.length).toBe(2);
  });

  it('penerima hanya keuangan PT itu; PT lain ditolak', async () => {
    await sebagai(U.pemilik, async (q) => {
      const id = await usul(q);
      await q(`select setujui_pencairan($1, $2)`, [id, ID.versiGJP]);
      await q(`select catat_keluar_pencairan($1, 'PUSAT/tf.pdf')`, [id]);
      // pindah identitas di transaksi yang sama: keuangan WINATA
      await q(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: U.keuWIN })]);
      await expect(q(`select terima_pencairan($1)`, [id])).rejects.toThrow(/hanya keuangan PT penerima/);
    }).catch((e) => { if (!/hanya keuangan PT penerima/.test(String(e))) throw e; });
  });

  it('jumlah melebihi Dana Pusat tersedia ditolak (tersedia = setoran 10.000 - cadangan - komitmen)', async () => {
    const t = await sebagai(U.pemilik, async (q) => (await q(`select (ringkasan_pusat()->>'tersedia')::bigint t`)).rows[0].t as string);
    // setoran 10.000 - cadangan 3.000 - komitmen uji sebelumnya (<= 50) -> 6.950..7.000
    expect(Number(t)).toBeGreaterThanOrEqual(6_950);
    expect(Number(t)).toBeLessThanOrEqual(7_000);
    const e = await (async () => {
      try {
        await sebagai(U.pemilik, async (q) => { const id = await usul(q, Number(t) + 1); await q(`select setujui_pencairan($1, $2)`, [id, ID.versiGJP]); });
      } catch (x) { return (x as Error).message; }
      return 'lolos';
    })();
    expect(e).toContain(`tersedia ${t} kurang dari ${Number(t) + 1}`);
    // tepat sama dengan tersedia: lolos
    await sebagai(U.pemilik, async (q) => { const id = await usul(q, Number(t)); await q(`select setujui_pencairan($1, $2)`, [id, ID.versiGJP]); });
  });

  it('gerbang gagal tanpa alasan menimpa ditolak; dengan alasan tercatat', async () => {
    await admin(`insert into gerbang (pt_id, kode) values ('GJP','g4_aging_ar') on conflict do nothing`);
    try {
      const e = await (async () => {
        try { await sebagai(U.pemilik, async (q) => { const id = await usul(q); await q(`select setujui_pencairan($1, $2)`, [id, ID.versiGJP]); }); }
        catch (x) { return (x as Error).message; }
        return 'lolos';
      })();
      expect(e).toMatch(/gerbang gagal/);
      await sebagai(U.pemilik, async (q) => {
        const id = await usul(q);
        await q(`select setujui_pencairan($1, $2, 'aging dikirim lewat surel REKAAN')`, [id, ID.versiGJP]);
        const ev = await q(`select gerbang, catatan from pencairan_peristiwa where pencairan_id = $1 and ke_status = 'disetujui'`, [id]);
        expect(ev.rows[0].gerbang.gagal).toBe(1);
        expect(ev.rows[0].catatan).toContain('surel');
      });
    } finally {
      await admin(`delete from gerbang where pt_id = 'GJP' and kode = 'g4_aging_ar'`);
    }
  });

  it('cadangan tidak bisa diturunkan atau dinolkan diam-diam (#9)', async () => {
    expect(await ditolak(U.pemilik, `select atur_cadangan(1000, privat.hari_ini() + 30)`)).toMatch(/lepas_cadangan/);
    expect(await ditolak(U.pemilik, `select atur_cadangan(3000, privat.hari_ini() - 1)`)).toMatch(/lepas_cadangan/);
    expect(await ditolak(U.pemilik, `select atur_cadangan(3000, null)`)).toMatch(/wajib/);
    expect(await ditolak(U.pemilik, `select lepas_cadangan(100, 'pendek')`)).toMatch(/check|alasan/);
    await sebagai(U.pemilik, async (q) => {
      const r = await q(`select lepas_cadangan(1000, 'GJP merah W2, alasan tertulis REKAAN') h`);
      expect(r.rows[0].h.cadangan).toBe(2000);
    });
    expect(await ditolak(U.keuGJP, `select lepas_cadangan(1000, 'alasan panjang REKAAN')`)).toMatch(/hanya Pemilik/);
  });

  it('baris Dana Pusat tidak boleh diketik di grid', async () => {
    expect(await ditolak(U.keuGJP, `insert into sel (versi_id, pt_id, kategori_id, minggu, nilai) values ($1,'GJP',$2,$3,5)`, [ID.versiGJP, ID.katDanaGJP, SENIN])).toMatch(/diturunkan dari pencairan/);
    expect(await ditolak(U.pemilik, `insert into sel (versi_id, pt_id, kategori_id, minggu, nilai) values ($1,'GJP',$2,$3,5)`, [ID.versiGJP, ID.katDanaGJP, SENIN])).toMatch(/diturunkan dari pencairan/);
  });

  it('fasilitas Dana Pusat tidak bisa diubah peminjam (#7)', async () => {
    expect(await ditolak(U.keuGJP, `insert into fasilitas (pt_id, jenis, nama, saldo) values ('GJP','dana_pusat','palsu',1)`)).toMatch(/hanya diubah lewat fungsi/);
  });

  it('peran Pemilik tidak bisa dipindah lewat API, termasuk kunci layanan (#12); audit_log tidak bisa disisipi', async () => {
    expect(await ditolak(null, `update anggota set peran = 'pemilik' where user_id = $1`, [U.kontroler], 'service_role')).toMatch(/Pemilik hanya diatur/);
    expect(await ditolak(null, `insert into audit_log (tabel, aksi) values ('x','y')`, [], 'service_role')).toMatch(/hanya ditulis pemicu/);
    expect(await ditolak(U.pemilik, `update audit_log set aksi = 'z'`)).toMatch(/permission denied|hanya boleh ditambah/);
  });
});

describe('keluar ke pihak terkait butuh persetujuan Pemilik', () => {
  const minggu2 = () => tambah(SENIN, 7);
  it('sel keluar ke pihak terkait tanpa persetujuan ditolak', async () => {
    expect(await ditolak(U.keuGJP, `insert into sel (versi_id, pt_id, kategori_id, minggu, nilai) values ($1,'GJP',$2,$3,100)`, [ID.versiGJP, ID.katKeTerkaitGJP, minggu2()])).toMatch(/butuh persetujuan Pemilik/);
  });
  it('pengajuan belum diputuskan tidak berlaku; keuangan PT tidak bisa memutuskan', async () => {
    await sebagai(U.keuGJP, async (q) => {
      const id = (await q(`select ajukan_keluar_terkait('GJP', $1, 300, $2, $3, 'bayar utang REKAAN') id`, [ID.terkait, SENIN, tambah(SENIN, 60)])).rows[0].id;
      await expect(q(`insert into sel (versi_id, pt_id, kategori_id, minggu, nilai, persetujuan_id) values ($1,'GJP',$2,$3,100,$4)`, [ID.versiGJP, ID.katKeTerkaitGJP, minggu2(), id])).rejects.toThrow(/tidak berlaku/);
    }).catch((e) => { if (!/tidak berlaku/.test(String(e))) throw e; });
    expect(await ditolak(U.keuGJP, `select putuskan_keluar_terkait(gen_random_uuid(), true)`)).toMatch(/hanya Pemilik/);
  });
  it('sesudah disetujui: boleh sampai kuota; melebihi kuota (rencana + aktual) ditolak (#1)', async () => {
    await sebagai(U.pemilik, async (q) => {
      const id = (await q(`select ajukan_keluar_terkait('GJP', $1, 300, $2, $3, 'bayar utang REKAAN') id`, [ID.terkait, SENIN, tambah(SENIN, 60)])).rows[0].id;
      await q(`select putuskan_keluar_terkait($1, true, 'ok REKAAN')`, [id]);
      await q(`insert into sel (versi_id, pt_id, kategori_id, minggu, nilai, keyakinan, persetujuan_id) values ($1,'GJP',$2,$3,150,'A',$4)`, [ID.versiGJP, ID.katKeTerkaitGJP, minggu2(), id]);
      // aktual 100 memakai kuota yang sama
      await q(`insert into mutasi (pt_id, rekening_id, tanggal, keterangan, jumlah, sidik, kategori_id, persetujuan_id) values ('GJP',$1,$2,'TRF REKAAN',-100,'s-t1',$3,$4)`, [ID.rekGJP, SENIN, ID.katKeTerkaitGJP, id]);
      // 150 + 100 + 60 = 310 > 300
      await expect(q(`insert into sel (versi_id, pt_id, kategori_id, minggu, nilai, keyakinan, persetujuan_id) values ($1,'GJP',$2,$3,60,'A',$4)`, [ID.versiGJP, ID.katKeTerkaitGJP, tambah(SENIN, 14), id])).rejects.toThrow(/melampaui persetujuan/);
    }).catch((e) => { if (!/melampaui persetujuan/.test(String(e))) throw e; });
  });
  it('persetujuan untuk lawan lain atau di luar masa berlaku tidak bisa ditempel ke mutasi (#1)', async () => {
    await sebagai(U.pemilik, async (q) => {
      const id = (await q(`select ajukan_keluar_terkait('GJP', $1, 1000000, $2, $3, 'izin kecil REKAAN') id`, [ID.terkait2, SENIN, tambah(SENIN, 6)])).rows[0].id;
      await q(`select putuskan_keluar_terkait($1, true)`, [id]);
      // kategori menunjuk ID.terkait, persetujuan untuk ID.terkait2
      await expect(q(`insert into mutasi (pt_id, rekening_id, tanggal, keterangan, jumlah, sidik, kategori_id, persetujuan_id) values ('GJP',$1,$2,'TRF REKAAN',-500,'s-t2',$3,$4)`, [ID.rekGJP, SENIN, ID.katKeTerkaitGJP, id])).rejects.toThrow(/tidak berlaku untuk mutasi/);
    }).catch((e) => { if (!/tidak berlaku untuk mutasi/.test(String(e))) throw e; });
  });
  it('keuangan PT tidak bisa membuat atau mengubah lawan pihak terkait (#2)', async () => {
    expect(await ditolak(U.keuGJP, `insert into lawan (pt_id, nama, jenis) values ('GJP','Kerabat REKAAN','pihak_terkait')`)).toMatch(/hanya diatur Pemilik/);
    const n = await sebagai(U.keuGJP, async (q) => (await q(`update lawan set jenis = 'pemasok' where id = $1`, [ID.terkait])).rowCount);
    expect(n).toBe(0); // lawan bersama: tidak ada kebijakan tulis bagi keuangan PT
  });
  it('jenis lawan yang sudah dipakai tidak bisa diganti, bahkan oleh Pemilik', async () => {
    expect(await ditolak(U.pemilik, `update lawan set jenis = 'pemasok' where id = $1`, [ID.terkait])).toMatch(/tidak boleh diganti/);
  });
  it('kategori yang sudah berisi mutasi tidak bisa diganti lawannya', async () => {
    await admin(`update mutasi set kategori_id = $1 where id = $2`, [ID.katBiayaGJP, ID.mutGJP]);
    try {
      expect(await ditolak(U.keuGJP, `update kategori set lawan_id = $1 where id = $2`, [ID.custGJP, ID.katBiayaGJP])).toMatch(/tidak boleh diganti/);
    } finally { await admin(`update mutasi set kategori_id = null where id = $1`, [ID.mutGJP]); }
  });
});

describe('minggu terkunci, versi arsip, gulir', () => {
  it('sel & mutasi minggu terkunci beku; membuka kunci hanya Pemilik', async () => {
    const lalu = tambah(SENIN, -7);
    await admin(`insert into versi_rencana (id, pt_id, w1, status) values ('40000000-0000-4000-8000-0000000000aa','GJP',$1,'draf')`, [lalu]);
    await admin(`insert into sel (versi_id, pt_id, kategori_id, minggu, nilai) values ('40000000-0000-4000-8000-0000000000aa','GJP',$1,$2,10)`, [ID.katBiayaGJP, lalu]);
    await admin(`insert into mutasi (id, pt_id, rekening_id, tanggal, keterangan, jumlah, sidik) values ('50000000-0000-4000-8000-0000000000aa','GJP',$1,$2,'LAMA REKAAN',-5,'s-lama')`, [ID.rekGJP, lalu]);
    await admin(`insert into kunci_minggu (pt_id, minggu) values ('GJP', $1)`, [lalu]);
    try {
      expect(await ditolak(U.keuGJP, `update sel set nilai = 11 where versi_id = '40000000-0000-4000-8000-0000000000aa'`)).toMatch(/sudah dikunci/);
      expect(await ditolak(U.keuGJP, `update mutasi set kategori_id = $1 where id = '50000000-0000-4000-8000-0000000000aa'`, [ID.katBiayaGJP])).toMatch(/minggu terkunci/);
      const n = await sebagai(U.keuGJP, async (q) => (await q(`delete from kunci_minggu where pt_id = 'GJP'`)).rowCount);
      expect(n).toBe(0);
    } finally {
      await admin(`delete from kunci_minggu where pt_id='GJP'`);
      await admin(`delete from mutasi where id = '50000000-0000-4000-8000-0000000000aa'`);
      await admin(`delete from versi_rencana where id = '40000000-0000-4000-8000-0000000000aa'`);
    }
  });

  it('gulir: minggu ke-13 baru = jumlah 4 minggu terakhir / 4, bukan rata-rata sel yang ada (#5); versi lama beku', async () => {
    // Siapkan versi aktif lama W1 = SENIN-7 untuk PT uji sendiri
    await admin(`insert into pt (id, nama) values ('UJI','Uji REKAAN')`);
    await admin(`insert into anggota_pt values ($1, 'UJI')`, [U.keuGJP]);
    const k = (await admin(`insert into kategori (pt_id, kode, nama, arah, kelompok) values ('UJI','PAJAK','Pajak','keluar','pajak') returning id`)).rows[0].id;
    const w0 = tambah(SENIN, -7);
    const v = (await admin(`insert into versi_rencana (pt_id, w1) values ('UJI', $1) returning id`, [w0])).rows[0].id;
    // satu sel Rp40 di salah satu dari 4 minggu terakhir (minggu ke-11 dari w0 = w0+70)
    await admin(`insert into sel (versi_id, pt_id, kategori_id, minggu, nilai, keyakinan, asal) values ($1,'UJI',$2,$3,40,'C','tebakan')`, [v, k, tambah(w0, 70)]);
    try {
      await sebagai(U.keuGJP, async (q) => {
        const h = (await q(`select gulir_rencana('UJI', $1) h`, [SENIN])).rows[0].h;
        const w13 = tambah(SENIN, 84);
        const s = await q(`select nilai from sel where versi_id = $1 and minggu = $2`, [h.versi_baru, w13]);
        expect(s.rows[0].nilai).toBe('10'); // 40 / 4 = 10
        // sisa minggu yang dikunci (rencana 25 di w0+63? tidak ada) -> tidak ada yang dibawa
        expect(h.dibawa).toBe(0);
        await expect(q(`update sel set nilai = 1 where versi_id = $1`, [v])).rejects.toThrow(/diarsip/);
      }).catch((e) => { if (!/diarsip/.test(String(e))) throw e; });
      expect(await ditolak(U.keuGJP, `select gulir_rencana('UJI', $1)`, [tambah(SENIN, 7)])).toMatch(/belum dimulai|satu minggu/);
    } finally {
      await admin(`delete from pt where id = 'UJI'`).catch(() => {});
    }
  });
});

describe('gulir membawa sisa minggu yang dikunci (P2 #7)', () => {
  it('rencana 500 minggu lalu, aktual 200 -> W1 baru ditambah 300 (keyakinan C)', async () => {
    await admin(`insert into pt (id, nama) values ('UJIB','Uji B REKAAN')`);
    await admin(`insert into anggota_pt values ($1, 'UJIB')`, [U.keuGJP]);
    const k = (await admin(`insert into kategori (pt_id, kode, nama, arah, kelompok) values ('UJIB','PEMASOK','Pemasok','keluar','pembelian_utama') returning id`)).rows[0].id;
    const r = (await admin(`insert into rekening (pt_id, bank, nama_tampil) values ('UJIB','BCA','Op') returning id`)).rows[0].id;
    const w0 = tambah(SENIN, -7);
    const v = (await admin(`insert into versi_rencana (pt_id, w1) values ('UJIB', $1) returning id`, [w0])).rows[0].id;
    await admin(`insert into sel (versi_id, pt_id, kategori_id, minggu, nilai, keyakinan, asal) values ($1,'UJIB',$2,$3,500,'A','kontrak'), ($1,'UJIB',$2,$4,100,'A','kontrak')`, [v, k, w0, SENIN]);
    await admin(`insert into mutasi (pt_id, rekening_id, tanggal, keterangan, jumlah, sidik, kategori_id) values ('UJIB',$1,$2,'BAYAR PEMASOK REKAAN',-200,'s-ujib',$3)`, [r, tambah(w0, 2), k]);
    const h = await sebagai(U.keuGJP, async (q) => {
      const g = (await q(`select gulir_rencana('UJIB', $1) h`, [SENIN])).rows[0].h;
      const s = await q(`select nilai, keyakinan, asal from sel where versi_id = $1 and minggu = $2`, [g.versi_baru, SENIN]);
      return { g, s: s.rows[0] };
    });
    // W1 baru: 100 (disalin) + sisa 500 - 200 = 300 -> 400, keyakinan C, asal tetap kontrak (baris sudah ada)
    expect(h.g.dibawa).toBe(1);
    expect(h.s.nilai).toBe('400');
    expect(h.s.keyakinan).toBe('C');
  });
});

describe('pemasangan (P5 #4)', () => {
  it('Pemilik boleh membuat PT baru; keuangan PT tidak', async () => {
    expect(await ditolak(U.keuGJP, `insert into pt (id, nama) values ('BARU','Baru REKAAN')`)).toMatch(/row-level security/);
    await sebagai(U.pemilik, (q) => q(`insert into pt (id, nama) values ('BARU','Baru REKAAN')`));
  });
  it('setoran Dana Pusat hanya Pemilik', async () => {
    expect(await ditolak(U.kontroler, `select setor_pusat(current_date, 5, 'uji REKAAN')`)).toMatch(/hanya Pemilik/);
  });
});

describe('perbaikan P3 (jalan lewat)', () => {
  it('#2 keuangan PT tidak bisa mengarsipkan versi aktif atau mengaktifkan draf', async () => {
    expect(await ditolak(U.keuGJP, `update versi_rencana set status = 'arsip' where id = $1`, [ID.versiGJP])).toMatch(/hanya diubah Pemilik/);
  });
  it('#3 IP Pemilik tidak tersimpan di persetujuan_terkait/audit yang dibaca PT; tersimpan di tabel rahasia', async () => {
    const c = await pool.connect();
    let id = '';
    try {
      await c.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ sub: U.pemilik })]);
      await c.query('set role authenticated');
      id = (await c.query(`select ajukan_keluar_terkait('GJP', $1, 10, $2, $3, 'uji IP REKAAN') id`, [ID.terkait, SENIN, tambah(SENIN, 6)])).rows[0].id;
      await c.query(`select putuskan_keluar_terkait($1, false, null, '{"ip":"198.51.100.7"}')`, [id]);
    } finally { await c.query('reset role'); c.release(); }
    const r = await sebagai(U.keuGJP, async (q) => JSON.stringify([
      (await q(`select * from persetujuan_terkait where id = $1`, [id])).rows,
      (await q(`select * from audit_log where tabel = 'persetujuan_terkait'`)).rows,
      (await q(`select * from persetujuan_rahasia`)).rows,
    ]));
    expect(r).not.toContain('198.51.100.7');
    const g = await sebagai(U.pemilik, (q) => q(`select dari_mana from persetujuan_rahasia where persetujuan_id = $1`, [id]));
    expect(JSON.stringify(g.rows)).toContain('198.51.100.7');
  });
  it('#4 impor rekening koran tanpa berkas & saldo rekening koran tanpa impor ditolak', async () => {
    expect(await ditolak(U.keuGJP, `insert into impor (pt_id, jenis, bank, nama_berkas) values ('GJP','rekening_koran','BCA','palsu.csv')`)).toMatch(/sudah diunggah/);
    expect(await ditolak(U.keuGJP, `insert into impor (pt_id, jenis, bank, nama_berkas, storage_path) values ('GJP','rekening_koran','BCA','palsu.csv','GJP/tidak-ada.csv')`)).toMatch(/sudah diunggah/);
    expect(await ditolak(U.keuGJP, `insert into saldo_awal (pt_id, rekening_id, tanggal, saldo, status) values ('GJP',$1,'${HARI}'::date,5,'rekening_koran')`, [ID.rekGJP])).toMatch(/hanya dari impor/);
    await sebagai(U.keuGJP, async (q) => {
      await q(`insert into storage.objects (bucket_id, name) values ('rekening-koran','GJP/2026/rk.csv')`);
      const i = (await q(`insert into impor (pt_id, jenis, bank, nama_berkas, storage_path) values ('GJP','rekening_koran','BCA','rk.csv','GJP/2026/rk.csv') returning id`)).rows[0].id;
      await q(`insert into saldo_awal (pt_id, rekening_id, tanggal, saldo, status, impor_id) values ('GJP',$1,'${HARI}'::date,5,'rekening_koran',$2)`, [ID.rekGJP, i]);
      await q(`insert into saldo_awal (pt_id, rekening_id, tanggal, saldo, status) values ('GJP',$1,'${HARI}'::date - 3,5,'perkiraan')`, [ID.rekGJP]);
    });
  });
  it('#9 mutasi tidak bisa diberi label Dana Pusat tanpa pencairan yang sudah keluar', async () => {
    await admin(`insert into pt (id, nama) values ('UJIC','Uji C REKAAN') on conflict do nothing`);
    await admin(`insert into anggota_pt values ($1, 'UJIC') on conflict do nothing`, [U.keuGJP]);
    const k = (await admin(`insert into kategori (pt_id, kode, nama, arah, kelompok, lawan_id) values ('UJIC','DANA','Dana','masuk','dana_pusat_masuk',$1) returning id`, [ID.lawanPusat])).rows[0].id;
    const r = (await admin(`insert into rekening (pt_id, bank, nama_tampil) values ('UJIC','BCA','Op') returning id`)).rows[0].id;
    expect(await ditolak(U.keuGJP, `insert into mutasi (pt_id, rekening_id, tanggal, keterangan, jumlah, sidik, kategori_id) values ('UJIC',$1,'${HARI}'::date,'SETOR REKAAN',100,'s-ujic',$2)`, [r, k])).toMatch(/Dana Pusat masuk/);
  });
  it('#11 keuangan PT tidak bisa menempel fasilitas ke pencairan', async () => {
    const c = (await admin(`select id from pencairan where pt_id = 'GJP' limit 1`)).rows[0]?.id;
    if (!c) return;
    expect(await ditolak(U.keuGJP, `insert into fasilitas (pt_id, jenis, nama, saldo, pencairan_id) values ('GJP','lainnya','tempel',1,$1)`, [c])).toMatch(/hanya diubah lewat fungsi/);
  });
  it('#10 anon tidak bisa mengeksekusi fungsi privat', async () => {
    expect(await ditolak(null, `select privat.terpakai_persetujuan(gen_random_uuid())`, [], 'anon')).toMatch(/permission denied/);
    expect(await ditolak(null, `select privat.hari_ini()`, [], 'anon')).toMatch(/permission denied/);
  });
});

describe('pekerjaan', () => {
  it('selesai tanpa bukti ditolak; bukti harus di folder PT', async () => {
    expect(await ditolak(U.keuGJP, `update pekerjaan set status = 'selesai' where kunci = 'k:gjp'`)).toMatch(/bukti wajib|check/);
    expect(await ditolak(U.keuGJP, `update pekerjaan set status = 'selesai', bukti_path = 'WINATA/x.pdf' where kunci = 'k:gjp'`)).toMatch(/bukti_awalan|bukti wajib/);
    // berkas fiktif ditolak (P4 #13); berkas yang benar-benar ada di bucket bukti diterima
    expect(await ditolak(U.keuGJP, `update pekerjaan set status = 'selesai', bukti_path = 'GJP/fiktif.pdf' where kunci = 'k:gjp'`)).toMatch(/tidak ada di penyimpanan/);
    await sebagai(U.keuGJP, (q) => q(`update pekerjaan set status = 'selesai', bukti_path = 'GJP/a.pdf' where kunci = 'k:gjp'`));
  });
  it('keuangan PT tidak bisa mengubah judul/rupiah/kunci pekerjaan (P4 #13)', async () => {
    expect(await ditolak(U.keuGJP, `update pekerjaan set rupiah_dibuka = 1 where kunci = 'k:gjp'`)).toMatch(/hanya boleh mengubah status/);
    expect(await ditolak(U.keuGJP, `update pekerjaan set judul = 'lain' where kunci = 'k:gjp'`)).toMatch(/hanya boleh mengubah status/);
    await sebagai(U.keuGJP, (q) => q(`update pekerjaan set pic = 'Staf REKAAN', tenggat = '${HARI}'::date where kunci = 'k:gjp'`));
  });
  it('keuangan PT tidak bisa membatalkan pekerjaan atau menjalankan sinkron (#20)', async () => {
    expect(await ditolak(U.keuGJP, `update pekerjaan set status = 'batal' where kunci = 'k:gjp'`)).toMatch(/hanya pemilik\/kontroler/);
    expect(await ditolak(U.keuGJP, `select sinkron_pekerjaan('GJP', '[]'::jsonb)`)).toMatch(/hanya pemilik\/kontroler/);
  });
  it('sinkron oleh kontroler: membuat, tidak menggandakan, menutup otomatis yang hilang', async () => {
    await sebagai(U.kontroler, async (q) => {
      const a = (await q(`select sinkron_pekerjaan('GJP', '[{"kunci":"saldo_basi:GJP:r1","jenis":"saldo_basi","judul":"Kirim rekening koran","rupiah_dibuka":5}]'::jsonb) h`)).rows[0].h;
      expect(a).toEqual({ dibuat: 1, diperbarui: 0, ditutup: 0 });
      const b = (await q(`select sinkron_pekerjaan('GJP', '[{"kunci":"saldo_basi:GJP:r1","jenis":"saldo_basi","judul":"Kirim rekening koran","rupiah_dibuka":7}]'::jsonb) h`)).rows[0].h;
      expect(b).toEqual({ dibuat: 0, diperbarui: 1, ditutup: 0 });
      const c = (await q(`select sinkron_pekerjaan('GJP', '[]'::jsonb, array['saldo_basi']) h`)).rows[0].h;
      expect(c).toEqual({ dibuat: 0, diperbarui: 0, ditutup: 1 });
      const n = await q(`select count(*)::int n from pekerjaan where kunci = 'saldo_basi:GJP:r1'`);
      expect(n.rows[0].n).toBe(1);
      // kambuh: baris baru mewarisi PIC terakhir (P4 #10)
      await q(`update pekerjaan set pic = 'PIC REKAAN' where kunci = 'saldo_basi:GJP:r1'`);
      await q(`select sinkron_pekerjaan('GJP', '[{"kunci":"saldo_basi:GJP:r1","jenis":"saldo_basi","judul":"Kirim rekening koran","rupiah_dibuka":7}]'::jsonb)`);
      const pic = await q(`select pic from pekerjaan where kunci = 'saldo_basi:GJP:r1' and status = 'terbuka'`);
      expect(pic.rows[0].pic).toBe('PIC REKAAN');
      // dibatalkan grup -> tidak dibangkitkan lagi dalam 30 hari
      await q(`update pekerjaan set status = 'batal' where kunci = 'saldo_basi:GJP:r1' and status = 'terbuka'`);
      const d = (await q(`select sinkron_pekerjaan('GJP', '[{"kunci":"saldo_basi:GJP:r1","jenis":"saldo_basi","judul":"Kirim rekening koran","rupiah_dibuka":7}]'::jsonb) h`)).rows[0].h;
      expect(d.dibuat).toBe(0);
      // pekerjaan manual tidak pernah ditutup otomatis
      const m = await q(`select status from pekerjaan where kunci = 'k:gjp'`);
      expect(m.rows[0].status).not.toBe('ditutup_otomatis');
    });
  });
});

describe('jejak audit', () => {
  it('setiap ubahan angka tercatat dengan pengubahnya', async () => {
    await sebagai(U.keuGJP, async (q) => {
      await q(`update sel set nilai = 777 where versi_id = $1 and kategori_id = $2`, [ID.versiGJP, ID.katTerimaGJP]);
      const r = await q(`select oleh, lama->>'nilai' lama, baru->>'nilai' baru from audit_log where tabel = 'sel' and aksi = 'UPDATE' order by id desc limit 1`);
      expect(r.rows[0]).toEqual({ oleh: U.keuGJP, lama: '500', baru: '777' });
    });
  });
  it('keuangan PT tidak melihat audit PT lain atau Pusat', async () => {
    const r = await sebagai(U.keuGJP, (q) => q(`select count(*)::int n from audit_log where pt_id in ('WINATA', 'PUSAT') or pt_id is null`));
    expect(r.rows[0].n).toBe(0);
  });
});
