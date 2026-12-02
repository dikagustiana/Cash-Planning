'use server';
import { adalahSenin } from '@kas/engine';
import { jalankan, angkaFormulir, type HasilAksi } from '@/lib/aksi';
import { GalatAturan } from '@/lib/sumber/jenis';

const teks = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();

/** Saldo minimum per PT; centang otomatis = 2 minggu keluar tetap. */
export async function simpanSaldoMinimum(_p: HasilAksi | null, fd: FormData): Promise<HasilAksi> {
  return jalankan(async (s) => {
    const pt = teks(fd, 'ptId');
    const otomatis = fd.get('otomatis') === 'on';
    const nilai = angkaFormulir(fd.get('nilai'));
    if (nilai === null || nilai < 0) throw new GalatAturan('Saldo minimum harus angka rupiah bulat, nol atau lebih.');
    await s.aturSaldoMinimum(pt, nilai, otomatis);
    return otomatis ? `Saldo minimum ${pt}: otomatis (2 minggu keluar tetap).` : `Saldo minimum ${pt} disimpan.`;
  }, ['/']);
}

export async function simpanW1(_p: HasilAksi | null, fd: FormData): Promise<HasilAksi> {
  return jalankan(async (s) => {
    const t = teks(fd, 'tanggal');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t) || !adalahSenin(t)) throw new GalatAturan('W1 harus tanggal Senin yang sah (YYYY-MM-DD).');
    await s.simpanPengaturan('w1', null, t);
    return `W1 diatur ke ${t}.`;
  }, ['/']);
}

export async function simpanAmbangAging(_p: HasilAksi | null, fd: FormData): Promise<HasilAksi> {
  return jalankan(async (s) => {
    const pt = teks(fd, 'ptId');
    const n = Number(teks(fd, 'hari'));
    if (!Number.isInteger(n) || n < 1 || n > 365) throw new GalatAturan('Ambang aging harus bilangan bulat 1-365 hari.');
    await s.simpanPengaturan('ambang_aging_hari', pt, n);
    return `Ambang aging ${pt} = ${n} hari.`;
  }, ['/']);
}

/** Jawaban pertanyaan gerbang g5; kunci diambil dari parameter gerbang. */
export async function simpanJawabanGerbang(_p: HasilAksi | null, fd: FormData): Promise<HasilAksi> {
  return jalankan(async (s) => {
    const pt = teks(fd, 'ptId');
    const kunci = teks(fd, 'kunci');
    if (!kunci) throw new GalatAturan('Kunci pertanyaan kosong.');
    await s.simpanPengaturan(kunci, pt, { jawaban: teks(fd, 'jawaban') });
    return 'Jawaban disimpan.';
  }, ['/']);
}
