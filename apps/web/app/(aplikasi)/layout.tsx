import Link from 'next/link';
import { muatSemua } from '@/lib/muat';
import { NAMA_PERAN, isGrup } from '@/lib/sumber/akses';
import { Navigasi } from '@/komponen/Navigasi';

export const dynamic = 'force-dynamic';

export default async function LayoutAplikasi({ children }: { children: React.ReactNode }) {
  const { sesi, isi, hariIni } = await muatSemua();
  const grup = isGrup(sesi.anggota);
  const pts = [...isi.pt].sort((a, b) => a.urutan - b.urutan).map((p) => ({ id: p.id, nama: p.nama }));
  return (
    <div className="min-h-screen">
      {sesi.mode === 'demo' && (
        <div className="tak-cetak text-center text-xs py-1" style={{ background: 'var(--kuning-lembut)', color: 'var(--kuning)' }} data-testid="pita-demo">
          MODE DEMO — semua angka dan nama adalah REKAAN · hari ini {hariIni}
        </div>
      )}
      <header className="tak-cetak flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 border-b" style={{ borderColor: 'var(--garis)', background: 'var(--panel)' }}>
        <Link href="/" className="font-bold text-sm" style={{ color: 'var(--teks)', textDecoration: 'none' }}>Kas Grup</Link>
        <div className="order-3 sm:order-2 w-full sm:w-auto"><Navigasi pts={pts} grup={grup} pemilik={sesi.anggota.peran === 'pemilik'} /></div>
        <div className="ml-auto flex items-center gap-2 text-xs order-2 sm:order-3">
          <span data-testid="pengguna">{sesi.anggota.nama}</span>
          <span className="lencana">{NAMA_PERAN[sesi.anggota.peran]}</span>
          <form action="/keluar" method="post"><button className="tombol" type="submit">Keluar</button></form>
        </div>
      </header>
      <main className="p-4 max-w-[1680px] mx-auto">{children}</main>
    </div>
  );
}
