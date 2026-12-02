'use server';
import type { Kategori, Sel } from '@kas/data';
import { driverKeSel, jalankanDriver, KODE_DRIVER, type Keyakinan, type KodeDriver, type Kelompok } from '@kas/engine';
import { angkaFormulir, jalankan, type HasilAksi } from '@/lib/aksi';
import { GalatAturan } from '@/lib/sumber/jenis';

const teks = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
const KELOMPOK_SAH: ReadonlySet<string> = new Set<Kelompok>([
  'penerimaan', 'pembelian_utama', 'deposit', 'uang_jalan', 'gaji', 'biaya_tetap', 'pajak', 'cicilan_pokok', 'cicilan_bunga',
  'capex', 'antarperusahaan', 'dana_pusat_masuk', 'dana_pusat_kembali', 'pindah_buku', 'lainnya',
]);

function opsional(fd: FormData, k: string, nama: string): number | null {
  const mentah = teks(fd, k);
  if (!mentah) return null;
  const n = angkaFormulir(mentah);
  if (n === null) throw new GalatAturan(`isian ${nama} bukan angka yang sah`);
  return n;
}

export async function simpanSel(_p: HasilAksi | null, fd: FormData): Promise<HasilAksi> {
  const ptId = teks(fd, 'ptId');
  return jalankan(async (s) => {
    const nilai = angkaFormulir(fd.get('nilai'));
    if (nilai === null) throw new GalatAturan('nilai wajib diisi dengan angka yang sah');
    const keyakinan = teks(fd, 'keyakinan');
    if (keyakinan !== 'A' && keyakinan !== 'B' && keyakinan !== 'C') throw new GalatAturan('keyakinan harus A, B, atau C');
    const nilaiAsli = teks(fd, 'nilaiAsli') === '' ? null : Number(teks(fd, 'nilaiAsli'));
    const berubah = nilaiAsli === null || nilaiAsli !== nilai;
    const usdSen = teks(fd, 'usdSen') === '' ? null : Number(teks(fd, 'usdSen'));
    const kursX100 = teks(fd, 'kursX100') === '' ? null : Number(teks(fd, 'kursX100'));
    const asalAsli = teks(fd, 'asalAsli');
    const sel: Sel = {
      versiId: teks(fd, 'versiId'), ptId, kategoriId: teks(fd, 'kategoriId'), minggu: teks(fd, 'minggu'),
      nilai, rendah: opsional(fd, 'rendah', 'rendah'), tinggi: opsional(fd, 'tinggi', 'tinggi'),
      keyakinan: keyakinan as Keyakinan,
      asal: berubah ? 'tebakan' : asalAsli === 'kontrak' || asalAsli === 'jadwal_bank' || asalAsli === 'driver' || asalAsli === 'gulir' ? asalAsli : 'tebakan',
      // USD dipertahankan hanya bila pengguna tidak mengubah nilai
      usdSen: !berubah && usdSen !== null && kursX100 !== null ? usdSen : null,
      kursX100: !berubah && usdSen !== null && kursX100 !== null ? kursX100 : null,
      catatan: teks(fd, 'catatan') || null,
      persetujuanId: teks(fd, 'persetujuanId') || null,
    };
    await s.simpanSel([sel]);
    return 'Tersimpan.';
  }, [`/pt/${ptId}`, '/']);
}

export async function hapusSel(_p: HasilAksi | null, fd: FormData): Promise<HasilAksi> {
  const ptId = teks(fd, 'ptId');
  return jalankan(async (s) => {
    await s.hapusSel(teks(fd, 'versiId'), teks(fd, 'kategoriId'), teks(fd, 'minggu'));
    return 'Sel dihapus.';
  }, [`/pt/${ptId}`, '/']);
}

export async function simpanDriver(_p: HasilAksi | null, fd: FormData): Promise<HasilAksi> {
  const ptId = teks(fd, 'ptId');
  return jalankan(async (s) => {
    const kode = teks(fd, 'kode') as KodeDriver;
    if (!(kode in KODE_DRIVER)) throw new GalatAturan('driver tidak dikenal');
    let parameter: Record<string, unknown>;
    try { parameter = JSON.parse(teks(fd, 'parameter')) as Record<string, unknown>; } catch { throw new GalatAturan('parameter driver tidak sah'); }
    if (!parameter || typeof parameter !== 'object' || Array.isArray(parameter)) throw new GalatAturan('parameter driver tidak sah');
    const isi = await s.muat();
    const versi = isi.versi.find((v) => v.id === teks(fd, 'versiId') && v.ptId === ptId && v.status === 'aktif');
    if (!versi) throw new GalatAturan('versi rencana aktif tidak ditemukan');
    const kategori = isi.kategori.filter((k) => k.ptId === ptId);
    const peta: Record<string, string> = {};
    for (const kodeBaris of Object.values(KODE_DRIVER[kode])) {
      const k = kategori.find((x) => x.kode === kodeBaris);
      if (k) peta[kodeBaris] = k.id;
    }
    // hitung ulang di server dari parameter; nilai sel dari klien tidak dipercaya
    const hasil = jalankanDriver(kode, versi.w1, parameter);
    const selDriver: Sel[] = driverKeSel(hasil, versi.w1, peta).map((x) => ({
      versiId: versi.id, ptId, kategoriId: x.barisId, minggu: x.minggu, nilai: x.nilai, rendah: null, tinggi: null,
      keyakinan: x.keyakinan, asal: 'driver', usdSen: x.usdSen ?? null, kursX100: x.kursX100 ?? null, catatan: x.catatan, persetujuanId: null,
    }));
    await s.simpanDriver({ versiId: versi.id, ptId, kode, parameter }, selDriver);
    return `Driver tersimpan, ${selDriver.length} sel diperbarui.`;
  }, [`/pt/${ptId}`, '/']);
}

export async function simpanKategori(_p: HasilAksi | null, fd: FormData): Promise<HasilAksi> {
  const ptId = teks(fd, 'ptId');
  return jalankan(async (s) => {
    const kode = teks(fd, 'kode');
    if (!/^[A-Z][A-Z0-9_]*$/.test(kode)) throw new GalatAturan('kode harus huruf besar, angka, atau garis bawah');
    const nama = teks(fd, 'nama');
    if (!nama) throw new GalatAturan('nama wajib diisi');
    const arah = teks(fd, 'arah');
    if (arah !== 'masuk' && arah !== 'keluar') throw new GalatAturan('arah harus masuk atau keluar');
    const kelompok = teks(fd, 'kelompok');
    if (!KELOMPOK_SAH.has(kelompok)) throw new GalatAturan('kelompok tidak sah');
    const prioritas = Number(teks(fd, 'prioritas') || '50');
    if (!Number.isInteger(prioritas) || prioritas < 0 || prioritas > 999) throw new GalatAturan('prioritas harus bilangan bulat 0-999');
    const k: Omit<Kategori, 'id'> = {
      ptId, kode, nama, arah, kelompok: kelompok as Kelompok, prioritas, lawanId: teks(fd, 'lawanId') || null, fasilitasId: null,
      pemilikBaris: teks(fd, 'pemilik') || null, urutan: 999, aktif: true,
    };
    await s.simpanKategori(k);
    return `Kategori ${kode} ditambahkan.`;
  }, [`/pt/${ptId}`, '/']);
}
