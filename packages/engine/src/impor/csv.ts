/**
 * Pembaca CSV + alat bersama pengurai (dipakai bca/bni/mandiri/ocbc/aging).
 * Murni, tanpa I/O.
 */
import type { BankImpor, HasilUrai } from './jenis';
import { uraiAngka } from './angka';
import { uraiTanggal } from './tanggal';

/* ---------------------------------------------------------------- CSV */

function tebakPemisah(t: string): string {
  const hitung: Record<string, number> = { ',': 0, ';': 0, '\t': 0 };
  let kutip = false;
  let barisTakKosong = 0;
  let adaIsi = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i] as string;
    if (c === '"') kutip = !kutip;
    if (kutip) {
      adaIsi = true;
      continue;
    }
    if (c === '\n' || c === '\r') {
      if (adaIsi) barisTakKosong++;
      adaIsi = false;
      if (barisTakKosong >= 5) break;
      continue;
    }
    if (c in hitung) hitung[c] = (hitung[c] ?? 0) + 1;
    if (c.trim() !== '') adaIsi = true;
  }
  let terbaik = ',';
  for (const p of [';', '\t']) if ((hitung[p] ?? 0) > (hitung[terbaik] ?? 0)) terbaik = p;
  return terbaik;
}

/** Urai teks CSV ke baris sel. Pemisah otomatis (',' ';' tab), kutip ganda, BOM dibuang, baris kosong dibuang. */
export function uraiCsv(teks: string): string[][] {
  const t = teks.replace(/^﻿/, '');
  const pemisah = tebakPemisah(t);
  const hasil: string[][] = [];
  let sel = '';
  let baris: string[] = [];
  let kutip = false;
  const tutup = () => {
    baris.push(sel);
    sel = '';
    const b = baris.map((x) => x.trim());
    baris = [];
    if (b.some((x) => x !== '')) hasil.push(b);
  };
  for (let i = 0; i < t.length; i++) {
    const c = t[i] as string;
    if (kutip) {
      if (c === '"') {
        if (t[i + 1] === '"') {
          sel += '"';
          i++;
        } else kutip = false;
      } else sel += c;
    } else if (c === '"' && sel.trim() === '') {
      kutip = true;
      sel = '';
    } else if (c === pemisah) {
      baris.push(sel);
      sel = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      tutup();
    } else sel += c;
  }
  if (sel !== '' || baris.length > 0) tutup();
  return hasil;
}

/* ------------------------------------------------------ alat bersama */

export function norm(s: string): string {
  return (s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
}

export function hasilKosong(bank: BankImpor): HasilUrai {
  return { bank, akhiranRekening: null, periode: null, saldoAwal: null, saldoAkhir: null, mutasi: [], peringatan: [] };
}

/** Hanya 4 digit terakhir; tidak pernah nomor lengkap. */
export function akhiranDari(digits: string): string | null {
  const d = (digits ?? '').replace(/\D/g, '');
  return d === '' ? null : d.slice(-4);
}

const DT = String.raw`(?:\d{1,2}[/ -](?:\d{1,2}|[A-Za-z]{3,9})[/ -]\d{4}|\d{4}-\d{2}-\d{2})`;
const POLA_PERIODE = new RegExp(String.raw`(?:periode|period)\s*:?\s*(${DT})\s*(?:-|to|s/d|sd|sampai)\s*(${DT})`, 'i');
const POLA_REKENING = /(?:no\.?\s*rekening|nomor\s*rekening|account\s*(?:no\.?|number)|rekening)\s*:?\s*(\d[\d\-\s]{2,})/i;

export function cariPeriode(teks: string): { dari: string; sampai: string } | null {
  const m = POLA_PERIODE.exec(teks);
  if (!m) return null;
  const dari = uraiTanggal(m[1] ?? '');
  const sampai = uraiTanggal(m[2] ?? '');
  if (!dari || !sampai || dari > sampai) return null;
  return { dari, sampai };
}

export function cariRekening(teks: string): string | null {
  const m = POLA_REKENING.exec(teks);
  return m ? akhiranDari(m[1] ?? '') : null;
}

/** Tanggal berkas; "05/12" tanpa tahun mengambil tahun dari periode (lintas tahun ditangani). */
export function tanggalDenganPeriode(s: string, periode: { dari: string; sampai: string } | null): string | null {
  const langsung = uraiTanggal(s);
  if (langsung) return langsung;
  if (!periode) return null;
  const y = Number(periode.dari.slice(0, 4));
  const t = uraiTanggal(s, y);
  if (!t) return null;
  if (t < periode.dari) {
    const t2 = uraiTanggal(s, y + 1);
    if (t2 && t2 <= periode.sampai) return t2;
  }
  return t;
}

export type JenisLabel = 'awal' | 'akhir' | 'debet' | 'kredit';

const POLA_LABEL: [JenisLabel, RegExp][] = [
  ['awal', /^(saldo awal|opening balance|beginning balance|saldo sebelumnya)/],
  ['akhir', /^(saldo akhir|closing balance|ending balance)/],
  ['debet', /^(mutasi debet|mutasi debit|total debet|total debit)/],
  ['kredit', /^(mutasi kredit|total kredit|total credit)/],
];

/** Baris saldo awal/akhir/total mutasi: label di salah satu sel, nilai di sel itu (sesudah ':') atau sel berikutnya. */
export function bacaLabel(baris: string[]): { jenis: JenisLabel; nilai: number | null } | null {
  for (let i = 0; i < baris.length; i++) {
    const n = norm(baris[i] ?? '');
    if (n === '') continue;
    for (const [jenis, pola] of POLA_LABEL) {
      if (!pola.test(n)) continue;
      const sel = baris[i] ?? '';
      const kolon = sel.indexOf(':');
      if (kolon >= 0) {
        const v = uraiAngka(sel.slice(kolon + 1));
        if (v !== null) return { jenis, nilai: v };
      }
      for (let j = i + 1; j < baris.length; j++) {
        const v = uraiAngka(baris[j] ?? '');
        if (v !== null) return { jenis, nilai: v };
      }
      return { jenis, nilai: null };
    }
    return null; // hanya sel berisi pertama yang menentukan, kecuali OCBC (label di sel lain) di bawah
  }
  return null;
}

/** Seperti bacaLabel, tetapi label boleh di sel mana pun (OCBC: label di kolom Description). */
export function bacaLabelMana(baris: string[]): { jenis: JenisLabel; nilai: number | null } | null {
  for (let i = 0; i < baris.length; i++) {
    if (norm(baris[i] ?? '') === '') continue;
    const r = bacaLabel(baris.slice(i));
    if (r) return r;
  }
  return null;
}

export function terapkanLabel(h: HasilUrai, l: { jenis: JenisLabel; nilai: number | null }): void {
  if (l.nilai === null) return;
  if (l.jenis === 'awal') h.saldoAwal = l.nilai;
  else if (l.jenis === 'akhir') h.saldoAkhir = l.nilai;
}

/** Baris info di atas judul: rekening, periode, saldo. */
export function bacaInfo(h: HasilUrai, baris: string[]): void {
  const teks = baris.join(' ');
  if (h.akhiranRekening === null) h.akhiranRekening = cariRekening(teks);
  if (h.periode === null) h.periode = cariPeriode(teks);
  const l = bacaLabelMana(baris);
  if (l) terapkanLabel(h, l);
}

/** Pemeriksaan saldo bersama: saldo awal + mutasi = saldo akhir, dan saldo berjalan. */
export function periksaSaldo(h: HasilUrai): void {
  const total = h.mutasi.reduce((a, m) => a + m.jumlah, 0);
  if (h.saldoAwal !== null && h.saldoAkhir !== null) {
    const selisih = h.saldoAkhir - (h.saldoAwal + total);
    if (selisih !== 0) {
      h.peringatan.push(
        `Saldo akhir tidak cocok: saldo awal + mutasi = ${h.saldoAwal + total}, di berkas ${h.saldoAkhir}, selisih ${selisih} rupiah`,
      );
    }
  }
  let sebelum: number | null = h.saldoAwal;
  for (const m of h.mutasi) {
    if (m.saldo === null) {
      sebelum = null;
      continue;
    }
    if (sebelum !== null) {
      const selisih = m.saldo - (sebelum + m.jumlah);
      if (selisih !== 0) {
        h.peringatan.push(`Saldo berjalan tidak cocok pada mutasi urutan ${m.urutan}: selisih ${selisih} rupiah`);
      }
    }
    sebelum = m.saldo;
  }
}

export function rapikan(s: string): string {
  return (s ?? '').replace(/\s+/g, ' ').trim();
}

/* ---------------------------------- pengurai kolom Debit / Kredit */

export interface SpekDebetKredit {
  bank: BankImpor;
  /** Apakah baris (sel sudah dinormalkan) adalah baris judul. */
  adalahJudul: (sel: string[]) => boolean;
  /** Kolom nomor rekening di tiap baris (Mandiri). */
  kolomRekening?: RegExp;
}

const P_TGL = /^(post date|tanggal transaksi|transaction date|tanggal|tgl)/;
const P_KET = /^(description|keterangan|uraian)$/;
const P_KET2 = /^(description ?2|keterangan ?2)$/;
const P_DEBIT = /^(debit|debet)$/;
const P_KREDIT = /^(credit|kredit)$/;
const P_SALDO = /^(balance|saldo)$/;

export function uraiDebetKredit(baris: string[][], spek: SpekDebetKredit): HasilUrai {
  const h = hasilKosong(spek.bank);
  const iJudul = baris.findIndex((r) => spek.adalahJudul(r.map(norm)));
  if (iJudul < 0) {
    for (const r of baris) bacaInfo(h, r);
    h.peringatan.push('Baris judul kolom tidak ditemukan; tidak ada mutasi yang dibaca');
    return h;
  }
  for (const r of baris.slice(0, iJudul)) bacaInfo(h, r);

  const judul = (baris[iJudul] ?? []).map(norm);
  const kolom = (p: RegExp) => judul.findIndex((c) => p.test(c));
  const iTgl = kolom(P_TGL);
  const iKet = kolom(P_KET);
  const iKet2 = kolom(P_KET2);
  const iDebit = kolom(P_DEBIT);
  const iKredit = kolom(P_KREDIT);
  const iSaldo = kolom(P_SALDO);
  const iRek = spek.kolomRekening ? kolom(spek.kolomRekening) : -1;
  if (iTgl < 0 || iDebit < 0 || iKredit < 0) {
    h.peringatan.push('Kolom tanggal/debit/kredit tidak lengkap di baris judul; tidak ada mutasi yang dibaca');
    return h;
  }

  for (let i = iJudul + 1; i < baris.length; i++) {
    const r = baris[i] ?? [];
    const nomor = i + 1;
    const tgl = tanggalDenganPeriode(r[iTgl] ?? '', h.periode);
    if (iRek >= 0 && h.akhiranRekening === null) h.akhiranRekening = akhiranDari(r[iRek] ?? '');
    if (!tgl) {
      const l = bacaLabelMana(r);
      if (l) {
        terapkanLabel(h, l);
        continue;
      }
      h.peringatan.push(`Baris ${nomor} dilewati: tanggal tidak sah ("${r[iTgl] ?? ''}")`);
      continue;
    }
    const debit = Math.abs(uraiAngka(r[iDebit] ?? '') ?? 0);
    const kredit = Math.abs(uraiAngka(r[iKredit] ?? '') ?? 0);
    const jumlah = kredit - debit;
    const ket = rapikan(`${iKet >= 0 ? (r[iKet] ?? '') : ''} ${iKet2 >= 0 ? (r[iKet2] ?? '') : ''}`);
    if (jumlah === 0) {
      h.peringatan.push(`Baris ${nomor} dilewati: jumlah 0 ("${ket}")`);
      continue;
    }
    h.mutasi.push({
      urutan: h.mutasi.length,
      tanggal: tgl,
      keterangan: ket,
      jumlah,
      saldo: iSaldo >= 0 ? uraiAngka(r[iSaldo] ?? '') : null,
    });
  }
  periksaSaldo(h);
  return h;
}
