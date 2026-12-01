/** Mandiri (MCM): nomor rekening di kolom Account No; keterangan = Description + Description2. */
import type { HasilUrai } from './jenis';
import { uraiDebetKredit } from './csv';

export function uraiMandiri(baris: string[][]): HasilUrai {
  return uraiDebetKredit(baris, {
    bank: 'MANDIRI',
    kolomRekening: /^account no/,
    adalahJudul: (n) =>
      n.some((c) => c === 'post date') &&
      n.some((c) => c === 'description') &&
      n.some((c) => c === 'debit') &&
      n.some((c) => c === 'credit'),
  });
}
