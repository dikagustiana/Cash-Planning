/** Satu kalimat putusan per PT, dibuat dari angka — bukan nasihat. */
import { rpRingkas } from './format';
import { labelTanggal } from './minggu';
import type { HasilKasPT } from './kas';
import { injeksiMinimum } from './pengoptimal';

export function putusanPT(h: HasilKasPT, nama: string): string {
  const W = (i: number) => `W${i + 1} (${labelTanggal(h.minggu[i]!)})`;
  const basi = h.saldoAwalRinci.some((r) => r.basi) ? '; saldo awal basi' : '';
  const min = h.saldoMinimum;
  if (h.warna === 'hijau') {
    const t = h.terendah.pesimis;
    return `${nama} aman 13 minggu: saldo pesimis terendah ${rpRingkas(t.nilai)} di ${W(t.indeks)}, di atas minimum ${rpRingkas(min)}${basi}.`;
  }
  const injDasar = injeksiMinimum(h.mingguan.map((m) => m.saldoAkhir.dasar), min).reduce((a, b) => a + b, 0);
  const injPes = injeksiMinimum(h.mingguan.map((m) => m.saldoAkhir.pesimis), min).reduce((a, b) => a + b, 0);
  if (h.warna === 'kuning') {
    const i = h.mingguKuningPertama!;
    return `${nama} aman di rencana dasar, tetapi versi pesimis turun di bawah minimum mulai ${W(i)} (terendah ${rpRingkas(h.terendah.pesimis.nilai)}); penyangga ${rpRingkas(injPes)}${basi}.`;
  }
  const i = h.mingguMerahPertama!;
  const s = h.mingguan[i]!.saldoAkhir.dasar;
  const habis = h.mingguan.findIndex((m) => m.saldoAkhir.dasar < 0);
  const kalimatHabis = habis >= 0 ? `, kas negatif di ${W(habis)}` : '';
  return `${nama} merah mulai ${W(i)}: saldo dasar ${rpRingkas(s)}, kurang ${rpRingkas(min - s)} dari minimum${kalimatHabis}; butuh ${rpRingkas(injDasar)} (pesimis ${rpRingkas(injPes)}) sampai W13${basi}.`;
}
