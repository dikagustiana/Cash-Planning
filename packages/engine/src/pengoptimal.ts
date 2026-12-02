/**
 * Pengoptimal alokasi Dana Pusat — tertutup, bukan coba-coba.
 *
 * Untuk satu PT dengan lintasan saldo s[w] (tanpa injeksi baru) dan saldo minimum M:
 * injeksi kumulatif C[w] harus >= kekurangan k[w] = max(0, M - s[w]) di tiap minggu,
 * dan C tidak boleh turun (dana yang sudah masuk tidak hilang). Kumulatif minimum adalah
 * maksimum berjalan dari k; injeksi minggu w = C[w] - C[w-1]. Ini tepat dan minimal.
 */
import { bulatKeAtas, type Rupiah } from './uang';

export function injeksiMinimum(saldo: readonly Rupiah[], minimum: Rupiah, kelipatan: Rupiah = 0): Rupiah[] {
  let maks = 0;
  let sebelum = 0;
  return saldo.map((s) => {
    const kurang = Math.max(0, minimum - s);
    maks = Math.max(maks, bulatKeAtas(kurang, kelipatan));
    const inj = maks - sebelum;
    sebelum = maks;
    return inj;
  });
}

export interface KebutuhanPT {
  ptId: string;
  /** injeksi minimum per minggu (hasil injeksiMinimum) */
  injeksi: Rupiah[];
  /** rupiah laba kotor tambahan per rupiah dana (0 bila dana hanya menutup defisit) */
  labaPerDana: number;
  /** urutan keselamatan bila laba per dana sama (kecil = lebih dulu) */
  urutan?: number;
}

export interface HasilAlokasi {
  perPT: Record<string, { dialokasi: Rupiah[]; total: Rupiah; kurang: Rupiah }>;
  total: Rupiah;
  sisa: Rupiah;
  cukup: boolean;
}

/**
 * Alokasi grup: bila Σ kebutuhan <= tersedia, semua dipenuhi. Bila tidak, kebutuhan dipenuhi
 * minggu demi minggu (yang paling dulu merah dilayani dulu), dan dalam minggu yang sama menurut
 * labaPerDana menurun lalu urutan. Kekurangan dilaporkan per PT, tidak disembunyikan.
 */
export function alokasiGrup(kebutuhan: KebutuhanPT[], tersedia: Rupiah): HasilAlokasi {
  const n = Math.max(0, ...kebutuhan.map((k) => k.injeksi.length));
  const perPT: HasilAlokasi['perPT'] = {};
  for (const k of kebutuhan) perPT[k.ptId] = { dialokasi: new Array(n).fill(0), total: 0, kurang: 0 };
  let sisa = tersedia;
  const urut = [...kebutuhan].sort((a, b) => b.labaPerDana - a.labaPerDana || (a.urutan ?? 0) - (b.urutan ?? 0));
  for (let w = 0; w < n; w++) {
    for (const k of urut) {
      const butuh = k.injeksi[w] ?? 0;
      const beri = Math.min(butuh, Math.max(0, sisa));
      const p = perPT[k.ptId]!;
      p.dialokasi[w] = beri;
      p.total += beri;
      p.kurang += butuh - beri;
      sisa -= beri;
    }
  }
  const total = Object.values(perPT).reduce((t, p) => t + p.total, 0);
  return { perPT, total, sisa, cukup: Object.values(perPT).every((p) => p.kurang === 0) };
}
