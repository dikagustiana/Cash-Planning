'use server';
import { wajibSumber } from '@/lib/sesi';
import { tambahHari, tebakBank, uraiAgingAccurate, uraiRekeningKoran, type BankImpor } from '@kas/engine';
import { angkaFormulir, jalankan, type HasilAksi } from '@/lib/aksi';
import { bacaBaris } from '@/lib/bacaBerkas';
import { selMinggu13 } from '@/lib/isiMinggu13';
import { GalatAturan } from '@/lib/sumber/jenis';

const BANK: BankImpor[] = ['BCA', 'BNI', 'MANDIRI', 'OCBC'];
const TGL = /^\d{4}-\d{2}-\d{2}$/;
const teks = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
const jalurAktual = (pt: string) => [`/pt/${pt}/aktual`, '/'];

async function bacaForm(fd: FormData) {
  const f = fd.get('berkas');
  if (!(f instanceof File) || f.size === 0) throw new GalatAturan('Pilih berkas dulu.');
  const isi = new Uint8Array(await f.arrayBuffer());
  let baris: string[][];
  try { baris = await bacaBaris(isi, f.name); } catch (e) { throw new GalatAturan(`Berkas tidak terbaca: ${(e as Error).message}`); }
  return { nama: f.name, isi, jenis: f.type || 'application/octet-stream', baris };
}

const namaAman = (n: string) => n.replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^\.+/, '') || 'berkas';

export async function simpanSaldoManual(_p: HasilAksi | null, fd: FormData): Promise<HasilAksi> {
  const pt = teks(fd, 'pt');
  return jalankan(async (s) => {
    const rekeningId = teks(fd, 'rekening');
    const tanggal = teks(fd, 'tanggal');
    const saldo = angkaFormulir(fd.get('saldo'));
    const status = teks(fd, 'status');
    if (!TGL.test(tanggal)) throw new GalatAturan('Tanggal tidak sah.');
    if (saldo === null) throw new GalatAturan('Saldo tidak sah.');
    if (status !== 'tb' && status !== 'perkiraan') throw new GalatAturan('Status harus TB atau perkiraan.');
    await s.simpanSaldoAwal({ ptId: pt, rekeningId, tanggal, saldo, status, sumber: 'saldo manual', imporId: null });
    return 'Saldo manual tersimpan.';
  }, jalurAktual(pt));
}

/** Tebak bank dari berkas (tanpa menyimpan apa pun). */
export async function tebakBankBerkas(fd: FormData): Promise<{ bank: BankImpor | null; pesan: string }> {
  await wajibSumber(); // tanpa sesi -> /masuk (P3 #6)
  try {
    const { baris } = await bacaForm(fd);
    const b = tebakBank(baris);
    return b ? { bank: b, pesan: `Tebakan bank: ${b}` } : { bank: null, pesan: 'Bank tidak dapat ditebak dari berkas.' };
  } catch (e) {
    return { bank: null, pesan: e instanceof Error ? e.message : 'Galat' };
  }
}

export async function imporKoran(_p: HasilAksi | null, fd: FormData): Promise<HasilAksi> {
  const pt = teks(fd, 'pt');
  return jalankan(async (s) => {
    const isi = await s.muat();
    const rek = isi.rekening.find((r) => r.id === teks(fd, 'rekening') && r.ptId === pt);
    if (!rek) throw new GalatAturan('Pilih rekening.');
    if (rek.bank === 'KAS') throw new GalatAturan('Rekening kas tidak memakai rekening koran.');
    const bankRek = BANK.includes(rek.bank as BankImpor) ? (rek.bank as BankImpor) : null;
    const pilih = teks(fd, 'bank') as BankImpor | '';
    if (pilih && !BANK.includes(pilih)) throw new GalatAturan('Bank tidak dikenal.');
    if (bankRek && pilih && pilih !== bankRek) throw new GalatAturan(`Bank pilihan (${pilih}) tidak sama dengan bank rekening (${bankRek}).`);
    const bank = bankRek ?? (pilih || null);
    if (!bank) throw new GalatAturan('Pilih bank untuk rekening ini.');
    const f = await bacaForm(fd);
    const tebak = tebakBank(f.baris);
    if (tebak && tebak !== bank) throw new GalatAturan(`Bank tidak cocok: berkas tampak berformat ${tebak}, rekening bank ${bank}. Impor dibatalkan.`);
    const hasil = uraiRekeningKoran(bank, f.baris);
    const jalur = await s.unggah('rekening-koran', `${pt}/${s.hariIni()}/${Date.now()}-${namaAman(f.nama)}`, f.isi, f.jenis);
    const r = await s.imporRekeningKoran(pt, rek.id, hasil, f.nama, jalur);
    const peringatan = hasil.peringatan.length ? ` Peringatan: ${hasil.peringatan.join('; ')}` : '';
    return `${r.baru} mutasi baru, ${r.ganda} ganda dilewati, ${r.cocok} cocok otomatis.${peringatan}`;
  }, jalurAktual(pt));
}

export async function imporAgingAksi(_p: HasilAksi | null, fd: FormData): Promise<HasilAksi> {
  const pt = teks(fd, 'pt');
  return jalankan(async (s) => {
    const f = await bacaForm(fd);
    const hasil = uraiAgingAccurate(f.baris);
    if (hasil.baris.length === 0) throw new GalatAturan(`Tidak ada baris aging terbaca.${hasil.peringatan.length ? ' ' + hasil.peringatan.join('; ') : ''}`);
    const r = await s.imporAging(pt, hasil, f.nama);
    const peringatan = hasil.peringatan.length ? ` Peringatan: ${hasil.peringatan.join('; ')}` : '';
    return `${r.baris} baris aging diimpor (laporan ${hasil.tanggalLaporan ?? 'tanpa tanggal'}).${peringatan}`;
  }, jalurAktual(pt));
}

export async function kategorikan(pt: string, mutasiId: string, kategoriId: string | null, persetujuanId: string | null): Promise<HasilAksi> {
  return jalankan(async (s) => {
    await s.kategorikanMutasi(mutasiId, kategoriId, persetujuanId);
    return 'Tersimpan.';
  }, jalurAktual(pt));
}

export async function kunciMingguAksi(_p: HasilAksi | null, fd: FormData): Promise<HasilAksi> {
  const pt = teks(fd, 'pt');
  return jalankan(async (s) => {
    const minggu = teks(fd, 'minggu');
    if (!TGL.test(minggu)) throw new GalatAturan('Minggu tidak sah.');
    await s.kunciMinggu(pt, minggu);
    return `Minggu ${minggu} dikunci.`;
  }, jalurAktual(pt));
}

export async function gulirAksi(_p: HasilAksi | null, fd: FormData): Promise<HasilAksi> {
  const pt = teks(fd, 'pt');
  return jalankan(async (s) => {
    const aktif = (await s.muat()).versi.find((v) => v.ptId === pt && v.status === 'aktif');
    if (!aktif) throw new GalatAturan('Belum ada versi rencana aktif.');
    const baru = tambahHari(aktif.w1, 7);
    const r = await s.gulir(pt, baru);
    // minggu ke-13 baru untuk baris driver & cicilan berjadwal (basis data hanya mengisi baris tebakan)
    const sel13 = selMinggu13(await s.muat(), pt, r.versiBaru, baru);
    await s.simpanSel(sel13);
    return `Rencana digulir ke W1 ${baru}: ${r.disalin} sel disalin, ${r.dilewati} dilewati, ${sel13.length} sel minggu ke-13 dari driver/jadwal.`;
  }, jalurAktual(pt));
}
