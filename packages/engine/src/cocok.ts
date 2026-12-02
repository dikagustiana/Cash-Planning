/**
 * Pencocokan mutasi rekening koran ke baris rencana.
 * Urutan: (1) aturan pola yang dipelajari dari koreksi manual, (2) nama lawan di keterangan,
 * (3) jumlah ±1% terhadap sel rencana minggu yang sama (satu sel dipakai sekali).
 * Tiap hasil membawa alasan yang bisa dibaca manusia.
 */
import type { Rupiah } from './uang';
import { indeksMinggu, type Tanggal } from './minggu';
import type { Arah, Baris } from './jenis';

export interface AturanCocok { id: string; pola: string; arah: Arah; barisId: string; bobot: number }
export interface MutasiCocok { id: string; tanggal: Tanggal; keterangan: string; jumlah: Rupiah }
export interface SelKandidat { barisId: string; minggu: Tanggal; nilai: Rupiah }
export interface HasilCocok { mutasiId: string; barisId: string | null; cara: 'aturan' | 'lawan' | 'jumlah' | null; alasan: string; aturanId?: string }

const BISING = new Set(['trf', 'trsf', 'transfer', 'tf', 'ke', 'dari', 'kr', 'db', 'cr', 'otomatis', 'ib', 'mcm', 'ibank', 'bif', 'via', 'ref', 'no', 'pt', 'cv', 'tbk', 'the', 'and', 'atm', 'byr', 'bayar', 'pembayaran', 'kliring', 'rtgs', 'skn', 'bi', 'fast', 'online']);

export function normalkan(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Pola dari keterangan: tiga kata bermakna pertama (tanpa angka & kata bising). */
export function usulPola(keterangan: string): string {
  const kata = normalkan(keterangan).split(' ').filter((k) => k.length >= 3 && !/\d/.test(k) && !BISING.has(k));
  return kata.slice(0, 3).join(' ');
}

/** Belajar dari koreksi: pola baru, atau bobot naik, atau pola yang sama dipindah ke baris baru. */
export function pelajari(aturan: readonly AturanCocok[], keterangan: string, jumlah: Rupiah, barisId: string, idBaru: () => string): { aturan: AturanCocok[]; berubah: AturanCocok | null } {
  const pola = usulPola(keterangan);
  if (pola.length < 3) return { aturan: [...aturan], berubah: null };
  const arah: Arah = jumlah >= 0 ? 'masuk' : 'keluar';
  const ada = aturan.find((a) => a.pola === pola && a.arah === arah);
  let berubah: AturanCocok;
  let hasil: AturanCocok[];
  if (!ada) {
    berubah = { id: idBaru(), pola, arah, barisId, bobot: 1 };
    hasil = [...aturan, berubah];
  } else if (ada.barisId === barisId) {
    berubah = { ...ada, bobot: ada.bobot + 1 };
    hasil = aturan.map((a) => (a.id === ada.id ? berubah : a));
  } else {
    berubah = { ...ada, barisId, bobot: 1 }; // koreksi menimpa pola lama
    hasil = aturan.map((a) => (a.id === ada.id ? berubah : a));
  }
  return { aturan: hasil, berubah };
}

export function cocokkan(
  mutasi: readonly MutasiCocok[],
  ctx: { aturan: readonly AturanCocok[]; baris: readonly Baris[]; rencana: readonly SelKandidat[]; w1: Tanggal; toleransiBps?: number },
): HasilCocok[] {
  const tol = ctx.toleransiBps ?? 100;
  const arahBaris = new Map(ctx.baris.map((b) => [b.id, b.arah]));
  const terpakai = new Set<number>();
  const aturanUrut = [...ctx.aturan].sort((a, b) => b.pola.length - a.pola.length || b.bobot - a.bobot);
  return mutasi.map((m) => {
    const arah: Arah = m.jumlah >= 0 ? 'masuk' : 'keluar';
    const ket = ' ' + normalkan(m.keterangan) + ' ';
    const a = aturanUrut.find((x) => x.arah === arah && arahBaris.get(x.barisId) === arah && ket.includes(' ' + x.pola + ' '));
    if (a) return { mutasiId: m.id, barisId: a.barisId, cara: 'aturan', alasan: `aturan "${a.pola}" (dipakai ${a.bobot}×)`, aturanId: a.id };
    const lawan = ctx.baris.filter((b) => b.arah === arah && b.lawanNama && normalkan(b.lawanNama).length >= 4 && ket.includes(' ' + normalkan(b.lawanNama) + ' '));
    if (lawan.length === 1) return { mutasiId: m.id, barisId: lawan[0]!.id, cara: 'lawan', alasan: `nama lawan "${lawan[0]!.lawanNama}" ada di keterangan` };
    const i = indeksMinggu(ctx.w1, m.tanggal);
    const besar = Math.abs(m.jumlah);
    const kand = ctx.rencana
      .map((s, idx) => ({ s, idx }))
      .filter(({ s, idx }) => !terpakai.has(idx) && arahBaris.get(s.barisId) === arah && indeksMinggu(ctx.w1, s.minggu) === i && s.nilai > 0
        && Math.abs(s.nilai - besar) * 10000 <= s.nilai * tol);
    if (kand.length === 1) {
      terpakai.add(kand[0]!.idx);
      return { mutasiId: m.id, barisId: kand[0]!.s.barisId, cara: 'jumlah', alasan: `jumlah ±${tol / 100}% dari rencana minggu ini (${kand[0]!.s.nilai})` };
    }
    return { mutasiId: m.id, barisId: null, cara: null, alasan: kand.length > 1 ? `${kand.length} sel rencana sama-sama cocok jumlahnya; pilih manual` : 'tidak ada aturan/lawan/jumlah yang cocok' };
  });
}
