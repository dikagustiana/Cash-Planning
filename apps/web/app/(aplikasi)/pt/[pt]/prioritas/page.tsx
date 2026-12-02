import { notFound } from 'next/navigation';
import Link from 'next/link';
import { airTerjun, labelTanggal } from '@kas/engine';
import { muatSemua } from '@/lib/muat';
import { Rp } from '@/komponen/Angka';
import { Bagian, Kosong } from '@/komponen/Bagian';
import { Lencana } from '@/komponen/Lencana';
import { UnduhCsv } from '@/komponen/UnduhCsv';

/** Aturan bisnis urutan bayar per PT (docs/KEPUTUSAN.md butir A6 dan bagian aturan bisnis). */
const ATURAN: Record<string, string> = {
  WINATA: 'Winata: pakan dan gaji dulu, lalu cicilan bank, lalu obat/vaksin/lainnya, terakhir pihak terkait.',
  GJP: 'GJP: peternak dan uang jalan dulu; keluar ke pihak terkait hanya dengan persetujuan tertulis Owner.',
  GASTRON: 'Gastron (keputusan 6): 1 pembelian gas di muka, 2 gaji dan kru, 3 uang jalan/BBM, 4 bunga bank, 5 pokok bank, 6 perawatan dan biaya umum, 7 pihak terkait.',
};

export default async function Prioritas({ params }: { params: Promise<{ pt: string }> }) {
  const { pt: id } = await params;
  const { p } = await muatSemua();
  const x = p.pt.find((y) => y.pt.id === id);
  if (!x) notFound();
  const kas = x.kas;
  const nama = new Map(kas.baris.map((b) => [b.baris.id, b.baris.nama]));
  const keluar = kas.baris.filter((b) => b.baris.arah === 'keluar');
  const at = airTerjun({
    minggu: kas.minggu, saldoAwal: kas.saldoAwal, batas: 0,
    masuk: kas.mingguan.map((m) => m.masuk.dasar),
    keluar: keluar.map((b) => ({ barisId: b.baris.id, nama: b.baris.nama, prioritas: b.baris.prioritas, nilai: b.sel.map((s) => s.nilai) })),
  });
  const urutan = [...keluar].sort((a, b) => a.baris.prioritas - b.baris.prioritas);
  const injTotal = x.injeksiDasar.reduce((a, b) => a + b, 0);
  const injMinggu = x.injeksiDasar.map((v, i) => ({ v, i })).filter((a) => a.v > 0);
  const csvBaris = at.mingguan.map((m, i) => [
    `W${i + 1}`, m.minggu, m.saldoAwal, m.masuk, m.tagihan,
    m.dibayar.map((d) => `${nama.get(d.barisId) ?? d.barisId}: ${d.jumlah}`).join(' | '),
    m.ditunda.map((d) => `${nama.get(d.barisId) ?? d.barisId}: ${d.jumlah} (umur ${d.umurMinggu} mgg)`).join(' | '),
    m.saldoAkhir,
  ]);

  return (
    <div className="flex flex-col gap-3" data-testid="air-terjun">
      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="text-lg font-bold">Prioritas bayar — {x.pt.nama}</h1>
        <Link href={`/pt/${id}`} className="tombol">Kembali ke PT</Link>
        <span className="redup text-xs">13 minggu dari {labelTanggal(kas.minggu[0]!)} · rencana dasar · batas kas 0</span>
      </div>

      <Bagian judul="Urutan prioritas">
        <p className="text-xs mb-2">{ATURAN[id] ?? 'Bayar menurut nomor prioritas baris (kecil = dulu); sisa ditunda dan digulir ke minggu berikutnya.'}</p>
        {urutan.length === 0 ? <Kosong>Belum ada baris keluar.</Kosong> : (
          <ol className="text-xs flex flex-wrap gap-x-4 gap-y-1" data-testid="urutan-prioritas">
            {urutan.map((b) => <li key={b.baris.id}><span className="redup">{b.baris.prioritas}.</span> {b.baris.nama}</li>)}
          </ol>
        )}
      </Bagian>

      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))' }}>
        <Bagian judul="Tunda" className="" >
          <dl className="text-xs grid grid-cols-[auto_1fr] gap-x-4 gap-y-1" data-testid="ringkas-tunda">
            <dt className="redup">Total ditunda maksimum</dt><dd className="angka"><Rp n={at.ditundaMaks} ringkas /></dd>
            <dt className="redup">Tunggakan terlama</dt><dd className="angka">{at.tunggakanTerlamaMinggu} minggu</dd>
            <dt className="redup">Tunggakan akhir W13</dt><dd className="angka"><Rp n={at.tunggakanAkhir} ringkas /></dd>
            <dt className="redup">Baris terdampak</dt>
            <dd>{at.barisTerdampak.length === 0 ? '-' : at.barisTerdampak.map((b) => nama.get(b) ?? b).join(', ')}</dd>
          </dl>
        </Bagian>
        <Bagian judul="Cairkan Dana Pusat">
          <dl className="text-xs grid grid-cols-[auto_1fr] gap-x-4 gap-y-1" data-testid="ringkas-cairkan">
            <dt className="redup">Injeksi minimum (dasar) 13 minggu</dt><dd className="angka"><b><Rp n={injTotal} ringkas /></b></dd>
            <dt className="redup">Saldo minimum dijaga</dt><dd className="angka"><Rp n={x.pt.saldoMinimum} ringkas /></dd>
          </dl>
          {injMinggu.length > 0 && (
            <div className="overflow-x-auto mt-2"><table className="tabel-uang text-xs">
              <thead><tr>{injMinggu.map((a) => <th key={a.i} className="angka">W{a.i + 1}</th>)}</tr></thead>
              <tbody><tr>{injMinggu.map((a) => <td key={a.i} className="angka"><Rp n={a.v} ringkas /></td>)}</tr></tbody>
            </table></div>
          )}
        </Bagian>
      </div>

      <Bagian judul="Air terjun pembayaran per minggu" kanan={<UnduhCsv nama={`prioritas-${id}`} kolom={['Minggu', 'Tanggal', 'Saldo awal', 'Masuk', 'Tagihan', 'Dibayar', 'Ditunda', 'Saldo akhir']} baris={csvBaris} />}>
        <div className="overflow-x-auto">
          <table className="tabel-uang text-xs" data-testid="tabel-air-terjun">
            <thead><tr>
              <th>Minggu</th><th className="angka">Saldo awal</th><th className="angka">Masuk</th><th className="angka">Tagihan</th>
              <th>Dibayar (urut prioritas)</th><th>Ditunda</th><th className="angka">Saldo akhir</th>
            </tr></thead>
            <tbody>
              {at.mingguan.map((m, i) => (
                <tr key={m.minggu}>
                  <td>W{i + 1} <span className="redup">{labelTanggal(m.minggu)}</span></td>
                  <td className="angka"><Rp n={m.saldoAwal} ringkas /></td>
                  <td className="angka"><Rp n={m.masuk} ringkas /></td>
                  <td className="angka"><Rp n={m.tagihan} ringkas /></td>
                  <td style={{ whiteSpace: 'normal' }}>
                    {m.dibayar.length === 0 ? <span className="redup">-</span> : m.dibayar.map((d) => (
                      <div key={d.barisId}>{nama.get(d.barisId)} <Rp n={d.jumlah} ringkas /></div>
                    ))}
                  </td>
                  <td style={{ whiteSpace: 'normal' }}>
                    {m.ditunda.length === 0 ? <span className="redup">-</span> : m.ditunda.map((d) => (
                      <div key={d.barisId} className="negatif">{nama.get(d.barisId)} <Rp n={d.jumlah} ringkas /> <Lencana nada="kuning">umur {d.umurMinggu} mgg</Lencana></div>
                    ))}
                  </td>
                  <td className="angka"><Rp n={m.saldoAkhir} ringkas /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Bagian>
    </div>
  );
}
