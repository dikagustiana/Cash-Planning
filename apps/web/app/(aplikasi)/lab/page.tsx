import { notFound } from 'next/navigation';
import { labelTanggal } from '@kas/engine';
import { muatSemua } from '@/lib/muat';
import { isGrup } from '@/lib/sumber/akses';
import { Kosong } from '@/komponen/Bagian';
import { bangunDataLab } from './hitungLab';
import { LabKlien } from './_komponen/LabKlien';

export default async function Lab() {
  const { p, sesi, isi } = await muatSemua();
  if (!isGrup(sesi.anggota)) notFound();
  const data = bangunDataLab(isi, p);
  const tersedia = p.pusat?.sekarang.tersedia ?? 0;
  const skenario = [...isi.skenario].sort((a, b) => b.dibuat.localeCompare(a.dibuat)).map((s) => ({ id: s.id, nama: s.nama, dibuat: s.dibuat, data: s.data, hasil: s.hasil }));
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="text-lg font-bold">Lab alokasi</h1>
        <span className="redup text-xs">W1 {labelTanggal(p.w1)} · geser tuas dan alokasi, lihat dampak ke saldo 13 minggu</span>
      </div>
      {data.length === 0 ? <Kosong>Belum ada PT.</Kosong> : <LabKlien data={data} tersedia={tersedia} minggu={p.minggu} skenario={skenario} />}
    </div>
  );
}
