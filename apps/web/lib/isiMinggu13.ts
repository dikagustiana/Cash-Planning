/**
 * Sesudah gulir: isi minggu ke-13 baru untuk baris driver dan baris cicilan berjadwal (P2 #8).
 * Driver dijalankan dari parameter versi baru dengan piutang/utang awal = 0 (sudah tertagih di versi lama),
 * lalu hanya minggu ke-13 yang diambil. Cicilan diambil dari jadwal fasilitas. Murni — diuji vitest.
 */
import type { IsiData, Sel } from '@kas/data';
import { driverKeSel, jalankanDriver, jadwalKeMinggu, KODE_DRIVER, daftarMinggu, type KodeDriver } from '@kas/engine';

export function selMinggu13(isi: IsiData, ptId: string, versiId: string, w1: string): Sel[] {
  const w13 = daftarMinggu(w1, 13)[12]!;
  const out: Sel[] = [];
  const kategori = isi.kategori.filter((k) => k.ptId === ptId);
  for (const d of isi.driver.filter((x) => x.versiId === versiId)) {
    const kode = d.kode as KodeDriver;
    const parameter = { ...d.parameter, piutangAwal: 0, utangPeternakAwal: 0 };
    const peta: Record<string, string> = {};
    for (const kb of Object.values(KODE_DRIVER[kode])) {
      const k = kategori.find((x) => x.kode === kb);
      if (k) peta[kb] = k.id;
    }
    for (const x of driverKeSel(jalankanDriver(kode, w1, parameter), w1, peta)) {
      if (x.minggu !== w13) continue;
      out.push({ versiId, ptId, kategoriId: x.barisId, minggu: w13, nilai: x.nilai, rendah: null, tinggi: null, keyakinan: x.keyakinan, asal: 'driver', usdSen: x.usdSen ?? null, kursX100: x.kursX100 ?? null, catatan: x.catatan, persetujuanId: null });
    }
  }
  for (const k of kategori.filter((x) => x.fasilitasId && (x.kelompok === 'cicilan_pokok' || x.kelompok === 'cicilan_bunga'))) {
    const f = isi.fasilitas.find((x) => x.id === k.fasilitasId);
    const j = jadwalKeMinggu(isi.jadwalFasilitas.filter((x) => x.fasilitasId === k.fasilitasId), w1, 13);
    const v = (k.kelompok === 'cicilan_pokok' ? j.pokok : j.bunga)[12]!;
    if (v > 0) out.push({ versiId, ptId, kategoriId: k.id, minggu: w13, nilai: v, rendah: null, tinggi: null, keyakinan: f?.keyakinanJadwal ?? 'C', asal: 'jadwal_bank', usdSen: null, kursX100: null, catatan: 'jadwal fasilitas (gulir)', persetujuanId: null });
  }
  return out;
}
