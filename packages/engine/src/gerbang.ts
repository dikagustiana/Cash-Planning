/** Cermin TS dari privat.periksa_gerbang (SQL) untuk mode demo & pratinjau. Aturan harus sama. */
import { keHari, seninDari, type Tanggal } from './minggu';

export type KodeGerbang = 'g1_rekening_koran' | 'g2_aktual_cocok' | 'g3_tanpa_keluar_terkait' | 'g4_aging_ar' | 'g5_pertanyaan';
export interface Gerbang { kode: KodeGerbang; aktif: boolean; parameter: Record<string, unknown> }
export interface HasilGerbang { kode: KodeGerbang; lulus: boolean; rincian: string }

export const NAMA_GERBANG: Record<KodeGerbang, string> = {
  g1_rekening_koran: 'Rekening koran ≤7 hari (hasil impor)',
  g2_aktual_cocok: 'Aktual minggu lalu ≥80% dicocokkan',
  g3_tanpa_keluar_terkait: 'Tidak ada keluar ke pihak terkait tanpa izin (14 hari)',
  g4_aging_ar: 'Aging AR ≤7 hari',
  g5_pertanyaan: 'Pertanyaan kunci dijawab',
};

export interface DataGerbang {
  hariIni: Tanggal;
  /** tanggal rekening koran hasil impor terakhir per rekening aktif non-kas (null = belum ada) */
  rekeningKoran: (Tanggal | null)[];
  mutasi: { tanggal: Tanggal; cocok: boolean; keluarTerkaitTanpaIzin: boolean }[];
  agingTerakhir: Tanggal | null;
  jawaban: Record<string, string | null | undefined>;
}

const num = (p: Record<string, unknown>, k: string, d: number) => (typeof p[k] === 'number' ? (p[k] as number) : d);

export function periksaGerbang(gerbang: readonly Gerbang[], d: DataGerbang): HasilGerbang[] {
  const hari = keHari(d.hariIni);
  const senin = keHari(seninDari(d.hariIni));
  return [...gerbang].filter((g) => g.aktif).sort((a, b) => a.kode.localeCompare(b.kode)).map((g) => {
    const p = g.parameter ?? {};
    switch (g.kode) {
      case 'g1_rekening_koran': {
        const ada = d.rekeningKoran.length > 0 && d.rekeningKoran.every((t) => t !== null);
        const tertua = ada ? (d.rekeningKoran as Tanggal[]).reduce((a, b) => (a < b ? a : b)) : null;
        const lulus = tertua !== null && keHari(tertua) >= hari - num(p, 'maks_hari', 7);
        return { kode: g.kode, lulus, rincian: tertua ? `rekening koran tertua ${tertua}` : 'ada rekening tanpa rekening koran hasil impor' };
      }
      case 'g2_aktual_cocok': {
        const ml = d.mutasi.filter((m) => keHari(m.tanggal) >= senin - 7 && keHari(m.tanggal) < senin);
        const c = ml.filter((m) => m.cocok).length;
        return { kode: g.kode, lulus: ml.length > 0 && c * 100 >= ml.length * num(p, 'min_persen', 80), rincian: `${c} dari ${ml.length} mutasi minggu lalu cocok` };
      }
      case 'g3_tanpa_keluar_terkait': {
        const x = d.mutasi.filter((m) => m.keluarTerkaitTanpaIzin && keHari(m.tanggal) >= hari - num(p, 'hari', 14)).length;
        return { kode: g.kode, lulus: x === 0, rincian: `${x} keluar ke pihak terkait tanpa persetujuan` };
      }
      case 'g4_aging_ar': {
        const lulus = d.agingTerakhir !== null && keHari(d.agingTerakhir) >= hari - num(p, 'maks_hari', 7);
        return { kode: g.kode, lulus, rincian: d.agingTerakhir ? `aging terakhir ${d.agingTerakhir}` : 'aging AR belum pernah dikirim' };
      }
      case 'g5_pertanyaan': {
        const k = String(p.kunci ?? '');
        const j = d.jawaban[k];
        const lulus = !!j && j.trim().length > 0;
        return { kode: g.kode, lulus, rincian: `${String(p.pertanyaan ?? k)}: ${lulus ? j : 'belum dijawab'}` };
      }
    }
  });
}
