import { describe, expect, it } from 'vitest';
import { uraiCsv } from '../../src/impor/csv';
import { uraiBCA, uraiBNI, uraiMandiri, uraiOCBC, uraiRekeningKoran, tebakBank, sidikMutasi } from '../../src/impor';
import type { MutasiMentah } from '../../src/impor';
import bcaCsv from './contoh/bca.csv?raw';
import bcaSalahCsv from './contoh/bca-salah.csv?raw';
import bniCsv from './contoh/bni.csv?raw';
import mandiriCsv from './contoh/mandiri.csv?raw';
import ocbcCsv from './contoh/ocbc.csv?raw';

const jumlahMutasi = (h: { mutasi: MutasiMentah[] }) => h.mutasi.map((m) => m.jumlah);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe('BCA', () => {
  /*
   * Hitungan tangan (REKAAN): saldo awal 10.000.000.
   * masuk: 2.000.000 + 1.500.000 + 1.000.500 = 4.500.500
   * keluar: 250.000 + 3.000.000 + 450.500 + 100.000 = 3.800.500
   * 10.000.000 + 4.500.500 - 3.800.500 = 10.700.000 = saldo akhir.
   */
  const h = uraiBCA(uraiCsv(bcaCsv));
  it('metadata', () => {
    expect(h.bank).toBe('BCA');
    expect(h.akhiranRekening).toBe('0123');
    expect(h.periode).toEqual({ dari: '2026-12-01', sampai: '2026-12-07' });
    expect(h.saldoAwal).toBe(10_000_000);
    expect(h.saldoAkhir).toBe(10_700_000);
  });
  it('mutasi', () => {
    expect(h.mutasi).toHaveLength(7);
    expect(h.mutasi[0]?.tanggal).toBe('2026-12-01');
    expect(h.mutasi[6]?.tanggal).toBe('2026-12-07'); // PEND = akhir periode
    expect(jumlahMutasi(h)).toEqual([2_000_000, 1_500_000, -250_000, -3_000_000, 1_000_500, -450_500, -100_000]);
    expect(h.mutasi.map((m) => m.urutan)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(h.mutasi[0]?.keterangan).toBe('SETORAN TUNAI');
    expect(h.mutasi.map((m) => m.saldo)).toEqual([12_000_000, 13_500_000, 13_250_000, 10_250_000, 11_250_500, 10_800_000, 10_700_000]);
  });
  it('masuk & keluar & saldo cocok', () => {
    const masuk = sum(jumlahMutasi(h).filter((x) => x > 0));
    const keluar = sum(jumlahMutasi(h).filter((x) => x < 0));
    expect(masuk).toBe(4_500_500);
    expect(keluar).toBe(-3_800_500);
    expect(10_000_000 + masuk + keluar).toBe(10_700_000);
  });
  it('hanya satu peringatan: PEND', () => {
    expect(h.peringatan).toHaveLength(1);
    expect(h.peringatan[0]).toContain('PEND');
  });
  it('tidak menyimpan nomor lengkap', () => {
    expect(JSON.stringify(h)).not.toContain('0000000123');
  });
  it('saldo akhir salah 1 rupiah -> peringatan memuat "selisih"', () => {
    const s = uraiBCA(uraiCsv(bcaSalahCsv));
    expect(s.saldoAkhir).toBe(10_700_001);
    const p = s.peringatan.find((x) => x.includes('selisih'));
    expect(p).toBeDefined();
    expect(p).toContain('1');
  });
  it('tanpa baris judul -> mutasi kosong + peringatan', () => {
    const s = uraiBCA(uraiCsv('Catatan saja\nbaris lain,tanpa judul\n01/12,X,1,2'));
    expect(s.mutasi).toEqual([]);
    expect(s.peringatan.length).toBeGreaterThan(0);
  });
  it('baris jumlah 0 dilewati dengan peringatan', () => {
    const teks = [
      'Periode : 01/12/2026 - 07/12/2026',
      'Tanggal Transaksi,Keterangan,Cabang,Jumlah,,Saldo',
      '01/12,BIAYA NOL,0001,0.00 DB,,100.00',
      '02/12,SETORAN,0001,50.00 CR,,150.00',
    ].join('\n');
    const s = uraiBCA(uraiCsv(teks));
    expect(s.mutasi).toHaveLength(1);
    expect(s.mutasi[0]?.jumlah).toBe(50);
    expect(s.mutasi[0]?.urutan).toBe(0);
    expect(s.peringatan.some((x) => x.includes('BIAYA NOL') || x.includes('0'))).toBe(true);
  });
  it('baris tanpa tanggal sah dilewati dengan peringatan', () => {
    const teks = [
      'Periode : 01/12/2026 - 07/12/2026',
      'Tanggal Transaksi,Keterangan,Cabang,Jumlah,,Saldo',
      'xx,RUSAK,0001,50.00 CR,,50.00',
      '02/12,SETORAN,0001,50.00 CR,,50.00',
    ].join('\n');
    const s = uraiBCA(uraiCsv(teks));
    expect(s.mutasi).toHaveLength(1);
    expect(s.peringatan).toHaveLength(1);
  });
  it('periode lintas tahun: 02/01 jatuh ke tahun berikutnya', () => {
    const teks = [
      'Periode : 28/12/2026 - 03/01/2027',
      'Tanggal Transaksi,Keterangan,Cabang,Jumlah,,Saldo',
      '30/12,A,0001,10.00 CR,,10.00',
      '02/01,B,0001,5.00 CR,,15.00',
    ].join('\n');
    const s = uraiBCA(uraiCsv(teks));
    expect(s.mutasi.map((m) => m.tanggal)).toEqual(['2026-12-30', '2027-01-02']);
  });
  it('saldo berjalan tidak cocok -> peringatan menyebut urutan', () => {
    const teks = [
      'Periode : 01/12/2026 - 07/12/2026',
      'Tanggal Transaksi,Keterangan,Cabang,Jumlah,,Saldo',
      '01/12,A,0001,100.00 CR,,100.00',
      '02/12,B,0001,50.00 CR,,155.00',
    ].join('\n');
    const s = uraiBCA(uraiCsv(teks));
    const p = s.peringatan.find((x) => x.includes('urutan 1'));
    expect(p).toBeDefined();
    expect(p).toContain('selisih 5');
  });
});

describe('BNI', () => {
  /*
   * Saldo awal 20.000.000 (REKAAN).
   * masuk: 5.000.000 + 2.250.000 + 1.000.000 = 8.250.000
   * keluar: 7.500.000 + 15.000 + 4.000.000 = 11.515.000
   * 20.000.000 + 8.250.000 - 11.515.000 = 16.735.000 = saldo akhir.
   */
  const h = uraiBNI(uraiCsv(bniCsv));
  it('metadata', () => {
    expect(h.bank).toBe('BNI');
    expect(h.akhiranRekening).toBe('0234');
    expect(h.periode).toEqual({ dari: '2026-12-01', sampai: '2026-12-07' });
    expect(h.saldoAwal).toBe(20_000_000);
    expect(h.saldoAkhir).toBe(16_735_000);
  });
  it('mutasi', () => {
    expect(h.mutasi).toHaveLength(6);
    expect(h.mutasi[0]?.tanggal).toBe('2026-12-01');
    expect(h.mutasi[5]?.tanggal).toBe('2026-12-07');
    expect(jumlahMutasi(h)).toEqual([5_000_000, -7_500_000, 2_250_000, -15_000, 1_000_000, -4_000_000]);
    expect(h.mutasi[1]?.keterangan).toBe('PEMBAYARAN SUPPLIER PT REKAAN LOGISTIK');
    expect(sum(jumlahMutasi(h).filter((x) => x > 0))).toBe(8_250_000);
    expect(sum(jumlahMutasi(h).filter((x) => x < 0))).toBe(-11_515_000);
    expect(h.peringatan).toEqual([]);
  });
  it('judul berbahasa Indonesia', () => {
    const teks = [
      'Tanggal Transaksi,Keterangan,Debet,Kredit,Saldo',
      '05/12/2026,SETOR,,"1,000.00","1,000.00"',
      '06/12/2026,TARIK,"400.00",,"600.00"',
    ].join('\n');
    const s = uraiBNI(uraiCsv(teks));
    expect(jumlahMutasi(s)).toEqual([1000, -400]);
    expect(s.peringatan).toEqual([]);
  });
  it('tanpa baris judul -> kosong + peringatan', () => {
    const s = uraiBNI(uraiCsv('a,b,c\n1,2,3'));
    expect(s.mutasi).toEqual([]);
    expect(s.peringatan.length).toBeGreaterThan(0);
  });
});

describe('Mandiri', () => {
  /*
   * Tanpa saldo awal di berkas; saldo berjalan dari 15.000.000 (18.000.000 - 3.000.000) (REKAAN).
   * masuk: 3.000.000 + 1.200.000 + 800.000 = 5.000.000
   * keluar: 25.000 + 5.000.000 = 5.025.000
   * 15.000.000 + 5.000.000 - 5.025.000 = 14.975.000 = saldo baris terakhir.
   */
  const h = uraiMandiri(uraiCsv(mandiriCsv));
  it('metadata', () => {
    expect(h.bank).toBe('MANDIRI');
    expect(h.akhiranRekening).toBe('0345');
    expect(h.periode).toBeNull();
    expect(h.saldoAwal).toBeNull();
    expect(h.saldoAkhir).toBeNull();
  });
  it('mutasi', () => {
    expect(h.mutasi).toHaveLength(5);
    expect(h.mutasi[0]?.tanggal).toBe('2026-12-01');
    expect(h.mutasi[4]?.tanggal).toBe('2026-12-07');
    expect(jumlahMutasi(h)).toEqual([3_000_000, -25_000, 1_200_000, -5_000_000, 800_000]);
    expect(h.mutasi[0]?.keterangan).toBe('TRANSFER MASUK TOKO CONTOH JAYA');
    expect(h.mutasi[2]?.keterangan).toBe('SETORAN KLIRING');
    expect(sum(jumlahMutasi(h).filter((x) => x > 0))).toBe(5_000_000);
    expect(sum(jumlahMutasi(h).filter((x) => x < 0))).toBe(-5_025_000);
    expect(h.mutasi[4]?.saldo).toBe(14_975_000);
    expect(h.peringatan).toEqual([]);
  });
  it('saldo berjalan salah -> peringatan', () => {
    const s = uraiMandiri(uraiCsv(mandiriCsv.replace('"17,975,000.00"', '"17,975,001.00"')));
    expect(s.peringatan.some((x) => x.includes('selisih'))).toBe(true);
  });
  it('tanpa baris judul -> kosong + peringatan', () => {
    const s = uraiMandiri(uraiCsv('x,y\n1,2'));
    expect(s.mutasi).toEqual([]);
    expect(s.peringatan.length).toBeGreaterThan(0);
  });
});

describe('OCBC', () => {
  /*
   * Saldo awal 8.000.000 (REKAAN).
   * masuk: 4.000.000 + 12.500 + 3.000.000 = 7.012.500
   * keluar: 1.250.000 + 500.000 + 62.500 = 1.812.500
   * 8.000.000 + 7.012.500 - 1.812.500 = 13.200.000 = saldo akhir.
   */
  const h = uraiOCBC(uraiCsv(ocbcCsv));
  it('metadata', () => {
    expect(h.bank).toBe('OCBC');
    expect(h.akhiranRekening).toBe('0456');
    expect(h.periode).toEqual({ dari: '2026-12-01', sampai: '2026-12-07' });
    expect(h.saldoAwal).toBe(8_000_000);
    expect(h.saldoAkhir).toBe(13_200_000);
  });
  it('mutasi', () => {
    expect(h.mutasi).toHaveLength(6);
    expect(h.mutasi[0]?.tanggal).toBe('2026-12-01');
    expect(h.mutasi[2]?.tanggal).toBe('2026-12-03'); // format 03/12/2026
    expect(h.mutasi[5]?.tanggal).toBe('2026-12-07');
    expect(jumlahMutasi(h)).toEqual([4_000_000, -1_250_000, -500_000, 12_500, -62_500, 3_000_000]);
    expect(sum(jumlahMutasi(h).filter((x) => x > 0))).toBe(7_012_500);
    expect(sum(jumlahMutasi(h).filter((x) => x < 0))).toBe(-1_812_500);
    expect(h.peringatan).toEqual([]);
  });
  it('saldo akhir salah -> peringatan selisih', () => {
    const s = uraiOCBC(uraiCsv(ocbcCsv.replace(',,Closing Balance,,,,"13,200,000.00"', ',,Closing Balance,,,,"13,199,999.00"')));
    expect(s.peringatan.some((x) => x.includes('selisih'))).toBe(true);
  });
  it('tanpa baris judul -> kosong + peringatan', () => {
    const s = uraiOCBC(uraiCsv('x,y\n1,2'));
    expect(s.mutasi).toEqual([]);
    expect(s.peringatan.length).toBeGreaterThan(0);
  });
});

describe('uraiRekeningKoran & tebakBank', () => {
  const berkas = [
    ['BCA', bcaCsv],
    ['BNI', bniCsv],
    ['MANDIRI', mandiriCsv],
    ['OCBC', ocbcCsv],
  ] as const;
  for (const [bank, teks] of berkas) {
    it(`tebakBank ${bank}`, () => expect(tebakBank(uraiCsv(teks))).toBe(bank));
    it(`uraiRekeningKoran ${bank}`, () => {
      const h = uraiRekeningKoran(bank, uraiCsv(teks));
      expect(h.bank).toBe(bank);
      expect(h.mutasi.length).toBeGreaterThan(0);
    });
  }
  it('BNI judul Indonesia tidak ditebak BCA', () => {
    expect(tebakBank(uraiCsv('Tanggal Transaksi,Keterangan,Debet,Kredit,Saldo\n05/12/2026,A,1,,1'))).toBe('BNI');
  });
  it('berkas acak -> null', () => {
    expect(tebakBank(uraiCsv('nama,umur,kota\nBudi,30,Jakarta\nSiti,25,Bandung'))).toBeNull();
    expect(tebakBank([])).toBeNull();
  });
});

describe('sidikMutasi', () => {
  const dasar: MutasiMentah = { urutan: 0, tanggal: '2026-12-05', keterangan: 'BIAYA ADMIN', jumlah: -15_000, saldo: null };
  it('mutasi sama -> sidik sama', () => {
    expect(sidikMutasi('rek-1', dasar)).toBe(sidikMutasi('rek-1', { ...dasar }));
  });
  it('kembar tanpa saldo, urutan beda -> sidik beda', () => {
    expect(sidikMutasi('rek-1', dasar)).not.toBe(sidikMutasi('rek-1', { ...dasar, urutan: 1 }));
  });
  it('keterangan beda spasi/huruf besar -> sidik sama', () => {
    expect(sidikMutasi('rek-1', dasar)).toBe(sidikMutasi('rek-1', { ...dasar, keterangan: '  biaya   Admin ' }));
  });
  it('dengan saldo, urutan tidak dipakai', () => {
    const a = { ...dasar, saldo: 100 };
    expect(sidikMutasi('rek-1', a)).toBe(sidikMutasi('rek-1', { ...a, urutan: 7 }));
  });
  it('jumlah / tanggal / saldo beda -> sidik beda', () => {
    const s = sidikMutasi('rek-1', dasar);
    expect(sidikMutasi('rek-1', { ...dasar, jumlah: -15_001 })).not.toBe(s);
    expect(sidikMutasi('rek-1', { ...dasar, tanggal: '2026-12-06' })).not.toBe(s);
    expect(sidikMutasi('rek-1', { ...dasar, saldo: 5 })).not.toBe(s);
  });
  it('diawali rekeningId dan rekening beda -> sidik beda', () => {
    expect(sidikMutasi('rek-1', dasar).startsWith('rek-1')).toBe(true);
    expect(sidikMutasi('rek-2', dasar)).not.toBe(sidikMutasi('rek-1', dasar));
  });
});
