/** Jadwal utang dan DSCR bergulir. */
import { bagiBulat, pastikanRupiah, type Rupiah } from './uang';
import { keHari, tambahHari, type Tanggal, indeksMinggu } from './minggu';
import type { HasilKasPT } from './kas';
import type { Kelompok } from './jenis';

export interface AngsuranJadwal { tanggal: Tanggal; pokok: Rupiah; bunga: Rupiah; sisa: Rupiah }

export function tambahBulan(t: Tanggal, n: number): Tanggal {
  const [y, m, d] = t.split('-').map(Number) as [number, number, number];
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12), nm = (total % 12) + 1;
  const akhir = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return `${ny}-${String(nm).padStart(2, '0')}-${String(Math.min(d, akhir)).padStart(2, '0')}`;
}

/** Pokok tetap bulanan; bunga = sisa × bps / 12 / 10.000 (dibulatkan); angsuran terakhir menyerap sisa pembulatan. */
export function jadwalPokokTetap(p: { saldo: Rupiah; bungaBps: number; bayarPertama: Tanggal; tenorBulan: number }): AngsuranJadwal[] {
  pastikanRupiah(p.saldo);
  const pokok = Number(bagiBulat(BigInt(p.saldo), BigInt(p.tenorBulan)));
  let sisa = p.saldo;
  const out: AngsuranJadwal[] = [];
  for (let i = 0; i < p.tenorBulan; i++) {
    const bunga = Number(bagiBulat(BigInt(sisa) * BigInt(p.bungaBps), 120000n));
    const pk = i === p.tenorBulan - 1 ? sisa : Math.min(pokok, sisa);
    sisa -= pk;
    out.push({ tanggal: tambahBulan(p.bayarPertama, i), pokok: pk, bunga, sisa });
  }
  return out;
}

/** Anuitas bulanan (angsuran tetap); pokok = angsuran - bunga; angsuran terakhir menyerap sisa. */
export function jadwalAnuitas(p: { saldo: Rupiah; bungaBps: number; bayarPertama: Tanggal; tenorBulan: number }): AngsuranJadwal[] {
  const r = p.bungaBps / 10000 / 12;
  const angsuran = r === 0 ? p.saldo / p.tenorBulan : (p.saldo * r) / (1 - Math.pow(1 + r, -p.tenorBulan));
  let sisa = p.saldo;
  const out: AngsuranJadwal[] = [];
  for (let i = 0; i < p.tenorBulan; i++) {
    const bunga = Number(bagiBulat(BigInt(sisa) * BigInt(p.bungaBps), 120000n));
    const pk = i === p.tenorBulan - 1 ? sisa : Math.min(sisa, Math.round(angsuran) - bunga);
    sisa -= pk;
    out.push({ tanggal: tambahBulan(p.bayarPertama, i), pokok: pk, bunga, sisa });
  }
  return out;
}

/** Jadwal -> jumlah pokok & bunga per minggu (13 minggu). */
export function jadwalKeMinggu(j: readonly { tanggal: Tanggal; pokok: Rupiah; bunga: Rupiah }[], w1: Tanggal, n = 13) {
  const pokok = new Array<Rupiah>(n).fill(0), bunga = new Array<Rupiah>(n).fill(0);
  for (const a of j) {
    const i = indeksMinggu(w1, a.tanggal);
    if (i >= 0 && i < n) { pokok[i]! += a.pokok; bunga[i]! += a.bunga; }
  }
  return { pokok, bunga };
}

const BUKAN_OPERASI: ReadonlySet<Kelompok> = new Set<Kelompok>([
  'cicilan_pokok', 'cicilan_bunga', 'antarperusahaan', 'dana_pusat_masuk', 'dana_pusat_kembali', 'pindah_buku',
]);

export interface HasilDSCR {
  operasi: Rupiah[];
  layanan: Rupiah[];
  total: number | null;
  bergulir: (number | null)[];
  minimumBergulir: number | null;
  langgar: boolean | null;
}

/**
 * DSCR = arus kas operasi / layanan utang (pokok + bunga), dari lintasan dasar.
 * Operasi = semua baris kecuali pembiayaan, antarperusahaan, Dana Pusat, pindah buku.
 * Bergulir: jendela maju `jendela` minggu (w..w+jendela-1).
 */
export function dscr(h: HasilKasPT, opsi: { jendela?: number; ambang?: number | null } = {}): HasilDSCR {
  const n = h.minggu.length, jendela = opsi.jendela ?? 4;
  const operasi = new Array<Rupiah>(n).fill(0), layanan = new Array<Rupiah>(n).fill(0);
  for (const bh of h.baris) {
    const k = bh.baris.kelompok;
    const t = bh.baris.arah === 'masuk' ? 1 : -1;
    bh.sel.forEach((s, i) => {
      if (k === 'cicilan_pokok' || k === 'cicilan_bunga') layanan[i]! += -t * s.nilai;
      else if (!BUKAN_OPERASI.has(k) && bh.baris.lawanJenis !== 'pt_grup') operasi[i]! += t * s.nilai;
    });
  }
  const sum = (a: Rupiah[], i: number, j: number) => a.slice(i, j).reduce((x, y) => x + y, 0);
  const totLay = sum(layanan, 0, n);
  const total = totLay > 0 ? sum(operasi, 0, n) / totLay : null;
  const bergulir = h.minggu.map((_, i) => {
    if (i + jendela > n) return null;
    const l = sum(layanan, i, i + jendela);
    return l > 0 ? sum(operasi, i, i + jendela) / l : null;
  });
  const ada = bergulir.filter((x): x is number => x !== null);
  const minimumBergulir = ada.length ? Math.min(...ada) : null;
  const ambang = opsi.ambang ?? null;
  return { operasi, layanan, total, bergulir, minimumBergulir, langgar: ambang === null || total === null ? null : total < ambang || (minimumBergulir ?? Infinity) < ambang };
}

export function umurHari(dari: Tanggal, sampai: Tanggal): number {
  return keHari(sampai) - keHari(dari);
}
export { tambahHari };
