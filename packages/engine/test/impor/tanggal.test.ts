import { describe, expect, it } from 'vitest';
import { uraiTanggal } from '../../src/impor/tanggal';

describe('uraiTanggal', () => {
  const sah = ['05/12/2026', '5/12/2026', '05-12-2026', '2026-12-05', '05 Dec 2026', '05-Des-2026', '05/12/2026 10:22:01'];
  for (const s of sah) {
    it(`"${s}" -> 2026-12-05`, () => expect(uraiTanggal(s)).toBe('2026-12-05'));
  }
  it('"05/12" + tahun bawaan', () => expect(uraiTanggal('05/12', 2026)).toBe('2026-12-05'));
  it('"05/12" tanpa tahun bawaan -> null', () => expect(uraiTanggal('05/12')).toBeNull());
  it('d/m/y, bukan m/d/y: 03/04/2026 = 3 April', () => expect(uraiTanggal('03/04/2026')).toBe('2026-04-03'));
  it('29/02/2028 (kabisat) sah', () => expect(uraiTanggal('29/02/2028')).toBe('2028-02-29'));
  for (const s of ['31/02/2026', '13/13/2026', 'x', '']) {
    it(`tolak "${s}"`, () => expect(uraiTanggal(s)).toBeNull());
  }
});
