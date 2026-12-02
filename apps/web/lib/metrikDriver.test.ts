import { describe, expect, it } from 'vitest';
import { formatMetrik, METRIK_DRIVER } from './metrikDriver';

describe('format metrik driver', () => {
  it('persen: 23,456789 -> "23,5%" (sudah dalam persen, 1 desimal, koma Indonesia)', () => {
    expect(formatMetrik('persen', 23.456789)).toBe('23,5%');
  });
  it('rasio: 0,4166… (5/12) -> 41,666…% -> "41,7%"', () => {
    expect(formatMetrik('rasio', 5 / 12)).toBe('41,7%');
  });
  it('jumlah: 12345,6 -> "12.346" (dibulatkan, titik ribuan)', () => {
    expect(formatMetrik('jumlah', 12345.6)).toBe('12.346');
  });
  it('tak hingga / NaN -> "-"', () => {
    expect(formatMetrik('persen', Number.NaN)).toBe('-');
    expect(formatMetrik('rasio', Infinity)).toBe('-');
  });
  it('rasio pakan/pendapatan diformat sebagai rasio, margin kotor sebagai persen', () => {
    expect(METRIK_DRIVER.rasioPakanPendapatan?.jenis).toBe('rasio');
    expect(METRIK_DRIVER.marginKotorPersen?.jenis).toBe('persen');
  });
});
