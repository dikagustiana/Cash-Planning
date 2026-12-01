import { Bagian } from '@/komponen/Bagian';

/** Salinan docs/KEPUTUSAN.md bagian A (nilai bawaan sementara; semua bisa diubah di layar ini atau lewat paket impor awal). */
const KEPUTUSAN: { n: number; butir: string; putus: string; ubah: string }[] = [
  { n: 1, butir: 'Tanggal W1', putus: 'Senin 7 Des 2026', ubah: 'pengaturan.w1 (Pengaturan)' },
  { n: 2, butir: 'Saldo minimum per PT', putus: 'Rumus bawaan: 2 minggu rata-rata keluar tetap (gaji + biaya tetap + cicilan) dari rencana aktif, dibulatkan ke atas ke Rp10 jt. Angka tetap bisa ditimpa per PT.', ubah: 'pt.saldo_minimum (Pengaturan)' },
  { n: 3, butir: 'Cadangan pusat', putus: '30% dari Dana Pusat ditahan sampai akhir W4. Melepas sebagian cadangan butuh alasan tertulis yang tercatat di buku besar.', ubah: 'pusat_pengaturan' },
  { n: 4, butir: 'Bentuk dana dan bunga internal', putus: 'GJP: pinjaman antarperusahaan 10%/th. Winata: pinjaman pemegang saham 0%. Gastron: pinjaman pemegang saham 0%, jatuh tempo sesudah cicilan bank (subordinasi).', ubah: 'Per pencairan (layar Dana Pusat)' },
  { n: 5, butir: 'Gerbang pencairan', putus: 'Semua PT: (g1) saldo bank dari rekening koran paling lama 7 hari, (g2) aktual minggu lalu dicocokkan minimal 80%, (g3) tidak ada keluar ke pihak terkait tanpa persetujuan dalam 14 hari. GJP + Winata: (g4) aging AR paling lama 7 hari. Gastron: (g5) status bridge pemegang saham dijawab.', ubah: 'gerbang per PT' },
  { n: 6, butir: 'Urutan bayar Gastron', putus: '1 pembelian gas di muka, 2 gaji dan kru, 3 uang jalan/BBM, 4 bunga bank, 5 pokok bank, 6 perawatan dan biaya umum, 7 pihak terkait.', ubah: 'kategori.prioritas' },
  { n: 7, butir: 'Pengguna dan peran', putus: 'Dika = Pemilik (hanya satu). Satu Keuangan PT per PT. Kontroler grup dan Pengamat dibuat bila perlu.', ubah: 'Supabase Auth + tabel anggota' },
  { n: 8, butir: 'Ambang aging AR', putus: 'GJP 21 hari, Winata 14 hari, Gastron 21 hari.', ubah: 'pengaturan.ambang_aging_*' },
];

export function KeputusanDika() {
  return (
    <Bagian judul="Keputusan milik Dika (nilai bawaan sementara)">
      <div className="overflow-x-auto"><table className="tabel-uang text-xs" data-testid="tabel-keputusan">
        <thead><tr><th>#</th><th>Butir</th><th>Diputuskan</th><th>Tempat mengubah</th></tr></thead>
        <tbody>{KEPUTUSAN.map((k) => (
          <tr key={k.n}><td>{k.n}</td><td style={{ whiteSpace: 'normal' }}>{k.butir}</td><td style={{ whiteSpace: 'normal' }}>{k.putus}</td><td style={{ whiteSpace: 'normal' }}>{k.ubah}</td></tr>
        ))}</tbody>
      </table></div>
    </Bagian>
  );
}
