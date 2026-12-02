'use client';
/** Tombol ekspor CSV dari baris yang SUDAH tampil di layar (jadi ikut hak akses pengguna). */
export function UnduhCsv({ nama, kolom, baris }: { nama: string; kolom: string[]; baris: (string | number | null)[][] }) {
  const unduh = () => {
    const esc = (v: string | number | null) => {
      let s = v === null ? '' : String(v);
      // pelindung injeksi rumus Excel (P3 #7): teks berawalan = + - @ diberi tanda kutip tunggal
      if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const isi = '﻿' + [kolom, ...baris].map((r) => r.map(esc).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([isi], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = `${nama}.csv`; a.click();
    URL.revokeObjectURL(url);
  };
  return <button type="button" className="tombol tak-cetak" onClick={unduh}>Unduh CSV</button>;
}
