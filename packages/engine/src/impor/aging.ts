/** Aging AR Accurate (hasil ekspor Excel ke baris). Baris Total/Grand Total dipakai sebagai cek jumlah. */
import type { BarisAging, HasilAging } from './jenis';
import { uraiAngka } from './angka';
import { norm, rapikan } from './csv';
import { uraiTanggal } from './tanggal';

const P_NAMA = /^(nama )?pelanggan$/;
const P_TANGGAL = /(?:per\s*tanggal|tanggal)\s*:?\s*(\d{1,2}[/ -](?:\d{1,2}|[A-Za-z]{3,9})[/ -]\d{4}|\d{4}-\d{2}-\d{2})/i;

type Kunci = 'belumJt' | 'h1_30' | 'h31_60' | 'h61_90' | 'h90Lebih' | 'total';
const KOLOM: [Kunci, RegExp][] = [
  ['belumJt', /^belum jatuh tempo/],
  ['h1_30', /^1 ?- ?30/],
  ['h31_60', /^31 ?- ?60/],
  ['h61_90', /^61 ?- ?90/],
  ['h90Lebih', /^(> ?90|90 ?\+|lebih dari 90)/],
  ['total', /^total$/],
];
const KUNCI: Kunci[] = KOLOM.map(([k]) => k);

export function uraiAgingAccurate(baris: string[][]): HasilAging {
  const hasil: HasilAging = { tanggalLaporan: null, baris: [], peringatan: [] };
  const iJudul = baris.findIndex((r) => {
    const n = r.map(norm);
    return n.some((c) => P_NAMA.test(c)) && n.some((c) => c.startsWith('belum jatuh tempo')) && n.includes('total');
  });
  const batasInfo = iJudul < 0 ? baris.length : iJudul;
  for (const r of baris.slice(0, batasInfo)) {
    if (hasil.tanggalLaporan === null) {
      const m = P_TANGGAL.exec(r.join(' '));
      if (m) hasil.tanggalLaporan = uraiTanggal(m[1] ?? '');
    }
  }
  if (iJudul < 0) {
    hasil.peringatan.push('Baris judul (Pelanggan, Belum Jatuh Tempo, ..., Total) tidak ditemukan; tidak ada baris dibaca');
    return hasil;
  }
  if (hasil.tanggalLaporan === null) hasil.peringatan.push('Tanggal laporan tidak ditemukan');

  const judul = (baris[iJudul] ?? []).map(norm);
  const iNama = judul.findIndex((c) => P_NAMA.test(c));
  const idx = {} as Record<Kunci, number>;
  for (const [k, p] of KOLOM) {
    idx[k] = judul.findIndex((c) => p.test(c));
    if (idx[k] < 0 && k !== 'total') hasil.peringatan.push(`Kolom ${k} tidak ditemukan di judul; dianggap 0`);
  }
  const nilai = (r: string[], k: Kunci): number => (idx[k] >= 0 ? (uraiAngka(r[idx[k]] ?? '') ?? 0) : 0);

  const totalan: { nama: string; nilai: Record<Kunci, number> }[] = [];
  for (let i = iJudul + 1; i < baris.length; i++) {
    const r = baris[i] ?? [];
    const nama = rapikan(r[iNama] ?? '');
    if (/^(grand\s+)?total\b/.test(norm(nama)) || /^(grand\s+)?total\b/.test(norm(r[0] ?? ''))) {
      const n = {} as Record<Kunci, number>;
      for (const k of KUNCI) n[k] = nilai(r, k);
      totalan.push({ nama: nama || (r[0] ?? 'Total'), nilai: n });
      continue;
    }
    if (nama === '') {
      if (KUNCI.some((k) => nilai(r, k) !== 0)) hasil.peringatan.push(`Baris ${i + 1} dilewati: nama pelanggan kosong`);
      continue;
    }
    const b: BarisAging = {
      namaCustomer: nama,
      belumJt: nilai(r, 'belumJt'),
      h1_30: nilai(r, 'h1_30'),
      h31_60: nilai(r, 'h31_60'),
      h61_90: nilai(r, 'h61_90'),
      h90Lebih: nilai(r, 'h90Lebih'),
      total: idx.total >= 0 ? nilai(r, 'total') : 0,
    };
    const jumlahKolom = b.belumJt + b.h1_30 + b.h31_60 + b.h61_90 + b.h90Lebih;
    if (idx.total < 0) b.total = jumlahKolom;
    else if (jumlahKolom !== b.total) {
      hasil.peringatan.push(
        `Baris "${nama}": jumlah kolom ${jumlahKolom} tidak sama dengan Total ${b.total}, selisih ${jumlahKolom - b.total} rupiah`,
      );
    }
    hasil.baris.push(b);
  }

  for (const t of totalan) {
    for (const k of KUNCI) {
      if (idx[k] < 0) continue;
      const jumlah = hasil.baris.reduce((a, b) => a + b[k], 0);
      if (jumlah !== t.nilai[k]) {
        hasil.peringatan.push(`"${t.nama}" kolom ${k} tidak cocok: jumlah baris ${jumlah}, di berkas ${t.nilai[k]}, selisih ${jumlah - t.nilai[k]} rupiah`);
      }
    }
  }
  return hasil;
}
