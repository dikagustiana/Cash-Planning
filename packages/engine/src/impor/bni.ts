/** BNI (BNIDirect): kolom Debit/Credit terpisah, tanggal d/m/y dengan atau tanpa jam. */
import type { HasilUrai } from './jenis';
import { uraiDebetKredit } from './csv';

export function uraiBNI(baris: string[][]): HasilUrai {
  return uraiDebetKredit(baris, {
    bank: 'BNI',
    adalahJudul: (n) =>
      n.some((c) => c === 'post date' || c.startsWith('tanggal')) &&
      n.some((c) => c === 'description' || c === 'keterangan') &&
      n.some((c) => c === 'debit' || c === 'debet') &&
      n.some((c) => c === 'credit' || c === 'kredit'),
  });
}
