/**
 * Hitungan Lab — MURNI (tanpa React). Menerapkan tuas ke driver, menjalankan mesin kas,
 * dan mengoptimalkan alokasi Dana Pusat. Dipakai di klien (geser langsung) dan di uji.
 */
import type { IsiData } from '@kas/data';
import {
  hitungKasPT, jalankanDriver, driverKeSel, injeksiMinimum, alokasiGrup,
  type InputKasPT, type HasilKasPT, type KodeDriver, type HasilAlokasi, type KebutuhanPT, type HasilDriver, type SelRencana,
} from '@kas/engine';
import { barisDariKategori, selUntukJendela, mutasiKeEngine, pencairanKeEngine, kembaliKeEngine, type Pandangan } from '@/lib/pandangan';

export interface DataLabPT {
  ptId: string;
  nama: string;
  saldoMinimum: number;
  inputKas: Omit<InputKasPT, 'injeksiLab' | 'sertakanUsulan'>;
  driver: { kode: KodeDriver; parameter: Record<string, unknown> } | null;
  /** kode kategori -> kategoriId */
  petaKode: Record<string, string>;
}

/** { GJP: { tripPerHari: 6, hargaJual: 23000 } } */
export interface Tuas { [ptId: string]: Record<string, number> }

export interface HasilLabPT {
  ptId: string;
  kas: HasilKasPT;
  injeksi: number[];
  totalAlokasi: number;
  labaPerDana: number | null;
  terendahPesimis: number;
  terendahDasar: number;
}

export const KAPASITAS_TRIP = 20;
export const LABA_PER_DANA_GJP_PRIORITAS = 0.5;

/** Terapkan tuas ke parameter driver. 'volumePersen' (Gastron) mengali sm3PerBulan tiap customer; kunci lain menimpa kunci level atas. */
export function terapkanTuas(parameter: Record<string, unknown>, tuas: Record<string, number> | undefined): Record<string, unknown> {
  const p: Record<string, unknown> = JSON.parse(JSON.stringify(parameter)) as Record<string, unknown>;
  if (!tuas) return p;
  for (const [k, v] of Object.entries(tuas)) {
    if (!Number.isFinite(v)) continue;
    if (k === 'volumePersen') {
      const cust = p.customer;
      if (Array.isArray(cust)) p.customer = cust.map((c: { sm3PerBulan: number }) => ({ ...c, sm3PerBulan: Math.round((c.sm3PerBulan * v) / 100) }));
    } else p[k] = v;
  }
  return p;
}

function jalankan(d: DataLabPT, tuas: Record<string, number> | undefined): HasilDriver | null {
  if (!d.driver) return null;
  return jalankanDriver(d.driver.kode, d.inputKas.w1, terapkanTuas(d.driver.parameter, tuas), d.inputKas.n ?? 13);
}

/** Input kas dengan sel driver diganti hasil driver bertuas (hanya bila ada tuas); sel lain tetap. */
export function inputDenganTuas(d: DataLabPT, tuas: Record<string, number> | undefined, injeksiLab?: number[]): { input: InputKasPT; driver: HasilDriver | null } {
  const driver = jalankan(d, tuas);
  let sel: SelRencana[] = d.inputKas.sel;
  if (driver && tuas && Object.keys(tuas).length > 0) {
    const baru = driverKeSel(driver, d.inputKas.w1, d.petaKode, d.inputKas.n ?? 13);
    const ganti = new Set(baru.map((s) => s.barisId));
    sel = [...d.inputKas.sel.filter((s) => !ganti.has(s.barisId)), ...baru];
  }
  return { input: { ...d.inputKas, sel, injeksiLab }, driver };
}

function labaPerDana(d: DataLabPT, driver: HasilDriver | null, tuas: Record<string, number> | undefined, total: number): number | null {
  if (total <= 0) return null;
  if (d.driver?.kode !== 'gjp_trip' || !driver) return 0;
  const param = terapkanTuas(d.driver.parameter, tuas);
  const tripPerHari = Number(param.tripPerHari ?? 0);
  const modal = driver.metrik.modalKerjaPerTripHari ?? 0;
  if (modal <= 0) return 0;
  const tambahan = Math.min(Math.floor(total / modal), Math.max(0, KAPASITAS_TRIP - tripPerHari));
  const laba = tambahan * (driver.metrik.labaPerTrip ?? 0) * (driver.metrik.hariOperasi ?? 0);
  return laba / total;
}

export function hitungLab(data: DataLabPT[], tuas: Tuas, alokasi: Record<string, number[]>, tersedia: number): { perPT: HasilLabPT[]; sisaDana: number; cukup: boolean } {
  const perPT: HasilLabPT[] = data.map((d) => {
    const inj = alokasi[d.ptId] ?? [];
    const { input, driver } = inputDenganTuas(d, tuas[d.ptId], inj.length ? inj : undefined);
    const kas = hitungKasPT({ ...input, saldoMinimum: d.saldoMinimum });
    const total = inj.reduce((a, b) => a + b, 0);
    return {
      ptId: d.ptId, kas, injeksi: inj, totalAlokasi: total, labaPerDana: labaPerDana(d, driver, tuas[d.ptId], total),
      terendahPesimis: kas.terendah.pesimis.nilai, terendahDasar: kas.terendah.dasar.nilai,
    };
  });
  const sisaDana = tersedia - perPT.reduce((t, x) => t + x.totalAlokasi, 0);
  return { perPT, sisaDana, cukup: sisaDana >= 0 };
}

/** Kebutuhan injeksi minimum (saldo pesimis tanpa alokasi) per PT, dalam kelipatan. */
export function kebutuhanLab(data: DataLabPT[], tuas: Tuas, kelipatan = 10_000_000): KebutuhanPT[] {
  return data.map((d, i) => {
    const { input } = inputDenganTuas(d, tuas[d.ptId]);
    const kas = hitungKasPT({ ...input, saldoMinimum: d.saldoMinimum });
    return {
      ptId: d.ptId,
      injeksi: injeksiMinimum(kas.mingguan.map((m) => m.saldoAkhir.pesimis), d.saldoMinimum, kelipatan),
      labaPerDana: d.driver?.kode === 'gjp_trip' ? LABA_PER_DANA_GJP_PRIORITAS : 0,
      urutan: i,
    };
  });
}

export function optimalkanRinci(data: DataLabPT[], tuas: Tuas, tersedia: number, kelipatan = 10_000_000): HasilAlokasi {
  return alokasiGrup(kebutuhanLab(data, tuas, kelipatan), tersedia);
}

export function optimalkan(data: DataLabPT[], tuas: Tuas, tersedia: number, kelipatan = 10_000_000): Record<string, number[]> {
  const h = optimalkanRinci(data, tuas, tersedia, kelipatan);
  return Object.fromEntries(Object.entries(h.perPT).map(([k, v]) => [k, v.dialokasi]));
}

/** Bagi total ke minggu: 'tepat' = bentuk injeksi minimum diskalakan; 'sekaligus' = semua W1. Jumlah tepat sama dengan total. */
export function bagiAlokasi(total: number, bentuk: 'tepat' | 'sekaligus', injeksiMin: number[], n = 13): number[] {
  const hasil = new Array<number>(n).fill(0);
  if (total <= 0) return hasil;
  const bobot = injeksiMin.slice(0, n);
  const jumlah = bobot.reduce((a, b) => a + b, 0);
  if (bentuk === 'sekaligus' || jumlah <= 0) { hasil[0] = total; return hasil; }
  let terbagi = 0, terakhir = 0;
  bobot.forEach((b, i) => {
    if (b <= 0) return;
    hasil[i] = Math.floor((total * b) / jumlah);
    terbagi += hasil[i]!; terakhir = i;
  });
  hasil[terakhir]! += total - terbagi;
  return hasil;
}

export interface DefTuas { kunci: string; label: string; min: number; maks: number; langkah: number; basis: number; satuan: 'angka' | 'rupiah' | 'persen' | 'hari' | 'kurs' }

/** Tuas per driver, dengan rentang dari nilai basis parameter. */
export function tuasUntuk(kode: KodeDriver, parameter: Record<string, unknown>): DefTuas[] {
  const n = (k: string) => Number(parameter[k] ?? 0);
  const rel = (b: number, f: number) => ({ min: Math.floor(b * (1 - f)), maks: Math.ceil(b * (1 + f)) });
  if (kode === 'gjp_trip') {
    return [
      { kunci: 'tripPerHari', label: 'Trip per hari', min: 0, maks: 20, langkah: 0.1, basis: n('tripPerHari'), satuan: 'angka' },
      { kunci: 'hargaJual', label: 'Harga jual (Rp/kg)', ...rel(n('hargaJual'), 0.15), langkah: 50, basis: n('hargaJual'), satuan: 'rupiah' },
      { kunci: 'terminCustomerHari', label: 'Termin customer (hari)', min: 0, maks: 30, langkah: 1, basis: n('terminCustomerHari'), satuan: 'hari' },
    ];
  }
  if (kode === 'winata_telur') {
    return [
      { kunci: 'hargaTelurPerKg', label: 'Harga telur (Rp/kg)', ...rel(n('hargaTelurPerKg'), 0.2), langkah: 50, basis: n('hargaTelurPerKg'), satuan: 'rupiah' },
      { kunci: 'hargaPakanPerKg', label: 'Harga pakan (Rp/kg)', ...rel(n('hargaPakanPerKg'), 0.15), langkah: 25, basis: n('hargaPakanPerKg'), satuan: 'rupiah' },
      { kunci: 'hdpPersen', label: 'HDP (%)', min: 60, maks: 95, langkah: 0.1, basis: n('hdpPersen'), satuan: 'persen' },
    ];
  }
  const kurs = n('kursX100');
  return [
    { kunci: 'volumePersen', label: 'Volume gas (%)', min: 50, maks: 150, langkah: 1, basis: 100, satuan: 'persen' },
    { kunci: 'kursX100', label: 'Kurs (Rp/USD)', min: Math.floor(kurs * 0.9), maks: Math.ceil(kurs * 1.1), langkah: 10_000, basis: kurs, satuan: 'kurs' },
    { kunci: 'keterlambatanTagihHari', label: 'Keterlambatan tagih (hari)', min: 0, maks: 30, langkah: 1, basis: n('keterlambatanTagihHari'), satuan: 'hari' },
  ];
}

/** Bangun DataLabPT[] dari IsiData (sudah disaring hak akses) + pandangan; input kas sama dengan yang dipakai pandangan. */
export function bangunDataLab(isi: IsiData, p: Pandangan): DataLabPT[] {
  const pencairan = pencairanKeEngine(isi);
  const kembali = kembaliKeEngine(isi);
  return p.pt.map((x) => {
    const id = x.pt.id;
    const versi = x.versi;
    const saldo = isi.saldoAwal.filter((s) => s.ptId === id).map((s) => {
      const r = isi.rekening.find((y) => y.id === s.rekeningId);
      return { rekeningId: s.rekeningId, nama: r?.namaTampil, bank: r?.bank, tanggal: s.tanggal, saldo: s.saldo, status: s.status };
    });
    const drv = versi ? isi.driver.find((d) => d.versiId === versi.id && d.ptId === id) ?? null : null;
    const petaKode: Record<string, string> = {};
    for (const k of isi.kategori.filter((k) => k.ptId === id && k.aktif)) petaKode[k.kode] = k.id;
    return {
      ptId: id, nama: x.pt.nama, saldoMinimum: x.pt.saldoMinimum,
      inputKas: {
        ptId: id, w1: p.w1, n: 13, hariIni: p.hariIni, saldo, saldoMinimum: x.pt.saldoMinimum,
        baris: barisDariKategori(isi, id), sel: selUntukJendela(isi, id, versi, p.w1), mutasi: mutasiKeEngine(isi, id),
        mingguTerkunci: isi.kunciMinggu.filter((k) => k.ptId === id).map((k) => k.minggu),
        pencairan: pencairan.filter((c) => c.ptId === id), kembali: kembali.filter((k) => k.ptId === id),
      },
      driver: drv ? { kode: drv.kode, parameter: drv.parameter } : null,
      petaKode,
    };
  });
}
