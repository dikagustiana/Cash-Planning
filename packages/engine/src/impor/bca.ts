/**
 * BCA (KlikBCA Bisnis CSV): satu kolom Jumlah dengan akhiran CR/DB (di sel yang sama atau sel sesudahnya),
 * tanggal "05/12" (tahun dari Periode) atau PEND (= tanggal akhir periode).
 */
import type { HasilUrai } from './jenis';
import { uraiAngka } from './angka';
import {
  bacaInfo, bacaLabelMana, hasilKosong, norm, periksaSaldo, rapikan, tanggalDenganPeriode, terapkanLabel,
} from './csv';

export function uraiBCA(baris: string[][]): HasilUrai {
  const h = hasilKosong('BCA');
  const iJudul = baris.findIndex((r) => {
    const n = r.map(norm);
    return n.some((c) => c.startsWith('tanggal')) && n.includes('keterangan') && n.includes('jumlah');
  });
  if (iJudul < 0) {
    for (const r of baris) bacaInfo(h, r);
    h.peringatan.push('Baris judul kolom tidak ditemukan; tidak ada mutasi yang dibaca');
    return h;
  }
  for (const r of baris.slice(0, iJudul)) bacaInfo(h, r);

  const judul = (baris[iJudul] ?? []).map(norm);
  const iTgl = judul.findIndex((c) => c.startsWith('tanggal'));
  const iKet = judul.indexOf('keterangan');
  const iJml = judul.indexOf('jumlah');
  const iSaldo = judul.indexOf('saldo');

  let totDebet: number | null = null;
  let totKredit: number | null = null;

  for (let i = iJudul + 1; i < baris.length; i++) {
    const r = baris[i] ?? [];
    const nomor = i + 1;
    const selTgl = r[iTgl] ?? '';
    let tgl: string | null;
    if (norm(selTgl) === 'pend') {
      tgl = h.periode?.sampai ?? null;
      if (tgl) h.peringatan.push(`Baris ${nomor}: tanggal PEND dipakai tanggal akhir periode (${tgl})`);
    } else {
      tgl = tanggalDenganPeriode(selTgl, h.periode);
    }
    if (!tgl) {
      const l = bacaLabelMana(r);
      if (l) {
        terapkanLabel(h, l);
        if (l.jenis === 'debet') totDebet = l.nilai;
        if (l.jenis === 'kredit') totKredit = l.nilai;
        continue;
      }
      h.peringatan.push(`Baris ${nomor} dilewati: tanggal tidak sah ("${selTgl}")`);
      continue;
    }
    const ket = rapikan(r[iKet] ?? '');
    let teks = r[iJml] ?? '';
    const sesudah = r[iJml + 1] ?? '';
    if (/^(cr|db|d|k)$/i.test(sesudah.trim())) teks += ' ' + sesudah.trim();
    const jumlah = uraiAngka(teks) ?? 0;
    if (jumlah === 0) {
      h.peringatan.push(`Baris ${nomor} dilewati: jumlah 0 atau tidak terbaca ("${ket}")`);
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

  const keluar = -h.mutasi.filter((m) => m.jumlah < 0).reduce((a, m) => a + m.jumlah, 0);
  const masuk = h.mutasi.filter((m) => m.jumlah > 0).reduce((a, m) => a + m.jumlah, 0);
  if (totDebet !== null && Math.abs(totDebet) !== keluar) {
    h.peringatan.push(`Mutasi Debet tidak cocok: selisih ${keluar - Math.abs(totDebet)} rupiah`);
  }
  if (totKredit !== null && Math.abs(totKredit) !== masuk) {
    h.peringatan.push(`Mutasi Kredit tidak cocok: selisih ${masuk - Math.abs(totKredit)} rupiah`);
  }
  periksaSaldo(h);
  return h;
}
