/**
 * Pengurai tanggal rekening koran. Format Indonesia d/m/y (bukan m/d/y).
 * Hasil 'YYYY-MM-DD' atau null bila tidak terbaca / tidak sah.
 */

const BULAN: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7,
  agu: 8, agt: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12,
};

function susun(y: number, m: number, d: number): string | null {
  if (!Number.isInteger(y) || y < 1900 || y > 2200) return null;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function uraiTanggal(s: string, tahunBawaan?: number): string | null {
  // Buang jam di belakang tanggal.
  const t = (s ?? '').trim().replace(/[ T]\d{1,2}:\d{2}(:\d{2})?.*$/, '').trim();
  if (t === '') return null;
  let m: RegExpExecArray | null;

  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t))) {
    return susun(Number(m[1]), Number(m[2]), Number(m[3]));
  }
  if ((m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(t))) {
    return susun(Number(m[3]), Number(m[2]), Number(m[1]));
  }
  if ((m = /^(\d{1,2})[/-](\d{1,2})$/.exec(t))) {
    if (tahunBawaan === undefined) return null;
    return susun(tahunBawaan, Number(m[2]), Number(m[1]));
  }
  if ((m = /^(\d{1,2})[ /-]+([A-Za-z]{3,9})\.?[ /,-]+(\d{4})$/.exec(t))) {
    const bln = BULAN[(m[2] ?? '').slice(0, 3).toLowerCase()];
    if (bln === undefined) return null;
    return susun(Number(m[3]), bln, Number(m[1]));
  }
  return null;
}
