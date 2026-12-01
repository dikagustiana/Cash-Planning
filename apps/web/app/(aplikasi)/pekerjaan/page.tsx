import { labelTanggal } from '@kas/engine';
import { muatSemua } from '@/lib/muat';
import { bolehKerjaPt, isGrup } from '@/lib/sumber/akses';
import { Rp } from '@/komponen/Angka';
import { Lencana } from '@/komponen/Lencana';
import { Bagian, Kosong } from '@/komponen/Bagian';
import { UnduhCsv } from '@/komponen/UnduhCsv';
import { SinkronPekerjaan } from '../SinkronPekerjaan';
import { AksiBaris } from './_komponen/AksiBaris';
import { FormTambah } from './_komponen/FormTambah';

const STATUS = ['terbuka', 'proses', 'selesai', 'ditutup_otomatis', 'batal'] as const;
const ASAL = ['otomatis', 'manual', 'register'] as const;

export default async function HalamanPekerjaan({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const { isi, p, sesi, hariIni } = await muatSemua();
  const a = sesi.anggota;
  const grup = isGrup(a);
  const namaPt = (id: string | null) => (id === null ? 'Grup' : isi.pt.find((x) => x.id === id)?.nama ?? id);
  const fPt = q.pt ?? '', fStatus = q.status ?? '', fAsal = q.asal ?? '';

  const daftar = isi.pekerjaan
    .filter((k) => (fPt === '' ? true : fPt === 'GRUP' ? k.ptId === null : k.ptId === fPt))
    .filter((k) => (fStatus === 'semua' ? true : fStatus === '' ? k.status === 'terbuka' || k.status === 'proses' : k.status === fStatus))
    .filter((k) => (fAsal === '' ? true : k.asal === fAsal))
    .sort((x, y) => y.rupiahDibuka - x.rupiahDibuka || (x.tenggat ?? '9999').localeCompare(y.tenggat ?? '9999'));

  const kunciTerbuka = new Set(isi.pekerjaan.filter((k) => k.status === 'terbuka' || k.status === 'proses').map((k) => k.kunci));
  const belumSinkron = p.pekerjaanBaru.filter((k) => !kunciTerbuka.has(k.kunci));
  const pilihanPt = isi.pt.filter((x) => bolehKerjaPt(a, x.id)).map((x) => ({ id: x.id, nama: x.nama }));
  const nama = (b: string | null) => (b ? b.split('/').pop()!.replace(/^[0-9a-f-]{36}-/, '') : '');

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="text-lg font-bold">Pekerjaan</h1>
        <span className="redup text-xs">{daftar.length} pekerjaan ditampilkan</span>
        {grup && <span className="ml-auto"><SinkronPekerjaan /></span>}
      </div>

      <Bagian judul="Daftar pekerjaan" kanan={<UnduhCsv nama="pekerjaan" kolom={['Judul', 'PT', 'Jenis', 'Rupiah dibuka', 'PIC', 'Tenggat', 'Status', 'Asal', 'Bukti']} baris={daftar.map((k) => [k.judul, namaPt(k.ptId), k.jenis, k.rupiahDibuka, k.pic, k.tenggat, k.status, k.asal, nama(k.buktiPath)])} />}>
        <form method="get" className="flex flex-wrap items-end gap-2 text-xs mb-2 tak-cetak">
          <label className="label">PT
            <select name="pt" defaultValue={fPt} className="isian">
              <option value="">Semua</option>
              {grup && <option value="GRUP">Grup</option>}
              {isi.pt.map((x) => <option key={x.id} value={x.id}>{x.nama}</option>)}
            </select>
          </label>
          <label className="label">Status
            <select name="status" defaultValue={fStatus} className="isian">
              <option value="">Terbuka + proses</option>
              <option value="semua">Semua</option>
              {STATUS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <label className="label">Asal
            <select name="asal" defaultValue={fAsal} className="isian">
              <option value="">Semua</option>
              {ASAL.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <button className="tombol">Terapkan</button>
        </form>
        {daftar.length === 0 ? <Kosong>Tidak ada pekerjaan untuk filter ini.</Kosong> : (
          <div className="overflow-x-auto">
            <table className="tabel-uang text-xs" data-testid="tabel-kerja">
              <thead><tr><th>Judul</th><th>PT</th><th>Jenis</th><th className="angka">Rupiah dibuka</th><th>PIC</th><th>Tenggat</th><th>Status</th><th>Asal</th><th>Bukti</th><th>Aksi</th></tr></thead>
              <tbody>
                {daftar.map((k) => {
                  const lewat = !!k.tenggat && k.tenggat < hariIni && (k.status === 'terbuka' || k.status === 'proses');
                  return (
                    <tr key={k.id} data-testid={`kerja-${k.id}`}>
                      <td style={{ whiteSpace: 'normal', maxWidth: 420 }}>{k.judul}</td>
                      <td data-kolom="pt">{namaPt(k.ptId)}</td>
                      <td>{k.jenis}</td>
                      <td className="angka"><Rp n={k.rupiahDibuka} ringkas /></td>
                      <td>{k.pic ?? <span className="redup">-</span>}</td>
                      <td className={lewat ? 'negatif' : ''}>{k.tenggat ? labelTanggal(k.tenggat) : <span className="redup">-</span>}</td>
                      <td><Lencana nada={k.status === 'selesai' ? 'hijau' : k.status === 'proses' ? 'aksen' : 'netral'}>{k.status === 'ditutup_otomatis' ? 'ditutup otomatis' : k.status}</Lencana></td>
                      <td>{k.asal}</td>
                      <td>{nama(k.buktiPath) || <span className="redup">-</span>}</td>
                      <td>{bolehKerjaPt(a, k.ptId) ? <AksiBaris id={k.id} ptId={k.ptId} pic={k.pic} tenggat={k.tenggat} status={k.status} grup={grup} /> : null}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Bagian>

      <Bagian judul="Tambah pekerjaan manual">
        <FormTambah pilihanPt={pilihanPt} bolehGrup={grup} />
      </Bagian>

      <Bagian judul="Dibangkitkan dari data, belum disinkron">
        {belumSinkron.length === 0 ? <Kosong>Semua pekerjaan otomatis sudah tersinkron.</Kosong> : (
          <>
            <p className="redup text-xs mb-2">Pemilik atau kontroler dapat menekan &quot;Perbarui pekerjaan otomatis&quot; di Menara untuk menyimpan daftar ini.</p>
            <div className="overflow-x-auto">
              <table className="tabel-uang text-xs" data-testid="tabel-belum-sinkron">
                <thead><tr><th>Judul</th><th>PT</th><th>Jenis</th><th className="angka">Rupiah dibuka</th><th>Tenggat</th></tr></thead>
                <tbody>
                  {belumSinkron.map((k) => (
                    <tr key={k.kunci}><td style={{ whiteSpace: 'normal', maxWidth: 420 }}>{k.judul}</td><td>{namaPt(k.ptId)}</td><td>{k.jenis}</td><td className="angka"><Rp n={k.rupiahDibuka} ringkas /></td><td>{labelTanggal(k.tenggat)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Bagian>
    </div>
  );
}
