import { labelTanggal, persen } from '@kas/engine';
import type { Skor } from '@kas/engine';
import { muatSemua } from '@/lib/muat';
import { Rp } from '@/komponen/Angka';
import { Bagian, Kosong } from '@/komponen/Bagian';
import { UnduhCsv } from '@/komponen/UnduhCsv';

function TabelSkor({ judulKolom, data, nama, lalu }: { judulKolom: string; data: Record<string, Skor>; nama: (k: string) => string; lalu?: Record<string, Skor> }) {
  const baris = Object.entries(data).sort((a, b) => (b[1].skor ?? -1) - (a[1].skor ?? -1));
  if (baris.length === 0) return <Kosong>Belum ada pasangan rencana-aktual.</Kosong>;
  return (
    <div className="overflow-x-auto">
      <table className="tabel-uang text-xs">
        <thead><tr><th>{judulKolom}</th><th className="angka">n</th><th className="angka">MAPE</th><th className="angka">Bias optimis</th><th className="angka">Skor</th>{lalu && <th className="angka">Skor minggu lalu</th>}</tr></thead>
        <tbody>
          {baris.map(([k, s]) => (
            <tr key={k}>
              <td>{nama(k)}</td><td className="angka">{s.n}</td><td className="angka">{persen(s.mape)}</td>
              <td className="angka">{persen(s.biasOptimis)}</td><td className="angka"><b>{s.skor ?? '-'}</b></td>
              {lalu && <td className="angka">{lalu[k]?.skor ?? '-'}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function HalamanAkurasi() {
  const { isi, p } = await muatSemua();
  const namaPt = (id: string) => isi.pt.find((x) => x.id === id)?.nama ?? id;
  const a = p.akurasi;

  const minggu = [...new Set(a.pasangan.map((x) => x.minggu))].sort().slice(-4).reverse();
  const maks = Math.max(1, ...a.pasangan.filter((x) => minggu.includes(x.minggu)).map((x) => Math.abs(x.rencana - x.aktual)));

  const csv = a.pasangan.slice().sort((x, y) => y.minggu.localeCompare(x.minggu) || x.ptId.localeCompare(y.ptId)).map((x) => {
    const sel = x.aktual - x.rencana;
    return [x.minggu, namaPt(x.ptId), x.namaBaris ?? x.barisId, x.kelompok, x.arah, x.pemilik ?? '', x.rencana, x.aktual, sel, x.rencana !== 0 ? Math.round((sel / Math.abs(x.rencana)) * 1000) / 10 : null];
  });

  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-lg font-bold">Akurasi rencana</h1>

      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(380px, 100%), 1fr))' }}>
        <Bagian judul="Skor per PT" kanan={<UnduhCsv nama="akurasi-per-pt" kolom={['PT', 'n', 'MAPE', 'Bias optimis', 'Skor']} baris={Object.entries(a.perPT).map(([k, s]) => [namaPt(k), s.n, s.mape, s.biasOptimis, s.skor])} />}>
          <div data-testid="skor-pt" className="overflow-x-auto"><TabelSkor judulKolom="PT" data={a.perPT} nama={namaPt} lalu={a.mingguLalu} /></div>
        </Bagian>
        <Bagian judul="Skor per pemilik baris" kanan={<UnduhCsv nama="akurasi-per-pemilik" kolom={['Pemilik', 'n', 'MAPE', 'Bias optimis', 'Skor']} baris={Object.entries(a.perPemilik).map(([k, s]) => [k, s.n, s.mape, s.biasOptimis, s.skor])} />}>
          <div data-testid="skor-pemilik" className="overflow-x-auto"><TabelSkor judulKolom="Pemilik" data={a.perPemilik} nama={(k) => k} /></div>
        </Bagian>
      </div>

      <Bagian judul="Pola meleset">
        <div data-testid="pola-meleset">
          {a.pola.length === 0 ? <Kosong>Belum ada pola meleset yang searah.</Kosong> : (
            <ul className="text-xs list-disc pl-5 flex flex-col gap-1">{a.pola.map((x) => <li key={x.kunci}>{x.kalimat}</li>)}</ul>
          )}
        </div>
      </Bagian>

      <Bagian judul="Rinci: rencana vs aktual (4 minggu terakhir)" kanan={<UnduhCsv nama="akurasi-pasangan" kolom={['Minggu', 'PT', 'Baris', 'Kelompok', 'Arah', 'Pemilik', 'Rencana', 'Aktual', 'Selisih', 'Selisih %']} baris={csv} />}>
        {minggu.length === 0 ? <Kosong>Belum ada pasangan rencana-aktual.</Kosong> : (
          <div className="flex flex-col gap-2" data-testid="rinci-akurasi">
            {minggu.map((m, mi) => {
              const dalam = a.pasangan.filter((x) => x.minggu === m);
              const pts = [...new Set(dalam.map((x) => x.ptId))];
              return (
                <details key={m} open={mi === 0}>
                  <summary className="cursor-pointer text-xs font-bold">Minggu {labelTanggal(m)} ({dalam.length} baris)</summary>
                  {pts.map((pt) => (
                    <div key={pt} className="overflow-x-auto mt-1">
                      <table className="tabel-uang text-xs">
                        <thead><tr><th>{namaPt(pt)}</th><th className="angka">Rencana</th><th className="angka">Aktual</th><th className="angka">Selisih</th><th className="angka">Selisih %</th><th style={{ width: 140 }}>|Selisih|</th></tr></thead>
                        <tbody>
                          {dalam.filter((x) => x.ptId === pt).sort((x, y) => Math.abs(y.aktual - y.rencana) - Math.abs(x.aktual - x.rencana)).map((x) => {
                            const sel = x.aktual - x.rencana;
                            return (
                              <tr key={x.barisId}>
                                <td>{x.namaBaris ?? x.barisId}</td>
                                <td className="angka"><Rp n={x.rencana} ringkas /></td><td className="angka"><Rp n={x.aktual} ringkas /></td>
                                <td className="angka"><Rp n={sel} ringkas /></td>
                                <td className="angka">{x.rencana !== 0 ? persen(sel / Math.abs(x.rencana)) : '-'}</td>
                                <td><div style={{ height: 8, width: `${Math.round((Math.abs(sel) / maks) * 100)}%`, minWidth: sel === 0 ? 0 : 2, background: 'var(--aksen)', borderRadius: 2 }} /></td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ))}
                </details>
              );
            })}
          </div>
        )}
      </Bagian>
    </div>
  );
}
