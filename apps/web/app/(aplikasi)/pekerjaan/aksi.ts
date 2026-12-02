'use server';
import type { StatusKerja } from '@kas/data';
import { jalankan, type HasilAksi } from '@/lib/aksi';

const REVALIDASI = ['/pekerjaan', '/'];
const teks = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
const ptDari = (fd: FormData) => teks(fd, 'ptId') || null;
const tanggalAtauNull = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

export async function tambahKerja(_p: HasilAksi | null, fd: FormData): Promise<HasilAksi> {
  const judul = teks(fd, 'judul');
  if (!judul) return { ok: false, pesan: 'Judul wajib diisi.' };
  return jalankan(async (s) => {
    await s.tambahPekerjaan({ ptId: ptDari(fd), judul, jenis: 'manual', pic: teks(fd, 'pic') || null, tenggat: tanggalAtauNull(teks(fd, 'tenggat')), rincian: teks(fd, 'rincian') || null });
    return 'Pekerjaan ditambahkan.';
  }, REVALIDASI);
}

export async function ubahRincianKerja(_p: HasilAksi | null, fd: FormData): Promise<HasilAksi> {
  const id = teks(fd, 'id');
  return jalankan(async (s) => {
    await s.ubahPekerjaan(id, { pic: teks(fd, 'pic') || null, tenggat: tanggalAtauNull(teks(fd, 'tenggat')) });
  }, REVALIDASI);
}

export async function ubahStatusKerja(_p: HasilAksi | null, fd: FormData): Promise<HasilAksi> {
  const id = teks(fd, 'id');
  const status = teks(fd, 'status') as StatusKerja;
  if (!['proses', 'batal', 'terbuka'].includes(status)) return { ok: false, pesan: 'Status tidak dikenal.' };
  return jalankan(async (s) => { await s.ubahPekerjaan(id, { status }); }, REVALIDASI);
}

/** Tutup pekerjaan. Tanpa berkas tetap dikirim agar sumber data yang menolak ("bukti wajib"). */
export async function tutupKerja(_p: HasilAksi | null, fd: FormData): Promise<HasilAksi> {
  const id = teks(fd, 'id');
  const ptId = ptDari(fd);
  const berkas = fd.get('berkas');
  return jalankan(async (s) => {
    if (berkas instanceof File && berkas.size > 0) {
      const namaAman = berkas.name.replace(/[^A-Za-z0-9._-]/g, '_').slice(-80) || 'bukti';
      const path = await s.unggah('bukti', `${ptId ?? 'PUSAT'}/pekerjaan/${id}-${namaAman}`, new Uint8Array(await berkas.arrayBuffer()), berkas.type || 'application/octet-stream');
      await s.ubahPekerjaan(id, { status: 'selesai', buktiPath: path });
    } else {
      await s.ubahPekerjaan(id, { status: 'selesai' });
    }
    return 'Pekerjaan ditutup dengan bukti.';
  }, REVALIDASI);
}
