import { describe, expect, it } from 'vitest';
import { buatRekaan } from '@kas/data';
import { GalatAturan, type PaketAwal } from './sumber/jenis';
import { paketDariXlsx, templatPaket, templatXlsx, terapkanPaket, validasiPaket } from './paket';

const mk = () => { let n = 0; return () => `aaaaaaaa-0000-4000-8000-${String(++n).padStart(12, '0')}`; };
const salin = (p: PaketAwal): PaketAwal => structuredClone(p);

describe('validasiPaket', () => {
  it('templat sah', () => {
    const h = validasiPaket(templatPaket());
    expect(h.galat).toEqual([]);
    expect(h.paket).not.toBeNull();
  });
  it('menolak rupiah pecahan dengan jalur tepat', () => {
    const p = salin(templatPaket());
    p.sel![1]!.nilai = 1000.5;
    const h = validasiPaket(p);
    expect(h.paket).toBeNull();
    expect(h.galat.map((x) => x.jalur)).toEqual(['sel[1].nilai']);
  });
  it('menolak minggu bukan Senin', () => {
    const p = salin(templatPaket());
    p.sel![2]!.minggu = '2026-12-08'; // Selasa
    const h = validasiPaket(p);
    expect(h.galat).toEqual([{ jalur: 'sel[2].minggu', pesan: expect.stringContaining('Senin') }]);
  });
  it("menolak pt 'PUSAT' dan id bukan huruf kapital", () => {
    const p = salin(templatPaket());
    p.pt.push({ id: 'PUSAT', nama: 'x' }, { id: 'kecil', nama: 'y' });
    const h = validasiPaket(p);
    expect(h.galat.map((x) => x.jalur)).toEqual(['pt[1].id', 'pt[2].id']);
  });
  it('menolak rujukan rekening tak dikenal', () => {
    const p = salin(templatPaket());
    p.saldoAwal![0]!.rekening = 'TIDAKADA';
    const h = validasiPaket(p);
    expect(h.galat.map((x) => x.jalur)).toEqual(['saldoAwal[0].rekening']);
  });
  it('menolak enum & tanggal tidak sah, versi salah', () => {
    const p = salin(templatPaket()) as unknown as Record<string, unknown>;
    p.versi = 2;
    (p.rekening as { bank: string }[])[0]!.bank = 'XYZ';
    (p.saldoAwal as { tanggal: string }[])[0]!.tanggal = '2026-02-30';
    const j = validasiPaket(p).galat.map((x) => x.jalur).sort();
    expect(j).toEqual(['rekening[0].bank', 'saldoAwal[0].tanggal', 'versi']);
  });
});

describe('terapkanPaket', () => {
  it('hanya menambah di akhir; jumlah ditambah benar', () => {
    const isi = buatRekaan();
    const panjang = Object.fromEntries(Object.entries(isi).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, (v as unknown[]).length]));
    const lama = {
      pt: [...isi.pt], lawan: [...isi.lawan], sel: [...isi.sel], kategori: [...isi.kategori], versi: [...isi.versi],
    };
    const r = terapkanPaket(isi, templatPaket(), mk());
    // 1 PT, 1 lawan, 1 rekening, 1 saldo, 2 kategori, 1 fasilitas, 3 sel, 1 versi baru (PT baru belum punya)
    expect(r.ditambah).toMatchObject({ pt: 1, lawan: 1, rekening: 1, saldoAwal: 1, kategori: 2, fasilitas: 1, sel: 3, versi: 1, driver: 0 });
    expect(r.peringatan).toEqual([]);
    expect(isi.pt.length).toBe(panjang.pt! + 1);
    expect(isi.sel.length).toBe(panjang.sel! + 3);
    // baris lama tetap di depan dan identik (objek yang sama)
    for (const k of Object.keys(lama) as (keyof typeof lama)[]) {
      lama[k].forEach((x, i) => expect(isi[k][i]).toBe(x));
    }
    // sel baru memakai versi aktif PT baru dengan w1 = Senin minggu sel terkecil
    const v = isi.versi.at(-1)!;
    expect(v).toMatchObject({ ptId: 'CONTOH', status: 'aktif', w1: '2026-12-07' });
    expect(isi.sel.slice(-3).every((s) => s.versiId === v.id && s.ptId === 'CONTOH')).toBe(true);
  });
  it('dua kali: kali kedua semuanya dilewati', () => {
    const isi = buatRekaan();
    terapkanPaket(isi, templatPaket(), mk());
    const n = isi.sel.length;
    const r2 = terapkanPaket(isi, templatPaket(), mk());
    expect(Object.values(r2.ditambah).every((x) => x === 0)).toBe(true);
    expect(r2.peringatan.length).toBeGreaterThanOrEqual(10);
    expect(r2.peringatan.every((x) => x.endsWith('sudah ada, dilewati'))).toBe(true);
    expect(isi.sel.length).toBe(n);
  });
  it('sel Dana Pusat dan keluar ke pihak terkait ditolak sebagai peringatan', () => {
    const p = salin(templatPaket());
    p.lawan!.push({ kode: 'L2', ptId: null, nama: 'Pihak Terkait Contoh (REKAAN)', jenis: 'pihak_terkait' });
    p.kategori!.push(
      { ptId: 'CONTOH', kode: 'DANA', nama: 'Dari Dana Pusat', arah: 'masuk', kelompok: 'dana_pusat_masuk' },
      { ptId: 'CONTOH', kode: 'TERKAIT', nama: 'Bayar pihak terkait', arah: 'keluar', kelompok: 'lainnya', lawan: 'L2' },
    );
    p.sel!.push(
      { ptId: 'CONTOH', kategori: 'DANA', minggu: '2026-12-07', nilai: 1_000_000, keyakinan: 'C' },
      { ptId: 'CONTOH', kategori: 'TERKAIT', minggu: '2026-12-07', nilai: 1_000_000, keyakinan: 'C' },
    );
    const isi = buatRekaan();
    const r = terapkanPaket(isi, p, mk());
    expect(r.ditambah.sel).toBe(3);
    expect(r.peringatan.filter((x) => x.includes('ditolak')).length).toBe(2);
    expect(r.peringatan.some((x) => x.includes('Dana Pusat'))).toBe(true);
    expect(r.peringatan.some((x) => x.includes('pihak terkait'))).toBe(true);
  });
  it('galat validasi dilempar sebagai GalatAturan tanpa mengubah isi', () => {
    const isi = buatRekaan();
    const p = salin(templatPaket());
    p.sel![0]!.minggu = '2026-12-09';
    const n = isi.pt.length;
    expect(() => terapkanPaket(isi, p, mk())).toThrow(GalatAturan);
    expect(isi.pt.length).toBe(n);
  });
  it('rujukan yang tidak ada di data dilempar tanpa setengah jadi', () => {
    const isi = buatRekaan();
    const p = salin(templatPaket());
    p.sel!.push({ ptId: 'CONTOH', kategori: 'TAKADA', minggu: '2026-12-07', nilai: 1, keyakinan: 'A' });
    const n = isi.pt.length;
    expect(() => terapkanPaket(isi, p, mk())).toThrow(/TAKADA/);
    expect(isi.pt.length).toBe(n);
  });
});

describe('xlsx', () => {
  it('templatXlsx -> paketDariXlsx -> validasi sah dan sama bentuknya dengan templatPaket', async () => {
    const bin = await templatXlsx();
    expect(bin.byteLength).toBeGreaterThan(1000);
    const x = await paketDariXlsx(bin);
    const h = validasiPaket(x);
    expect(h.galat).toEqual([]);
    expect(x).toEqual(templatPaket());
  });
});
