import { muatSemua } from '@/lib/muat';
import { Bagian, Kosong } from '@/komponen/Bagian';
import { UnduhCsv } from '@/komponen/UnduhCsv';

const adaObjek = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const pendek = (v: unknown) => { const s = typeof v === 'string' ? v : JSON.stringify(v); return s.length > 60 ? `${s.slice(0, 57)}…` : s; };

/** Kunci yang berubah (lama → baru); untuk baris baru, isi singkatnya. */
function ringkas(lama: unknown, baru: unknown): string {
  if (adaObjek(lama) && adaObjek(baru)) {
    const ubah = Object.keys({ ...lama, ...baru }).filter((k) => JSON.stringify(lama[k]) !== JSON.stringify(baru[k]));
    return ubah.length ? ubah.slice(0, 6).map((k) => `${k}: ${lama[k] === undefined ? '∅' : pendek(lama[k])} → ${baru[k] === undefined ? '∅' : pendek(baru[k])}`).join('; ') : '(tanpa perubahan)';
  }
  if (baru !== null && baru !== undefined) return pendek(baru);
  if (lama !== null && lama !== undefined) return `dihapus: ${pendek(lama)}`;
  return '';
}

export default async function Audit({ searchParams }: { searchParams: Promise<{ tabel?: string; pt?: string }> }) {
  const q = await searchParams;
  const { isi } = await muatSemua();
  const semua = [...isi.audit].sort((a, b) => b.waktu.localeCompare(a.waktu) || b.id - a.id);
  const tabelAda = [...new Set(semua.map((a) => a.tabel))].sort();
  const baris = semua.filter((a) => (!q.tabel || a.tabel === q.tabel) && (!q.pt || (q.pt === '-' ? a.ptId === null : a.ptId === q.pt))).slice(0, 200);
  const nama = new Map(isi.anggota.map((a) => [a.userId, a.nama]));
  const tampil = baris.map((a) => ({ a, oleh: a.oleh ? nama.get(a.oleh) ?? 'pengguna lain' : 'sistem', ring: ringkas(a.lama, a.baru) }));

  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-lg font-bold">Jejak audit</h1>
      <Bagian judul={`200 perubahan terbaru (${tampil.length} tampil)`} kanan={
        <UnduhCsv nama="audit" kolom={['Waktu', 'Tabel', 'Aksi', 'PT', 'Oleh', 'Perubahan']} baris={tampil.map((t) => [t.a.waktu, t.a.tabel, t.a.aksi, t.a.ptId, t.oleh, t.ring])} />
      }>
        <form method="get" className="tak-cetak flex flex-wrap items-end gap-2 mb-2" data-testid="filter-audit">
          <label className="label">Tabel
            <select name="tabel" className="isian" defaultValue={q.tabel ?? ''}>
              <option value="">Semua</option>
              {tabelAda.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label className="label">PT
            <select name="pt" className="isian" defaultValue={q.pt ?? ''}>
              <option value="">Semua</option>
              <option value="-">Tanpa PT</option>
              {isi.pt.map((p) => <option key={p.id} value={p.id}>{p.id}</option>)}
            </select>
          </label>
          <button className="tombol" type="submit">Saring</button>
        </form>
        {tampil.length === 0 ? <Kosong>Belum ada catatan audit.</Kosong> : (
          <div className="overflow-x-auto">
            <table className="tabel-uang text-xs" data-testid="tabel-audit">
              <thead><tr><th>Waktu</th><th>Tabel</th><th>Aksi</th><th>PT</th><th>Oleh</th><th>Perubahan</th></tr></thead>
              <tbody>
                {tampil.map(({ a, oleh, ring }) => (
                  <tr key={a.id}>
                    <td>{a.waktu.replace('T', ' ').slice(0, 19)}</td>
                    <td data-tabel={a.tabel}>{a.tabel}</td>
                    <td>{a.aksi}</td>
                    <td>{a.ptId ?? '-'}</td>
                    <td>{oleh}</td>
                    <td style={{ whiteSpace: 'normal' }}>{ring}</td>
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
