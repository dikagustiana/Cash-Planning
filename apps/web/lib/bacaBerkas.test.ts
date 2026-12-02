import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { bacaBaris } from './bacaBerkas';

const enc = (s: string) => new TextEncoder().encode(s);

describe('bacaBaris', () => {
  it('CSV dengan BOM dan kutip menjadi baris yang benar', async () => {
    const teks = '﻿Tanggal,Keterangan,Jumlah\n01/12/2026,"TRF, MASUK ""REKAAN""","1,500,000.00"\n\n02/12/2026,BIAYA,250000\n';
    const b = await bacaBaris(enc(teks), 'x.CSV');
    // BOM dibuang: sel pertama "Tanggal"; kutip ganda dibuka; baris kosong dibuang -> 3 baris
    expect(b).toEqual([
      ['Tanggal', 'Keterangan', 'Jumlah'],
      ['01/12/2026', 'TRF, MASUK "REKAAN"', '1,500,000.00'],
      ['02/12/2026', 'BIAYA', '250000'],
    ]);
  });

  it('.txt dibaca seperti CSV', async () => {
    expect(await bacaBaris(enc('a;b\n1;2'), 'catatan.txt')).toEqual([['a', 'b'], ['1', '2']]);
  });

  it('XLSX: tanggal Date, angka, teks, rumus, kosong menjadi string', async () => {
    const buku = new ExcelJS.Workbook();
    const ws = buku.addWorksheet('Lembar1');
    buku.addWorksheet('Lembar2').addRow(['abaikan']);
    ws.addRow(['Tanggal', 'Keterangan', 'Jumlah', 'Saldo']);
    ws.addRow([new Date(Date.UTC(2026, 11, 5)), 'TRF MASUK REKAAN', 1500000, { formula: 'C2*2', result: 3000000 }]);
    ws.addRow([new Date(Date.UTC(2026, 0, 9)), 'BIAYA', -250000.5, null]);
    const isi = new Uint8Array(await buku.xlsx.writeBuffer());
    const b = await bacaBaris(isi, 'contoh.xlsx');
    // 5 Des 2026 -> 05/12/2026; 9 Jan 2026 -> 09/01/2026; angka tanpa pemisah; rumus -> hasilnya; kosong -> ''
    expect(b).toEqual([
      ['Tanggal', 'Keterangan', 'Jumlah', 'Saldo'],
      ['05/12/2026', 'TRF MASUK REKAAN', '1500000', '3000000'],
      ['09/01/2026', 'BIAYA', '-250000.5', ''],
    ]);
  });

  it('format .pdf ditolak', async () => {
    await expect(bacaBaris(enc('%PDF'), 'rekening.pdf')).rejects.toThrow('format tidak didukung (pakai CSV atau XLSX)');
    await expect(bacaBaris(enc('x'), 'tanpaekstensi')).rejects.toThrow('format tidak didukung');
  });
});
