/** Pembaca berkas impor (CSV/TXT/XLSX) menjadi baris sel teks, siap untuk pengurai di @kas/engine. */
import ExcelJS from 'exceljs';
import { uraiCsv } from '@kas/engine';

const GALAT_FORMAT = 'format tidak didukung (pakai CSV atau XLSX)';

function ekstensi(nama: string): string {
  const i = nama.lastIndexOf('.');
  return i < 0 ? '' : nama.slice(i + 1).toLowerCase();
}

const dua = (n: number) => String(n).padStart(2, '0');

function selKeTeks(nilai: ExcelJS.CellValue): string {
  if (nilai === null || nilai === undefined) return '';
  if (nilai instanceof Date) return `${dua(nilai.getUTCDate())}/${dua(nilai.getUTCMonth() + 1)}/${nilai.getUTCFullYear()}`;
  if (typeof nilai === 'number') return String(nilai);
  if (typeof nilai === 'boolean') return nilai ? 'TRUE' : 'FALSE';
  if (typeof nilai === 'string') return nilai.trim();
  if (typeof nilai === 'object') {
    if ('result' in nilai) return selKeTeks((nilai as { result?: ExcelJS.CellValue }).result ?? null); // rumus -> hasilnya
    if ('richText' in nilai) return nilai.richText.map((r) => r.text).join('').trim();
    if ('text' in nilai) return String(nilai.text ?? '').trim(); // tautan
    if ('error' in nilai) return '';
  }
  return '';
}

export async function bacaBaris(isi: Uint8Array, namaBerkas: string): Promise<string[][]> {
  const ext = ekstensi(namaBerkas);
  if (ext === 'csv' || ext === 'txt') return uraiCsv(new TextDecoder('utf-8').decode(isi).replace(/^﻿/, ''));
  if (ext !== 'xlsx') throw new Error(GALAT_FORMAT);
  const buku = new ExcelJS.Workbook();
  await buku.xlsx.load(Buffer.from(isi) as unknown as ArrayBuffer);
  const lembar = buku.worksheets[0];
  if (!lembar) return [];
  const hasil: string[][] = [];
  const lebar = lembar.columnCount;
  for (let r = 1; r <= lembar.rowCount; r++) {
    const baris = lembar.getRow(r);
    const sel: string[] = [];
    for (let c = 1; c <= lebar; c++) sel.push(selKeTeks(baris.getCell(c).value));
    if (sel.some((x) => x !== '')) hasil.push(sel);
  }
  return hasil;
}
