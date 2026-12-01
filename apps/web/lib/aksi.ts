/** Pembungkus server action: galat aturan/akses jadi pesan untuk layar, bukan halaman galat. */
import 'server-only';
import { revalidatePath } from 'next/cache';
import { GalatAkses, GalatAturan, type SumberData } from './sumber/jenis';
import { wajibSumber } from './sesi';

export interface HasilAksi { ok: boolean; pesan: string }

export async function jalankan(fn: (s: SumberData) => Promise<string | void>, revalidasi: string[] = ['/']): Promise<HasilAksi> {
  try {
    const s = await wajibSumber();
    const pesan = (await fn(s)) ?? 'Tersimpan.';
    for (const p of revalidasi) revalidatePath(p, 'layout');
    return { ok: true, pesan };
  } catch (e) {
    if (e instanceof GalatAkses) return { ok: false, pesan: `Ditolak: ${e.message}` };
    if (e instanceof GalatAturan) return { ok: false, pesan: e.message };
    if (e && typeof e === 'object' && 'digest' in e) throw e; // redirect/notFound Next
    return { ok: false, pesan: `Galat: ${(e as Error).message}` };
  }
}

/** Angka rupiah dari isian formulir: "1.500.000", "1,5 M", "830 jt", "250rb". Tidak sah -> null. */
export function angkaFormulir(v: FormDataEntryValue | null): number | null {
  if (v === null) return null;
  const t = String(v).trim().toLowerCase().replace(/^rp\.?\s*/, '');
  if (!t) return null;
  const m = /^(-?[\d.,]+)\s*(m|miliar|jt|juta|rb|ribu)?$/.exec(t);
  if (!m) return null;
  const pengali = m[2]?.startsWith('m') ? 1e9 : m[2] === 'jt' || m[2] === 'juta' ? 1e6 : m[2] === 'rb' || m[2] === 'ribu' ? 1e3 : 1;
  let s = m[1]!;
  if (pengali > 1) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(/[.,]/g, '');
  const n = Math.round(Number(s) * pengali);
  return Number.isSafeInteger(n) ? n : null;
}
