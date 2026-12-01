import { describe, expect, it } from 'vitest';
import { uraiCsv } from '../../src/impor/csv';
import { uraiAgingAccurate } from '../../src/impor';
import agingCsv from './contoh/aging.csv?raw';
import agingSalahCsv from './contoh/aging-salah.csv?raw';

describe('uraiAgingAccurate', () => {
  /*
   * REKAAN. Jumlah per kolom:
   * belum JT : 10.000.000 + 0 + 7.000.000 + 1.250.000 = 18.250.000
   * 1-30     : 5.000.000 + 2.500.000 + 0 + 750.000   = 8.250.000
   * 31-60    : 1.500.000
   * 61-90    : 3.000.000
   * >90      : 500.000 + 2.000.000                   = 2.500.000
   * total    : 15.000.000 + 4.000.000 + 10.500.000 + 4.000.000 = 33.500.000
   */
  const h = uraiAgingAccurate(uraiCsv(agingCsv));
  it('baca 4 customer, tanggal laporan', () => {
    expect(h.tanggalLaporan).toBe('2026-12-07');
    expect(h.baris.map((b) => b.namaCustomer)).toEqual([
      'TOKO CONTOH JAYA',
      'CV CONTOH MAJU',
      'PT REKAAN LOGISTIK',
      'UD CONTOH BARU',
    ]);
  });
  it('isi baris', () => {
    expect(h.baris[0]).toEqual({
      namaCustomer: 'TOKO CONTOH JAYA',
      belumJt: 10_000_000, h1_30: 5_000_000, h31_60: 0, h61_90: 0, h90Lebih: 0, total: 15_000_000,
    });
    expect(h.baris[2]).toEqual({
      namaCustomer: 'PT REKAAN LOGISTIK',
      belumJt: 7_000_000, h1_30: 0, h31_60: 0, h61_90: 3_000_000, h90Lebih: 500_000, total: 10_500_000,
    });
  });
  it('jumlah kolom cocok dengan hitungan tangan; tanpa peringatan', () => {
    const jml = (f: (b: (typeof h.baris)[number]) => number) => h.baris.reduce((a, b) => a + f(b), 0);
    expect(jml((b) => b.belumJt)).toBe(18_250_000);
    expect(jml((b) => b.h1_30)).toBe(8_250_000);
    expect(jml((b) => b.h31_60)).toBe(1_500_000);
    expect(jml((b) => b.h61_90)).toBe(3_000_000);
    expect(jml((b) => b.h90Lebih)).toBe(2_500_000);
    expect(jml((b) => b.total)).toBe(33_500_000);
    expect(h.peringatan).toEqual([]);
  });
  it('Grand Total salah -> peringatan selisih', () => {
    const s = uraiAgingAccurate(uraiCsv(agingSalahCsv));
    expect(s.baris).toHaveLength(4);
    const p = s.peringatan.find((x) => x.includes('selisih'));
    expect(p).toBeDefined();
    expect(p).toContain('500000');
  });
  it('total baris tidak sama jumlah kolom -> peringatan', () => {
    const s = uraiAgingAccurate(uraiCsv(agingCsv.replace('"4,000,000"\n3,', '"4,000,001"\n3,')));
    expect(s.peringatan.some((x) => x.includes('selisih'))).toBe(true);
  });
  it('tanpa baris judul -> kosong + peringatan', () => {
    const s = uraiAgingAccurate(uraiCsv('a,b\n1,2'));
    expect(s.baris).toEqual([]);
    expect(s.peringatan.length).toBeGreaterThan(0);
  });
  it('tanggal format "Tanggal : 07 Des 2026" dan judul "Nama Pelanggan"', () => {
    const teks = [
      'Tanggal : 07 Des 2026',
      'Nama Pelanggan,Belum Jatuh Tempo,1 - 30,31 - 60,61 - 90,> 90,Total',
      'TOKO CONTOH,100,200,0,0,0,300',
      'Total,100,200,0,0,0,300',
    ].join('\n');
    const s = uraiAgingAccurate(uraiCsv(teks));
    expect(s.tanggalLaporan).toBe('2026-12-07');
    expect(s.baris).toHaveLength(1);
    expect(s.peringatan).toEqual([]);
  });
});
