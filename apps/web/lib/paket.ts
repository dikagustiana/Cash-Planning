/** Paket impor awal — diisi kartu K-paket. Sementara: penampung agar kompilasi jalan. */
import type { IsiData } from '@kas/data';
import type { PaketAwal, RingkasanImpor } from './sumber/jenis';

export function terapkanPaket(_isi: IsiData, _p: PaketAwal, _uuid: () => string): RingkasanImpor {
  throw new Error('paket impor awal belum diterapkan');
}
