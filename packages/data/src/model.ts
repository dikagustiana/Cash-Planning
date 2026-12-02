/**
 * Model data Kas Grup (bentuk camelCase dari tabel Supabase di supabase/migrations).
 * Dipakai sumber data demo (memori) dan sumber data Supabase. Ditetapkan mandor.
 */
import type {
  Arah, AsalSel, JenisLawan, Kelompok, Keyakinan, StatusPencairan, StatusSaldo, Tanggal, Rupiah, KodeGerbang,
} from '@kas/engine';

export type Peran = 'pemilik' | 'kontroler' | 'keuangan_pt' | 'pengamat';

export interface PT { id: string; nama: string; saldoMinimum: Rupiah; saldoMinimumOtomatis: boolean; urutan: number }
export interface Anggota { userId: string; nama: string; email: string; peran: Peran; aktif: boolean; ptIds: string[] }
export interface Pengaturan { kunci: string; ptId: string | null; nilai: unknown }
export interface Lawan { id: string; ptId: string | null; nama: string; jenis: JenisLawan; ptGrupId: string | null }
export interface Rekening { id: string; ptId: string; bank: 'BCA' | 'BNI' | 'MANDIRI' | 'OCBC' | 'KAS' | 'LAIN'; namaTampil: string; akhiran: string | null; aktif: boolean }
export interface SaldoAwal { id: string; ptId: string; rekeningId: string; tanggal: Tanggal; saldo: Rupiah; status: StatusSaldo; sumber: string | null; imporId: string | null }
export interface Kategori {
  id: string; ptId: string; kode: string; nama: string; arah: Arah; kelompok: Kelompok; prioritas: number;
  lawanId: string | null; fasilitasId: string | null; pemilikBaris: string | null; urutan: number; aktif: boolean;
}
export interface VersiRencana { id: string; ptId: string; w1: Tanggal; status: 'aktif' | 'arsip' | 'draf'; catatan: string | null; dibuat: string }
export interface Sel {
  versiId: string; ptId: string; kategoriId: string; minggu: Tanggal; nilai: Rupiah; rendah: Rupiah | null; tinggi: Rupiah | null;
  keyakinan: Keyakinan; asal: AsalSel; usdSen: number | null; kursX100: number | null; catatan: string | null; persetujuanId: string | null;
  diubah?: string; diubahOleh?: string | null;
}
export interface Driver { id: string; versiId: string; ptId: string; kode: 'gjp_trip' | 'winata_telur' | 'gastron_gas'; parameter: Record<string, unknown> }
export interface KunciMinggu { ptId: string; minggu: Tanggal }
export interface Impor { id: string; ptId: string; jenis: 'rekening_koran' | 'aging_ar' | 'paket_awal'; bank: string | null; namaBerkas: string; ringkasan: unknown; waktu: string }
export interface AturanCocokRow { id: string; ptId: string; pola: string; arah: Arah; kategoriId: string; bobot: number }
export interface MutasiRow {
  id: string; ptId: string; rekeningId: string; imporId: string | null; tanggal: Tanggal; keterangan: string; jumlah: Rupiah;
  saldo: Rupiah | null; sidik: string; kategoriId: string | null; caraCocok: 'aturan' | 'jumlah' | 'lawan' | 'manual' | null;
  alasanCocok: string | null; persetujuanId: string | null;
}
export interface AgingRow {
  id: string; ptId: string; tanggalLaporan: Tanggal; namaCustomer: string;
  belumJt: Rupiah; h1_30: Rupiah; h31_60: Rupiah; h61_90: Rupiah; h90Lebih: Rupiah; umurTertua: number;
}
export type JenisFasilitas = 'bank_kmk' | 'bank_ki' | 'leasing' | 'pemegang_saham' | 'dana_pusat' | 'antarperusahaan' | 'lainnya';
export interface Fasilitas {
  id: string; ptId: string; lawanId: string | null; jenis: JenisFasilitas; nama: string; plafon: Rupiah | null; saldo: Rupiah;
  saldoTanggal: Tanggal | null; bungaBps: number; mulai: Tanggal | null; tenorBulan: number | null; keyakinanJadwal: Keyakinan;
  covenantDscrX100: number | null; pencairanId: string | null; catatan: string | null;
}
export interface JadwalFasilitas { fasilitasId: string; ptId: string; tanggal: Tanggal; pokok: Rupiah; bunga: Rupiah; keyakinan: Keyakinan }
export interface PusatSetoran { id: string; tanggal: Tanggal; jumlah: Rupiah; keterangan: string }
export interface PusatPengaturan { cadangan: Rupiah; cadanganSampai: Tanggal | null }
export interface LepasCadangan { id: string; jumlah: Rupiah; alasan: string; oleh: string; waktu: string }
export type BentukDana = 'pinjaman_pemegang_saham' | 'pinjaman_antarperusahaan' | 'setoran_modal';
export interface PencairanRow {
  id: string; ptId: string; jumlah: Rupiah; minggu: Tanggal; bentuk: BentukDana; bungaBps: number; jatuhTempo: Tanggal | null;
  alasan: string; status: StatusPencairan; versiRencanaId: string | null; skenarioId: string | null; diusulkanOleh: string;
  dibuat: string; buktiPerjanjian: string | null; buktiTransfer: string | null; tanggalKeluar: Tanggal | null;
}
export interface PeristiwaPencairan {
  id: number; pencairanId: string; ptId: string; dariStatus: StatusPencairan | null; keStatus: StatusPencairan; oleh: string;
  peranOleh: Peran; waktu: string; versiRencanaId: string | null; gerbang: unknown; catatan: string | null;
}
export interface KembaliRow {
  id: string; pencairanId: string; ptId: string; tanggal: Tanggal; pokok: Rupiah; bunga: Rupiah; status: 'rencana' | 'diterima_pusat';
  pokokDiterima: Rupiah; bungaDiterima: Rupiah; tanggalDiterima: Tanggal | null;
}
export interface GerbangRow { ptId: string; kode: KodeGerbang; aktif: boolean; parameter: Record<string, unknown> }
export interface IcSaldo { id: string; ptId: string; lawanId: string; tanggal: Tanggal; saldo: Rupiah; sumber: string | null }
export interface PersetujuanTerkait {
  id: string; ptId: string; lawanId: string; jumlahMaks: Rupiah; berlakuMulai: Tanggal; berlakuSampai: Tanggal; alasan: string;
  status: 'diajukan' | 'disetujui' | 'ditolak' | 'dicabut'; diajukanOleh: string; diputuskanOleh: string | null; waktuPutus: string | null; catatanPutus: string | null;
}
export type StatusKerja = 'terbuka' | 'proses' | 'selesai' | 'ditutup_otomatis' | 'batal';
export interface PekerjaanRow {
  id: string; ptId: string | null; kunci: string; jenis: string; judul: string; rincian: string | null; kategoriId: string | null;
  rupiahDibuka: Rupiah; pic: string | null; tenggat: Tanggal | null; status: StatusKerja; asal: 'otomatis' | 'manual' | 'register';
  buktiPath: string | null; dibuat: string; ditutup: string | null;
}
export interface Skenario { id: string; nama: string; data: unknown; hasil: unknown; dibuat: string }
export interface AuditRow { id: number; tabel: string; aksi: string; ptId: string | null; baris: unknown; lama: unknown; baru: unknown; oleh: string | null; waktu: string }

/** Seluruh isi basis data (dipakai demo, seed, dan paket impor). */
export interface IsiData {
  pt: PT[];
  anggota: Anggota[];
  pengaturan: Pengaturan[];
  lawan: Lawan[];
  rekening: Rekening[];
  saldoAwal: SaldoAwal[];
  kategori: Kategori[];
  versi: VersiRencana[];
  sel: Sel[];
  driver: Driver[];
  kunciMinggu: KunciMinggu[];
  impor: Impor[];
  aturanCocok: AturanCocokRow[];
  mutasi: MutasiRow[];
  aging: AgingRow[];
  fasilitas: Fasilitas[];
  jadwalFasilitas: JadwalFasilitas[];
  pusatSetoran: PusatSetoran[];
  pusatPengaturan: PusatPengaturan;
  lepasCadangan: LepasCadangan[];
  pencairan: PencairanRow[];
  peristiwa: PeristiwaPencairan[];
  kembali: KembaliRow[];
  gerbang: GerbangRow[];
  icSaldo: IcSaldo[];
  persetujuanTerkait: PersetujuanTerkait[];
  pekerjaan: PekerjaanRow[];
  skenario: Skenario[];
  audit: AuditRow[];
}
