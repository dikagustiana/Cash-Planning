import { notFound } from 'next/navigation';
import { labelTanggal } from '@kas/engine';
import { muatSemua } from '@/lib/muat';
import { NAMA_PERAN, isPemilik } from '@/lib/sumber/akses';
import { Bagian } from '@/komponen/Bagian';
import { FormAksi } from '@/komponen/FormAksi';
import { Rp } from '@/komponen/Angka';
import { Lencana } from '@/komponen/Lencana';
import { simpanAmbangAging, simpanJawabanGerbang, simpanSaldoMinimum, simpanW1 } from './aksi';
import { KeputusanDika } from './_komponen/KeputusanDika';

export default async function Pengaturan() {
  const { isi, sesi, p } = await muatSemua();
  if (!isPemilik(sesi.anggota)) notFound();
  const pts = [...isi.pt].sort((a, b) => a.urutan - b.urutan);
  const efektif = new Map(p.pt.map((x) => [x.pt.id, x.pt.saldoMinimum]));
  const jawab = (kunci: string, pt: string) => {
    const n = isi.pengaturan.find((x) => x.kunci === kunci && x.ptId === pt)?.nilai as { jawaban?: string } | undefined;
    return n?.jawaban ?? '';
  };
  const g5 = isi.gerbang.filter((g) => g.kode === 'g5_pertanyaan');

  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-lg font-bold">Pengaturan</h1>

      <Bagian judul="Tanggal W1 (Senin pertama jendela 13 minggu)">
        <FormAksi aksi={simpanW1} idUji="form-w1" className="flex flex-wrap items-end gap-2" tombol={<button className="tombol tombol-utama" type="submit">Simpan W1</button>}>
          <label className="label">W1<input className="isian" type="date" name="tanggal" defaultValue={p.w1} required /></label>
          <span className="redup text-xs">Sekarang {labelTanggal(p.w1)}</span>
        </FormAksi>
      </Bagian>

      <Bagian judul="Saldo minimum per PT">
        <div className="flex flex-col gap-3">
          {pts.map((x) => (
            <FormAksi key={x.id} aksi={simpanSaldoMinimum} idUji={`form-saldo-${x.id}`} className="flex flex-wrap items-end gap-3"
              tombol={<button className="tombol tombol-utama" type="submit">Simpan</button>}>
              <input type="hidden" name="ptId" value={x.id} />
              <span className="text-xs font-bold w-32">{x.nama}</span>
              <label className="label">Saldo minimum (Rp)<input className="isian angka" name="nilai" defaultValue={String(x.saldoMinimum)} inputMode="numeric" required /></label>
              <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="otomatis" defaultChecked={x.saldoMinimumOtomatis} /> otomatis (2 minggu keluar tetap)</label>
              <span className="redup text-xs">berlaku <Rp n={efektif.get(x.id)} ringkas /></span>
            </FormAksi>
          ))}
        </div>
      </Bagian>

      <Bagian judul="Ambang umur piutang (aging AR), hari">
        <div className="flex flex-col gap-2">
          {pts.map((x) => {
            const n = isi.pengaturan.find((y) => y.kunci === 'ambang_aging_hari' && y.ptId === x.id)?.nilai;
            return (
              <FormAksi key={x.id} aksi={simpanAmbangAging} idUji={`form-ambang-${x.id}`} className="flex flex-wrap items-end gap-3"
                tombol={<button className="tombol" type="submit">Simpan</button>}>
                <input type="hidden" name="ptId" value={x.id} />
                <span className="text-xs font-bold w-32">{x.nama}</span>
                <label className="label">Hari<input className="isian angka" name="hari" type="number" min={1} max={365} defaultValue={typeof n === 'number' ? n : 21} required /></label>
              </FormAksi>
            );
          })}
        </div>
      </Bagian>

      {g5.length > 0 && (
        <Bagian judul="Pertanyaan gerbang pencairan (g5)">
          <div className="flex flex-col gap-2">
            {g5.map((g) => {
              const kunci = String(g.parameter.kunci ?? '');
              return (
                <FormAksi key={`${g.ptId}-${kunci}`} aksi={simpanJawabanGerbang} idUji={`form-g5-${g.ptId}`} className="flex flex-wrap items-end gap-3"
                  tombol={<button className="tombol" type="submit">Simpan jawaban</button>}>
                  <input type="hidden" name="ptId" value={g.ptId} />
                  <input type="hidden" name="kunci" value={kunci} />
                  <span className="text-xs font-bold w-32">{isi.pt.find((x) => x.id === g.ptId)?.nama ?? g.ptId}</span>
                  <label className="label" style={{ minWidth: 320 }}>{String(g.parameter.pertanyaan ?? kunci)}
                    <input className="isian" name="jawaban" defaultValue={jawab(kunci, g.ptId)} />
                  </label>
                </FormAksi>
              );
            })}
          </div>
        </Bagian>
      )}

      <Bagian judul="Pengguna dan peran (baca saja)">
        <div className="overflow-x-auto"><table className="tabel-uang text-xs" data-testid="tabel-pengguna">
          <thead><tr><th>Nama</th><th>Email</th><th>Peran</th><th>PT</th><th>Status</th></tr></thead>
          <tbody>{isi.anggota.map((a) => (
            <tr key={a.userId}><td>{a.nama}</td><td>{a.email}</td><td>{NAMA_PERAN[a.peran]}</td><td>{a.ptIds.join(', ') || '-'}</td><td>{a.aktif ? <Lencana nada="hijau">aktif</Lencana> : <Lencana>nonaktif</Lencana>}</td></tr>
          ))}</tbody>
        </table></div>
        <p className="redup text-xs mt-1">Pengguna dan peran dikelola di Supabase (Auth + tabel anggota); lihat docs/PASANG.md. Layar ini hanya menampilkan.</p>
      </Bagian>

      <KeputusanDika />
    </div>
  );
}
