import { describe, expect, it } from 'vitest';
import { uraiAngka } from '../../src/impor/angka';

describe('uraiAngka', () => {
  const kasus: [string, number | null][] = [
    ['1.500.000,00', 1500000],
    ['1,500,000.00', 1500000],
    ['1500000', 1500000],
    ['(250.000)', -250000],
    ['-250,000.00', -250000],
    ['Rp 1.500.000', 1500000],
    ['1,500,000.00 CR', 1500000],
    ['250,000.00 DB', -250000],
    ['', null],
    ['1.234,5', 1235], // 1234,50 -> setengah naik
    ['1,234.49', 1234], // .49 dibuang
    ['abc', null],
    // tambahan
    ['1.500', 1500], // satu pemisah + 3 digit = ribuan
    ['1,5', 2], // 1,5 desimal -> 2
    ['-1.234,5', -1235], // setengah menjauhi nol
    ['250.000 D', -250000],
    ['100 K', 100],
    ['0,50', 1],
    ['0', 0],
    ['   ', null],
    ['12ab', null],
  ];
  for (const [masuk, harapan] of kasus) {
    it(`"${masuk}" -> ${harapan}`, () => {
      expect(uraiAngka(masuk)).toBe(harapan);
    });
  }
});
