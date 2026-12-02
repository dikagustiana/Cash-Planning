import Link from 'next/link';
import { notFound } from 'next/navigation';
import { labelTanggal, labelTanggalPanjang, type KodeDriver } from '@kas/engine';
import { muatSemua } from '@/lib/muat';
import { bolehTulisPt } from '@/lib/sumber/akses';
import { Rp } from '@/komponen/Angka';
import { Lencana, LencanaWarna } from '@/komponen/Lencana';
import { StripMinggu } from '@/komponen/StripMinggu';
import { Bagian, Kosong } from '@/komponen/Bagian';
import { GridKlien, type Izin, type SelAda } from './_komponen/GridKlien';
import { PanelDriver } from './_komponen/PanelDriver';
import { FormKategori } from './_komponen/FormKategori';

const STATUS_SALDO: Record<string, string> = { rekening_koran: 'rekening koran', tb: 'TB', perkiraan: 'perkiraan' };

export default async function HalamanPT({ params }: { params: Promise<{ pt: string }> }) {
  const { pt } = await params;
  const { p, isi, sesi } = await muatSemua();
  const x = p.pt.find((v) => v.pt.id === pt);
  if (!x) notFound();
  const boleh = bolehTulisPt(sesi.anggota, pt);
  const versi = x.versi;

  const selAda: SelAda[] = versi
    ? isi.sel.filter((s) => s.versiId === versi.id).map((s) => ({
      kategoriId: s.kategoriId, minggu: s.minggu, persetujuanId: s.persetujuanId, rendah: s.rendah, tinggi: s.tinggi,
      usdSen: s.usdSen, kursX100: s.kursX100, asal: s.asal,
    }))
    : [];
  const lawanNama = new Map(isi.lawan.map((l) => [l.id, l.nama]));
  const izin: Izin[] = isi.persetujuanTerkait.filter((z) => z.ptId === pt && z.status === 'disetujui').map((z) => ({
    id: z.id, lawanId: z.lawanId, lawanNama: lawanNama.get(z.lawanId) ?? z.lawanId, jumlahMaks: z.jumlahMaks, berlakuMulai: z.berlakuMulai, berlakuSampai: z.berlakuSampai,
  }));
  const lawanPerBaris: Record<string, string> = {};
  for (const k of x.kategori) if (k.lawanId) lawanPerBaris[k.id] = k.lawanId;

  const driver = versi ? isi.driver.filter((d) => d.ptId === pt && d.versiId === versi.id) : [];
  const namaBarisPerKode = Object.fromEntries(x.kategori.map((k) => [k.kode, k.nama]));
  const lawanTerlihat = isi.lawan.filter((l) => l.ptId === null || l.ptId === pt).map((l) => ({ id: l.id, nama: l.nama, jenis: l.jenis }));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-lg font-bold" data-testid="nama-pt">{x.pt.nama}</h1>
        <LencanaWarna warna={x.kas.warna} />
        <StripMinggu mingguan={x.kas.mingguan} />
        <nav className="ml-auto flex flex-wrap gap-2 tak-cetak">
          <Link href={`/pt/${pt}/aktual`} className="tombol">Aktual</Link>
          <Link href={`/pt/${pt}/prioritas`} className="tombol">Prioritas</Link>
          <Link href={`/ringkasan/${pt}`} className="tombol">Ringkasan</Link>
        </nav>
      </div>
      <p className="text-sm" data-testid="putusan-pt">{x.putusan}</p>
      <div className="redup text-xs">
        W1 {labelTanggal(p.w1)} · saldo minimum <Rp n={x.pt.saldoMinimum} />
        {!versi && <> · <Lencana nada="kuning">tidak ada versi rencana aktif</Lencana></>}
      </div>

      <Bagian judul="Saldo awal per rekening">
        {x.kas.saldoAwalRinci.length === 0 ? <Kosong>Belum ada saldo awal.</Kosong> : (
          <div className="overflow-x-auto"><table className="tabel-uang text-xs" data-testid="tabel-saldo-awal">
            <thead><tr><th>Bank</th><th>Rekening</th><th>Tanggal jangkar</th><th>Status</th><th className="angka">Saldo jangkar</th><th className="angka">Saldo di W1</th><th /></tr></thead>
            <tbody>
              {x.kas.saldoAwalRinci.map((r) => (
                <tr key={r.rekeningId}>
                  <td>{r.bank}</td><td>{r.nama}</td><td>{labelTanggalPanjang(r.tanggalJangkar)}</td><td>{STATUS_SALDO[r.status] ?? r.status}</td>
                  <td className="angka"><Rp n={r.saldoJangkar} /></td><td className="angka"><Rp n={r.saldoW1} /></td>
                  <td>{r.basi && <Lencana nada="kuning">basi {r.umurHari} hari</Lencana>}</td>
                </tr>
              ))}
              <tr className="jumlah"><td colSpan={5}>Total saldo awal W1</td><td className="angka"><Rp n={x.kas.saldoAwal} /></td><td /></tr>
            </tbody>
          </table></div>
        )}
      </Bagian>

      <Bagian judul="Rencana 13 minggu">
        <GridKlien ptId={pt} versiId={versi?.id ?? null} bolehTulis={boleh} kas={x.kas} selAda={selAda} izin={izin} lawanPerBaris={lawanPerBaris} />
      </Bagian>

      {driver.map((d) => (
        <Bagian key={d.id} judul={`Driver: ${d.kode}`}>
          <PanelDriver ptId={pt} versiId={versi!.id} w1={versi!.w1} minggu={x.kas.minggu} kode={d.kode as KodeDriver}
            parameter={d.parameter} bolehTulis={boleh} namaBaris={namaBarisPerKode} />
        </Bagian>
      ))}

      {boleh && (
        <Bagian judul="Tambah kategori">
          <FormKategori ptId={pt} lawan={lawanTerlihat} />
        </Bagian>
      )}
    </div>
  );
}
