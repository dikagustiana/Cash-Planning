'use server';
import type { BentukDana } from '@kas/data';
import { jalankan, type HasilAksi } from '@/lib/aksi';

export interface HasilSimpan extends HasilAksi { id?: string }

/** Simpan skenario Lab (tuas + alokasi) beserta ringkasan hasilnya. Hanya pemilik/kontroler (ditegakkan SumberData). */
export async function simpanSkenarioAksi(nama: string, data: unknown, ringkasan: unknown): Promise<HasilSimpan> {
  const bersih = nama.trim();
  let id: string | undefined;
  const h = await jalankan(async (s) => {
    if (bersih.length < 2) throw new Error('nama skenario minimal 2 huruf');
    id = await s.simpanSkenario(bersih, data, ringkasan);
    return `Skenario "${bersih}" tersimpan.`;
  }, ['/lab']);
  return { ...h, id: h.ok ? id : undefined };
}

export interface UsulanLab {
  ptId: string; jumlah: number; minggu: string; bentuk: BentukDana; bungaBps: number; alasan: string; skenarioId: string | null;
}

/** Jadikan alokasi Lab usulan pencairan (satu per PT per minggu). Persetujuan tetap di layar Dana Pusat. */
export async function usulkanDariLab(daftar: UsulanLab[]): Promise<HasilAksi> {
  return jalankan(async (s) => {
    if (daftar.length === 0) throw new Error('tidak ada alokasi untuk diusulkan');
    for (const u of daftar) await s.usulPencairan({ ...u, jatuhTempo: null });
    return `${daftar.length} usulan pencairan dibuat (menunggu persetujuan Pemilik di Dana Pusat).`;
  }, ['/lab', '/dana-pusat', '/']);
}
