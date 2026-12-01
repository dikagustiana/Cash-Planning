import type { Rupiah } from './uang';
import type { Tanggal } from './minggu';

export type Keyakinan = 'A' | 'B' | 'C';
export type Arah = 'masuk' | 'keluar';
export type Kelompok =
  | 'penerimaan' | 'pembelian_utama' | 'deposit' | 'uang_jalan' | 'gaji' | 'biaya_tetap' | 'pajak'
  | 'cicilan_pokok' | 'cicilan_bunga' | 'capex' | 'antarperusahaan' | 'dana_pusat_masuk'
  | 'dana_pusat_kembali' | 'pindah_buku' | 'lainnya';
export type AsalSel = 'kontrak' | 'jadwal_bank' | 'driver' | 'tebakan' | 'aktual' | 'gulir';
export type JenisLawan = 'customer' | 'pemasok' | 'bank' | 'pihak_terkait' | 'pt_grup' | 'pusat' | 'karyawan' | 'pemerintah' | 'lainnya';
export type StatusSaldo = 'rekening_koran' | 'tb' | 'perkiraan';

export interface Baris {
  id: string;
  kode: string;
  nama: string;
  arah: Arah;
  kelompok: Kelompok;
  prioritas: number;
  lawanJenis?: JenisLawan | null;
  lawanPt?: string | null; // bila lawan PT grup
  lawanNama?: string | null;
  pemilik?: string | null;
  fasilitasId?: string | null;
}

export interface SelRencana {
  barisId: string;
  minggu: Tanggal;
  nilai: Rupiah;
  rendah?: Rupiah | null;
  tinggi?: Rupiah | null;
  keyakinan: Keyakinan;
  asal: AsalSel;
  usdSen?: number | null;
  kursX100?: number | null;
  catatan?: string | null;
  persetujuanId?: string | null;
}

export interface Mutasi {
  id?: string;
  rekeningId: string;
  barisId: string | null;
  tanggal: Tanggal;
  jumlah: Rupiah; // + masuk, - keluar
  keterangan?: string;
}

export interface SaldoRekening {
  rekeningId: string;
  nama?: string;
  bank?: string;
  tanggal: Tanggal;
  saldo: Rupiah;
  status: StatusSaldo;
}

export type StatusPencairan = 'diusulkan' | 'disetujui' | 'dicatat_keluar' | 'diterima_pt' | 'ditolak' | 'dibatalkan';

export interface Pencairan {
  id: string;
  ptId: string;
  jumlah: Rupiah;
  minggu: Tanggal;
  status: StatusPencairan;
  bentuk?: string;
  bungaBps?: number;
  jatuhTempo?: Tanggal | null;
  /** tanggal dana benar-benar keluar dari Pusat (bila sudah dicatat keluar) */
  tanggalKeluar?: Tanggal | null;
}

export interface Kembali {
  pencairanId: string;
  ptId: string;
  tanggal: Tanggal;
  pokok: Rupiah;
  bunga: Rupiah;
  status: 'rencana' | 'diterima_pusat';
  pokokDiterima?: Rupiah;
  bungaDiterima?: Rupiah;
  tanggalDiterima?: Tanggal | null;
}
