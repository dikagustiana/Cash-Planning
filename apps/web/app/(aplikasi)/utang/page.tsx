import { jadwalKeMinggu, jadwalPokokTetap, labelTanggal, labelTanggalPanjang, tambahHari, type Keyakinan } from '@kas/engine';
import type { Fasilitas } from '@kas/data';
import { muatSemua } from '@/lib/muat';
import { Rp } from '@/komponen/Angka';
import { Lencana, LencanaKeyakinan } from '@/komponen/Lencana';
import { Bagian, Kosong } from '@/komponen/Bagian';
import { UnduhCsv } from '@/komponen/UnduhCsv';

const x2 = (n: number | null) => (n === null || !Number.isFinite(n) ? '-' : `${n.toFixed(2).replace('.', ',')}x`);
const JENIS: Record<string, string> = { bank_kmk: 'KMK bank', bank_ki: 'KI bank', leasing: 'Leasing', pemegang_saham: 'Pemegang saham', dana_pusat: 'Dana Pusat', antarperusahaan: 'Antarperusahaan', lainnya: 'Lainnya' };

export default async function HalamanUtang() {
  const { isi, p } = await muatSemua();
  const lawan = new Map(isi.lawan.map((l) => [l.id, l]));
  const bayarPertama = tambahHari(p.w1, 25);

  const jadwalDari = (f: Fasilitas) => {
    const rows = isi.jadwalFasilitas.filter((j) => j.fasilitasId === f.id);
    const adaPokok = rows.some((j) => j.pokok > 0);
    const nyata = jadwalKeMinggu(rows, p.w1, 13);
    const tebakan = !adaPokok && f.saldo > 0 ? jadwalKeMinggu(jadwalPokokTetap({ saldo: f.saldo, bungaBps: f.bungaBps, bayarPertama, tenorBulan: f.tenorBulan || 24 }), p.w1, 13) : null;
    return { adaPokok, nyata, tebakan };
  };

  const semuaFas = isi.fasilitas.slice().sort((a, b) => a.ptId.localeCompare(b.ptId) || a.nama.localeCompare(b.nama));
  const csv = semuaFas.map((f) => [isi.pt.find((t) => t.id === f.ptId)?.nama ?? f.ptId, f.nama, JENIS[f.jenis] ?? f.jenis, f.lawanId ? lawan.get(f.lawanId)?.nama ?? '' : '', f.plafon, f.saldo, f.saldoTanggal, f.bungaBps / 100, f.keyakinanJadwal, f.covenantDscrX100 ? f.covenantDscrX100 / 100 : null]);

  const tabelFas = (daftar: Fasilitas[]) => (
    <div className="overflow-x-auto">
      <table className="tabel-uang text-xs">
        <thead><tr><th>Fasilitas</th><th>Jenis</th><th>Lawan</th><th className="angka">Plafon</th><th className="angka">Saldo</th><th>Per tanggal</th><th className="angka">Bunga %/th</th><th>Keyakinan jadwal</th><th>Covenant DSCR</th><th>Jadwal</th></tr></thead>
        <tbody>
          {daftar.map((f) => {
            const j = jadwalDari(f);
            return (
              <tr key={f.id}>
                <td>{f.nama}</td><td>{JENIS[f.jenis] ?? f.jenis}</td><td>{f.lawanId ? lawan.get(f.lawanId)?.nama ?? '-' : '-'}</td>
                <td className="angka"><Rp n={f.plafon} ringkas /></td><td className="angka"><Rp n={f.saldo} ringkas /></td>
                <td>{f.saldoTanggal ? labelTanggalPanjang(f.saldoTanggal) : '-'}</td>
                <td className="angka">{(f.bungaBps / 100).toFixed(2).replace('.', ',')}</td>
                <td><LencanaKeyakinan k={f.keyakinanJadwal as Keyakinan} /></td>
                <td>{f.covenantDscrX100 ? x2(f.covenantDscrX100 / 100) : <span className="redup">-</span>}</td>
                <td>{j.adaPokok ? <Lencana nada="hijau">ada jadwal</Lencana> : <Lencana nada="kuning">tanpa jadwal</Lencana>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  const tabelJadwal = (daftar: Fasilitas[]) => (
    <div className="overflow-x-auto mt-2">
      <table className="tabel-uang text-xs">
        <thead><tr><th className="lekat">Jadwal 13 minggu</th>{p.minggu.map((m, i) => <th key={m} className="angka">W{i + 1}<br /><span className="redup">{labelTanggal(m)}</span></th>)}</tr></thead>
        <tbody>
          {daftar.flatMap((f) => {
            const j = jadwalDari(f);
            const baris = [
              <tr key={`${f.id}-pk`}><td className="lekat">{f.nama} · pokok</td>{j.nyata.pokok.map((v, i) => <td key={i} className="angka"><Rp n={v} ringkas /></td>)}</tr>,
              <tr key={`${f.id}-bg`}><td className="lekat">{f.nama} · bunga</td>{j.nyata.bunga.map((v, i) => <td key={i} className="angka"><Rp n={v} ringkas /></td>)}</tr>,
            ];
            if (j.tebakan) {
              baris.push(
                <tr key={`${f.id}-tp`} className="redup" data-testid={`tebakan-${f.id}`}><td className="lekat">{f.nama} · pokok (jadwal tebakan, hanya tampilan) <LencanaKeyakinan k="C" /></td>{j.tebakan.pokok.map((v, i) => <td key={i} className="angka"><Rp n={v} ringkas /></td>)}</tr>,
                <tr key={`${f.id}-tb`} className="redup"><td className="lekat">{f.nama} · bunga (tebakan) <LencanaKeyakinan k="C" /></td>{j.tebakan.bunga.map((v, i) => <td key={i} className="angka"><Rp n={v} ringkas /></td>)}</tr>,
              );
            }
            return baris;
          })}
        </tbody>
      </table>
    </div>
  );

  const danaPusat = isi.fasilitas.filter((f) => f.jenis === 'dana_pusat');

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="text-lg font-bold">Utang dan DSCR</h1>
        <span className="redup text-xs">13 minggu mulai {labelTanggalPanjang(p.w1)}</span>
        <span className="ml-auto"><UnduhCsv nama="fasilitas-utang" kolom={['PT', 'Fasilitas', 'Jenis', 'Lawan', 'Plafon', 'Saldo', 'Per tanggal', 'Bunga %/th', 'Keyakinan jadwal', 'Covenant DSCR']} baris={csv} /></span>
      </div>

      {p.pt.map((x) => {
        const id = x.pt.id;
        const fas = isi.fasilitas.filter((f) => f.ptId === id && f.jenis !== 'dana_pusat');
        const d = x.dscr;
        const ambang = x.covenantX100 ? x.covenantX100 / 100 : null;
        return (
          <Bagian key={id} judul={x.pt.nama}>
            {fas.length === 0 ? <Kosong>Tidak ada fasilitas utang tercatat.</Kosong> : <>{tabelFas(fas)}{tabelJadwal(fas)}</>}
            <div className="mt-3 text-xs" data-testid={`dscr-${id}`}>
              <div className="flex flex-wrap items-center gap-3 mb-1">
                <b>DSCR</b>
                <span>Total 13 minggu <b>{x2(d.total)}</b></span>
                <span>Minimum bergulir 4 minggu <b>{x2(d.minimumBergulir)}</b></span>
                <span className="redup">{ambang ? `Covenant ${x2(ambang)}` : 'Tidak ada covenant DSCR tercatat'}</span>
                {d.langgar && <Lencana nada="merah">langgar covenant</Lencana>}
              </div>
              <div className="overflow-x-auto">
                <table className="tabel-uang">
                  <thead><tr><th className="lekat">DSCR bergulir</th>{p.minggu.map((m, i) => <th key={m} className="angka">W{i + 1}</th>)}</tr></thead>
                  <tbody>
                    <tr><td className="lekat">Mulai minggu ini, 4 minggu</td>{d.bergulir.map((v, i) => <td key={i} className={`angka ${ambang !== null && v !== null && v < ambang ? 'negatif' : ''}`}>{x2(v)}</td>)}</tr>
                  </tbody>
                </table>
              </div>
            </div>
          </Bagian>
        );
      })}

      <Bagian judul="Utang ke Dana Pusat">
        {danaPusat.length === 0 ? <Kosong>Tidak ada utang ke Dana Pusat.</Kosong> : <>{tabelFas(danaPusat)}{tabelJadwal(danaPusat)}</>}
      </Bagian>
    </div>
  );
}
