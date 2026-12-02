'use server';
import { jalankan } from '@/lib/aksi';
import { paketDariXlsx, validasiPaket } from '@/lib/paket';
import { wajibSumber } from '@/lib/sesi';
import { isPemilik } from '@/lib/sumber/akses';
import { GalatAturan, type PaketAwal, type RingkasanImpor } from '@/lib/sumber/jenis';

export interface HasilImpor {
  ok: boolean;
  pesan: string;
  galat?: { jalur: string; pesan: string }[];
  /** jumlah baris per bagian paket (pratinjau) */
  pratinjau?: Record<string, number>;
  ditambah?: Record<string, number>;
  peringatan?: string[];
}

const BATAS = 10 * 1024 * 1024;

async function bacaBerkas(fd: FormData): Promise<{ paket: PaketAwal | null; galat: { jalur: string; pesan: string }[] }> {
  const f = fd.get('berkas');
  if (!(f instanceof File) || f.size === 0) return { paket: null, galat: [{ jalur: 'berkas', pesan: 'pilih berkas .json atau .xlsx dulu' }] };
  if (f.size > BATAS) return { paket: null, galat: [{ jalur: 'berkas', pesan: 'berkas lebih dari 10 MB' }] };
  const nama = f.name.toLowerCase();
  let mentah: unknown;
  try {
    if (nama.endsWith('.json')) mentah = JSON.parse(await f.text());
    else if (nama.endsWith('.xlsx')) mentah = await paketDariXlsx(new Uint8Array(await f.arrayBuffer()));
    else return { paket: null, galat: [{ jalur: 'berkas', pesan: 'jenis berkas harus .json atau .xlsx' }] };
  } catch (e) {
    return { paket: null, galat: [{ jalur: 'berkas', pesan: `berkas tidak bisa dibaca: ${(e as Error).message}` }] };
  }
  return validasiPaket(mentah);
}

/** Langkah 1: urai + validasi, tanpa menyimpan. */
export async function periksaPaket(_p: HasilImpor | null, fd: FormData): Promise<HasilImpor> {
  const s = await wajibSumber();
  if (!isPemilik(s.sesi.anggota)) return { ok: false, pesan: 'Ditolak: hanya Pemilik yang memuat paket impor awal.' };
  const { paket, galat } = await bacaBerkas(fd);
  if (!paket) return { ok: false, pesan: `${galat.length} galat; tidak ada yang disimpan.`, galat };
  const pratinjau: Record<string, number> = {};
  for (const [k, v] of Object.entries(paket)) if (Array.isArray(v)) pratinjau[k] = v.length;
  return { ok: true, pesan: 'Berkas sah. Periksa jumlah di bawah lalu tekan Muat.', pratinjau };
}

/** Langkah 2: berkas dikirim ulang, divalidasi ulang di server, lalu diterapkan. */
export async function muatPaket(_p: HasilImpor | null, fd: FormData): Promise<HasilImpor> {
  let ring: RingkasanImpor | null = null;
  const h = await jalankan(async (s) => {
    if (!isPemilik(s.sesi.anggota)) throw new GalatAturan('hanya Pemilik yang memuat paket impor awal');
    const { paket, galat } = await bacaBerkas(fd);
    if (!paket) throw new GalatAturan(galat.map((g) => `${g.jalur}: ${g.pesan}`).join('; '));
    ring = await s.imporPaketAwal(paket);
    const r = ring as RingkasanImpor;
    const n = Object.entries(r.ditambah).filter(([, v]) => v > 0).map(([k, v]) => `${k} ${v}`);
    return `Paket dimuat. Ditambah: ${n.length ? n.join(', ') : 'tidak ada baris baru'}.`;
  }, ['/']);
  const r = ring as RingkasanImpor | null;
  return { ...h, ditambah: r?.ditambah, peringatan: r?.peringatan ?? [] };
}
