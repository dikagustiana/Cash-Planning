export type JenisMetrik = 'rp' | 'persen' | 'rasio' | 'jumlah';
/** Label & format metrik driver. Rupiah lewat <Rp>; sisanya dibulatkan untuk tampilan saja. */
export const METRIK_DRIVER: Record<string, { label: string; jenis: JenisMetrik }> = {
  labaKotor13: { label: 'Laba kotor 13 mg', jenis: 'rp' },
  labaPerTrip: { label: 'Laba per trip', jenis: 'rp' },
  marginKotorPersen: { label: 'Margin kotor', jenis: 'persen' },
  modalKerjaPerTripHari: { label: 'Modal kerja per trip/hari', jenis: 'rp' },
  hariOperasi: { label: 'Hari operasi', jenis: 'jumlah' },
  pendapatan13: { label: 'Pendapatan 13 mg', jenis: 'rp' },
  biayaPakan13: { label: 'Biaya pakan 13 mg', jenis: 'rp' },
  kgTelurPerHari: { label: 'Telur per hari (kg)', jenis: 'jumlah' },
  rasioPakanPendapatan: { label: 'Pakan / pendapatan', jenis: 'rasio' },
  populasiAkhir: { label: 'Populasi akhir (ekor)', jenis: 'jumlah' },
  sm3_13: { label: 'Volume 13 mg (Sm3)', jenis: 'jumlah' },
  biayaGas13: { label: 'Biaya gas 13 mg', jenis: 'rp' },
  marjinPerSm3: { label: 'Marjin per Sm3', jenis: 'rp' },
};
const fmtJumlah = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
const fmtPersen = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export function formatMetrik(jenis: Exclude<JenisMetrik, 'rp'>, v: number): string {
  if (!Number.isFinite(v)) return '-';
  if (jenis === 'jumlah') return fmtJumlah.format(v);
  // 'rasio' = pecahan 0..1 (mis. pakan/pendapatan); 'persen' sudah dalam persen (mis. margin kotor)
  return `${fmtPersen.format(jenis === 'rasio' ? v * 100 : v)}%`;
}
