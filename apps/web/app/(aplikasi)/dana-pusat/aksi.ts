'use server';
import { jalankan, angkaFormulir, type HasilAksi } from '@/lib/aksi';
import { konteks } from '@/lib/sesi';
import { GalatAturan } from '@/lib/sumber/jenis';
import type { BentukDana } from '@kas/data';

const LAYAR = 'dana-pusat';
const REVALIDASI = ['/dana-pusat', '/'];
type Prev = HasilAksi | null;

const teks = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
const tgl = (fd: FormData, k: string): string | null => {
  const t = teks(fd, k);
  if (!t) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) throw new GalatAturan(`tanggal "${t}" tidak sah`);
  return t;
};
const wajibTgl = (fd: FormData, k: string, nama: string) => {
  const t = tgl(fd, k);
  if (!t) throw new GalatAturan(`${nama} wajib diisi`);
  return t;
};
const wajibRp = (fd: FormData, k: string, nama: string) => {
  const n = angkaFormulir(fd.get(k));
  if (n === null) throw new GalatAturan(`${nama} tidak sah (contoh: 600 jt atau 1.500.000.000)`);
  return n;
};
const BENTUK: BentukDana[] = ['pinjaman_pemegang_saham', 'pinjaman_antarperusahaan', 'setoran_modal'];

export async function usulkan(_p: Prev, fd: FormData): Promise<HasilAksi> {
  return jalankan(async (s) => {
    const bentuk = teks(fd, 'bentuk') as BentukDana;
    if (!BENTUK.includes(bentuk)) throw new GalatAturan('bentuk dana tidak sah');
    const bungaPersen = Number(teks(fd, 'bunga').replace(',', '.') || '0');
    if (!Number.isFinite(bungaPersen) || bungaPersen < 0) throw new GalatAturan('bunga tidak sah');
    const ptId = teks(fd, 'pt');
    if (!ptId) throw new GalatAturan('PT wajib dipilih');
    await s.usulPencairan({
      ptId, jumlah: wajibRp(fd, 'jumlah', 'Jumlah'), minggu: wajibTgl(fd, 'minggu', 'Minggu'), bentuk,
      bungaBps: Math.round(bungaPersen * 100), jatuhTempo: tgl(fd, 'jatuhTempo'), alasan: teks(fd, 'alasan'),
    }, await konteks(LAYAR));
    return 'Usulan pencairan diajukan.';
  }, REVALIDASI);
}

export async function setujui(_p: Prev, fd: FormData): Promise<HasilAksi> {
  return jalankan(async (s) => {
    const alasan = teks(fd, 'alasan');
    await s.setujuiPencairan(teks(fd, 'id'), teks(fd, 'versiId'), alasan || null, await konteks(LAYAR));
    return 'Pencairan disetujui.';
  }, REVALIDASI);
}

export async function tolak(_p: Prev, fd: FormData): Promise<HasilAksi> {
  return jalankan(async (s) => {
    const catatan = teks(fd, 'catatan');
    if (catatan.length < 3) throw new GalatAturan('catatan penolakan wajib diisi');
    await s.tolakPencairan(teks(fd, 'id'), catatan, await konteks(LAYAR));
    return 'Pencairan ditolak.';
  }, REVALIDASI);
}

export async function batalkan(_p: Prev, fd: FormData): Promise<HasilAksi> {
  return jalankan(async (s) => {
    const catatan = teks(fd, 'catatan') || 'dibatalkan pengusul';
    await s.batalkanPencairan(teks(fd, 'id'), catatan, await konteks(LAYAR));
    return 'Usulan dibatalkan.';
  }, REVALIDASI);
}

async function unggahBukti(s: Parameters<Parameters<typeof jalankan>[0]>[0], id: string, berkas: FormDataEntryValue | null, jenis: string): Promise<string | null> {
  if (!(berkas instanceof File) || berkas.size === 0) return null;
  if (!/^(application\/pdf|image\/(png|jpeg|webp))$/.test(berkas.type)) throw new GalatAturan(`${jenis}: hanya PDF atau gambar (PNG/JPG/WebP)`);
  const aman = berkas.name.replace(/[^A-Za-z0-9._-]/g, '_').slice(-80) || 'berkas';
  return s.unggah('bukti', `PUSAT/pencairan/${id}-${jenis}-${aman}`, new Uint8Array(await berkas.arrayBuffer()), berkas.type);
}

export async function catatKeluar(_p: Prev, fd: FormData): Promise<HasilAksi> {
  return jalankan(async (s) => {
    const id = teks(fd, 'id');
    const transfer = await unggahBukti(s, id, fd.get('transfer'), 'transfer');
    if (!transfer) throw new GalatAturan('Bukti transfer wajib diunggah (PDF atau gambar).');
    const perjanjian = await unggahBukti(s, id, fd.get('perjanjian'), 'perjanjian');
    await s.catatKeluarPencairan(id, transfer, perjanjian, tgl(fd, 'tanggal'), await konteks(LAYAR));
    return 'Dana keluar dicatat.';
  }, REVALIDASI);
}

export async function terima(_p: Prev, fd: FormData): Promise<HasilAksi> {
  return jalankan(async (s) => {
    await s.terimaPencairan(teks(fd, 'id'), await konteks(LAYAR));
    return 'Penerimaan di PT dicatat.';
  }, REVALIDASI);
}

export async function aturJadwal(_p: Prev, fd: FormData): Promise<HasilAksi> {
  return jalankan(async (s) => {
    const jadwal: { tanggal: string; pokok: number; bunga: number }[] = [];
    for (let i = 0; i < 6; i++) {
      const t = tgl(fd, `tanggal${i}`);
      const pokokTeks = teks(fd, `pokok${i}`);
      if (!t && !pokokTeks) continue;
      if (!t) throw new GalatAturan(`baris ${i + 1}: tanggal wajib`);
      const pokok = angkaFormulir(fd.get(`pokok${i}`));
      const bunga = teks(fd, `bunga${i}`) ? angkaFormulir(fd.get(`bunga${i}`)) : 0;
      if (pokok === null || bunga === null) throw new GalatAturan(`baris ${i + 1}: angka tidak sah`);
      jadwal.push({ tanggal: t, pokok, bunga });
    }
    if (jadwal.length === 0) throw new GalatAturan('isi minimal satu baris jadwal');
    await s.aturJadwalKembali(teks(fd, 'id'), jadwal);
    return 'Jadwal kembali disimpan.';
  }, REVALIDASI);
}

export async function catatKembali(_p: Prev, fd: FormData): Promise<HasilAksi> {
  return jalankan(async (s) => {
    const bunga = teks(fd, 'bunga') ? angkaFormulir(fd.get('bunga')) : 0;
    if (bunga === null) throw new GalatAturan('bunga tidak sah');
    await s.catatKembaliDiterima(teks(fd, 'id'), wajibRp(fd, 'pokok', 'Pokok'), bunga, wajibTgl(fd, 'tanggal', 'Tanggal diterima'));
    return 'Pengembalian dicatat.';
  }, REVALIDASI);
}

export async function aturCadangan(_p: Prev, fd: FormData): Promise<HasilAksi> {
  return jalankan(async (s) => {
    await s.aturCadangan(wajibRp(fd, 'jumlah', 'Jumlah'), wajibTgl(fd, 'sampai', 'Sampai tanggal'));
    return 'Cadangan diatur.';
  }, REVALIDASI);
}

export async function lepasCadangan(_p: Prev, fd: FormData): Promise<HasilAksi> {
  return jalankan(async (s) => {
    const alasan = teks(fd, 'alasan');
    if (alasan.length < 10) throw new GalatAturan('Alasan tertulis wajib minimal 10 huruf.');
    await s.lepasCadangan(wajibRp(fd, 'jumlah', 'Jumlah'), alasan);
    return 'Cadangan dilepas.';
  }, REVALIDASI);
}

export async function ajukanTerkait(_p: Prev, fd: FormData): Promise<HasilAksi> {
  return jalankan(async (s) => {
    const alasan = teks(fd, 'alasan');
    if (alasan.length < 5) throw new GalatAturan('alasan wajib diisi');
    await s.ajukanKeluarTerkait({
      ptId: teks(fd, 'pt'), lawanId: teks(fd, 'lawan'), jumlah: wajibRp(fd, 'jumlah', 'Jumlah maksimum'),
      mulai: wajibTgl(fd, 'mulai', 'Berlaku mulai'), sampai: wajibTgl(fd, 'sampai', 'Berlaku sampai'), alasan,
    });
    return 'Pengajuan dikirim ke Pemilik.';
  }, REVALIDASI);
}

export async function putuskanTerkait(_p: Prev, fd: FormData): Promise<HasilAksi> {
  return jalankan(async (s) => {
    const setuju = teks(fd, 'putusan') === 'setuju';
    await s.putuskanKeluarTerkait(teks(fd, 'id'), setuju, teks(fd, 'catatan') || null, await konteks(LAYAR));
    return setuju ? 'Disetujui.' : 'Ditolak.';
  }, REVALIDASI);
}

export async function cabutTerkait(_p: Prev, fd: FormData): Promise<HasilAksi> {
  return jalankan(async (s) => {
    const catatan = teks(fd, 'catatan');
    if (catatan.length < 3) throw new GalatAturan('catatan pencabutan wajib diisi');
    await s.cabutKeluarTerkait(teks(fd, 'id'), catatan);
    return 'Persetujuan dicabut.';
  }, REVALIDASI);
}

/** Setoran ke rekening Dana Pusat (mis. Rp15 M awal) — hanya Pemilik; penarikan memakai jumlah negatif. */
export async function setor(_p: Prev, fd: FormData): Promise<HasilAksi> {
  return jalankan(async (s) => {
    const ket = teks(fd, 'keterangan');
    if (ket.length < 3) throw new GalatAturan('Keterangan setoran wajib diisi.');
    await s.setorPusat(wajibTgl(fd, 'tanggal', 'Tanggal'), wajibRp(fd, 'jumlah', 'Jumlah'), ket);
    return 'Setoran Dana Pusat dicatat.';
  }, REVALIDASI);
}
