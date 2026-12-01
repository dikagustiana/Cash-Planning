/**
 * Air terjun pembayaran: saat kas kurang, bayar menurut prioritas (kecil = dulu);
 * sisa ditunda dan digulir ke minggu berikutnya sebagai tunggakan (dampak berantai terlihat).
 */
import type { Rupiah } from './uang';
import type { Tanggal } from './minggu';

export interface BarisBayar {
  barisId: string;
  nama: string;
  prioritas: number;
  nilai: Rupiah[]; // tagihan baru per minggu
}

export interface InputAirTerjun {
  minggu: Tanggal[];
  saldoAwal: Rupiah;
  masuk: Rupiah[];
  keluar: BarisBayar[];
  /** batas bawah kas yang dijaga saat membayar (bawaan 0) */
  batas?: Rupiah;
  injeksi?: Rupiah[];
}

export interface MingguAirTerjun {
  minggu: Tanggal;
  saldoAwal: Rupiah;
  masuk: Rupiah;
  injeksi: Rupiah;
  tagihan: Rupiah; // baru + tunggakan
  dibayar: { barisId: string; jumlah: Rupiah }[];
  ditunda: { barisId: string; jumlah: Rupiah; umurMinggu: number }[];
  saldoAkhir: Rupiah;
  totalDitunda: Rupiah;
}

export interface HasilAirTerjun {
  mingguan: MingguAirTerjun[];
  ditundaMaks: Rupiah;
  tunggakanTerlamaMinggu: number;
  tunggakanAkhir: Rupiah;
  barisTerdampak: string[];
}

export function airTerjun(input: InputAirTerjun): HasilAirTerjun {
  const batas = input.batas ?? 0;
  const urut = [...input.keluar].map((b, i) => ({ b, i })).sort((x, y) => x.b.prioritas - y.b.prioritas || x.i - y.i).map((x) => x.b);
  // tunggakan per baris: antrean FIFO [jumlah, mingguAsal]
  const antre = new Map<string, { jumlah: Rupiah; asal: number }[]>(urut.map((b) => [b.barisId, []]));
  const mingguan: MingguAirTerjun[] = [];
  let saldo = input.saldoAwal;
  let ditundaMaks = 0, terlama = 0;
  const terdampak = new Set<string>();
  input.minggu.forEach((m, w) => {
    const masuk = input.masuk[w] ?? 0;
    const inj = input.injeksi?.[w] ?? 0;
    const awal = saldo;
    let dana = Math.max(0, awal + masuk + inj - batas);
    const dibayar: MingguAirTerjun['dibayar'] = [];
    const ditunda: MingguAirTerjun['ditunda'] = [];
    let tagihan = 0;
    let bayarTotal = 0;
    for (const b of urut) {
      const q = antre.get(b.barisId)!;
      const baru = b.nilai[w] ?? 0;
      if (baru > 0) q.push({ jumlah: baru, asal: w });
      let bayar = 0;
      for (const item of q) tagihan += item.jumlah;
      while (q.length && dana > 0) {
        const it = q[0]!;
        const x = Math.min(it.jumlah, dana);
        it.jumlah -= x; dana -= x; bayar += x;
        if (it.jumlah === 0) q.shift();
      }
      if (bayar > 0) dibayar.push({ barisId: b.barisId, jumlah: bayar });
      bayarTotal += bayar;
      const sisa = q.reduce((t, it) => t + it.jumlah, 0);
      if (sisa > 0) {
        const umur = w - (q[0]?.asal ?? w);
        ditunda.push({ barisId: b.barisId, jumlah: sisa, umurMinggu: umur });
        terdampak.add(b.barisId);
        terlama = Math.max(terlama, umur + 1);
      }
    }
    saldo = awal + masuk + inj - bayarTotal;
    const totalDitunda = ditunda.reduce((t, d) => t + d.jumlah, 0);
    ditundaMaks = Math.max(ditundaMaks, totalDitunda);
    mingguan.push({ minggu: m, saldoAwal: awal, masuk, injeksi: inj, tagihan, dibayar, ditunda, saldoAkhir: saldo, totalDitunda });
  });
  return {
    mingguan, ditundaMaks, tunggakanTerlamaMinggu: terlama,
    tunggakanAkhir: mingguan.at(-1)?.totalDitunda ?? 0, barisTerdampak: [...terdampak],
  };
}
