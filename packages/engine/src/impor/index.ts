/** Pintu masuk impor: pilih pengurai per bank, tebak bank dari header, sidik mutasi untuk deduplikasi. */
import type { BankImpor, HasilUrai, MutasiMentah } from './jenis';
import { uraiBCA } from './bca';
import { uraiBNI } from './bni';
import { uraiMandiri } from './mandiri';
import { uraiOCBC } from './ocbc';
import { norm } from './csv';

export { uraiAgingAccurate } from './aging';
export { uraiAngka } from './angka';
export { uraiTanggal } from './tanggal';
export { uraiCsv } from './csv';
export { uraiBCA, uraiBNI, uraiMandiri, uraiOCBC };
export * from './jenis';

export function uraiRekeningKoran(bank: BankImpor, baris: string[][]): HasilUrai {
  switch (bank) {
    case 'BCA': return uraiBCA(baris);
    case 'BNI': return uraiBNI(baris);
    case 'MANDIRI': return uraiMandiri(baris);
    case 'OCBC': return uraiOCBC(baris);
  }
}

/** Tebak bank dari kata kunci baris judul (30 baris pertama). Tidak yakin -> null. */
export function tebakBank(baris: string[][]): BankImpor | null {
  const rows = baris.slice(0, 30).map((r) => r.map(norm));
  const ada = (pred: (n: string[]) => boolean) => rows.some(pred);
  const punya = (n: string[], ...kunci: string[]) => kunci.every((k) => n.includes(k));
  if (ada((n) => punya(n, 'account no', 'post date') && (n.includes('ccy') || n.includes('description2')))) return 'MANDIRI';
  if (ada((n) => punya(n, 'transaction date', 'cheque no'))) return 'OCBC';
  const debetKredit = (n: string[]) => (n.includes('debit') || n.includes('debet')) && (n.includes('credit') || n.includes('kredit'));
  if (ada((n) => debetKredit(n) && (n.includes('post date') || n.includes('tanggal transaksi')))) return 'BNI';
  if (ada((n) => punya(n, 'tanggal transaksi', 'keterangan', 'jumlah'))) return 'BCA';
  return null;
}

function fnv1a32(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** Sidik stabil satu mutasi: rekeningId:hash(tanggal|jumlah|keterangan|saldo atau u+urutan). */
export function sidikMutasi(rekeningId: string, m: MutasiMentah): string {
  const ket = m.keterangan.toLowerCase().replace(/\s+/g, ' ').trim();
  const kunci = `${m.tanggal}|${m.jumlah}|${ket}|${m.saldo ?? 'u' + m.urutan}`;
  return `${rekeningId}:${fnv1a32(kunci)}`;
}
