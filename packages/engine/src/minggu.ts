/**
 * Minggu Senin-Minggu. Tanggal disimpan string ISO "YYYY-MM-DD", dihitung di UTC
 * supaya tidak bergeser zona waktu.
 */

export type Tanggal = string;

const MS_HARI = 86_400_000;

export function keHari(t: Tanggal): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) throw new RangeError(`tanggal tidak sah: ${t}`);
  const ms = Date.parse(t + 'T00:00:00Z');
  if (Number.isNaN(ms)) throw new RangeError(`tanggal tidak sah: ${t}`);
  return Math.round(ms / MS_HARI);
}

export function dariHari(h: number): Tanggal {
  return new Date(h * MS_HARI).toISOString().slice(0, 10);
}

export function tambahHari(t: Tanggal, n: number): Tanggal {
  return dariHari(keHari(t) + n);
}

export function selisihHari(a: Tanggal, b: Tanggal): number {
  return keHari(a) - keHari(b);
}

/** 1 = Senin ... 7 = Minggu */
export function hariIso(t: Tanggal): number {
  const d = new Date(keHari(t) * MS_HARI).getUTCDay();
  return d === 0 ? 7 : d;
}

export function seninDari(t: Tanggal): Tanggal {
  return tambahHari(t, 1 - hariIso(t));
}

export function adalahSenin(t: Tanggal): boolean {
  return hariIso(t) === 1;
}

export function daftarMinggu(w1: Tanggal, n = 13): Tanggal[] {
  if (!adalahSenin(w1)) throw new RangeError(`W1 harus Senin: ${w1}`);
  return Array.from({ length: n }, (_, i) => tambahHari(w1, 7 * i));
}

/** Indeks minggu (0 = W1) untuk tanggal t; bisa negatif atau >= n. */
export function indeksMinggu(w1: Tanggal, t: Tanggal): number {
  return Math.floor(selisihHari(t, w1) / 7);
}

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'];

export function labelTanggal(t: Tanggal): string {
  const [y, m, d] = t.split('-');
  return `${Number(d)} ${BULAN[Number(m) - 1]}${y ? '' : ''}`;
}

export function labelTanggalPanjang(t: Tanggal): string {
  const [y, m, d] = t.split('-');
  return `${Number(d)} ${BULAN[Number(m) - 1]} ${y}`;
}
