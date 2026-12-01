// P5 #2: versi yang belum digulir tidak boleh kehilangan sisa minggu lalu dan minggu ekor.
import { beforeEach, describe, expect, it } from 'vitest';
import { ID_PENGGUNA } from '@kas/data';
import { tambahHari } from '@kas/engine';
import { SumberDemo, dataDemo, resetDemo } from './sumber/demo';
import { bangunPandangan } from './pandangan';
import { gulirSementara } from './gulirSementara';
import { selMinggu13 } from './isiMinggu13';

const W1 = '2026-12-07';
const SENIN_DEPAN = '2026-12-14';

/** Sumber demo yang "hari ini"-nya seminggu kemudian, agar Gulir ke 14 Des diizinkan. */
class DemoMingguDepan extends SumberDemo {
  override hariIni() { return SENIN_DEPAN; }
}

beforeEach(() => resetDemo());

describe('gulir sementara (P5 #2)', () => {
  it('versi sudah mutakhir: sel dipakai apa adanya', () => {
    const isi = dataDemo();
    const v = isi.versi.find((x) => x.ptId === 'GJP' && x.status === 'aktif')!;
    expect(v.w1).toBe(W1);
    const h = gulirSementara(isi, 'GJP', v, W1);
    expect(h.minggu).toBe(0);
    expect(h.sel).toHaveLength(isi.sel.filter((s) => s.versiId === v.id).length);
  });

  it('Senin berikutnya tanpa Gulir: sama persis dengan sesudah Gulir sungguhan, plus peringatan', async () => {
    // pandangan data yang belum digulir, dilihat pada Senin berikutnya
    const basi = bangunPandangan(structuredClone(dataDemo()), SENIN_DEPAN);
    // gulir sungguhan untuk tiap PT, sama dengan aksi Gulir (gulir + selMinggu13 + simpanSel)
    const pemilik = dataDemo().anggota.find((x) => x.userId === ID_PENGGUNA.pemilik)!;
    const s = new DemoMingguDepan({ mode: 'demo', anggota: pemilik });
    for (const pt of ['GJP', 'WINATA', 'GASTRON']) {
      const r = await s.gulir(pt, SENIN_DEPAN);
      await s.simpanSel(selMinggu13(await s.muat(), pt, r.versiBaru, SENIN_DEPAN));
    }
    const digulir = bangunPandangan(dataDemo(), SENIN_DEPAN);
    for (const [a, b] of basi.pt.map((x, i) => [x, digulir.pt[i]!] as const)) {
      expect(a.kas.mingguan.map((m) => m.saldoAkhir), a.pt.id).toEqual(b.kas.mingguan.map((m) => m.saldoAkhir));
      expect(a.temuan.join(' ')).toContain('rencana belum digulir');
      expect(b.temuan.join(' ')).not.toContain('rencana belum digulir');
    }
  });

  it('sisa keluar minggu lalu dibawa ke W1 (keyakinan C) dan W13 terisi', () => {
    const isi = dataDemo();
    const v = isi.versi.find((x) => x.ptId === 'GJP' && x.status === 'aktif')!;
    const k = isi.kategori.find((x) => x.ptId === 'GJP' && x.kode === 'BIAYA_TETAP')!;
    // rencana keluar 1.000.000 di minggu lalu (W1 versi), tanpa aktual
    isi.sel = isi.sel.filter((x) => !(x.versiId === v.id && x.kategoriId === k.id && x.minggu === W1));
    isi.sel.push({ versiId: v.id, ptId: 'GJP', kategoriId: k.id, minggu: W1, nilai: 1_000_000, rendah: null, tinggi: null, keyakinan: 'A', asal: 'kontrak', usdSen: null, kursX100: null, catatan: null, persetujuanId: null });
    const awalW1Baru = isi.sel.find((x) => x.versiId === v.id && x.kategoriId === k.id && x.minggu === SENIN_DEPAN)?.nilai ?? 0;
    const h = gulirSementara(isi, 'GJP', v, SENIN_DEPAN);
    const w1 = h.sel.find((x) => x.kategoriId === k.id && x.minggu === SENIN_DEPAN)!;
    // tangan: W1 baru = isi semula + 1.000.000 (sisa, tidak ada aktual BIAYA_TETAP di minggu 7 Des REKAAN)
    expect(w1.nilai).toBe(awalW1Baru + 1_000_000);
    expect(w1.keyakinan).toBe('C');
    const w13 = tambahHari(SENIN_DEPAN, 84);
    expect(h.sel.some((x) => x.minggu === w13)).toBe(true);
    // pandangan: baris BIAYA_TETAP W1 memuat sisa itu
    const p = bangunPandangan(isi, SENIN_DEPAN).pt.find((x) => x.pt.id === 'GJP')!;
    expect(p.kas.baris.find((b) => b.baris.id === k.id)!.sel[0]!.nilai).toBe(awalW1Baru + 1_000_000);
  });
});
