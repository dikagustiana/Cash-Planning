import { notFound } from 'next/navigation';
import { labelTanggal, persen } from '@kas/engine';
import { muatSemua } from '@/lib/muat';
import { Rp } from '@/komponen/Angka';
import { Lencana, LencanaWarna } from '@/komponen/Lencana';
import { StripMinggu } from '@/komponen/StripMinggu';
import { GrafikSaldo } from '@/komponen/GrafikSaldo';
import { TombolCetak } from './_komponen/TombolCetak';

const CSS_CETAK = `
@page { size: A4; margin: 12mm }
.kertas-a4 { width: 100%; max-width: 210mm; margin: 0 auto; }
@media screen { .kertas-a4 { background: var(--panel); border: 1px solid var(--garis); border-radius: 6px; padding: 12mm; } }
@media print {
  main { padding: 0 !important; max-width: none !important; }
  .kertas-a4 { max-width: none; padding: 0; border: 0; break-inside: avoid; page-break-after: avoid; }
  .kertas-a4 h2 { break-after: avoid; }
}
`;

export default async function Ringkasan({ params }: { params: Promise<{ pt: string }> }) {
  const { pt: id } = await params;
  const { p, isi } = await muatSemua();
  const x = p.pt.find((y) => y.pt.id === id);
  if (!x) notFound();
  const kas = x.kas;
  const basi = kas.saldoAwalRinci.filter((r) => r.basi);
  const pekerjaan = [
    ...p.pekerjaanBaru.filter((k) => k.ptId === id).map((k) => ({ judul: k.judul, rupiah: k.rupiahDibuka })),
    ...isi.pekerjaan.filter((k) => k.ptId === id && (k.status === 'terbuka' || k.status === 'proses') && k.asal !== 'otomatis').map((k) => ({ judul: k.judul, rupiah: k.rupiahDibuka })),
  ].sort((a, b) => b.rupiah - a.rupiah).slice(0, 5);
  const pencairan = isi.pencairan.filter((c) => c.ptId === id && c.status !== 'ditolak' && c.status !== 'dibatalkan');
  const skor = p.akurasi.mingguLalu[id];
  const merah = kas.mingguMerahPertama;

  return (
    <div className="flex flex-col gap-3">
      <style>{CSS_CETAK}</style>
      <div className="tak-cetak flex items-center gap-3">
        <h1 className="text-lg font-bold">Ringkasan mingguan — {x.pt.nama}</h1>
        <span className="ml-auto"><TombolCetak /></span>
      </div>

      <article className="kertas-a4 flex flex-col gap-3 text-xs" data-testid="ringkasan">
        <header className="flex flex-wrap items-baseline gap-2 border-b pb-2" style={{ borderColor: 'var(--garis)' }}>
          <h2 className="text-base font-bold">{x.pt.nama}</h2>
          <LencanaWarna warna={kas.warna} />
          <span className="redup">Minggu {labelTanggal(kas.minggu[0]!)} – {labelTanggal(kas.minggu[12]!)} (13 minggu) · disusun {p.hariIni}</span>
        </header>

        <p data-testid="ringkasan-putusan"><b>Putusan:</b> {x.putusan}</p>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>Saldo awal <b><Rp n={kas.saldoAwal} /></b></span>
          {basi.length > 0 ? <Lencana nada="kuning">saldo basi {basi.length}/{kas.saldoAwalRinci.length} rekening</Lencana> : <Lencana nada="hijau">saldo segar</Lencana>}
          <span>Minimum <Rp n={x.pt.saldoMinimum} ringkas /></span>
          {merah !== null && <span className="negatif">Merah mulai W{merah + 1}</span>}
        </div>

        <StripMinggu mingguan={kas.mingguan} />
        <GrafikSaldo titik={kas.mingguan.map((m) => ({ minggu: m.minggu, ...m.saldoAkhir }))} minimum={x.pt.saldoMinimum} tinggi={150} label={x.pt.nama} />

        <div className="overflow-x-auto"><table className="tabel-uang" data-testid="ringkasan-tabel">
          <thead><tr><th>Minggu</th><th className="angka">Masuk</th><th className="angka">Keluar</th><th className="angka">Saldo dasar</th><th className="angka">Saldo pesimis</th></tr></thead>
          <tbody>
            {kas.mingguan.map((m, i) => (
              <tr key={m.minggu}>
                <td>W{i + 1} <span className="redup">{labelTanggal(m.minggu)}</span></td>
                <td className="angka"><Rp n={m.masuk.dasar} ringkas /></td>
                <td className="angka"><Rp n={m.keluar.dasar} ringkas /></td>
                <td className="angka"><Rp n={m.saldoAkhir.dasar} ringkas /></td>
                <td className="angka"><Rp n={m.saldoAkhir.pesimis} ringkas /></td>
              </tr>
            ))}
          </tbody>
        </table></div>

        <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(240px, 100%), 1fr))' }}>
          <section>
            <h3 className="judul-bagian mb-1">Temuan</h3>
            {x.temuan.length === 0 ? <p className="redup">Tidak ada temuan.</p> : <ul className="list-disc pl-4">{x.temuan.slice(0, 5).map((t, i) => <li key={i}>{t}</li>)}</ul>}
          </section>
          <section>
            <h3 className="judul-bagian mb-1">Pekerjaan terbuka teratas (rupiah dibuka)</h3>
            {pekerjaan.length === 0 ? <p className="redup">Tidak ada.</p> : (
              <ul className="flex flex-col gap-1">{pekerjaan.map((k, i) => <li key={i} className="flex justify-between gap-2"><span>{k.judul}</span><Rp n={k.rupiah} ringkas /></li>)}</ul>
            )}
          </section>
          <section>
            <h3 className="judul-bagian mb-1">Pencairan Dana Pusat</h3>
            {pencairan.length === 0 ? <p className="redup">Tidak ada.</p> : (
              <ul className="flex flex-col gap-1">{pencairan.map((c) => (
                <li key={c.id} className="flex justify-between gap-2"><span>{labelTanggal(c.minggu)} · {c.status.replace(/_/g, ' ')}</span><Rp n={c.jumlah} ringkas /></li>
              ))}</ul>
            )}
          </section>
          <section>
            <h3 className="judul-bagian mb-1">Akurasi minggu lalu</h3>
            {skor ? <p>Skor <b>{skor.skor}</b> · MAPE {persen(skor.mape)} · bias optimis {persen(skor.biasOptimis)}</p> : <p className="redup">Belum ada pasangan rencana-aktual.</p>}
          </section>
        </div>
        <footer className="redup border-t pt-1" style={{ borderColor: 'var(--garis)' }}>Kas Grup · rencana kas 13 minggu · angka dalam rupiah</footer>
      </article>
    </div>
  );
}
