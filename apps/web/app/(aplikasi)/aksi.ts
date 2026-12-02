'use server';
import { JENIS_OTOMATIS } from '@kas/engine';
import { jalankan, type HasilAksi } from '@/lib/aksi';
import { bangunPandangan } from '@/lib/pandangan';

/** Bangkitkan pekerjaan dari data lalu sinkronkan (tidak menggandakan, tutup otomatis yang beres). */
export async function sinkronSemua(_p: HasilAksi | null): Promise<HasilAksi> {
  return jalankan(async (s) => {
    const isi = await s.muat();
    const p = bangunPandangan(isi, s.hariIni());
    const kelompok = new Map<string | null, typeof p.pekerjaanBaru>();
    for (const k of p.pekerjaanBaru) kelompok.set(k.ptId, [...(kelompok.get(k.ptId) ?? []), k]);
    for (const pt of [null, ...isi.pt.map((x) => x.id)]) if (!kelompok.has(pt)) kelompok.set(pt, []);
    let dibuat = 0, diperbarui = 0, ditutup = 0;
    for (const [pt, daftar] of kelompok) {
      const h = await s.sinkronPekerjaan(pt, daftar, JENIS_OTOMATIS);
      dibuat += h.dibuat; diperbarui += h.diperbarui; ditutup += h.ditutup;
    }
    return `${dibuat} baru, ${diperbarui} diperbarui, ${ditutup} ditutup otomatis`;
  }, ['/']);
}
