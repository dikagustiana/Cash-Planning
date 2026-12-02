/** Cermin aturan RLS (supabase/migrations/0006, 0009) untuk mode demo & untuk menyembunyikan tombol. */
import type { Anggota } from '@kas/data';

export const isPemilik = (a: Anggota) => a.aktif && a.peran === 'pemilik';
export const isGrup = (a: Anggota) => a.aktif && (a.peran === 'pemilik' || a.peran === 'kontroler');

export function bolehBacaPt(a: Anggota, pt: string | null): boolean {
  if (!a.aktif) return false;
  if (a.peran === 'pemilik' || a.peran === 'kontroler') return true;
  if (pt === null || pt === 'PUSAT') return false;
  return a.ptIds.includes(pt);
}

export function bolehTulisPt(a: Anggota, pt: string): boolean {
  if (!a.aktif) return false;
  if (a.peran === 'pemilik') return true;
  return a.peran === 'keuangan_pt' && pt !== 'PUSAT' && a.ptIds.includes(pt);
}

export function bolehKerjaPt(a: Anggota, pt: string | null): boolean {
  return isGrup(a) || (pt !== null && bolehTulisPt(a, pt));
}

export const NAMA_PERAN: Record<Anggota['peran'], string> = {
  pemilik: 'Pemilik',
  kontroler: 'Kontroler grup',
  keuangan_pt: 'Keuangan PT',
  pengamat: 'Pengamat',
};
