/**
 * Pengurai angka rekening koran / laporan Accurate (format Indonesia & Inggris).
 * Hasil selalu rupiah bulat (setengah menjauhi nol); teks tak terbaca -> null.
 */
import { bulatkan } from '../uang';

export function uraiAngka(s: string): number | null {
  let t = (s ?? '').trim();
  if (t === '') return null;
  let negatif = false;

  // Kurung = negatif.
  const kurung = /^\((.*)\)$/.exec(t);
  if (kurung) {
    negatif = true;
    t = (kurung[1] ?? '').trim();
  }
  // Akhiran DB/D = negatif, CR/K = positif.
  const akhiran = /\s*(db|cr|d|k)$/i.exec(t);
  if (akhiran) {
    const a = (akhiran[1] ?? '').toLowerCase();
    if (a === 'db' || a === 'd') negatif = true;
    t = t.slice(0, t.length - akhiran[0].length).trim();
  }
  // Tanda di depan / belakang.
  if (t.startsWith('-')) {
    negatif = true;
    t = t.slice(1).trim();
  } else if (t.startsWith('+')) {
    t = t.slice(1).trim();
  }
  if (t.endsWith('-')) {
    negatif = true;
    t = t.slice(0, -1).trim();
  }
  t = t.replace(/^rp\.?\s*/i, '');
  if (!/^[\d.,]*\d[\d.,]*$/.test(t)) return null;

  const nTitik = (t.match(/\./g) ?? []).length;
  const nKoma = (t.match(/,/g) ?? []).length;
  let angka: string;
  if (nTitik > 0 && nKoma > 0) {
    // Yang terakhir adalah desimal.
    const desimal = t.lastIndexOf('.') > t.lastIndexOf(',') ? '.' : ',';
    const ribuan = desimal === '.' ? ',' : '.';
    angka = t.split(ribuan).join('').replace(desimal, '.');
  } else if (nTitik > 0 || nKoma > 0) {
    const sep = nTitik > 0 ? '.' : ',';
    const n = nTitik > 0 ? nTitik : nKoma;
    if (n > 1) {
      angka = t.split(sep).join('');
    } else {
      const [depan = '', belakang = ''] = t.split(sep);
      const ribuan = belakang.length === 3 && depan !== '' && depan !== '0';
      angka = ribuan ? depan + belakang : `${depan === '' ? '0' : depan}.${belakang === '' ? '0' : belakang}`;
    }
  } else {
    angka = t;
  }
  if (!/^\d+(\.\d+)?$/.test(angka)) return null;
  const v = Number(angka);
  if (!Number.isFinite(v)) return null;
  const r = bulatkan(negatif ? -v : v);
  return r;
}
