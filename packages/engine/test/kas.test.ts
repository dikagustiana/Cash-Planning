// Uji mesin kas inti. Semua angka REKAAN; harapan dihitung tangan di komentar.
import { describe, expect, it } from 'vitest';
import { hitungKasPT, konsolidasi, hitungPusat, type InputKasPT, ID_BELUM_KELUAR, ID_DANA_MASUK } from '../src/kas';
import type { Baris } from '../src/jenis';

const W1 = '2026-12-07'; // Senin
const W2 = '2026-12-14';
const W3 = '2026-12-21';

const terima: Baris = { id: 'b-terima', kode: 'TERIMA', nama: 'Terima customer REKAAN', arah: 'masuk', kelompok: 'penerimaan', prioritas: 50 };
const beli: Baris = { id: 'b-beli', kode: 'BELI', nama: 'Beli REKAAN', arah: 'keluar', kelompok: 'pembelian_utama', prioritas: 10 };
const gaji: Baris = { id: 'b-gaji', kode: 'GAJI', nama: 'Gaji', arah: 'keluar', kelompok: 'gaji', prioritas: 10 };

function dasar(over: Partial<InputKasPT> = {}): InputKasPT {
  return {
    ptId: 'AAA', w1: W1, n: 3, hariIni: '2026-12-06',
    saldo: [{ rekeningId: 'r1', tanggal: '2026-12-06', saldo: 1_000, status: 'rekening_koran' }],
    saldoMinimum: 0, baris: [terima, beli], sel: [], mutasi: [], mingguTerkunci: [], ...over,
  };
}

describe('saldo dan lintasan dasar', () => {
  it('saldo akhir = awal + masuk - keluar per minggu', () => {
    const h = hitungKasPT(dasar({
      sel: [
        { barisId: 'b-terima', minggu: W1, nilai: 500, keyakinan: 'A', asal: 'kontrak' },
        { barisId: 'b-beli', minggu: W1, nilai: 300, keyakinan: 'A', asal: 'kontrak' },
        { barisId: 'b-beli', minggu: W2, nilai: 1_400, keyakinan: 'A', asal: 'kontrak' },
      ],
    }));
    // W1: 1000 + 500 - 300 = 1200; W2: 1200 - 1400 = -200; W3: -200
    expect(h.mingguan.map((m) => m.saldoAkhir.dasar)).toEqual([1_200, -200, -200]);
    expect(h.terendah.dasar).toEqual({ nilai: -200, indeks: 1 });
    expect(h.warna).toBe('merah');
    expect(h.mingguMerahPertama).toBe(1);
  });
});

describe('rentang pesimis/optimis', () => {
  it('pita bawaan B=10%, C=30%; pesimis = masuk rendah + keluar tinggi', () => {
    const h = hitungKasPT(dasar({
      sel: [
        { barisId: 'b-terima', minggu: W1, nilai: 1_000, keyakinan: 'C', asal: 'tebakan' }, // 700..1300
        { barisId: 'b-beli', minggu: W1, nilai: 500, keyakinan: 'B', asal: 'driver' }, // 450..550
      ],
    }));
    const m = h.mingguan[0]!;
    // dasar: 1000 + 1000 - 500 = 1500
    // pesimis: 1000 + 700 - 550 = 1150
    // optimis: 1000 + 1300 - 450 = 1850
    expect(m.saldoAkhir).toEqual({ dasar: 1_500, pesimis: 1_150, optimis: 1_850 });
  });

  it('rendah/tinggi eksplisit dipakai apa adanya; pita dibulatkan setengah menjauhi nol', () => {
    const h = hitungKasPT(dasar({
      sel: [
        { barisId: 'b-terima', minggu: W1, nilai: 1_000, rendah: 900, tinggi: 1_000, keyakinan: 'C', asal: 'tebakan' },
        { barisId: 'b-beli', minggu: W1, nilai: 5, keyakinan: 'B', asal: 'tebakan' }, // 10% x 5 = 0,5 -> 1 -> 4..6
      ],
    }));
    const b = h.baris.find((x) => x.baris.id === 'b-beli')!.sel[0]!;
    expect([b.rendah, b.nilai, b.tinggi]).toEqual([4, 5, 6]);
    // pesimis: 1000 + 900 - 6 = 1894
    expect(h.mingguan[0]!.saldoAkhir.pesimis).toBe(1_894);
  });

  it('kuning: dasar >= minimum tapi pesimis < minimum', () => {
    const h = hitungKasPT(dasar({
      saldoMinimum: 1_200,
      sel: [{ barisId: 'b-terima', minggu: W1, nilai: 500, keyakinan: 'C', asal: 'tebakan' }],
    }));
    // dasar 1500 >= 1200; pesimis 1000 + 350 = 1350 >= 1200 -> hijau di W1
    expect(h.mingguan[0]!.warna).toBe('hijau');
    const h2 = hitungKasPT(dasar({ saldoMinimum: 1_400, sel: [{ barisId: 'b-terima', minggu: W1, nilai: 500, keyakinan: 'C', asal: 'tebakan' }] }));
    // dasar 1500 >= 1400; pesimis 1350 < 1400 -> kuning
    expect(h2.mingguan[0]!.warna).toBe('kuning');
    expect(h2.warna).toBe('kuning');
  });
});

describe('aktual sebagian dan minggu terkunci', () => {
  const sel = [
    { barisId: 'b-terima', minggu: W1, nilai: 1_000, keyakinan: 'C' as const, asal: 'tebakan' as const }, // 700..1300
    { barisId: 'b-beli', minggu: W1, nilai: 400, keyakinan: 'A' as const, asal: 'kontrak' as const },
  ];

  it('minggu berjalan: nilai = aktual + sisa rencana, tidak dihitung dua kali', () => {
    const h = hitungKasPT(dasar({
      hariIni: '2026-12-09', sel,
      mutasi: [{ rekeningId: 'r1', barisId: 'b-terima', tanggal: '2026-12-08', jumlah: 600 }],
    }));
    const t = h.baris.find((x) => x.baris.id === 'b-terima')!.sel[0]!;
    // aktual 600; dasar 600 + (1000-600) = 1000; rendah 600 + max(0,700-600)=700; tinggi 600 + 700 = 1300
    expect([t.rendah, t.nilai, t.tinggi, t.aktual, t.status]).toEqual([700, 1_000, 1_300, 600, 'sebagian']);
    expect(h.mingguan[0]!.status).toBe('berjalan');
    // saldo: 1000 + 1000 - 400 = 1600
    expect(h.mingguan[0]!.saldoAkhir.dasar).toBe(1_600);
  });

  it('aktual melebihi rencana: nilai = aktual (tidak menambah sisa negatif)', () => {
    const h = hitungKasPT(dasar({
      hariIni: '2026-12-09', sel,
      mutasi: [{ rekeningId: 'r1', barisId: 'b-terima', tanggal: '2026-12-08', jumlah: 1_100 }],
    }));
    const t = h.baris.find((x) => x.baris.id === 'b-terima')!.sel[0]!;
    // rendah 1100 + max(0,700-1100)=1100; nilai 1100; tinggi 1100 + 200 = 1300
    expect([t.rendah, t.nilai, t.tinggi]).toEqual([1_100, 1_100, 1_300]);
  });

  it('minggu terkunci: hanya aktual, rentang nol, rencana tetap dicatat untuk akurasi', () => {
    const h = hitungKasPT(dasar({
      hariIni: '2026-12-15', sel, mingguTerkunci: [W1],
      mutasi: [
        { rekeningId: 'r1', barisId: 'b-terima', tanggal: '2026-12-08', jumlah: 600 },
        { rekeningId: 'r1', barisId: 'b-beli', tanggal: '2026-12-10', jumlah: -450 },
      ],
    }));
    const t = h.baris.find((x) => x.baris.id === 'b-terima')!.sel[0]!;
    expect([t.rendah, t.nilai, t.tinggi, t.rencana, t.status, t.keyakinan]).toEqual([600, 600, 600, 1_000, 'aktual', 'A']);
    // 1000 + 600 - 450 = 1150, semua lintasan sama
    expect(h.mingguan[0]!.saldoAkhir).toEqual({ dasar: 1_150, pesimis: 1_150, optimis: 1_150 });
  });

  it('minggu lewat yang belum dikunci diberi peringatan', () => {
    const h = hitungKasPT(dasar({ hariIni: '2026-12-15', sel }));
    expect(h.mingguan[0]!.status).toBe('lewat');
    expect(h.peringatan.join(' ')).toContain('belum dikunci');
  });

  it('mutasi tanpa kategori tetap mengubah saldo lewat baris "belum dikategorikan"', () => {
    const h = hitungKasPT(dasar({ mutasi: [{ rekeningId: 'r1', barisId: null, tanggal: '2026-12-09', jumlah: -250 }] }));
    const b = h.baris.find((x) => x.baris.id === ID_BELUM_KELUAR)!;
    expect(b.sel[0]!.nilai).toBe(250);
    expect(h.mingguan[0]!.saldoAkhir.dasar).toBe(750); // 1000 - 250
  });
});

describe('saldo awal digulir ke W1', () => {
  it('jangkar sebelum W1: mutasi sesudah jangkar & sebelum W1 ditambahkan, tidak dihitung lagi di minggu', () => {
    const h = hitungKasPT(dasar({
      hariIni: '2026-12-07',
      saldo: [{ rekeningId: 'r1', tanggal: '2026-12-01', saldo: 1_000, status: 'rekening_koran' }],
      mutasi: [
        { rekeningId: 'r1', barisId: 'b-terima', tanggal: '2026-12-01', jumlah: 999 }, // sudah termasuk jangkar (tanggal sama) -> abaikan
        { rekeningId: 'r1', barisId: 'b-terima', tanggal: '2026-12-03', jumlah: 200 }, // sesudah jangkar -> +200
        { rekeningId: 'r1', barisId: 'b-beli', tanggal: '2026-12-08', jumlah: -50 }, // di W1 -> arus W1
      ],
    }));
    // saldo awal W1 = 1000 + 200 = 1200; W1: 1200 - 50 = 1150
    expect(h.saldoAwal).toBe(1_200);
    expect(h.mingguan[0]!.saldoAkhir.dasar).toBe(1_150);
  });

  it('jangkar di dalam W1: dimundurkan ke batas W1, mutasi W1 dihitung sekali', () => {
    const h = hitungKasPT(dasar({
      hariIni: '2026-12-10',
      saldo: [{ rekeningId: 'r1', tanggal: '2026-12-09', saldo: 1_500, status: 'rekening_koran' }],
      mutasi: [
        { rekeningId: 'r1', barisId: 'b-terima', tanggal: '2026-12-08', jumlah: 600 }, // termasuk di jangkar 1500
        { rekeningId: 'r1', barisId: 'b-beli', tanggal: '2026-12-10', jumlah: -100 }, // sesudah jangkar
      ],
    }));
    // saldo W1 awal = 1500 - 600 = 900; W1 = 900 + 600 - 100 = 1400 (= 1500 jangkar - 100 sesudahnya)
    expect(h.saldoAwal).toBe(900);
    expect(h.mingguan[0]!.saldoAkhir.dasar).toBe(1_400);
  });

  it('saldo basi bila > 7 hari atau bukan rekening koran', () => {
    const h = hitungKasPT(dasar({
      hariIni: '2026-12-07',
      saldo: [
        { rekeningId: 'r1', tanggal: '2026-06-30', saldo: 1_000, status: 'tb' },
        { rekeningId: 'r2', tanggal: '2026-12-05', saldo: 10, status: 'rekening_koran' },
      ],
    }));
    expect(h.saldoAwalRinci.find((r) => r.rekeningId === 'r1')!.basi).toBe(true);
    expect(h.saldoAwalRinci.find((r) => r.rekeningId === 'r2')!.basi).toBe(false);
    expect(h.saldoAwal).toBe(1_010);
  });

  it('jangkar terbaru menang; pada tanggal sama rekening koran mengalahkan TB', () => {
    const h = hitungKasPT(dasar({
      saldo: [
        { rekeningId: 'r1', tanggal: '2026-12-01', saldo: 5, status: 'tb' },
        { rekeningId: 'r1', tanggal: '2026-12-01', saldo: 7, status: 'rekening_koran' },
        { rekeningId: 'r1', tanggal: '2026-11-01', saldo: 9, status: 'rekening_koran' },
      ],
    }));
    expect(h.saldoAwal).toBe(7);
  });
});

describe('USD + kurs (Gastron)', () => {
  it('nilai sel = USD sen × kurs×100 / 10.000, dibulatkan sekali', () => {
    const h = hitungKasPT(dasar({
      sel: [{ barisId: 'b-terima', minggu: W1, nilai: 0, usdSen: 1_234_567, kursX100: 1_794_050, keyakinan: 'A', asal: 'kontrak' }],
    }));
    // 1.234.567 × 1.794.050 = 1.234.567 × 1.000.000 (1.234.567.000.000)
    //   + 1.234.567 × 794.000 (980.246.198.000) + 1.234.567 × 50 (61.728.350) = 2.214.874.926.350
    // / 10.000 = 221.487.492,635 -> setengah menjauhi nol -> 221.487.493
    expect(h.baris.find((b) => b.baris.id === 'b-terima')!.sel[0]!.nilai).toBe(221_487_493);
  });
  it('USD besar tidak meluap (BigInt)', () => {
    const h = hitungKasPT(dasar({
      sel: [{ barisId: 'b-terima', minggu: W1, nilai: 0, usdSen: 9_000_000_000, kursX100: 2_000_000, keyakinan: 'A', asal: 'kontrak' }],
    }));
    // 90 jt USD × 20.000 = 1,8 × 10^12 rupiah
    expect(h.baris[0]!.sel[0]!.nilai).toBe(1_800_000_000_000);
  });
});

describe('antarperusahaan dan konsolidasi', () => {
  const keB: Baris = { id: 'a-ke-b', kode: 'KE_B', nama: 'Bayar ke PT B', arah: 'keluar', kelompok: 'antarperusahaan', prioritas: 90, lawanJenis: 'pt_grup', lawanPt: 'BBB' };
  const dariA: Baris = { id: 'b-dari-a', kode: 'DARI_A', nama: 'Terima dari PT A', arah: 'masuk', kelompok: 'antarperusahaan', prioritas: 90, lawanJenis: 'pt_grup', lawanPt: 'AAA' };
  it('arus antarperusahaan saling hapus; selisih dua sisi dilaporkan', () => {
    const a = hitungKasPT(dasar({ ptId: 'AAA', baris: [terima, keB], sel: [
      { barisId: 'a-ke-b', minggu: W1, nilai: 300, keyakinan: 'A', asal: 'kontrak' },
      { barisId: 'b-terima', minggu: W1, nilai: 100, keyakinan: 'A', asal: 'kontrak' },
    ] }));
    const b = hitungKasPT(dasar({ ptId: 'BBB', saldo: [{ rekeningId: 'r9', tanggal: '2026-12-06', saldo: 50, status: 'rekening_koran' }], baris: [dariA, gaji], sel: [
      { barisId: 'b-dari-a', minggu: W1, nilai: 300, keyakinan: 'A', asal: 'kontrak' },
      { barisId: 'b-dari-a', minggu: W2, nilai: 80, keyakinan: 'A', asal: 'kontrak' }, // sisi A tidak mencatat -> selisih +80 di W2
      { barisId: 'b-gaji', minggu: W1, nilai: 20, keyakinan: 'A', asal: 'kontrak' },
    ] }));
    const k = konsolidasi([a, b]);
    // saldo awal 1000 + 50 = 1050; W1 eksternal: +100 - 20 = +80 -> 1130; W2: 0 -> 1130
    expect(k.saldoAwal).toBe(1_050);
    expect(k.saldoAkhir.map((x) => x.dasar)).toEqual([1_130, 1_130, 1_130]);
    expect(k.selisihAntarperusahaan).toEqual([0, 80, 0]);
    // jumlah saldo PT W2 = (1000+100-300) + (50+300-20+80) = 800 + 410 = 1210 = konsolidasi 1130 + selisih 80
    expect(a.mingguan[1]!.saldoAkhir.dasar + b.mingguan[1]!.saldoAkhir.dasar).toBe(1_210);
  });
});

describe('Dana Pusat dua sisi', () => {
  it('pencairan disetujui muncul sebagai masuk PT dan keluar Pusat, saling hapus di konsolidasi', () => {
    const pencairan = [
      { id: 'c1', ptId: 'AAA', jumlah: 400, minggu: W2, status: 'disetujui' as const, bentuk: 'pinjaman_pemegang_saham' },
      { id: 'c2', ptId: 'AAA', jumlah: 999, minggu: W2, status: 'diusulkan' as const },
      { id: 'c3', ptId: 'AAA', jumlah: 777, minggu: W2, status: 'ditolak' as const },
    ];
    const a = hitungKasPT(dasar({ pencairan, baris: [terima, beli] }));
    const masuk = a.baris.find((b) => b.baris.id === ID_DANA_MASUK)!;
    // hanya c1 (komitmen) masuk rencana dasar: W2 = 400
    expect(masuk.sel.map((s) => s.nilai)).toEqual([0, 400, 0]);
    expect(a.mingguan[1]!.saldoAkhir.dasar).toBe(1_400);
    const p = hitungPusat({ w1: W1, n: 3, hariIni: '2026-12-06', setoran: [{ tanggal: '2026-12-01', jumlah: 15_000 }], pencairan, kembali: [], cadangan: 4_500, cadanganSampai: '2027-01-03', lepasCadangan: 0 });
    // Pusat: saldo awal 15000; W2 keluar 400 -> 14600; tersedia sekarang = 15000 - 400 - 4500 = 10100
    expect(p.saldoAwal).toBe(15_000);
    expect(p.mingguan.map((m) => m.saldoAkhir)).toEqual([15_000, 14_600, 14_600]);
    expect(p.mingguan[1]!.usulan).toBe(999);
    expect(p.sekarang.tersedia).toBe(10_100);
    // W1 tersedia = 15000 - cadangan 4500 - komitmen sesudah W1 (400) = 10100
    expect(p.mingguan[0]!.tersedia).toBe(10_100);
    const k = konsolidasi([a], p);
    // konsolidasi: 1000 + 15000 = 16000, tidak berubah (pencairan internal)
    expect(k.saldoAkhir.map((x) => x.dasar)).toEqual([16_000, 16_000, 16_000]);
    expect(k.selisihDanaPusat).toEqual([0, 0, 0]);
  });

  it('pencairan yang sudah diterima dan tampak di mutasi tidak dihitung dua kali', () => {
    const danaBaris: Baris = { id: 'b-dana', kode: 'DANA', nama: 'Masuk Dana Pusat', arah: 'masuk', kelompok: 'dana_pusat_masuk', prioritas: 0, lawanJenis: 'pusat' };
    const a = hitungKasPT(dasar({
      hariIni: '2026-12-16', baris: [terima, danaBaris],
      pencairan: [{ id: 'c1', ptId: 'AAA', jumlah: 400, minggu: W2, status: 'diterima_pt' }],
      mutasi: [{ rekeningId: 'r1', barisId: 'b-dana', tanggal: '2026-12-15', jumlah: 400 }],
    }));
    // W2 berjalan: aktual 400 + max(0, 400-400) = 400, bukan 800
    expect(a.baris.find((b) => b.baris.id === 'b-dana')!.sel[1]!.nilai).toBe(400);
    expect(a.mingguan[1]!.saldoAkhir.dasar).toBe(1_400);
  });

  it('cadangan berhenti sesudah tanggalnya; lepas cadangan mengurangi cadangan', () => {
    const p = hitungPusat({ w1: W1, n: 3, hariIni: '2026-12-06', setoran: [{ tanggal: '2026-12-01', jumlah: 1_000 }], pencairan: [], kembali: [], cadangan: 300, cadanganSampai: '2026-12-13', lepasCadangan: 100 });
    // sekarang: 1000 - (300-100) = 800; W1 berakhir 13 Des (<= sampai) -> cadangan 200; W2 berakhir 20 Des -> 0
    expect(p.sekarang.tersedia).toBe(800);
    expect(p.mingguan.map((m) => m.cadangan)).toEqual([200, 0, 0]);
  });
});

describe('penolakan data rusak', () => {
  it('sel ganda ditolak', () => {
    expect(() => hitungKasPT(dasar({ sel: [
      { barisId: 'b-beli', minggu: W1, nilai: 1, keyakinan: 'A', asal: 'kontrak' },
      { barisId: 'b-beli', minggu: W1, nilai: 2, keyakinan: 'A', asal: 'kontrak' },
    ] }))).toThrow(/ganda/);
  });
  it('nilai pecahan ditolak', () => {
    expect(() => hitungKasPT(dasar({ sel: [{ barisId: 'b-beli', minggu: W1, nilai: 1.5, keyakinan: 'A', asal: 'kontrak' }] }))).toThrow(/bulat/);
  });
  it('rentang terbalik ditolak', () => {
    expect(() => hitungKasPT(dasar({ sel: [{ barisId: 'b-beli', minggu: W1, nilai: 10, rendah: 11, keyakinan: 'A', asal: 'kontrak' }] }))).toThrow(/rentang/);
  });
  it('sel di luar 13 minggu diabaikan, W3 dihitung', () => {
    const h = hitungKasPT(dasar({ sel: [
      { barisId: 'b-beli', minggu: W3, nilai: 10, keyakinan: 'A', asal: 'kontrak' },
      { barisId: 'b-beli', minggu: '2026-12-28', nilai: 10, keyakinan: 'A', asal: 'kontrak' },
    ] }));
    expect(h.mingguan.map((m) => m.saldoAkhir.dasar)).toEqual([1_000, 1_000, 990]);
  });
});

describe('perbaikan P2 (Dana Pusat lintas minggu, lewat jadwal, kembali diterima)', () => {
  const dana: Baris = { id: 'b-dana', kode: 'DANA', nama: 'Masuk Dana Pusat', arah: 'masuk', kelompok: 'dana_pusat_masuk', prioritas: 0, lawanJenis: 'pusat' };
  const kembaliB: Baris = { id: 'b-kembali', kode: 'KEMBALI', nama: 'Kembali ke Pusat', arah: 'keluar', kelompok: 'dana_pusat_kembali', prioritas: 95, lawanJenis: 'pusat' };

  it('#1 pencairan disetujui yang minggunya sudah lewat W1 digeser ke W1 di PT dan di Pusat; konsolidasi utuh', () => {
    const pencairan = [{ id: 'c1', ptId: 'AAA', jumlah: 400, minggu: '2026-11-30', status: 'disetujui' as const }];
    const a = hitungKasPT(dasar({ pencairan }));
    // PT: 1000 + 400 di W1 (digeser) = 1400
    expect(a.mingguan.map((m) => m.saldoAkhir.dasar)).toEqual([1_400, 1_400, 1_400]);
    expect(a.peringatan.join(' ')).toContain('digeser ke W1');
    const p = hitungPusat({ w1: W1, n: 3, hariIni: '2026-12-06', setoran: [{ tanggal: '2026-12-01', jumlah: 15_000 }], pencairan, kembali: [], cadangan: 0, cadanganSampai: null, lepasCadangan: 0 });
    // Pusat: uang masih di bank sampai keluar -> saldo awal 15000, keluar W1 400 -> 14600
    expect(p.saldoAwal).toBe(15_000);
    expect(p.mingguan[0]!.keluar).toBe(400);
    expect(p.sekarang.saldoBank).toBe(15_000);
    const k = konsolidasi([a], p);
    // grup: 1000 + 15000 = 16000 tetap
    expect(k.saldoAkhir.map((x) => x.dasar)).toEqual([16_000, 16_000, 16_000]);
    expect(k.selisihDanaPusat).toEqual([0, 0, 0]);
  });

  it('P5 #1 pencairan keluar sebelum W1 yang sudah tercakup saldo jangkar tidak dihitung lagi (mutasi belum dikategorikan)', () => {
    // jangkar 13 Des = 1.000 dan SUDAH memuat dana 400 yang keluar 9 Des; mutasinya tidak berlabel Dana Pusat
    const h = hitungKasPT(dasar({
      w1: W2, hariIni: '2026-12-14', baris: [terima, dana],
      saldo: [{ rekeningId: 'r1', tanggal: '2026-12-13', saldo: 1_000, status: 'rekening_koran' }],
      pencairan: [{ id: 'c1', ptId: 'AAA', jumlah: 400, minggu: W1, status: 'diterima_pt', tanggalKeluar: '2026-12-09' }],
      mutasi: [{ rekeningId: 'r1', barisId: null, tanggal: '2026-12-09', jumlah: 400 }],
    }));
    // tangan: saldo W1(=14 Des) = jangkar 1.000 (mutasi 9 Des sebelum jangkar -> tidak digulir); tanpa rencana dana -> 1.000 di tiga lintasan
    expect(h.mingguan[0]!.saldoAkhir).toEqual({ dasar: 1_000, pesimis: 1_000, optimis: 1_000 });
    expect(h.peringatan.join(' ')).not.toContain('belum terjadi');
  });

  it('P5 #1 pencairan keluar sesudah jangkar terakhir (data bank belum mencakup) tetap direncanakan di minggu terbuka pertama', () => {
    // jangkar basi 1 Des = 1.000, dana 400 keluar 9 Des, tidak ada mutasi sesudah jangkar -> belum tercermin
    const h = hitungKasPT(dasar({
      w1: W2, hariIni: '2026-12-14', baris: [terima, dana],
      saldo: [{ rekeningId: 'r1', tanggal: '2026-12-01', saldo: 1_000, status: 'rekening_koran' }],
      pencairan: [{ id: 'c1', ptId: 'AAA', jumlah: 400, minggu: W1, status: 'diterima_pt', tanggalKeluar: '2026-12-09' }],
    }));
    // tangan: 1.000 + 400 (digeser ke W1) = 1.400
    expect(h.mingguan[0]!.saldoAkhir.dasar).toBe(1_400);
    expect(h.peringatan.join(' ')).toContain('digeser ke W1');
  });

  it('P5 #1 tercakup + mutasi berlabel sebelum W1: label dinetralkan ke pencairan itu, tidak mengurangi pencairan lain', () => {
    // dana 400 keluar 9 Des (tercakup jangkar 13 Des, label Dana Pusat), pencairan kedua 300 disetujui untuk W2(=21 Des)
    const h = hitungKasPT(dasar({
      w1: W2, hariIni: '2026-12-14', baris: [terima, dana],
      saldo: [{ rekeningId: 'r1', tanggal: '2026-12-13', saldo: 1_000, status: 'rekening_koran' }],
      pencairan: [
        { id: 'c1', ptId: 'AAA', jumlah: 400, minggu: W1, status: 'diterima_pt', tanggalKeluar: '2026-12-09' },
        { id: 'c2', ptId: 'AAA', jumlah: 300, minggu: '2026-12-21', status: 'disetujui' },
      ],
      mutasi: [{ rekeningId: 'r1', barisId: 'b-dana', tanggal: '2026-12-09', jumlah: 400 }],
    }));
    // tangan: W1 1.000; W2 1.000 + 300 = 1.300 (label 400 habis untuk c1, bukan menetralkan c2)
    expect(h.mingguan.map((m) => m.saldoAkhir.dasar)).toEqual([1_000, 1_300, 1_300]);
  });

  it('#2 aktual pencairan di minggu lain menetralkan rencana (tidak dihitung dua kali)', () => {
    const h = hitungKasPT(dasar({
      hariIni: '2026-12-09', baris: [terima, dana],
      pencairan: [{ id: 'c1', ptId: 'AAA', jumlah: 400, minggu: W2, status: 'diterima_pt' }],
      mutasi: [{ rekeningId: 'r1', barisId: 'b-dana', tanggal: '2026-12-09', jumlah: 400 }],
    }));
    // dana tiba lebih awal di W1: W1 1000+400 = 1400; W2 rencana 400 sudah dinetralkan -> tetap 1400
    expect(h.mingguan.map((m) => m.saldoAkhir.dasar)).toEqual([1_400, 1_400, 1_400]);
  });

  it('#2 kembali: hanya sisa yang belum diterima yang direncanakan; yang lunas tidak', () => {
    const h = hitungKasPT(dasar({
      baris: [terima, kembaliB],
      kembali: [
        { pencairanId: 'c1', ptId: 'AAA', tanggal: '2026-12-15', pokok: 300, bunga: 20, status: 'rencana', pokokDiterima: 100, bungaDiterima: 0, tanggalDiterima: '2026-12-01' },
        { pencairanId: 'c2', ptId: 'AAA', tanggal: '2026-12-16', pokok: 500, bunga: 0, status: 'diterima_pusat', pokokDiterima: 500, bungaDiterima: 0, tanggalDiterima: '2026-12-02' },
      ],
    }));
    // W2: keluar sisa 300+20-100 = 220 -> 1000 - 220 = 780
    expect(h.mingguan.map((m) => m.saldoAkhir.dasar)).toEqual([1_000, 780, 780]);
  });

  it('#3 Pusat "sekarang" = SQL: kembali = jumlah diterima; utang PT berkurang sebesar pokok diterima', () => {
    const p = hitungPusat({
      w1: W1, n: 3, hariIni: '2026-12-06', setoran: [{ tanggal: '2026-11-01', jumlah: 10_000 }],
      pencairan: [{ id: 'c1', ptId: 'AAA', jumlah: 1_000, minggu: '2026-11-02', status: 'diterima_pt', bentuk: 'pinjaman_pemegang_saham', tanggalKeluar: '2026-11-03' }],
      kembali: [{ pencairanId: 'c1', ptId: 'AAA', tanggal: '2026-12-01', pokok: 1_000, bunga: 25, status: 'rencana', pokokDiterima: 300, bungaDiterima: 0, tanggalDiterima: '2026-12-01' }],
      cadangan: 0, cadanganSampai: null, lepasCadangan: 0,
    });
    // SQL: kembali = sum(pokok_diterima + bunga_diterima) = 300; saldo bank = 10000 - 1000 + 300 = 9300
    expect(p.sekarang.kembali).toBe(300);
    expect(p.sekarang.saldoBank).toBe(9_300);
    expect(p.utangPT.AAA).toBe(700);
    // saldo awal W1 = 10000 - 1000 + 300 = 9300; sisa 725 (1000+25-300) jatuh tempo 1 Des (lewat) -> W1
    expect(p.saldoAwal).toBe(9_300);
    expect(p.mingguan[0]!.masukKembali).toBe(725);
  });

  it('#5 mutasi ganda ditolak', () => {
    expect(() => hitungKasPT(dasar({ mutasi: [
      { id: 'm1', rekeningId: 'r1', barisId: null, tanggal: '2026-12-08', jumlah: 5 },
      { id: 'm1', rekeningId: 'r1', barisId: null, tanggal: '2026-12-08', jumlah: 5 },
    ] }))).toThrow(/ganda/);
  });

  it('#6 masuk belum dikategorikan tidak menaikkan lintasan pesimis', () => {
    const h = hitungKasPT(dasar({
      hariIni: '2026-12-09',
      sel: [{ barisId: 'b-terima', minggu: W1, nilai: 1_000, keyakinan: 'A', asal: 'kontrak' }],
      mutasi: [{ rekeningId: 'r1', barisId: null, tanggal: '2026-12-08', jumlah: 600 }],
    }));
    // dasar: 1000 + 1000 + 600 = 2600 (peringatan); pesimis: 1000 + 1000 + 0 = 2000
    expect(h.mingguan[0]!.saldoAkhir.dasar).toBe(2_600);
    expect(h.mingguan[0]!.saldoAkhir.pesimis).toBe(2_000);
    expect(h.peringatan.join(' ')).toContain('belum dikategorikan');
  });
});
