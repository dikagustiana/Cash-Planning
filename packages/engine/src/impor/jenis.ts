/**
 * Antarmuka impor rekening koran & aging AR (ditetapkan mandor).
 * Pengurai menerima baris sel (string[][]) — pembacaan berkas CSV/XLSX ke baris dilakukan
 * di lapisan aplikasi. Pengurai murni, tanpa I/O.
 */
import type { Rupiah } from '../uang';
import type { Tanggal } from '../minggu';

export type BankImpor = 'BCA' | 'BNI' | 'MANDIRI' | 'OCBC';

export interface MutasiMentah {
  /** Urutan baris dalam berkas (0, 1, 2, ...) — dipakai sidik bila bank tidak memberi saldo berjalan. */
  urutan: number;
  tanggal: Tanggal;
  keterangan: string;
  /** + masuk (kredit), - keluar (debit). Tidak pernah 0. */
  jumlah: Rupiah;
  /** Saldo berjalan sesudah transaksi, bila ada di berkas. */
  saldo: Rupiah | null;
}

export interface HasilUrai {
  bank: BankImpor;
  /** 2–4 digit terakhir nomor rekening bila terbaca (tidak pernah nomor lengkap). */
  akhiranRekening: string | null;
  periode: { dari: Tanggal; sampai: Tanggal } | null;
  saldoAwal: Rupiah | null;
  saldoAkhir: Rupiah | null;
  mutasi: MutasiMentah[];
  /** Hal yang perlu dilihat manusia (baris dilewati, total tidak cocok, dsb.). */
  peringatan: string[];
}

export interface BarisAging {
  namaCustomer: string;
  belumJt: Rupiah;
  h1_30: Rupiah;
  h31_60: Rupiah;
  h61_90: Rupiah;
  h90Lebih: Rupiah;
  total: Rupiah;
}

export interface HasilAging {
  tanggalLaporan: Tanggal | null;
  baris: BarisAging[];
  peringatan: string[];
}
