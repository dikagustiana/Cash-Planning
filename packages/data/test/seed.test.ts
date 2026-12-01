// Uji pembuat seed.sql. Berkas supabase/seed.sql ditulis dari sini (pnpm seed) dengan fungsi yang sama.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buatRekaan, keSeedSql } from '../src/index';
import { JALUR_SEED, tulisSeed } from '../alat-seed';

describe('keSeedSql', () => {
  const sql = keSeedSql(buatRekaan());
  it('dibungkus begin; ... commit; dan berawal komentar penanda REKAAN', () => {
    expect(sql.split('\n')[0]).toBe('-- seed REKAAN — dibuat oleh packages/data/alat-seed.ts; JANGAN disunting tangan; tidak ada angka/nama asli');
    expect(sql).toContain('begin;');
    expect(sql.trimEnd().endsWith('commit;')).toBe(true);
    expect(sql.indexOf('begin;')).toBeLessThan(sql.indexOf('commit;'));
  });
  it('tidak memuat "undefined" atau "NaN"', () => {
    expect(sql).not.toContain('undefined');
    expect(sql).not.toMatch(/\bNaN\b/);
  });
  it('urutan tabel memenuhi FK: pt < anggota < lawan < rekening < saldo_awal < fasilitas < kategori < persetujuan < versi < sel < kunci_minggu < mutasi < pencairan', () => {
    const urut = ['insert into auth.users', 'insert into public.pt ', 'insert into public.anggota ', 'insert into public.lawan', 'insert into public.rekening', 'insert into public.saldo_awal',
      'insert into public.fasilitas', 'insert into public.jadwal_fasilitas', 'insert into public.kategori', 'insert into public.persetujuan_terkait', 'insert into public.versi_rencana',
      'insert into public.sel ', 'insert into public.kunci_minggu', 'insert into public.mutasi', 'insert into public.aging_ar', 'insert into public.pusat_setoran', 'insert into public.pencairan ',
      'insert into public.pencairan_peristiwa', 'insert into public.gerbang', 'insert into public.ic_saldo', 'insert into public.pekerjaan'];
    const pos = urut.map((u) => sql.indexOf(u));
    expect(pos.every((p) => p >= 0)).toBe(true);
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
  });
  it('versi lama diisi sel lalu diarsipkan sebelum versi berikutnya (tiap PT: 4 UPDATE arsip)', () => {
    expect(sql.match(/update public\.versi_rencana set status = 'arsip'/g)).toHaveLength(12);
    const d = buatRekaan();
    const lama = d.versi.find((v) => v.ptId === 'GJP' && v.w1 === '2026-11-09')!;
    const baru = d.versi.find((v) => v.ptId === 'GJP' && v.w1 === '2026-11-16')!;
    expect(sql.indexOf(`update public.versi_rencana set status = 'arsip' where id = '${lama.id}'`)).toBeLessThan(sql.indexOf(`'${baru.id}', 'GJP'`));
  });
  it('pencairan disetujui: peristiwa disetujui disisipkan sebelum UPDATE status; insert pencairan selalu diusulkan', () => {
    const d = buatRekaan();
    const c = d.pencairan.find((x) => x.ptId === 'GJP')!;
    const iPeristiwa = sql.indexOf(`'diusulkan', 'disetujui'`);
    const iUpdate = sql.indexOf(`update public.pencairan set status = 'disetujui' where id = '${c.id}'`);
    expect(iPeristiwa).toBeGreaterThan(0);
    expect(iUpdate).toBeGreaterThan(iPeristiwa);
    expect(sql).not.toMatch(/insert into public\.pencairan \([^)]*\) values\s*\n\s*\('[^']+', '[A-Z]+', \d+, '[\d-]+', '\w+', \d+, null, '[^']*', '(disetujui|ditolak)'/);
  });
  it('mengutip dengan aman: apostrof digandakan, JSON sebagai jsonb', () => {
    const d = buatRekaan();
    d.lawan[0]!.nama = "Toko O'Brien REKAAN";
    d.pengaturan[0]!.nilai = { a: "x'y" };
    const s = keSeedSql(d);
    expect(s).toContain("'Toko O''Brien REKAAN'");
    expect(s).toContain(`'{"a":"x''y"}'::jsonb`);
  });
  it('menolak angka tak sah (NaN / Infinity) alih-alih menulis SQL rusak', () => {
    const d = buatRekaan();
    d.pt[0]!.saldoMinimum = Number.NaN;
    expect(() => keSeedSql(d)).toThrow(RangeError);
  });
});

describe('tulisSeed', () => {
  it('menulis supabase/seed.sql sama dengan keluaran keSeedSql(buatRekaan())', () => {
    const sql = tulisSeed();
    expect(existsSync(JALUR_SEED)).toBe(true);
    expect(readFileSync(JALUR_SEED, 'utf8')).toBe(sql);
    expect(sql).toBe(keSeedSql(buatRekaan()));
  });
});
