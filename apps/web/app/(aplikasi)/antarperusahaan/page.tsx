import Link from 'next/link';
import { labelTanggal, labelTanggalPanjang } from '@kas/engine';
import { muatSemua } from '@/lib/muat';
import { pasanganIc } from '@/lib/pandangan';
import { Rp } from '@/komponen/Angka';
import { Lencana } from '@/komponen/Lencana';
import { Bagian, Kosong } from '@/komponen/Bagian';
import { UnduhCsv } from '@/komponen/UnduhCsv';

export default async function HalamanAntarperusahaan() {
  const { isi, p } = await muatSemua();
  const namaPt = (id: string) => isi.pt.find((x) => x.id === id)?.nama ?? id;
  const lawan = new Map(isi.lawan.map((l) => [l.id, l]));

  // matriks dua sisi + sisi tunggal (sisi lain tidak terlihat)
  const pasang = pasanganIc(isi);
  const terbaru = new Map<string, { ptId: string; ke: string; saldo: number; tanggal: string; sumber: string | null }>();
  for (const s of isi.icSaldo) {
    const l = lawan.get(s.lawanId);
    if (!l || l.jenis !== 'pt_grup' || !l.ptGrupId) continue;
    const k = `${s.ptId}>${l.ptGrupId}`;
    const lama = terbaru.get(k);
    if (!lama || s.tanggal > lama.tanggal) terbaru.set(k, { ptId: s.ptId, ke: l.ptGrupId, saldo: s.saldo, tanggal: s.tanggal, sumber: s.sumber });
  }
  const berpasangan = new Set(pasang.flatMap((x) => [`${x.ptA}>${x.ptB}`, `${x.ptB}>${x.ptA}`]));
  const tunggal = [...terbaru.values()].filter((v) => !berpasangan.has(`${v.ptId}>${v.ke}`));

  const terkait = new Map<string, { ptId: string; lawanId: string; saldo: number; tanggal: string; sumber: string | null }>();
  for (const s of isi.icSaldo) {
    const l = lawan.get(s.lawanId);
    if (!l || l.jenis !== 'pihak_terkait') continue;
    const k = `${s.ptId}>${s.lawanId}`;
    const lama = terkait.get(k);
    if (!lama || s.tanggal > lama.tanggal) terkait.set(k, { ptId: s.ptId, lawanId: s.lawanId, saldo: s.saldo, tanggal: s.tanggal, sumber: s.sumber });
  }
  const daftarTerkait = [...terkait.values()];

  const arus = p.pt.flatMap((x) => x.kas.baris
    .filter((b) => !b.sintetis && (b.baris.lawanJenis === 'pihak_terkait' || b.baris.lawanJenis === 'pt_grup'))
    .map((b) => ({ pt: x.pt.nama, baris: b.baris.nama, jenis: b.baris.lawanJenis!, nilai: b.sel.map((s) => (b.baris.arah === 'masuk' ? s.nilai : -s.nilai)) })));
  const selisih = p.konsolidasi?.selisihAntarperusahaan ?? [];
  const adaSelisih = selisih.some((v) => v !== 0);
  const persetujuan = [...isi.persetujuanTerkait].sort((a, b) => b.berlakuMulai.localeCompare(a.berlakuMulai));

  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-lg font-bold">Antarperusahaan</h1>

      <Bagian judul="Matriks antar PT grup (saldo terbaru)" kanan={<UnduhCsv nama="matriks-antarperusahaan" kolom={['PT A', 'Piutang A', 'PT B', 'Utang B', 'Selisih']} baris={pasang.map((x) => [x.namaA, x.saldoA, x.namaB, x.saldoB, x.saldoA + x.saldoB])} />}>
        <div data-testid="matriks-ic">
          {pasang.length === 0 && tunggal.length === 0 ? <Kosong>Belum ada saldo antarperusahaan tercatat.</Kosong> : (
            <div className="overflow-x-auto">
              <table className="tabel-uang text-xs">
                <thead><tr><th>Sisi A</th><th className="angka">Piutang (A)</th><th>Sisi B</th><th className="angka">Utang (B)</th><th className="angka">Selisih</th></tr></thead>
                <tbody>
                  {pasang.map((x) => {
                    const sel = x.saldoA + x.saldoB;
                    return (
                      <tr key={`${x.ptA}-${x.ptB}`}>
                        <td>{x.namaA}</td><td className="angka"><Rp n={x.saldoA} /></td>
                        <td>{x.namaB}</td><td className="angka"><Rp n={x.saldoB} /></td>
                        <td className={`angka ${sel !== 0 ? 'negatif' : ''}`} data-kolom="selisih"><Rp n={sel} /></td>
                      </tr>
                    );
                  })}
                  {tunggal.map((v) => (
                    <tr key={`${v.ptId}>${v.ke}`}>
                      <td>{namaPt(v.ptId)}</td><td className="angka"><Rp n={v.saldo} /></td>
                      <td>{namaPt(v.ke)}</td><td className="redup" colSpan={2}>sisi lain tidak terlihat untuk peran Anda</td>
                      <td className="redup">-</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Bagian>

      <Bagian judul="Saldo ke pihak terkait di luar grup" kanan={<UnduhCsv nama="saldo-pihak-terkait" kolom={['PT', 'Lawan', 'Saldo', 'Tanggal', 'Sumber']} baris={daftarTerkait.map((v) => [namaPt(v.ptId), lawan.get(v.lawanId)?.nama ?? v.lawanId, v.saldo, v.tanggal, v.sumber])} />}>
        {daftarTerkait.length === 0 ? <Kosong>Tidak ada saldo pihak terkait.</Kosong> : (
          <div className="overflow-x-auto">
            <table className="tabel-uang text-xs" data-testid="saldo-terkait">
              <thead><tr><th>PT</th><th>Lawan transaksi</th><th className="angka">Saldo</th><th>Per tanggal</th><th>Sumber</th></tr></thead>
              <tbody>
                {daftarTerkait.map((v) => (
                  <tr key={`${v.ptId}>${v.lawanId}`}>
                    <td>{namaPt(v.ptId)}</td><td>{lawan.get(v.lawanId)?.nama ?? v.lawanId}</td>
                    <td className="angka"><Rp n={v.saldo} /></td><td>{labelTanggalPanjang(v.tanggal)}</td><td>{v.sumber ?? <span className="redup">-</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Bagian>

      <Bagian judul="Arus antarperusahaan dan pihak terkait per minggu (rencana dasar)" kanan={<UnduhCsv nama="arus-antarperusahaan" kolom={['PT', 'Baris', 'Lawan', ...p.minggu]} baris={arus.map((r) => [r.pt, r.baris, r.jenis, ...r.nilai])} />}>
        {arus.length === 0 ? <Kosong>Tidak ada baris rencana ke pihak terkait atau PT grup.</Kosong> : (
          <div className="overflow-x-auto">
            <table className="tabel-uang text-xs" data-testid="arus-ic">
              <thead><tr><th className="lekat">Baris</th>{p.minggu.map((m, i) => <th key={m} className="angka">W{i + 1}<br /><span className="redup">{labelTanggal(m)}</span></th>)}</tr></thead>
              <tbody>
                {arus.map((r, i) => (
                  <tr key={i}>
                    <td className="lekat">{r.pt} · {r.baris} <Lencana nada={r.jenis === 'pt_grup' ? 'aksen' : 'kuning'}>{r.jenis === 'pt_grup' ? 'grup' : 'terkait'}</Lencana></td>
                    {r.nilai.map((v, j) => <td key={j} className="angka"><Rp n={v} ringkas /></td>)}
                  </tr>
                ))}
                {adaSelisih && (
                  <tr className="jumlah" data-testid="selisih-saling-hapus">
                    <td className="lekat">Selisih tidak saling hapus</td>
                    {selisih.map((v, j) => <td key={j} className="angka"><Rp n={v} ringkas /></td>)}
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Bagian>

      <Bagian judul="Persetujuan keluar ke pihak terkait" kanan={<Link href="/dana-pusat" className="tombol">Buka Dana Pusat</Link>}>
        {persetujuan.length === 0 ? <Kosong>Belum ada persetujuan.</Kosong> : (
          <div className="overflow-x-auto">
            <table className="tabel-uang text-xs" data-testid="persetujuan-terkait">
              <thead><tr><th>PT</th><th>Lawan</th><th className="angka">Maksimum</th><th>Berlaku</th><th>Status</th></tr></thead>
              <tbody>
                {persetujuan.map((x) => (
                  <tr key={x.id}>
                    <td>{namaPt(x.ptId)}</td><td>{lawan.get(x.lawanId)?.nama ?? x.lawanId}</td><td className="angka"><Rp n={x.jumlahMaks} ringkas /></td>
                    <td>{labelTanggal(x.berlakuMulai)} - {labelTanggal(x.berlakuSampai)}</td>
                    <td><Lencana nada={x.status === 'disetujui' ? 'hijau' : x.status === 'diajukan' ? 'kuning' : 'merah'}>{x.status}</Lencana></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Bagian>
    </div>
  );
}
