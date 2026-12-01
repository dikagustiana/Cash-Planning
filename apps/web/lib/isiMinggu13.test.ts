import { describe, expect, it } from 'vitest';
import { buatRekaan } from '@kas/data';
import { daftarMinggu } from '@kas/engine';
import { selMinggu13 } from './isiMinggu13';

describe('isi minggu ke-13 sesudah gulir', () => {
  it('baris driver & cicilan berjadwal terisi hanya di minggu ke-13 versi baru', () => {
    const isi = buatRekaan();
    for (const pt of ['GJP', 'WINATA', 'GASTRON']) {
      const v = isi.versi.find((x) => x.ptId === pt && x.status === 'aktif')!;
      const w1 = '2026-12-14';
      const sel = selMinggu13(isi, pt, v.id, w1);
      const w13 = daftarMinggu(w1, 13)[12]!;
      expect(sel.length).toBeGreaterThan(0);
      expect(sel.every((s) => s.minggu === w13 && s.versiId === v.id && Number.isSafeInteger(s.nilai))).toBe(true);
      expect(sel.some((s) => s.asal === 'driver' && s.nilai > 0)).toBe(true);
    }
  });
});
