import { describe, it, expect } from 'vitest';
import { buatRekaan } from '@kas/data';
import { hitungKasPT } from '@kas/engine';
import { bangunPandangan } from '@/lib/pandangan';
import { bangunDataLab, hitungLab, optimalkan, bagiAlokasi, inputDenganTuas } from './hitungLab';

// Data REKAAN: hari ini 2026-12-07, W1 2026-12-07, PT GJP/WINATA/GASTRON.
const isi = buatRekaan();
const p = bangunPandangan(isi, '2026-12-07');
const data = bangunDataLab(isi, p);
const dari = (id: string) => data.find((d) => d.ptId === id)!;

describe('hitungLab (REKAAN)', () => {
  it('(a) tanpa tuas & alokasi 0: saldo akhir sama dengan hitungKasPT langsung', () => {
    const h = hitungLab(data, {}, {}, 1_000_000_000);
    for (const d of data) {
      const langsung = hitungKasPT({ ...d.inputKas, saldoMinimum: d.saldoMinimum });
      const x = h.perPT.find((y) => y.ptId === d.ptId)!;
      expect(x.kas.mingguan.map((m) => m.saldoAkhir)).toEqual(langsung.mingguan.map((m) => m.saldoAkhir));
      expect(x.labaPerDana).toBeNull();
    }
    expect(h.sisaDana).toBe(1_000_000_000);
    expect(h.cukup).toBe(true);
  });

  it('(a2) tuas sama dengan nilai basis tidak mengubah saldo (driver deterministik)', () => {
    const d = dari('GJP');
    const basis = { tripPerHari: Number(d.driver!.parameter.tripPerHari) };
    const h0 = hitungLab(data, {}, {}, 0).perPT.find((y) => y.ptId === 'GJP')!;
    const h1 = hitungLab(data, { GJP: basis }, {}, 0).perPT.find((y) => y.ptId === 'GJP')!;
    expect(h1.kas.mingguan.map((m) => m.saldoAkhir)).toEqual(h0.kas.mingguan.map((m) => m.saldoAkhir));
  });

  it('(b) alokasi 100 jt di W1: semua saldo akhir dasar naik tepat 100.000.000', () => {
    const alok = Object.fromEntries(data.map((d) => [d.ptId, [100_000_000, ...new Array(12).fill(0)]]));
    const dasar = hitungLab(data, {}, {}, 0);
    const hasil = hitungLab(data, {}, alok, 300_000_000);
    for (const d of data) {
      const a = dasar.perPT.find((y) => y.ptId === d.ptId)!.kas.mingguan;
      const b = hasil.perPT.find((y) => y.ptId === d.ptId)!.kas.mingguan;
      b.forEach((m, i) => expect(m.saldoAkhir.dasar - a[i]!.saldoAkhir.dasar).toBe(100_000_000));
    }
    expect(hasil.sisaDana).toBe(0);
  });

  it('(c) optimalkan dengan dana besar: saldo pesimis tiap minggu >= minimum; dana 0: semua alokasi 0', () => {
    const alok = optimalkan(data, {}, 1e13);
    const hasil = hitungLab(data, {}, alok, 1e13);
    for (const x of hasil.perPT) {
      const min = dari(x.ptId).saldoMinimum;
      x.kas.mingguan.forEach((m) => expect(m.saldoAkhir.pesimis).toBeGreaterThanOrEqual(min));
    }
    const nol = optimalkan(data, {}, 0);
    for (const v of Object.values(nol)) expect(v.every((x) => x === 0)).toBe(true);
  });

  it('(d) tuas trip/hari GJP naik: pembelian peternak W1 naik', () => {
    const beli = (tuas: Record<string, number>) => {
      const { input } = inputDenganTuas(dari('GJP'), tuas);
      const kas = hitungKasPT({ ...input, saldoMinimum: dari('GJP').saldoMinimum });
      return kas.baris.find((b) => b.baris.kode === 'BELI_PETERNAK')!.sel[0]!.nilai;
    };
    const dasar = Number(dari('GJP').driver!.parameter.tripPerHari);
    expect(beli({ tripPerHari: dasar + 3 })).toBeGreaterThan(beli({}));
  });

  it('laba per dana GJP positif bila ada alokasi, 0 untuk PT lain', () => {
    const alok = { GJP: [3_000_000_000, ...new Array(12).fill(0)], WINATA: [100_000_000, ...new Array(12).fill(0)] };
    const h = hitungLab(data, {}, alok, 1e10);
    expect(h.perPT.find((x) => x.ptId === 'GJP')!.labaPerDana).toBeGreaterThan(0);
    expect(h.perPT.find((x) => x.ptId === 'WINATA')!.labaPerDana).toBe(0);
    expect(h.perPT.find((x) => x.ptId === 'GASTRON')!.labaPerDana).toBeNull();
  });

  it('bagiAlokasi: jumlah tepat sama dengan total', () => {
    expect(bagiAlokasi(100, 'sekaligus', [0, 5, 5]).slice(0, 3)).toEqual([100, 0, 0]);
    const b = bagiAlokasi(100, 'tepat', [0, 30, 0, 70], 4);
    expect(b).toEqual([0, 30, 0, 70]);
    expect(bagiAlokasi(101, 'tepat', [0, 1, 0, 2], 4).reduce((a, c) => a + c, 0)).toBe(101);
    expect(bagiAlokasi(50, 'tepat', [0, 0], 2)).toEqual([50, 0]);
  });
});
