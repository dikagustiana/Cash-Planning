/**
 * Skor akurasi proyeksi: MAPE tertimbang (Σ|r-a| / Σ|a|) dan bias optimis.
 * Bias optimis positif = rencana lebih indah dari kenyataan
 * (masuk direncanakan lebih besar, atau keluar direncanakan lebih kecil).
 */
import type { Rupiah } from './uang';
import type { Arah } from './jenis';

export interface PasanganAkurasi {
  ptId: string;
  barisId: string;
  namaBaris?: string;
  kelompok: string;
  arah: Arah;
  pemilik?: string | null;
  minggu: string;
  rencana: Rupiah;
  aktual: Rupiah;
}

export interface Skor {
  n: number;
  mape: number | null;
  biasOptimis: number | null;
  totalAktual: Rupiah;
  totalSelisihMutlak: Rupiah;
  skor: number | null; // 0..100 = max(0, 100 - MAPE%)
}

export function skorAkurasi(ps: readonly PasanganAkurasi[]): Skor {
  let sa = 0, sd = 0, sb = 0, sr = 0;
  for (const p of ps) {
    sa += Math.abs(p.aktual);
    sr += Math.abs(p.rencana);
    sd += Math.abs(p.rencana - p.aktual);
    sb += p.arah === 'masuk' ? p.rencana - p.aktual : p.aktual - p.rencana;
  }
  // Bila aktual nol semua tapi rencana tidak (direncanakan, tidak pernah terjadi): meleset 100%,
  // bias dihitung terhadap rencana (P2 #11) — jangan disembunyikan sebagai "tidak ada data".
  const penyebut = sa > 0 ? sa : sr;
  const mape = penyebut > 0 ? Math.min(sd / penyebut, sa > 0 ? Infinity : 1) : ps.length > 0 ? 0 : null;
  return {
    n: ps.length, mape, biasOptimis: penyebut > 0 ? sb / penyebut : ps.length > 0 ? 0 : null, totalAktual: sa, totalSelisihMutlak: sd,
    skor: mape === null ? null : Math.max(0, Math.round(100 - mape * 100)),
  };
}

export function skorPer(ps: readonly PasanganAkurasi[], kunci: (p: PasanganAkurasi) => string): Record<string, Skor> {
  const g = new Map<string, PasanganAkurasi[]>();
  for (const p of ps) { const k = kunci(p); g.set(k, [...(g.get(k) ?? []), p]); }
  return Object.fromEntries([...g].map(([k, v]) => [k, skorAkurasi(v)]));
}

export interface PolaMeleset {
  kunci: string;
  arah: 'optimis' | 'pesimis';
  mingguSearah: number;
  dariMinggu: number;
  rataBias: number;
  kalimat: string;
}

/**
 * Pola meleset: dalam `jendela` minggu terakhir, bila >= `minMinggu` minggu biasnya searah dan
 * |bias| > ambang -> pola. Kunci bawaan: PT + kelompok.
 */
export function polaMeleset(
  ps: readonly PasanganAkurasi[],
  opsi: { jendela?: number; minMinggu?: number; ambang?: number; kunci?: (p: PasanganAkurasi) => string; label?: (k: string) => string } = {},
): PolaMeleset[] {
  const jendela = opsi.jendela ?? 4, minMinggu = opsi.minMinggu ?? 3, ambang = opsi.ambang ?? 0.1;
  const kunci = opsi.kunci ?? ((p) => `${p.ptId}·${p.kelompok}`);
  const g = new Map<string, Map<string, PasanganAkurasi[]>>();
  for (const p of ps) {
    const k = kunci(p);
    const m = g.get(k) ?? new Map();
    m.set(p.minggu, [...(m.get(p.minggu) ?? []), p]);
    g.set(k, m);
  }
  const hasil: PolaMeleset[] = [];
  for (const [k, perMinggu] of g) {
    const minggu = [...perMinggu.keys()].sort().slice(-jendela);
    const bias = minggu.map((m) => skorAkurasi(perMinggu.get(m)!).biasOptimis).filter((b): b is number => b !== null);
    const opt = bias.filter((b) => b > ambang).length;
    const pes = bias.filter((b) => b < -ambang).length;
    const label = opsi.label ? opsi.label(k) : k;
    if (opt >= minMinggu || pes >= minMinggu) {
      const arah = opt >= minMinggu ? 'optimis' : 'pesimis';
      const pilih = bias.filter((b) => (arah === 'optimis' ? b > ambang : b < -ambang));
      const rata = pilih.reduce((a, b) => a + b, 0) / pilih.length;
      hasil.push({
        kunci: k, arah, mingguSearah: pilih.length, dariMinggu: minggu.length, rataBias: rata,
        kalimat: `${label}: terlalu ${arah} ${pilih.length} dari ${minggu.length} minggu terakhir (rata-rata ${Math.round(Math.abs(rata) * 100)}%)`,
      });
    }
  }
  return hasil.sort((a, b) => Math.abs(b.rataBias) - Math.abs(a.rataBias));
}
