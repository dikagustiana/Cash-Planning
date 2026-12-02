/**
 * Gulir sementara untuk tampilan (P5 #2). W1 layar maju sendiri tiap Senin, sedangkan versi aktif baru maju
 * saat keuangan PT menekan Gulir. Tanpa ini, sisa rencana minggu lalu yang belum terjadi hilang dan minggu-minggu
 * ekor kosong — saldo ke depan tampak terlalu bagus. Fungsi ini meniru langkah gulir (demo.gulir / SQL gulir_rencana
 * + selMinggu13) per minggu, hanya di memori: tidak ada yang disimpan. Murni — diuji vitest.
 */
import type { IsiData, Sel, VersiRencana } from '@kas/data';
import { tambahHari } from '@kas/engine';
import { selMinggu13 } from './isiMinggu13';

const DIKECUALIKAN = new Set(['dana_pusat_masuk', 'dana_pusat_kembali', 'pindah_buku']);

export interface HasilGulirSementara {
  sel: Sel[];
  /** jumlah minggu yang digulir sementara (0 = versi sudah mutakhir) */
  minggu: number;
  /** jumlah sel sisa minggu lalu yang dibawa ke W1 */
  dibawa: number;
}

export function gulirSementara(isi: IsiData, ptId: string, versi: VersiRencana, w1: string): HasilGulirSementara {
  const asli = isi.sel.filter((s) => s.versiId === versi.id);
  if (versi.w1 >= w1) return { sel: asli, minggu: 0, dibawa: 0 };

  const kat = new Map(isi.kategori.filter((k) => k.ptId === ptId).map((k) => [k.id, k]));
  const lawan = new Map(isi.lawan.map((l) => [l.id, l]));
  const keluarInternal = (kategoriId: string) => {
    const k = kat.get(kategoriId);
    const l = k?.lawanId ? lawan.get(k.lawanId) : undefined;
    return !!k && k.arah === 'keluar' && !!l && (l.jenis === 'pihak_terkait' || l.jenis === 'pt_grup');
  };

  // sel per (kategori, minggu); dimulai dari versi aktif
  const peta = new Map<string, Sel>();
  const kunci = (s: { kategoriId: string; minggu: string }) => `${s.kategoriId}|${s.minggu}`;
  for (const s of asli) peta.set(kunci(s), { ...s });

  let langkah = 0;
  let dibawa = 0;
  for (let lama = versi.w1; lama < w1; lama = tambahHari(lama, 7)) {
    const baru = tambahHari(lama, 7);
    const w13 = tambahHari(baru, 84);
    langkah++;
    // 1. sisa minggu yang ditinggalkan (rencana - aktual) dibawa ke W1 baru, keyakinan C (sama dengan gulir)
    for (const s0 of [...peta.values()].filter((x) => x.minggu === lama && x.nilai > 0)) {
      const k = kat.get(s0.kategoriId);
      if (!k || DIKECUALIKAN.has(k.kelompok) || keluarInternal(k.id)) continue;
      const akt = isi.mutasi
        .filter((m) => m.kategoriId === k.id && m.tanggal >= lama && m.tanggal <= tambahHari(lama, 6))
        .reduce((t, m) => t + (k.arah === 'masuk' ? m.jumlah : -m.jumlah), 0);
      const sisa = s0.nilai - akt;
      if (sisa <= 0) continue;
      const ada = peta.get(kunci({ kategoriId: k.id, minggu: baru }));
      if (ada) {
        Object.assign(ada, { nilai: ada.nilai + sisa, rendah: null, tinggi: null, keyakinan: 'C', usdSen: null, kursX100: null, catatan: `${ada.catatan ? ada.catatan + '; ' : ''}sisa minggu ${lama} yang belum terjadi` });
      } else {
        peta.set(kunci({ kategoriId: k.id, minggu: baru }), { versiId: versi.id, ptId, kategoriId: k.id, minggu: baru, nilai: sisa, rendah: null, tinggi: null, keyakinan: 'C', asal: 'gulir', usdSen: null, kursX100: null, catatan: `sisa minggu ${lama} yang belum terjadi`, persetujuanId: null });
      }
      dibawa++;
    }
    // gulir hanya menyalin [W1 baru, W13): sel lama di W13 atau sesudahnya tidak ikut
    for (const [kk, s] of peta) if (s.minggu >= w13) peta.delete(kk);
    // 2. minggu ke-13 baru: rata-rata 4 minggu untuk baris tebakan/gulir
    {
      const per = new Map<string, number>();
      for (const s of peta.values()) {
        if (s.minggu < tambahHari(w13, -28) || s.minggu >= w13 || (s.asal !== 'tebakan' && s.asal !== 'gulir')) continue;
        const k = kat.get(s.kategoriId);
        if (!k || k.kelompok === 'dana_pusat_masuk' || k.kelompok === 'dana_pusat_kembali' || keluarInternal(k.id)) continue;
        per.set(s.kategoriId, (per.get(s.kategoriId) ?? 0) + s.nilai);
      }
      for (const [kategoriId, jumlah] of per) {
        peta.set(kunci({ kategoriId, minggu: w13 }), { versiId: versi.id, ptId, kategoriId, minggu: w13, nilai: Math.round(jumlah / 4), rendah: null, tinggi: null, keyakinan: 'C', asal: 'gulir', usdSen: null, kursX100: null, catatan: 'rata-rata 4 minggu (gulir sementara)', persetujuanId: null });
      }
      // 3. driver & cicilan berjadwal menimpa (sama dengan aksi gulir: simpanSel(selMinggu13))
      for (const s of selMinggu13(isi, ptId, versi.id, baru)) peta.set(kunci(s), s);
    }
  }
  return { sel: [...peta.values()], minggu: langkah, dibawa };
}
