/**
 * Driver: baris rencana diturunkan dari parameter usaha.
 * Simulasi harian (agar termin dalam hari tepat), dijumlah per minggu, dibulatkan SEKALI per sel.
 *
 * GJP     : trip/hari x kg/trip x harga; beli dibayar +termin peternak, jual diterima +termin customer.
 * Winata  : populasi x HDP x gram/butir -> kg telur x harga; pakan = populasi x gram/ekor/hari x harga.
 * Gastron : Sm3 x USD/MMBTU x MMBTU/Sm3 -> USD; Rp = USD x kurs; gas dibayar di muka.
 */
import { bulatkan, usdKeRupiah, type Rupiah } from './uang';
import { daftarMinggu, type Tanggal, hariIso, tambahHari } from './minggu';
import type { Keyakinan } from './jenis';

export interface BarisDriver {
  kode: string;
  nilai: Rupiah[];
  usdSen?: number[];
  kursX100?: number;
  keyakinan: Keyakinan;
  rumus: string; // penjelasan untuk laci asal sel
}

export interface HasilDriver {
  baris: BarisDriver[];
  metrik: Record<string, number>;
}

/** Kode kategori yang diisi driver (harus ada di kategori PT). */
export const KODE_DRIVER = {
  gjp_trip: { terima: 'TERIMA_CUSTOMER', beli: 'BELI_PETERNAK', jalan: 'UANG_JALAN' },
  winata_telur: { terima: 'TERIMA_TELUR', afkir: 'TERIMA_AFKIR', pakan: 'BELI_PAKAN' },
  gastron_gas: { terima: 'TERIMA_GAS', beli: 'BELI_GAS', jalan: 'BIAYA_JALAN' },
} as const;

export type KodeDriver = keyof typeof KODE_DRIVER;

/** Penampung harian -> mingguan. Hari di luar cakrawala dibuang. */
class Ember {
  readonly v: number[];
  constructor(private n: number) { this.v = new Array(n * 7).fill(0); }
  tambah(hari: number, x: number) {
    if (!Number.isInteger(hari)) throw new RangeError(`indeks hari harus bilangan bulat: ${hari}`);
    if (hari >= 0 && hari < this.v.length) this.v[hari]! += x;
  }
  mingguan(): number[] { return Array.from({ length: this.n }, (_, i) => this.v.slice(i * 7, i * 7 + 7).reduce((a, b) => a + b, 0)); }
  mingguanBulat(): Rupiah[] { return this.mingguan().map(bulatkan); }
}

function hariKerja(t: Tanggal, perMinggu: number): boolean {
  const d = hariIso(t);
  if (perMinggu >= 7) return true;
  return d <= perMinggu; // 6 = Senin-Sabtu, 5 = Senin-Jumat
}

function cek(nama: string, x: number, min = 0, maks = Number.MAX_SAFE_INTEGER) {
  if (typeof x !== 'number' || !Number.isFinite(x) || x < min || x > maks) throw new RangeError(`parameter ${nama} tidak sah: ${x}`);
}
/** Parameter jumlah hari/minggu harus bilangan bulat (P2 #4: termin pecahan menghilangkan uang). */
function cekHari(nama: string, x: number, min = 0, maks = 120) {
  cek(nama, x, min, maks);
  if (!Number.isInteger(x)) throw new RangeError(`parameter ${nama} harus bilangan bulat hari: ${x}`);
}

// ---------------- GJP ----------------
export interface ParamGJP {
  tripPerHari: number;
  hariKerjaPerMinggu: number; // 6
  kgPerTrip: number;
  susutPersen: number; // 6 = 6%
  hargaBeli: number; // Rp/kg hidup di kandang
  hargaJual: number; // Rp/kg diterima customer
  terminCustomerHari: number;
  terminPeternakHari: number;
  uangJalanPerTrip: number;
  piutangAwal: number; // ditagih rata selama termin pertama
  utangPeternakAwal?: number;
}

export function driverGJP(w1: Tanggal, p: ParamGJP, n = 13): HasilDriver {
  cek('tripPerHari', p.tripPerHari, 0, 100); cek('kgPerTrip', p.kgPerTrip, 0); cek('susutPersen', p.susutPersen, 0, 100);
  cek('hargaBeli', p.hargaBeli, 0); cek('hargaJual', p.hargaJual, 0); cekHari('terminCustomerHari', p.terminCustomerHari);
  cekHari('terminPeternakHari', p.terminPeternakHari); cekHari('hariKerjaPerMinggu', p.hariKerjaPerMinggu, 1, 7);
  const terima = new Ember(n), beli = new Ember(n), jalan = new Ember(n);
  const H = n * 7;
  let labaKotor = 0, hariOps = 0;
  for (let d = 0; d < H; d++) {
    const t = tambahHari(w1, d);
    if (!hariKerja(t, p.hariKerjaPerMinggu)) continue;
    hariOps++;
    const kg = p.tripPerHari * p.kgPerTrip;
    const nilaiBeli = kg * p.hargaBeli;
    const nilaiJual = kg * (1 - p.susutPersen / 100) * p.hargaJual;
    beli.tambah(d + p.terminPeternakHari, nilaiBeli);
    terima.tambah(d + p.terminCustomerHari, nilaiJual);
    jalan.tambah(d, p.tripPerHari * p.uangJalanPerTrip);
    labaKotor += nilaiJual - nilaiBeli - p.tripPerHari * p.uangJalanPerTrip;
  }
  // piutang awal: ditagih rata selama termin pertama (atau hari 0 bila tunai)
  const T = Math.max(1, Math.round(p.terminCustomerHari));
  for (let d = 0; d < T; d++) terima.tambah(d, p.piutangAwal / T);
  if (p.utangPeternakAwal) {
    const U = Math.max(1, Math.round(p.terminPeternakHari));
    for (let d = 0; d < U; d++) beli.tambah(d, p.utangPeternakAwal / U);
  }
  // Modal kerja: modal yang terikat per trip/hari = beli x (termin customer - termin peternak) hari.
  const labaPerTrip = p.kgPerTrip * ((1 - p.susutPersen / 100) * p.hargaJual - p.hargaBeli) - p.uangJalanPerTrip;
  const modalPerTripHari = p.kgPerTrip * p.hargaBeli * Math.max(0, p.terminCustomerHari - p.terminPeternakHari)
    * (7 / p.hariKerjaPerMinggu) + p.kgPerTrip * p.hargaBeli; // + modal satu hari beli
  const K = KODE_DRIVER.gjp_trip;
  return {
    baris: [
      { kode: K.terima, nilai: terima.mingguanBulat(), keyakinan: 'B', rumus: `${p.tripPerHari} trip/hari × ${p.kgPerTrip} kg × (1-${p.susutPersen}%) × Rp${p.hargaJual}/kg, diterima +${p.terminCustomerHari} hari; piutang awal ditagih ${T} hari` },
      { kode: K.beli, nilai: beli.mingguanBulat(), keyakinan: 'B', rumus: `${p.tripPerHari} trip/hari × ${p.kgPerTrip} kg × Rp${p.hargaBeli}/kg, dibayar +${p.terminPeternakHari} hari` },
      { kode: K.jalan, nilai: jalan.mingguanBulat(), keyakinan: 'B', rumus: `${p.tripPerHari} trip/hari × Rp${p.uangJalanPerTrip}/trip` },
    ],
    metrik: {
      labaKotor13: bulatkan(labaKotor),
      labaPerTrip: bulatkan(labaPerTrip),
      marginKotorPersen: p.hargaJual > 0 ? (labaPerTrip / (p.kgPerTrip * (1 - p.susutPersen / 100) * p.hargaJual)) * 100 : 0,
      modalKerjaPerTripHari: bulatkan(modalPerTripHari),
      hariOperasi: hariOps,
    },
  };
}

// ---------------- Winata ----------------
export interface ParamWinata {
  populasi: number;
  hdpPersen: number; // hen-day production
  gramPerButir: number;
  hargaTelurPerKg: number;
  porsiTunaiPersen: number;
  terminKreditHari: number;
  pakanGramPerEkorHari: number;
  hargaPakanPerKg: number;
  terminPakanHari: number;
  piutangAwal: number;
  afkir?: { mingguKe: number; ekor: number; hargaPerEkor: number }[]; // mingguKe 1..13
}

export function driverWinata(w1: Tanggal, p: ParamWinata, n = 13): HasilDriver {
  cek('populasi', p.populasi, 0, 10_000_000); cek('hdpPersen', p.hdpPersen, 0, 100); cek('gramPerButir', p.gramPerButir, 0, 200);
  cek('porsiTunaiPersen', p.porsiTunaiPersen, 0, 100); cekHari('terminKreditHari', p.terminKreditHari);
  cek('pakanGramPerEkorHari', p.pakanGramPerEkorHari, 0, 500); cekHari('terminPakanHari', p.terminPakanHari);
  for (const a of p.afkir ?? []) { cekHari('afkir.mingguKe', a.mingguKe, 1, n); cek('afkir.ekor', a.ekor, 0); }
  const terima = new Ember(n), pakan = new Ember(n);
  const afkir = new Array<number>(n).fill(0);
  const H = n * 7;
  let populasi = p.populasi;
  let pendapatan = 0, biayaPakan = 0;
  const afkirUrut = [...(p.afkir ?? [])].sort((a, b) => a.mingguKe - b.mingguKe);
  for (let d = 0; d < H; d++) {
    const iMinggu = Math.floor(d / 7);
    if (d % 7 === 0) {
      for (const a of afkirUrut) if (a.mingguKe - 1 === iMinggu) {
        populasi = Math.max(0, populasi - a.ekor);
        afkir[iMinggu]! += a.ekor * a.hargaPerEkor;
      }
    }
    const kg = (populasi * (p.hdpPersen / 100) * p.gramPerButir) / 1000;
    const nilai = kg * p.hargaTelurPerKg;
    pendapatan += nilai;
    terima.tambah(d, nilai * (p.porsiTunaiPersen / 100));
    terima.tambah(d + p.terminKreditHari, nilai * (1 - p.porsiTunaiPersen / 100));
    const kgPakan = (populasi * p.pakanGramPerEkorHari) / 1000;
    biayaPakan += kgPakan * p.hargaPakanPerKg;
    pakan.tambah(d + p.terminPakanHari, kgPakan * p.hargaPakanPerKg);
  }
  const T = Math.max(1, Math.round(p.terminKreditHari));
  for (let d = 0; d < T; d++) terima.tambah(d, p.piutangAwal / T);
  const K = KODE_DRIVER.winata_telur;
  const kgHari0 = (p.populasi * (p.hdpPersen / 100) * p.gramPerButir) / 1000;
  return {
    baris: [
      { kode: K.terima, nilai: terima.mingguanBulat(), keyakinan: 'B', rumus: `${p.populasi} ekor × HDP ${p.hdpPersen}% × ${p.gramPerButir} g = ${kgHari0.toFixed(0)} kg/hari × Rp${p.hargaTelurPerKg}/kg; tunai ${p.porsiTunaiPersen}%, sisanya +${p.terminKreditHari} hari` },
      { kode: K.afkir, nilai: afkir.map(bulatkan), keyakinan: 'C', rumus: 'afkir terjadwal × harga per ekor' },
      { kode: K.pakan, nilai: pakan.mingguanBulat(), keyakinan: 'B', rumus: `${p.populasi} ekor × ${p.pakanGramPerEkorHari} g/hari × Rp${p.hargaPakanPerKg}/kg, dibayar +${p.terminPakanHari} hari` },
    ],
    metrik: {
      pendapatan13: bulatkan(pendapatan),
      biayaPakan13: bulatkan(biayaPakan),
      kgTelurPerHari: Math.round(kgHari0),
      rasioPakanPendapatan: pendapatan > 0 ? biayaPakan / pendapatan : 0,
      populasiAkhir: populasi,
    },
  };
}

// ---------------- Gastron ----------------
export interface CustomerGas {
  nama: string;
  sm3PerBulan: number;
  usdPerMmbtuSen: number; // USD x 100 per MMBTU
  mulaiMingguKe?: number; // 1..13, default 1
  rampMinggu?: number; // naik linier sampai penuh
}

export interface ParamGastron {
  customer: CustomerGas[];
  kursX100: number;
  mmbtuPerSm3: number; // 0,0371
  terminHari: number;
  keterlambatanTagihHari: number;
  hargaBeliPerSm3: number; // Rp
  bayarDimukaHari: number;
  biayaJalanPerSm3: number;
  piutangAwal: number;
}

export function driverGastron(w1: Tanggal, p: ParamGastron, n = 13): HasilDriver {
  cek('kursX100', p.kursX100, 1); cek('mmbtuPerSm3', p.mmbtuPerSm3, 0, 1); cekHari('terminHari', p.terminHari);
  cekHari('keterlambatanTagihHari', p.keterlambatanTagihHari); cekHari('bayarDimukaHari', p.bayarDimukaHari, 0, 60);
  for (const c of p.customer) { cek('sm3PerBulan', c.sm3PerBulan, 0); if (c.mulaiMingguKe !== undefined) cekHari('mulaiMingguKe', c.mulaiMingguKe, 1, n); if (c.rampMinggu !== undefined) cekHari('rampMinggu', c.rampMinggu, 0, n); }
  const H = n * 7;
  const usdTerima = new Ember(n); // dalam sen USD
  const beli = new Ember(n), jalan = new Ember(n);
  let sm3Total = 0, usdTotal = 0;
  // simulasi sampai H + bayarDimuka agar pembayaran di muka untuk hari sesudah cakrawala ikut
  for (let d = 0; d < H + p.bayarDimukaHari; d++) {
    const iMinggu = Math.floor(d / 7);
    let sm3Hari = 0, usdHari = 0;
    for (const c of p.customer) {
      const mulai = (c.mulaiMingguKe ?? 1) - 1;
      if (iMinggu < mulai) continue;
      const ramp = c.rampMinggu && c.rampMinggu > 0 ? Math.min(1, (iMinggu - mulai + 1) / c.rampMinggu) : 1;
      const sm3 = (c.sm3PerBulan / 30) * ramp;
      sm3Hari += sm3;
      usdHari += sm3 * p.mmbtuPerSm3 * c.usdPerMmbtuSen; // sen USD
    }
    if (d < H) {
      sm3Total += sm3Hari; usdTotal += usdHari;
      usdTerima.tambah(d + p.terminHari + p.keterlambatanTagihHari, usdHari);
      jalan.tambah(d, sm3Hari * p.biayaJalanPerSm3);
    }
    beli.tambah(d - p.bayarDimukaHari, sm3Hari * p.hargaBeliPerSm3);
  }
  const usdMinggu = usdTerima.mingguan().map((x) => Math.round(x));
  const T = Math.max(1, Math.round(p.terminHari));
  const piutang = new Ember(n);
  for (let d = 0; d < T; d++) piutang.tambah(d, p.piutangAwal / T);
  const piutangMinggu = piutang.mingguanBulat();
  // Sel USD: nilai rupiah = konversi USD x kurs (dibulatkan sekali) + piutang awal (rupiah).
  const nilai = usdMinggu.map((u, i) => usdKeRupiah(u, p.kursX100) + piutangMinggu[i]!);
  const K = KODE_DRIVER.gastron_gas;
  const pendapatanRp = (usdTotal * p.kursX100) / 10000;
  return {
    baris: [
      {
        kode: K.terima, nilai, usdSen: piutangMinggu.some((x) => x !== 0) ? undefined : usdMinggu, kursX100: p.kursX100, keyakinan: 'B',
        rumus: `Sm3 × ${p.mmbtuPerSm3} MMBTU/Sm3 × USD/MMBTU × kurs ${(p.kursX100 / 100).toFixed(0)}; diterima +${p.terminHari}+${p.keterlambatanTagihHari} hari`,
      },
      { kode: K.beli, nilai: beli.mingguanBulat(), keyakinan: 'B', rumus: `Sm3 × Rp${p.hargaBeliPerSm3}/Sm3, dibayar ${p.bayarDimukaHari} hari di muka` },
      { kode: K.jalan, nilai: jalan.mingguanBulat(), keyakinan: 'B', rumus: `Sm3 × Rp${p.biayaJalanPerSm3}/Sm3` },
    ],
    metrik: {
      sm3_13: Math.round(sm3Total),
      pendapatan13: bulatkan(pendapatanRp),
      biayaGas13: bulatkan(sm3Total * p.hargaBeliPerSm3),
      marjinPerSm3: sm3Total > 0 ? bulatkan(pendapatanRp / sm3Total - p.hargaBeliPerSm3 - p.biayaJalanPerSm3) : 0,
    },
  };
}

export function jalankanDriver(kode: KodeDriver, w1: Tanggal, parameter: unknown, n = 13): HasilDriver {
  if (kode === 'gjp_trip') return driverGJP(w1, parameter as ParamGJP, n);
  if (kode === 'winata_telur') return driverWinata(w1, parameter as ParamWinata, n);
  if (kode === 'gastron_gas') return driverGastron(w1, parameter as ParamGastron, n);
  throw new Error(`driver tidak dikenal: ${String(kode)}`);
}

/** Keluaran driver -> sel rencana untuk kategori yang kodenya cocok. */
export function driverKeSel(h: HasilDriver, w1: Tanggal, barisPerKode: Record<string, string>, n = 13) {
  const minggu = daftarMinggu(w1, n);
  const sel: { barisId: string; minggu: Tanggal; nilai: Rupiah; keyakinan: Keyakinan; asal: 'driver'; usdSen?: number; kursX100?: number; catatan: string }[] = [];
  for (const b of h.baris) {
    const id = barisPerKode[b.kode];
    if (!id) continue;
    b.nilai.forEach((v, i) => {
      const s = { barisId: id, minggu: minggu[i]!, nilai: v, keyakinan: b.keyakinan, asal: 'driver' as const, catatan: b.rumus };
      if (b.usdSen && b.kursX100) sel.push({ ...s, usdSen: b.usdSen[i]!, kursX100: b.kursX100 });
      else sel.push(s);
    });
  }
  return sel;
}
