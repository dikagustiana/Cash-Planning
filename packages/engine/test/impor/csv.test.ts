import { describe, expect, it } from 'vitest';
import { uraiCsv } from '../../src/impor/csv';

describe('uraiCsv', () => {
  it('kutip berisi koma', () => {
    expect(uraiCsv('a,"1,500,000.00",c')).toEqual([['a', '1,500,000.00', 'c']]);
  });
  it('"" di dalam kutip', () => {
    expect(uraiCsv('a,"dia bilang ""halo"" lalu pergi",c')).toEqual([['a', 'dia bilang "halo" lalu pergi', 'c']]);
  });
  it('pemisah titik koma', () => {
    expect(uraiCsv('a;b;c\n1;2;3')).toEqual([['a', 'b', 'c'], ['1', '2', '3']]);
  });
  it('pemisah tab', () => {
    expect(uraiCsv('a\tb\tc\n1\t2\t3')).toEqual([['a', 'b', 'c'], ['1', '2', '3']]);
  });
  it('titik koma dengan angka berkoma tak dikutip', () => {
    expect(uraiCsv('a;b\n1;1,5')).toEqual([['a', 'b'], ['1', '1,5']]);
  });
  it('buang BOM', () => {
    expect(uraiCsv('﻿Tanggal,Jumlah\n1,2')).toEqual([['Tanggal', 'Jumlah'], ['1', '2']]);
  });
  it('baris kosong dibuang; CRLF', () => {
    expect(uraiCsv('a,b\r\n\r\n,,\r\nc,d\r\n')).toEqual([['a', 'b'], ['c', 'd']]);
  });
  it('kutip berisi baris baru', () => {
    expect(uraiCsv('a,"x\ny",b')).toEqual([['a', 'x\ny', 'b']]);
  });
  it('teks kosong', () => {
    expect(uraiCsv('')).toEqual([]);
  });
});
