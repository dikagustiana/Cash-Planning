/**
 * Antarmuka SumberData — satu-satunya jalan layar membaca/menulis data (ditetapkan mandor).
 * Dua implementasi: demo (memori, data REKAAN, aturan akses dicerminkan di kode) dan Supabase
 * (RLS + fungsi security definer di basis data adalah pagar sebenarnya).
 */
import type { Anggota, BentukDana, IsiData, Kategori, SaldoAwal, Sel, Driver, StatusKerja } from '@kas/data';
import type { HasilAging, HasilUrai, Pekerjaan, Rupiah, Tanggal } from '@kas/engine';

export type Mode = 'demo' | 'supabase';

export interface Sesi {
  mode: Mode;
  anggota: Anggota;
}

export class GalatAkses extends Error {
  constructor(pesan: string) { super(pesan); this.name = 'GalatAkses'; }
}
export class GalatAturan extends Error {
  constructor(pesan: string) { super(pesan); this.name = 'GalatAturan'; }
}

export interface UsulanPencairan {
  ptId: string; jumlah: Rupiah; minggu: Tanggal; bentuk: BentukDana; bungaBps: number;
  jatuhTempo: Tanggal | null; alasan: string; skenarioId?: string | null;
}

export interface KonteksPermintaan { ip?: string | null; agen?: string | null; layar?: string }

export interface PaketAwal {
  versi: 1;
  dibuat?: string;
  catatan?: string;
  pt: { id: string; nama: string; saldoMinimum?: Rupiah }[];
  lawan?: { kode: string; ptId: string | null; nama: string; jenis: string; ptGrupId?: string | null }[];
  rekening?: { kode: string; ptId: string; bank: string; namaTampil: string; akhiran?: string | null }[];
  saldoAwal?: { rekening: string; tanggal: Tanggal; saldo: Rupiah; status: 'rekening_koran' | 'tb' | 'perkiraan'; sumber?: string }[];
  kategori?: { ptId: string; kode: string; nama: string; arah: 'masuk' | 'keluar'; kelompok: string; prioritas?: number; lawan?: string | null; pemilikBaris?: string | null }[];
  fasilitas?: { kode: string; ptId: string; jenis: string; nama: string; plafon?: Rupiah | null; saldo: Rupiah; saldoTanggal?: Tanggal; bungaBps?: number; mulai?: Tanggal; tenorBulan?: number; keyakinanJadwal?: 'A' | 'B' | 'C'; covenantDscrX100?: number | null; lawan?: string | null }[];
  jadwalFasilitas?: { fasilitas: string; tanggal: Tanggal; pokok: Rupiah; bunga: Rupiah; keyakinan?: 'A' | 'B' | 'C' }[];
  sel?: { ptId: string; kategori: string; minggu: Tanggal; nilai: Rupiah; rendah?: Rupiah | null; tinggi?: Rupiah | null; keyakinan: 'A' | 'B' | 'C'; asal?: string; usdSen?: number | null; kursX100?: number | null; catatan?: string | null }[];
  driver?: { ptId: string; kode: 'gjp_trip' | 'winata_telur' | 'gastron_gas'; parameter: Record<string, unknown> }[];
  aging?: { ptId: string; tanggalLaporan: Tanggal; namaCustomer: string; belumJt?: Rupiah; h1_30?: Rupiah; h31_60?: Rupiah; h61_90?: Rupiah; h90Lebih?: Rupiah; umurTertua?: number }[];
  icSaldo?: { ptId: string; lawan: string; tanggal: Tanggal; saldo: Rupiah; sumber?: string }[];
  pengaturan?: { kunci: string; ptId: string | null; nilai: unknown }[];
}

export interface RingkasanImpor { ditambah: Record<string, number>; peringatan: string[] }

export interface SumberData {
  readonly sesi: Sesi;
  /** Semua data yang BOLEH dilihat pengguna ini (demo: disaring; Supabase: RLS). */
  muat(): Promise<IsiData>;
  /** "Hari ini" (WIB; demo memakai tanggal tetap data REKAAN). */
  hariIni(): string;

  // ---- rencana ----
  simpanSel(daftar: Sel[]): Promise<void>;
  hapusSel(versiId: string, kategoriId: string, minggu: Tanggal): Promise<void>;
  simpanDriver(d: Omit<Driver, 'id'>, selDriver: Sel[]): Promise<void>;
  simpanKategori(k: Omit<Kategori, 'id'> & { id?: string }): Promise<string>;
  simpanSaldoAwal(s: Omit<SaldoAwal, 'id'>): Promise<void>;
  kunciMinggu(ptId: string, minggu: Tanggal): Promise<void>;
  gulir(ptId: string, w1Baru: Tanggal): Promise<{ versiBaru: string; disalin: number; dilewati: number }>;
  aturSaldoMinimum(ptId: string, nilai: Rupiah, otomatis: boolean): Promise<void>;
  simpanPengaturan(kunci: string, ptId: string | null, nilai: unknown): Promise<void>;

  // ---- aktual ----
  /** storagePath = jalur berkas asli yang SUDAH diunggah lewat unggah('rekening-koran', ...) — wajib (gerbang g1). */
  imporRekeningKoran(ptId: string, rekeningId: string, hasil: HasilUrai, namaBerkas: string, storagePath: string): Promise<{ imporId: string; baru: number; ganda: number; cocok: number }>;
  kategorikanMutasi(mutasiId: string, kategoriId: string | null, persetujuanId?: string | null): Promise<void>;
  imporAging(ptId: string, hasil: HasilAging, namaBerkas: string): Promise<{ baris: number }>;

  // ---- Dana Pusat ----
  usulPencairan(u: UsulanPencairan, k?: KonteksPermintaan): Promise<string>;
  setujuiPencairan(id: string, versiId: string, alasanTimpa: string | null, k?: KonteksPermintaan): Promise<void>;
  tolakPencairan(id: string, catatan: string, k?: KonteksPermintaan): Promise<void>;
  batalkanPencairan(id: string, catatan: string, k?: KonteksPermintaan): Promise<void>;
  catatKeluarPencairan(id: string, buktiTransfer: string, buktiPerjanjian: string | null, tanggal: Tanggal | null, k?: KonteksPermintaan): Promise<void>;
  terimaPencairan(id: string, k?: KonteksPermintaan): Promise<void>;
  aturJadwalKembali(pencairanId: string, jadwal: { tanggal: Tanggal; pokok: Rupiah; bunga: Rupiah }[]): Promise<void>;
  catatKembaliDiterima(kembaliId: string, pokok: Rupiah, bunga: Rupiah, tanggal: Tanggal): Promise<void>;
  /** Setoran (atau penarikan, jumlah negatif) ke rekening Dana Pusat — hanya Pemilik. */
  setorPusat(tanggal: Tanggal, jumlah: Rupiah, keterangan: string): Promise<void>;
  aturCadangan(jumlah: Rupiah, sampai: Tanggal): Promise<void>;
  lepasCadangan(jumlah: Rupiah, alasan: string): Promise<void>;
  ajukanKeluarTerkait(i: { ptId: string; lawanId: string; jumlah: Rupiah; mulai: Tanggal; sampai: Tanggal; alasan: string }): Promise<string>;
  putuskanKeluarTerkait(id: string, setuju: boolean, catatan: string | null, k?: KonteksPermintaan): Promise<void>;
  cabutKeluarTerkait(id: string, catatan: string): Promise<void>;

  // ---- kendali ----
  sinkronPekerjaan(ptId: string | null, daftar: Pekerjaan[], jenis: readonly string[]): Promise<{ dibuat: number; diperbarui: number; ditutup: number }>;
  tambahPekerjaan(p: { ptId: string | null; judul: string; jenis: string; pic: string | null; tenggat: Tanggal | null; rincian: string | null }): Promise<string>;
  ubahPekerjaan(id: string, ubah: { status?: StatusKerja; pic?: string | null; tenggat?: Tanggal | null; buktiPath?: string | null }): Promise<void>;
  simpanSkenario(nama: string, data: unknown, hasil: unknown): Promise<string>;
  /** Unggah berkas ke bucket privat; path wajib berawalan "<PT>/" atau "PUSAT/". Mengembalikan path. */
  unggah(bucket: 'bukti' | 'rekening-koran', path: string, isi: Uint8Array, jenisIsi: string): Promise<string>;
  imporPaketAwal(p: PaketAwal): Promise<RingkasanImpor>;
}
