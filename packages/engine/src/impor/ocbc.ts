/** OCBC (Velocity): Opening/Closing Balance memberi saldo awal/akhir. */
import type { HasilUrai } from './jenis';
import { uraiDebetKredit } from './csv';

export function uraiOCBC(baris: string[][]): HasilUrai {
  return uraiDebetKredit(baris, {
    bank: 'OCBC',
    adalahJudul: (n) =>
      n.some((c) => c === 'transaction date') &&
      n.some((c) => c === 'description') &&
      n.some((c) => c === 'debit') &&
      n.some((c) => c === 'credit'),
  });
}
