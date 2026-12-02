import { labelTanggal, NAMA_GERBANG } from '@kas/engine';
import { muatSemua } from '@/lib/muat';
import { isGrup, isPemilik, bolehTulisPt, NAMA_PERAN } from '@/lib/sumber/akses';
import { Rp } from '@/komponen/Angka';
import { Lencana } from '@/komponen/Lencana';
import { Bagian, Kosong } from '@/komponen/Bagian';
import { UnduhCsv } from '@/komponen/UnduhCsv';
import { FormAksi } from '@/komponen/FormAksi';
import { KartuPencairan, NAMA_BENTUK, NAMA_STATUS } from './_komponen/KartuPencairan';
import { FormUsulan, type OpsiPT } from './_komponen/FormUsulan';
import { FormTerkait } from './_komponen/FormTerkait';
import { aturCadangan, lepasCadangan, putuskanTerkait, cabutTerkait, setor } from './aksi';

/** Bentuk & bunga bawaan per PT (docs/KEPUTUSAN.md butir 4). */
const BAWAAN: Record<string, { bentuk: string; bungaPersen: string }> = {
  GJP: { bentuk: 'pinjaman_antarperusahaan', bungaPersen: '10' },
  WINATA: { bentuk: 'pinjaman_pemegang_saham', bungaPersen: '0' },
  GASTRON: { bentuk: 'pinjaman_pemegang_saham', bungaPersen: '0' },
};

const NADA_TERKAIT = { diajukan: 'kuning', disetujui: 'hijau', ditolak: 'merah', dicabut: 'netral' } as const;

export default async function DanaPusat() {
  const { p, isi, sesi } = await muatSemua();
  const a = sesi.anggota;
  const pemilik = isPemilik(a);
  const grup = isGrup(a);
  const namaPT = (id: string) => isi.pt.find((x) => x.id === id)?.nama ?? id;
  const namaLawan = (id: string) => isi.lawan.find((x) => x.id === id)?.nama ?? id;
  const pusat = p.pusat;

  const ptUsul = p.pt.filter((x) => a.peran !== 'pengamat' && (grup || bolehTulisPt(a, x.pt.id)));
  const opsiPT: OpsiPT[] = ptUsul.map((x) => ({
    id: x.pt.id, nama: x.pt.nama, bentuk: BAWAAN[x.pt.id]?.bentuk ?? 'pinjaman_pemegang_saham', bungaPersen: BAWAAN[x.pt.id]?.bungaPersen ?? '0', saran: x.injeksiPesimis,
  }));
  const ptTerkait = p.pt.filter((x) => a.peran !== 'pengamat' && (grup || bolehTulisPt(a, x.pt.id)));
  const lawanTerkait = isi.lawan.filter((l) => (l.jenis === 'pihak_terkait' || l.jenis === 'pt_grup') && ptTerkait.some((x) => l.ptId === null || l.ptId === x.pt.id))
    .map((l) => ({ id: l.id, nama: l.nama, ptId: l.ptId }));

  const urut = [...isi.pencairan].sort((x, y) => y.dibuat.localeCompare(x.dibuat));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="text-lg font-bold">Dana Pusat</h1>
        <span className="redup text-xs">Buku besar, usulan, persetujuan · {NAMA_PERAN[a.peran]} · W1 {labelTanggal(p.w1)}</span>
      </div>

      {pusat && (
        <Bagian judul="Ringkasan Pusat">
          <div data-testid="ringkas-pusat" className="flex flex-col gap-3 text-xs">
            <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
              <div><div className="redup">Tersedia</div><div className="text-2xl font-bold"><Rp n={pusat.sekarang.tersedia} ringkas /></div></div>
              <div><div className="redup">Setoran</div><Rp n={pusat.sekarang.setoran} ringkas /></div>
              <div><div className="redup">Saldo bank</div><Rp n={pusat.sekarang.saldoBank} ringkas /></div>
              <div><div className="redup">Terikat</div><Rp n={pusat.sekarang.terikat} ringkas /></div>
              <div><div className="redup">Cadangan{isi.pusatPengaturan.cadanganSampai ? ` (sampai ${labelTanggal(isi.pusatPengaturan.cadanganSampai)})` : ''}</div><Rp n={pusat.sekarang.cadangan} ringkas /></div>
            </div>
            <div className="overflow-x-auto"><table className="tabel-uang" data-testid="tabel-13-minggu">
              <thead><tr><th>Minggu</th><th className="angka">Setoran</th><th className="angka">Keluar</th><th className="angka">Usulan</th><th className="angka">Kembali</th><th className="angka">Saldo akhir</th><th className="angka">Cadangan</th><th className="angka">Tersedia</th></tr></thead>
              <tbody>{pusat.mingguan.map((m, i) => (
                <tr key={m.minggu}>
                  <td>W{i + 1} {labelTanggal(m.minggu)}</td>
                  <td className="angka"><Rp n={m.setoran} ringkas /></td><td className="angka"><Rp n={m.keluar} ringkas /></td>
                  <td className="angka"><Rp n={m.usulan} ringkas /></td><td className="angka"><Rp n={m.masukKembali} ringkas /></td>
                  <td className="angka"><Rp n={m.saldoAkhir} ringkas /></td><td className="angka"><Rp n={m.cadangan} ringkas /></td>
                  <td className="angka"><Rp n={m.tersedia} ringkas /></td>
                </tr>
              ))}</tbody>
            </table></div>
            <div className="overflow-x-auto"><table className="tabel-uang" data-testid="utang-pt">
              <thead><tr><th>Utang PT ke Pusat</th><th className="angka">Sisa</th></tr></thead>
              <tbody>{Object.entries(pusat.utangPT).map(([id, n]) => <tr key={id}><td>{namaPT(id)}</td><td className="angka"><Rp n={n} ringkas /></td></tr>)}</tbody>
            </table></div>
          </div>
        </Bagian>
      )}

      {pemilik && (
        <Bagian judul="Setoran ke rekening Dana Pusat">
          <FormAksi aksi={setor} idUji="form-setor" className="flex flex-wrap items-end gap-2 text-xs" tombol={<button className="tombol tombol-utama" type="submit">Catat setoran</button>}>
            <label className="flex flex-col gap-1"><span className="label">Tanggal</span><input name="tanggal" type="date" className="isian" /></label>
            <label className="flex flex-col gap-1"><span className="label">Jumlah (negatif = penarikan)</span><input name="jumlah" className="isian angka" placeholder="15 M" /></label>
            <label className="flex flex-col gap-1 grow"><span className="label">Keterangan</span><input name="keterangan" className="isian" placeholder="Setoran awal Dana Pusat" /></label>
          </FormAksi>
          <div className="overflow-x-auto mt-2"><table className="tabel-uang text-xs" data-testid="riwayat-setoran">
            <thead><tr><th>Tanggal</th><th className="angka">Jumlah</th><th>Keterangan</th></tr></thead>
            <tbody>
              {isi.pusatSetoran.length === 0 && <tr><td colSpan={3} className="redup">Belum ada setoran.</td></tr>}
              {isi.pusatSetoran.map((x) => <tr key={x.id}><td>{labelTanggal(x.tanggal)}</td><td className="angka"><Rp n={x.jumlah} /></td><td>{x.keterangan}</td></tr>)}
            </tbody>
          </table></div>
        </Bagian>
      )}
      {pemilik && pusat && (
        <Bagian judul="Cadangan">
          <div className="grid gap-3 text-xs" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))' }}>
            <FormAksi aksi={aturCadangan} idUji="form-atur-cadangan" className="flex flex-wrap items-end gap-2" tombol={<button className="tombol tombol-utama" type="submit">Atur cadangan</button>}>
              <label className="flex flex-col gap-1"><span className="label">Cadangan (jumlah)</span><input name="jumlah" className="isian angka" placeholder="4,5 M" /></label>
              <label className="flex flex-col gap-1"><span className="label">Sampai</span><input name="sampai" type="date" className="isian" defaultValue={isi.pusatPengaturan.cadanganSampai ?? ''} /></label>
            </FormAksi>
            <FormAksi aksi={lepasCadangan} idUji="form-lepas-cadangan" className="flex flex-wrap items-end gap-2" tombol={<button className="tombol" type="submit">Lepas cadangan</button>}>
              <label className="flex flex-col gap-1"><span className="label">Jumlah dilepas</span><input name="jumlah" className="isian angka" /></label>
              <label className="flex flex-col gap-1 grow"><span className="label">Alasan tertulis (min. 10 huruf)</span><input name="alasan" className="isian" /></label>
            </FormAksi>
          </div>
          <div className="overflow-x-auto mt-2"><table className="tabel-uang text-xs" data-testid="riwayat-lepas-cadangan">
            <thead><tr><th>Waktu</th><th className="angka">Jumlah</th><th>Oleh</th><th>Alasan</th></tr></thead>
            <tbody>
              {isi.lepasCadangan.length === 0 && <tr><td colSpan={4} className="redup">Belum ada pelepasan cadangan.</td></tr>}
              {isi.lepasCadangan.map((l) => <tr key={l.id}><td>{l.waktu.slice(0, 16).replace('T', ' ')}</td><td className="angka"><Rp n={l.jumlah} /></td><td>{isi.anggota.find((x) => x.userId === l.oleh)?.nama ?? '(pengguna)'}</td><td>{l.alasan}</td></tr>)}
            </tbody>
          </table></div>
        </Bagian>
      )}

      <Bagian judul="Daftar pencairan" kanan={
        <UnduhCsv nama="pencairan-dana-pusat" kolom={['PT', 'Jumlah', 'Minggu', 'Bentuk', 'Bunga %/th', 'Jatuh tempo', 'Status', 'Alasan']}
          baris={urut.map((c) => [namaPT(c.ptId), c.jumlah, c.minggu, NAMA_BENTUK[c.bentuk], c.bungaBps / 100, c.jatuhTempo, NAMA_STATUS[c.status], c.alasan])} />
      }>
        {urut.length === 0 ? <Kosong>Belum ada pencairan.</Kosong> : (
          <div className="flex flex-col gap-2" data-testid="daftar-pencairan">
            {urut.map((c) => <KartuPencairan key={c.id} c={c} isi={isi} p={p} a={a} />)}
          </div>
        )}
      </Bagian>

      {opsiPT.length > 0 && (
        <Bagian judul="Usulkan pencairan">
          <FormUsulan pts={opsiPT} minggu={p.minggu} />
        </Bagian>
      )}

      <Bagian judul="Gerbang per PT">
        <div className="flex flex-col gap-3">
          {p.pt.map((x) => (
            <div key={x.pt.id} className="overflow-x-auto"><table className="tabel-uang text-xs" data-testid={`gerbang-${x.pt.id}`}>
              <thead><tr><th>{x.pt.nama}</th><th>Hasil</th><th>Rincian</th></tr></thead>
              <tbody>{x.gerbang.map((g) => (
                <tr key={g.kode}><td>{g.kode} · {NAMA_GERBANG[g.kode]}</td><td><Lencana nada={g.lulus ? 'hijau' : 'merah'}>{g.lulus ? 'lulus' : 'gagal'}</Lencana></td><td className="redup">{g.rincian}</td></tr>
              ))}</tbody>
            </table></div>
          ))}
        </div>
      </Bagian>

      <Bagian judul="Persetujuan keluar ke pihak terkait">
        {isi.persetujuanTerkait.length === 0 ? <Kosong>Belum ada pengajuan.</Kosong> : (
          <div className="flex flex-col gap-2 text-xs" data-testid="daftar-terkait">
            {isi.persetujuanTerkait.map((t) => (
              <div key={t.id} className="panel p-2 flex flex-col gap-1" data-testid={`terkait-${t.id}`} data-status={t.status}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <b>{namaPT(t.ptId)}</b> <span>{namaLawan(t.lawanId)}</span>
                  <span>maks <Rp n={t.jumlahMaks} /></span>
                  <span className="redup">berlaku {labelTanggal(t.berlakuMulai)} – {labelTanggal(t.berlakuSampai)}</span>
                  <Lencana nada={NADA_TERKAIT[t.status]}>{t.status}</Lencana>
                </div>
                <p>{t.alasan}{t.catatanPutus && <span className="redup"> · keputusan: {t.catatanPutus}</span>}</p>
                {pemilik && t.status === 'diajukan' && (
                  <div className="flex flex-wrap gap-3">
                    {(['setuju', 'tolak'] as const).map((putusan) => (
                      <FormAksi key={putusan} aksi={putuskanTerkait} className="flex flex-wrap items-end gap-2"
                        tombol={<button className={putusan === 'setuju' ? 'tombol tombol-utama' : 'tombol'} type="submit">{putusan === 'setuju' ? 'Setujui' : 'Tolak'}</button>}>
                        <input type="hidden" name="id" value={t.id} /><input type="hidden" name="putusan" value={putusan} />
                        <label className="flex flex-col gap-1"><span className="label">Catatan</span><input name="catatan" className="isian" /></label>
                      </FormAksi>
                    ))}
                  </div>
                )}
                {pemilik && t.status === 'disetujui' && (
                  <FormAksi aksi={cabutTerkait} className="flex flex-wrap items-end gap-2" tombol={<button className="tombol" type="submit">Cabut</button>}>
                    <input type="hidden" name="id" value={t.id} />
                    <label className="flex flex-col gap-1 grow"><span className="label">Catatan pencabutan</span><input name="catatan" className="isian" /></label>
                  </FormAksi>
                )}
              </div>
            ))}
          </div>
        )}
        {ptTerkait.length > 0 && lawanTerkait.length > 0 && (
          <div className="mt-3 border-t pt-2" style={{ borderColor: 'var(--garis)' }}>
            <h3 className="font-bold text-xs mb-1">Ajukan persetujuan baru</h3>
            <FormTerkait pts={ptTerkait.map((x) => ({ id: x.pt.id, nama: x.pt.nama }))} lawan={lawanTerkait} />
          </div>
        )}
      </Bagian>
    </div>
  );
}
