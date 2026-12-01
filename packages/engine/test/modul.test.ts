// Uji modul mesin selain kas inti. Data REKAAN, harapan hitung tangan.
import { describe, expect, it } from 'vitest';
import {
  bulatkan, usdKeRupiah, kaliBps, bulatKeAtas, rp, rpRingkas,
  driverGJP, driverWinata, driverGastron, driverKeSel,
  injeksiMinimum, alokasiGrup, airTerjun, skorAkurasi, polaMeleset,
  jadwalPokokTetap, tambahBulan, jadwalKeMinggu, dscr, hitungKasPT,
  cocokkan, usulPola, pelajari, periksaGerbang, bangkitkanPekerjaan, putusanPT,
  seninDari, indeksMinggu, daftarMinggu, bungaSederhana,
  type Baris, type PasanganAkurasi, type PotretGrup,
} from '../src';

describe('uang & format', () => {
  it('bulatkan setengah menjauhi nol', () => {
    expect([bulatkan(2.5), bulatkan(-2.5), bulatkan(2.4999), bulatkan(-0.4), bulatkan(0)]).toEqual([3, -3, 2, 0, 0]);
  });
  it('usdKeRupiah membulatkan sekali', () => {
    // 1 sen × 15.000,50 (1.500.050) / 10.000 = 150,005 -> 150
    expect(usdKeRupiah(1, 1_500_050)).toBe(150);
    // 3 sen × 1.500.050 = 4.500.150 / 10.000 = 450,015 -> 450
    expect(usdKeRupiah(3, 1_500_050)).toBe(450);
    // 1 sen × 15.000 = 150 tepat
    expect(usdKeRupiah(1, 1_500_000)).toBe(150);
    expect(() => usdKeRupiah(1.5, 100)).toThrow();
  });
  it('kaliBps & bulatKeAtas', () => {
    expect(kaliBps(1_000, 1_000)).toBe(100);
    expect(kaliBps(5, 1_000)).toBe(1); // 0,5 -> 1
    expect(bulatKeAtas(10_000_001, 10_000_000)).toBe(20_000_000);
    expect(bulatKeAtas(0, 10)).toBe(0);
  });
  it('bunga sederhana sama dengan SQL: round(pokok × bps × hari / 3.650.000)', () => {
    // 1.000.000.000 × 1.000 × 90 / 3.650.000 = 24.657.534,2 -> 24.657.534
    expect(bungaSederhana(1_000_000_000, 1_000, 90)).toBe(24_657_534);
  });
  it('format padat: kurung untuk negatif, nol "-"', () => {
    expect([rp(0), rp(1234567), rp(-1500)]).toEqual(['-', '1.234.567', '(1.500)']);
    expect([rpRingkas(1_234_000_000), rpRingkas(830_000_000), rpRingkas(-12_500_000), rpRingkas(15_000_000_000)]).toEqual(['1,23 M', '830 jt', '(12,5 jt)', '15 M']);
  });
  it('minggu Senin', () => {
    expect(seninDari('2026-12-10')).toBe('2026-12-07');
    expect(seninDari('2026-12-13')).toBe('2026-12-07'); // Minggu masih minggu yang sama
    expect(indeksMinggu('2026-12-07', '2026-12-14')).toBe(1);
    expect(daftarMinggu('2026-12-07', 2)).toEqual(['2026-12-07', '2026-12-14']);
    expect(() => daftarMinggu('2026-12-08')).toThrow(/Senin/);
  });
});

describe('driver', () => {
  const W1 = '2026-12-07';
  it('GJP: beli dibayar hari itu, jual diterima +7 hari, piutang awal rata 7 hari', () => {
    const h = driverGJP(W1, { tripPerHari: 2, hariKerjaPerMinggu: 6, kgPerTrip: 1000, susutPersen: 0, hargaBeli: 10, hargaJual: 12, terminCustomerHari: 7, terminPeternakHari: 0, uangJalanPerTrip: 100, piutangAwal: 7_000 }, 2);
    const by = Object.fromEntries(h.baris.map((b) => [b.kode, b.nilai]));
    // beli 2×1000×10 = 20.000/hari × 6 hari = 120.000/minggu
    expect(by.BELI_PETERNAK).toEqual([120_000, 120_000]);
    // jual 24.000/hari; penjualan W1 (Sen-Sab) diterima W2 = 144.000; W1 hanya piutang awal 7.000
    expect(by.TERIMA_CUSTOMER).toEqual([7_000, 144_000]);
    // uang jalan 200/hari × 6
    expect(by.UANG_JALAN).toEqual([1_200, 1_200]);
    // laba per trip = 1000 × (12 - 10) - 100 = 1.900
    expect(h.metrik.labaPerTrip).toBe(1_900);
  });
  it('Winata: 1000 ekor × 80% × 60 g = 48 kg/hari; tunai 50%, kredit +7', () => {
    const h = driverWinata(W1, { populasi: 1000, hdpPersen: 80, gramPerButir: 60, hargaTelurPerKg: 20_000, porsiTunaiPersen: 50, terminKreditHari: 7, pakanGramPerEkorHari: 110, hargaPakanPerKg: 7_000, terminPakanHari: 0, piutangAwal: 0 }, 2);
    const by = Object.fromEntries(h.baris.map((b) => [b.kode, b.nilai]));
    // 48 × 20.000 = 960.000/hari; tunai 480.000 × 7 = 3.360.000; W2 + kredit W1 3.360.000
    expect(by.TERIMA_TELUR).toEqual([3_360_000, 6_720_000]);
    // pakan 110 kg × 7.000 = 770.000/hari × 7
    expect(by.BELI_PAKAN).toEqual([5_390_000, 5_390_000]);
    expect(h.metrik.kgTelurPerHari).toBe(48);
  });
  it('Winata: afkir mengurangi populasi dan menambah penerimaan', () => {
    const h = driverWinata(W1, { populasi: 1000, hdpPersen: 80, gramPerButir: 60, hargaTelurPerKg: 20_000, porsiTunaiPersen: 100, terminKreditHari: 0, pakanGramPerEkorHari: 100, hargaPakanPerKg: 10_000, terminPakanHari: 0, piutangAwal: 0, afkir: [{ mingguKe: 2, ekor: 500, hargaPerEkor: 30_000 }] }, 2);
    const by = Object.fromEntries(h.baris.map((b) => [b.kode, b.nilai]));
    expect(by.TERIMA_AFKIR).toEqual([0, 15_000_000]);
    // W2 populasi 500: pakan 50 kg × 10.000 × 7 = 3.500.000
    expect(by.BELI_PAKAN).toEqual([7_000_000, 3_500_000]);
  });
  it('Gastron: Sm3 × MMBTU × USD → sen USD per minggu; Rp = USD × kurs; gas dibayar 5 hari di muka', () => {
    const h = driverGastron(W1, { customer: [{ nama: 'CUSTOMER REKAAN', sm3PerBulan: 30_000, usdPerMmbtuSen: 1_700 }], kursX100: 1_794_000, mmbtuPerSm3: 0.0371, terminHari: 7, keterlambatanTagihHari: 0, hargaBeliPerSm3: 6_000, bayarDimukaHari: 5, biayaJalanPerSm3: 500, piutangAwal: 0 }, 2);
    const t = h.baris.find((b) => b.kode === 'TERIMA_GAS')!;
    // 1.000 Sm3/hari × 0,0371 × 1.700 sen = 63.070 sen/hari; W2 = 7 × 63.070 = 441.490 sen
    expect(t.usdSen).toEqual([0, 441_490]);
    // 441.490 × 1.794.000 / 10.000 = 79.203.306
    expect(t.nilai).toEqual([0, 79_203_306]);
    // beli: 7 hari × 1.000 × 6.000 = 42.000.000 per minggu (dibayar di muka)
    expect(h.baris.find((b) => b.kode === 'BELI_GAS')!.nilai).toEqual([42_000_000, 42_000_000]);
    expect(h.baris.find((b) => b.kode === 'BIAYA_JALAN')!.nilai).toEqual([3_500_000, 3_500_000]);
  });
  it('termin pecahan ditolak (P2 #4: uang tidak boleh lenyap diam-diam)', () => {
    expect(() => driverGJP('2026-12-07', { tripPerHari: 1, hariKerjaPerMinggu: 6, kgPerTrip: 1, susutPersen: 0, hargaBeli: 1, hargaJual: 1, terminCustomerHari: 7.5, terminPeternakHari: 0, uangJalanPerTrip: 0, piutangAwal: 0 })).toThrow(/bulat/);
    expect(() => driverGastron('2026-12-07', { customer: [{ nama: 'X', sm3PerBulan: 1, usdPerMmbtuSen: 1 }], kursX100: 1, mmbtuPerSm3: 0.03, terminHari: 14, keterlambatanTagihHari: 2.5, hargaBeliPerSm3: 1, bayarDimukaHari: 5, biayaJalanPerSm3: 0, piutangAwal: 0 })).toThrow(/bulat/);
  });
  it('parameter tidak sah ditolak', () => {
    expect(() => driverGJP(W1, { tripPerHari: -1, hariKerjaPerMinggu: 6, kgPerTrip: 1, susutPersen: 0, hargaBeli: 1, hargaJual: 1, terminCustomerHari: 0, terminPeternakHari: 0, uangJalanPerTrip: 0, piutangAwal: 0 })).toThrow(/tripPerHari/);
  });
  it('driverKeSel memetakan kode ke baris dan membawa USD', () => {
    const h = driverGastron(W1, { customer: [{ nama: 'X', sm3PerBulan: 30_000, usdPerMmbtuSen: 1_700 }], kursX100: 1_794_000, mmbtuPerSm3: 0.0371, terminHari: 7, keterlambatanTagihHari: 0, hargaBeliPerSm3: 6_000, bayarDimukaHari: 5, biayaJalanPerSm3: 0, piutangAwal: 0 }, 2);
    const sel = driverKeSel(h, W1, { TERIMA_GAS: 'b-gas' }, 2);
    expect(sel).toHaveLength(2);
    expect(sel[1]).toMatchObject({ barisId: 'b-gas', minggu: '2026-12-14', usdSen: 441_490, kursX100: 1_794_000, nilai: 79_203_306, asal: 'driver' });
  });
});

describe('pengoptimal', () => {
  it('injeksi minimum = kenaikan maksimum berjalan kekurangan', () => {
    // kurang [0,80,10,110,30] -> maks berjalan [0,80,80,110,110] -> injeksi [0,80,0,30,0]
    expect(injeksiMinimum([100, -50, 20, -80, 0], 30)).toEqual([0, 80, 0, 30, 0]);
    // kelipatan 50: kurang dibulatkan [0,100,50,150,50] -> [0,100,0,50,0]
    expect(injeksiMinimum([100, -50, 20, -80, 0], 30, 50)).toEqual([0, 100, 0, 50, 0]);
    expect(injeksiMinimum([100, 200], 30)).toEqual([0, 0]);
  });
  it('injeksi minimum benar-benar menjaga saldo >= minimum dan tidak bisa dikurangi', () => {
    const s = [100, -50, 20, -80, 0];
    const inj = injeksiMinimum(s, 30);
    let kum = 0;
    s.forEach((x, i) => { kum += inj[i]!; expect(x + kum).toBeGreaterThanOrEqual(30); });
    // kurangi injeksi W2 sebanyak 1 -> W2 jatuh di bawah minimum
    expect(s[1]! + inj[0]! + inj[1]! - 1).toBeLessThan(30);
  });
  it('alokasi grup saat dana kurang: minggu dulu, lalu laba per dana; kekurangan dilaporkan', () => {
    const h = alokasiGrup([
      { ptId: 'A', injeksi: [0, 80, 0, 30], labaPerDana: 0.5 },
      { ptId: 'B', injeksi: [50, 0, 0, 0], labaPerDana: 0 },
    ], 100);
    // W1: B 50 (sisa 50); W2: A minta 80, dapat 50 (kurang 30); W4: A 30, dapat 0 (kurang 30)
    expect(h.perPT.A).toEqual({ dialokasi: [0, 50, 0, 0], total: 50, kurang: 60 });
    expect(h.perPT.B).toEqual({ dialokasi: [50, 0, 0, 0], total: 50, kurang: 0 });
    expect(h.cukup).toBe(false);
    expect(h.sisa).toBe(0);
  });
});

describe('air terjun pembayaran', () => {
  it('bayar menurut prioritas, tunda sisanya, gulir tunggakan ke minggu berikut', () => {
    const h = airTerjun({
      minggu: ['2026-12-07', '2026-12-14'], saldoAwal: 100, masuk: [50, 200],
      keluar: [
        { barisId: 'terkait', nama: 'Pihak terkait', prioritas: 9, nilai: [40, 0] },
        { barisId: 'pakan', nama: 'Pakan', prioritas: 1, nilai: [100, 100] },
        { barisId: 'bank', nama: 'Cicilan', prioritas: 2, nilai: [80, 0] },
      ],
    });
    // W1: dana 150 -> pakan 100, bank 50 (tunda 30), terkait 0 (tunda 40); saldo 0
    expect(h.mingguan[0]!.dibayar).toEqual([{ barisId: 'pakan', jumlah: 100 }, { barisId: 'bank', jumlah: 50 }]);
    expect(h.mingguan[0]!.ditunda.map((d) => [d.barisId, d.jumlah])).toEqual([['bank', 30], ['terkait', 40]]);
    expect(h.mingguan[0]!.saldoAkhir).toBe(0);
    // W2: dana 200 -> pakan 100, bank 30, terkait 40; saldo 30
    expect(h.mingguan[1]!.saldoAkhir).toBe(30);
    expect(h.mingguan[1]!.totalDitunda).toBe(0);
    expect(h.ditundaMaks).toBe(70);
    expect(h.tunggakanTerlamaMinggu).toBe(1);
    expect(h.barisTerdampak.sort()).toEqual(['bank', 'terkait']);
  });
  it('injeksi Dana Pusat menghapus tunda', () => {
    const h = airTerjun({ minggu: ['2026-12-07'], saldoAwal: 0, masuk: [0], keluar: [{ barisId: 'x', nama: 'x', prioritas: 1, nilai: [100] }], injeksi: [100] });
    expect(h.ditundaMaks).toBe(0);
  });
});

describe('akurasi', () => {
  const p = (minggu: string, arah: 'masuk' | 'keluar', rencana: number, aktual: number): PasanganAkurasi => ({ ptId: 'AAA', barisId: arah, kelompok: arah === 'masuk' ? 'penerimaan' : 'gaji', arah, minggu, rencana, aktual });
  it('MAPE tertimbang dan bias optimis', () => {
    const s = skorAkurasi([p('w1', 'masuk', 100, 80), p('w1', 'keluar', 50, 70)]);
    // Σ|a| = 150; Σ|r-a| = 40 -> 26,67%; bias: masuk +20, keluar (70-50) +20 -> +40/150
    expect(s.mape).toBeCloseTo(40 / 150, 10);
    expect(s.biasOptimis).toBeCloseTo(40 / 150, 10);
    expect(s.skor).toBe(73);
  });
  it('direncanakan tapi tidak pernah datang: meleset 100%, bias optimis (P2 #11)', () => {
    const s = skorAkurasi([p('w1', 'masuk', 100, 0)]);
    expect([s.mape, s.biasOptimis, s.skor]).toEqual([1, 1, 0]);
  });
  it('pola meleset: 3 dari 4 minggu terlalu optimis', () => {
    const ps = [p('2026-11-02', 'masuk', 120, 100), p('2026-11-09', 'masuk', 120, 100), p('2026-11-16', 'masuk', 100, 100), p('2026-11-23', 'masuk', 120, 100)];
    const pola = polaMeleset(ps);
    expect(pola).toHaveLength(1);
    expect(pola[0]).toMatchObject({ arah: 'optimis', mingguSearah: 3, dariMinggu: 4 });
    expect(pola[0]!.kalimat).toContain('terlalu optimis 3 dari 4');
    // hanya 2 minggu meleset -> bukan pola
    expect(polaMeleset(ps.slice(1))).toHaveLength(0);
  });
});

describe('utang & DSCR', () => {
  it('jadwal pokok tetap: bunga dari sisa, tanggal akhir bulan dijepit', () => {
    const j = jadwalPokokTetap({ saldo: 1_200, bungaBps: 1_200, bayarPertama: '2027-01-31', tenorBulan: 3 });
    // pokok 400; bunga 1% dari sisa: 12, 8, 4
    expect(j).toEqual([
      { tanggal: '2027-01-31', pokok: 400, bunga: 12, sisa: 800 },
      { tanggal: '2027-02-28', pokok: 400, bunga: 8, sisa: 400 },
      { tanggal: '2027-03-31', pokok: 400, bunga: 4, sisa: 0 },
    ]);
    expect(tambahBulan('2028-01-31', 1)).toBe('2028-02-29');
  });
  it('jadwal ke minggu', () => {
    expect(jadwalKeMinggu([{ tanggal: '2026-12-10', pokok: 5, bunga: 1 }, { tanggal: '2026-12-31', pokok: 7, bunga: 2 }], '2026-12-07', 4)).toEqual({ pokok: [5, 0, 0, 7], bunga: [1, 0, 0, 2] });
  });
  it('DSCR = operasi / (pokok + bunga); tanda langgar', () => {
    const baris: Baris[] = [
      { id: 't', kode: 'T', nama: 'T', arah: 'masuk', kelompok: 'penerimaan', prioritas: 1 },
      { id: 'p', kode: 'P', nama: 'P', arah: 'keluar', kelompok: 'cicilan_pokok', prioritas: 1 },
      { id: 'b', kode: 'B', nama: 'B', arah: 'keluar', kelompok: 'cicilan_bunga', prioritas: 1 },
      { id: 'g', kode: 'G', nama: 'G', arah: 'keluar', kelompok: 'gaji', prioritas: 1 },
    ];
    const W = ['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28'];
    const sel = W.flatMap((m) => [
      { barisId: 't', minggu: m, nilai: 500, keyakinan: 'A' as const, asal: 'kontrak' as const },
      { barisId: 'p', minggu: m, nilai: 100, keyakinan: 'A' as const, asal: 'kontrak' as const },
      { barisId: 'b', minggu: m, nilai: 25, keyakinan: 'A' as const, asal: 'kontrak' as const },
      { barisId: 'g', minggu: m, nilai: 350, keyakinan: 'A' as const, asal: 'kontrak' as const },
    ]);
    const h = hitungKasPT({ ptId: 'X', w1: W[0]!, n: 4, hariIni: '2026-12-01', saldo: [], saldoMinimum: 0, baris, sel, mutasi: [], mingguTerkunci: [] });
    const d = dscr(h, { jendela: 2, ambang: 1.2 });
    // operasi 500 - 350 = 150/minggu; layanan 125 -> 1,2
    expect(d.total).toBeCloseTo(1.2, 10);
    expect(d.bergulir).toEqual([1.2, 1.2, 1.2, null]);
    expect(d.langgar).toBe(false);
    expect(dscr(h, { ambang: 1.25 }).langgar).toBe(true);
  });
});

describe('pencocokan mutasi', () => {
  const W1 = '2026-12-07';
  const baris: Baris[] = [
    { id: 'terima', kode: 'T', nama: 'Terima', arah: 'masuk', kelompok: 'penerimaan', prioritas: 1, lawanNama: 'TOKO CONTOH JAYA' },
    { id: 'tunai', kode: 'TU', nama: 'Tunai', arah: 'masuk', kelompok: 'penerimaan', prioritas: 1 },
    { id: 'beli', kode: 'B', nama: 'Beli', arah: 'keluar', kelompok: 'pembelian_utama', prioritas: 1 },
  ];
  it('aturan, lawan, jumlah ±1%, dan tidak cocok', () => {
    const h = cocokkan([
      { id: 'm1', tanggal: '2026-12-08', keterangan: 'TRF DARI TOKO CONTOH JAYA 123', jumlah: 1_000 },
      { id: 'm2', tanggal: '2026-12-08', keterangan: 'PEMBAYARAN PAKAN SENTOSA 0099', jumlah: -500 },
      { id: 'm3', tanggal: '2026-12-09', keterangan: 'SETORAN TUNAI', jumlah: 2_000 },
      { id: 'm4', tanggal: '2026-12-09', keterangan: 'SETORAN TUNAI', jumlah: 2_000 },
      { id: 'm5', tanggal: '2026-12-09', keterangan: 'BIAYA ADM', jumlah: -15 },
    ], {
      w1: W1, baris,
      aturan: [{ id: 'a1', pola: 'pakan sentosa', arah: 'keluar', barisId: 'beli', bobot: 2 }],
      rencana: [{ barisId: 'tunai', minggu: W1, nilai: 1_990 }], // |1990-2000| = 10 <= 1% × 1990 = 19,9
    });
    expect(h.map((x) => [x.barisId, x.cara])).toEqual([
      ['terima', 'lawan'], ['beli', 'aturan'], ['tunai', 'jumlah'],
      [null, null], // sel rencana sudah dipakai m3
      [null, null],
    ]);
    expect(h[1]!.alasan).toContain('pakan sentosa');
  });
  it('arah aturan harus sama dengan tanda mutasi', () => {
    const h = cocokkan([{ id: 'm', tanggal: '2026-12-08', keterangan: 'PAKAN SENTOSA', jumlah: 500 }], { w1: W1, baris, rencana: [], aturan: [{ id: 'a1', pola: 'pakan sentosa', arah: 'keluar', barisId: 'beli', bobot: 1 }] });
    expect(h[0]!.barisId).toBeNull();
  });
  it('usul pola & belajar dari koreksi', () => {
    expect(usulPola('TRF KE PT PAKAN SENTOSA 12/12 REF 99')).toBe('pakan sentosa');
    let n = 0;
    const id = () => `x${++n}`;
    const a = pelajari([], 'TRF KE PT PAKAN SENTOSA 1', -500, 'beli', id);
    expect(a.berubah).toMatchObject({ pola: 'pakan sentosa', arah: 'keluar', barisId: 'beli', bobot: 1 });
    const b = pelajari(a.aturan, 'PAKAN SENTOSA 2', -700, 'beli', id);
    expect(b.aturan).toHaveLength(1);
    expect(b.berubah!.bobot).toBe(2);
    const c = pelajari(b.aturan, 'PAKAN SENTOSA 3', -700, 'lain', id);
    expect(c.berubah).toMatchObject({ barisId: 'lain', bobot: 1 });
  });
});

describe('gerbang (cermin SQL)', () => {
  const G = (kode: Parameters<typeof periksaGerbang>[0][number]['kode'], parameter = {}) => ({ kode, aktif: true, parameter });
  it('lulus dan gagal per gerbang', () => {
    const hasil = periksaGerbang(
      [G('g1_rekening_koran'), G('g2_aktual_cocok'), G('g3_tanpa_keluar_terkait'), G('g4_aging_ar'), G('g5_pertanyaan', { kunci: 'bridge', pertanyaan: 'Status bridge' })],
      {
        hariIni: '2026-12-16', // Rabu W2; minggu lalu = 7-13 Des
        rekeningKoran: ['2026-12-15', '2026-12-08'], // tertua 8 Des = 8 hari -> gagal
        mutasi: [
          { tanggal: '2026-12-08', cocok: true, keluarTerkaitTanpaIzin: false },
          { tanggal: '2026-12-09', cocok: true, keluarTerkaitTanpaIzin: false },
          { tanggal: '2026-12-10', cocok: true, keluarTerkaitTanpaIzin: false },
          { tanggal: '2026-12-11', cocok: true, keluarTerkaitTanpaIzin: false },
          { tanggal: '2026-12-12', cocok: false, keluarTerkaitTanpaIzin: true }, // 4/5 = 80% -> lulus g2; g3 gagal
        ],
        agingTerakhir: '2026-12-09', // 7 hari -> lulus
        jawaban: { bridge: '' },
      },
    );
    expect(hasil.map((h) => [h.kode, h.lulus])).toEqual([
      ['g1_rekening_koran', false], ['g2_aktual_cocok', true], ['g3_tanpa_keluar_terkait', false], ['g4_aging_ar', true], ['g5_pertanyaan', false],
    ]);
  });
});

describe('pembangkit pekerjaan', () => {
  const potret = (): PotretGrup => ({
    hariIni: '2026-12-07',
    pt: [{
      ptId: 'AAA', nama: 'PT REKAAN A',
      rekening: [{ id: 'r1', nama: 'Operasional', bank: 'BCA', tanggalRekeningKoran: null, saldo: 500_000_000 }, { id: 'k', nama: 'Kas', bank: 'KAS', tanggalRekeningKoran: null, saldo: 1 }],
      aging: { tanggal: '2026-12-05', baris: [
        { namaCustomer: 'TOKO CONTOH', h1_30: 10, h31_60: 200_000_000, h61_90: 0, h90Lebih: 0, umurTertua: 40 },
        { namaCustomer: 'WARUNG REKAAN', h1_30: 5, h31_60: 0, h61_90: 0, h90Lebih: 0, umurTertua: 10 },
      ] },
      ambangAgingHari: 21, pakaiAging: true,
      gerbang: [{ kode: 'g4_aging_ar', lulus: true, rincian: '' }, { kode: 'g1_rekening_koran', lulus: false, rincian: 'tidak ada' }],
      usulanPending: 300_000_000,
      fasilitas: [{ id: 'f1', nama: 'Leasing REKAAN', saldo: 900_000_000, adaJadwal: false }, { id: 'f2', nama: 'KI', saldo: 1, adaJadwal: true }],
      mutasiBelumCocok: { jumlah: 0, nilai: 0 },
      keluarTerkaitTanpaIzin: [], selPersetujuanDicabut: [], pencairanTanpaPerjanjian: [],
    }],
    ic: [{ ptA: 'AAA', ptB: 'BBB', namaA: 'A', namaB: 'B', saldoA: 455_000_000, saldoB: -470_000_000 }],
  });
  it('membangkitkan pekerjaan yang benar, diurut rupiah dibuka, kunci stabil', () => {
    const p = bangkitkanPekerjaan(potret());
    expect(p.map((x) => x.kunci.replace(/-[0-9a-f]{8}$/, ''))).toEqual([
      'jadwal_fasilitas:AAA:f1', // 900 jt (tanpa rupiahDibuka -> saldo)
      'saldo_basi:AAA:r1', // 500 jt
      // gerbang g1 TIDAK muncul: sebabnya sudah diwakili saldo_basi (P4 #7)
      'tagih:AAA:toko-contoh', // 200 jt + 10 (ambang 21 < 30 -> 1-30 ikut)
      'rekon_ic:AAA-BBB', // 15 jt
    ]);
    expect(p[2]!.rupiahDibuka).toBe(200_000_010);
    expect(p[3]!.rupiahDibuka).toBe(15_000_000);
    // dijalankan ulang -> kunci sama (tidak menggandakan diri)
    expect(bangkitkanPekerjaan(potret()).map((x) => x.kunci)).toEqual(p.map((x) => x.kunci));
  });
  it('nama customer yang slug-nya sama tidak bertabrakan (P4 #2)', () => {
    const x = potret();
    x.pt[0]!.aging.baris = [
      { namaCustomer: 'TOKO A.B', h1_30: 0, h31_60: 300, h61_90: 0, h90Lebih: 0, umurTertua: 70 },
      { namaCustomer: 'TOKO A-B', h1_30: 0, h31_60: 50, h61_90: 0, h90Lebih: 0, umurTertua: 40 },
    ];
    const tagih = bangkitkanPekerjaan(x).filter((k) => k.jenis === 'tagih');
    expect(tagih).toHaveLength(2);
    expect(new Set(tagih.map((k) => k.kunci)).size).toBe(2);
  });
  it('IC satu sisi, minggu terkunci tanpa aktual, keluar terkait, perjanjian pencairan (P4 #1, #14, #16)', () => {
    const x = potret();
    x.ic = [{ ptA: 'AAA', ptB: 'BBB', namaA: 'A', namaB: 'B', saldoA: 412, saldoB: 0, satuSisi: true }];
    x.pt[0]!.mingguTerkunciTanpaAktual = ['2026-11-30'];
    x.pt[0]!.keluarTerkaitTanpaIzin = [{ id: 'm9', tanggal: '2026-12-03', jumlah: -75, keterangan: 'TRF REKAAN' }];
    x.pt[0]!.pencairanTanpaPerjanjian = [{ id: 'c9', jumlah: 1_000, minggu: '2026-12-14' }];
    const p = bangkitkanPekerjaan(x);
    const rekon = p.find((k) => k.jenis === 'rekon_ic')!;
    expect(rekon.rincian).toContain('belum mencatat');
    expect(rekon.rupiahDibuka).toBe(412);
    expect(p.some((k) => k.kunci === 'aktual_kosong:AAA:2026-11-30')).toBe(true);
    expect(p.find((k) => k.jenis === 'keluar_terkait')!.rupiahDibuka).toBe(75);
    expect(p.find((k) => k.jenis === 'perjanjian_pencairan')!.ptId).toBeNull(); // hanya terbaca grup
  });
  it('minggu merah: pekerjaan penutup muncul bila usulan yang relevan kurang', () => {
    const b: Baris[] = [{ id: 'k', kode: 'K', nama: 'K', arah: 'keluar', kelompok: 'gaji', prioritas: 1 }];
    const kas = hitungKasPT({ ptId: 'AAA', w1: '2026-12-07', n: 3, hariIni: '2026-12-07', saldo: [{ rekeningId: 'r', tanggal: '2026-12-06', saldo: 100, status: 'rekening_koran' }], saldoMinimum: 50, baris: b, sel: [{ barisId: 'k', minggu: '2026-12-14', nilai: 200, keyakinan: 'A', asal: 'kontrak' }], mutasi: [], mingguTerkunci: [] });
    const x = potret();
    x.pt[0]!.kas = kas;
    x.pt[0]!.usulanPending = 0;
    const m = bangkitkanPekerjaan(x).find((k) => k.jenis === 'minggu_merah')!;
    // W2: 100 - 200 = -100; kurang 150 dari minimum 50
    expect(m.rupiahDibuka).toBe(150);
    x.pt[0]!.usulanPending = 150;
    expect(bangkitkanPekerjaan(x).some((k) => k.jenis === 'minggu_merah')).toBe(false);
  });
  it('data beres -> tidak ada pekerjaan (akan ditutup otomatis)', () => {
    const x = potret();
    x.pt[0]!.rekening = [{ id: 'r1', nama: 'O', bank: 'BCA', tanggalRekeningKoran: '2026-12-06', saldo: 5 }];
    x.pt[0]!.aging.baris = [];
    x.pt[0]!.gerbang = [];
    x.pt[0]!.fasilitas = [];
    x.ic[0]!.saldoB = -455_000_000;
    expect(bangkitkanPekerjaan(x)).toEqual([]);
  });
});

describe('putusan', () => {
  it('satu kalimat untuk hijau dan merah', () => {
    const b: Baris[] = [{ id: 'k', kode: 'K', nama: 'K', arah: 'keluar', kelompok: 'gaji', prioritas: 1 }];
    const base = { ptId: 'X', w1: '2026-12-07', n: 3, hariIni: '2026-12-07', saldo: [{ rekeningId: 'r', tanggal: '2026-12-06', saldo: 1_000_000_000, status: 'rekening_koran' as const }], baris: b, mutasi: [], mingguTerkunci: [] };
    const hijau = hitungKasPT({ ...base, saldoMinimum: 100_000_000, sel: [] });
    expect(putusanPT(hijau, 'PT REKAAN')).toBe('PT REKAAN aman 13 minggu: saldo pesimis terendah 1 M di W1 (7 Des), di atas minimum 100 jt.');
    const merah = hitungKasPT({ ...base, saldoMinimum: 100_000_000, sel: [{ barisId: 'k', minggu: '2026-12-14', nilai: 1_200_000_000, keyakinan: 'A', asal: 'kontrak' }] });
    // W2: 1 M - 1,2 M = -200 jt; kurang 300 jt dari minimum; injeksi dasar 300 jt
    expect(putusanPT(merah, 'PT REKAAN')).toBe('PT REKAAN merah mulai W2 (14 Des): saldo dasar (200 jt), kurang 300 jt dari minimum, kas negatif di W2 (14 Des); butuh 300 jt (pesimis 300 jt) sampai W13.');
  });
});
