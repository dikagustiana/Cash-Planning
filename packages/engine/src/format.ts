/** Format padat keuangan: rata kanan di layar, negatif dalam kurung, nol sebagai "-". */

const ribuan = (n: number) => Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');

export function rp(n: number | null | undefined): string {
  if (n === null || n === undefined) return '';
  if (n === 0) return '-';
  return n < 0 ? `(${ribuan(n)})` : ribuan(n);
}

/** Ringkas: 1.234.000.000 -> "1,23 M"; 830.000.000 -> "830 jt"; 12.500 -> "12,5 rb". */
export function rpRingkas(n: number | null | undefined): string {
  if (n === null || n === undefined) return '';
  if (n === 0) return '-';
  const a = Math.abs(n);
  let s: string;
  if (a >= 1e9) s = trim(a / 1e9, a >= 1e11 ? 0 : a >= 1e10 ? 1 : 2) + ' M';
  else if (a >= 1e6) s = trim(a / 1e6, a >= 1e8 ? 0 : 1) + ' jt';
  else if (a >= 1e3) s = trim(a / 1e3, 1) + ' rb';
  else s = String(a);
  return n < 0 ? `(${s})` : s;
}

function trim(x: number, d: number): string {
  const f = x.toFixed(d);
  const t = d > 0 ? f.replace(/\.?0+$/, '') : f;
  return t.replace('.', ',');
}

export function persen(x: number | null | undefined, d = 1): string {
  if (x === null || x === undefined || !Number.isFinite(x)) return '-';
  return trim(x * 100, d) + '%';
}
