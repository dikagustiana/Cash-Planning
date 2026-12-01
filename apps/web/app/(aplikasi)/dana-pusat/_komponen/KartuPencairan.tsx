import { labelTanggal, rp, NAMA_GERBANG, type HasilGerbang } from '@kas/engine';
import type { Anggota, IsiData, KembaliRow, PencairanRow } from '@kas/data';
import type { Pandangan } from '@/lib/pandangan';
import { isPemilik, bolehTulisPt, bolehBacaPt } from '@/lib/sumber/akses';
import { FormAksi } from '@/komponen/FormAksi';
import { Rp } from '@/komponen/Angka';
import { Lencana } from '@/komponen/Lencana';
import { setujui, tolak, batalkan, catatKeluar, terima, aturJadwal, catatKembali } from '../aksi';

const NADA: Record<PencairanRow['status'], 'netral' | 'hijau' | 'kuning' | 'merah' | 'aksen'> = {
  diusulkan: 'kuning', disetujui: 'aksen', dicatat_keluar: 'aksen', diterima_pt: 'hijau', ditolak: 'merah', dibatalkan: 'netral',
};
export const NAMA_STATUS: Record<PencairanRow['status'], string> = {
  diusulkan: 'Diusulkan', disetujui: 'Disetujui', dicatat_keluar: 'Dicatat keluar', diterima_pt: 'Diterima PT', ditolak: 'Ditolak', dibatalkan: 'Dibatalkan',
};
export const NAMA_BENTUK: Record<PencairanRow['bentuk'], string> = {
  pinjaman_pemegang_saham: 'Pinjaman pemegang saham', pinjaman_antarperusahaan: 'Pinjaman antarperusahaan', setoran_modal: 'Setoran modal',
};
export const bungaPersen = (bps: number) => `${(bps / 100).toFixed(2).replace('.', ',')}%/th`;
const waktu = (w: string) => w.slice(0, 16).replace('T', ' ');

function gerbangDari(x: unknown): { hasil: HasilGerbang[]; menimpa: string | null } | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as { hasil?: unknown; menimpa?: unknown };
  if (!Array.isArray(o.hasil)) return null;
  return { hasil: o.hasil as HasilGerbang[], menimpa: typeof o.menimpa === 'string' ? o.menimpa : null };
}

export function KartuPencairan({ c, isi, p, a }: { c: PencairanRow; isi: IsiData; p: Pandangan; a: Anggota }) {
  const pemilik = isPemilik(a);
  const ptp = p.pt.find((x) => x.pt.id === c.ptId);
  const nama = isi.pt.find((x) => x.id === c.ptId)?.nama ?? c.ptId;
  const pengusul = isi.anggota.find((x) => x.userId === c.diusulkanOleh)?.nama ?? '(pengguna)';
  const riwayat = isi.peristiwa.filter((e) => e.pencairanId === c.id).sort((x, y) => x.id - y.id);
  const kembali = isi.kembali.filter((k) => k.pencairanId === c.id).sort((x, y) => x.tanggal.localeCompare(y.tanggal));
  const pinjaman = c.bentuk !== 'setoran_modal';
  const sisaPokok = c.jumlah - kembali.reduce((s, k) => s + k.pokokDiterima, 0);
  const boleBatal = c.status === 'diusulkan' && (pemilik || (c.diusulkanOleh === a.userId && bolehBacaPt(a, c.ptId)));
  const boleTerima = c.status === 'dicatat_keluar' && bolehTulisPt(a, c.ptId);
  const versiId = ptp?.versi?.id ?? '';

  return (
    <article className="panel p-3 flex flex-col gap-2 text-xs" data-testid={`pencairan-${c.id}`} data-status={c.status}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <b className="text-sm">{nama}</b>
        <Lencana nada={NADA[c.status]}>{NAMA_STATUS[c.status]}</Lencana>
        <Rp n={c.jumlah} />
        <span className="redup">minggu {labelTanggal(c.minggu)} · {NAMA_BENTUK[c.bentuk]} · bunga {bungaPersen(c.bungaBps)} · jatuh tempo {c.jatuhTempo ? labelTanggal(c.jatuhTempo) : '-'}</span>
      </div>
      <p>{c.alasan} <span className="redup">(diusulkan {pengusul})</span></p>
      {c.tanggalKeluar && <p className="redup">Keluar {labelTanggal(c.tanggalKeluar)} · bukti: {c.buktiTransfer ?? '-'}{c.buktiPerjanjian ? ` · perjanjian: ${c.buktiPerjanjian}` : ''}</p>}

      {c.status === 'diusulkan' && pemilik && ptp && (
        <div className="flex flex-col gap-2 border-t pt-2" style={{ borderColor: 'var(--garis)' }}>
          <div className="overflow-x-auto"><table className="tabel-uang" data-testid={`gerbang-setuju-${c.id}`}>
            <thead><tr><th>Gerbang {ptp.pt.nama}</th><th>Hasil</th><th>Rincian</th></tr></thead>
            <tbody>{ptp.gerbang.map((g) => (
              <tr key={g.kode}><td>{NAMA_GERBANG[g.kode]}</td><td><Lencana nada={g.lulus ? 'hijau' : 'merah'}>{g.lulus ? 'lulus' : 'gagal'}</Lencana></td><td className="redup">{g.rincian}</td></tr>
            ))}</tbody>
          </table></div>
          <p>Saldo terendah dasar 13 minggu: sebelum <Rp n={ptp.kas.terendah.dasar.nilai} ringkas /> {'→'} sesudah usulan menunggu disetujui <Rp n={ptp.kasDenganUsulan.terendah.dasar.nilai} ringkas /> <span className="redup">(pesimis {rp(ptp.kas.terendah.pesimis.nilai)} {'→'} {rp(ptp.kasDenganUsulan.terendah.pesimis.nilai)}; versi rencana aktif {ptp.versi?.w1 ? labelTanggal(ptp.versi.w1) : '-'})</span></p>
          <FormAksi aksi={setujui} className="flex flex-wrap items-end gap-2" tombol={<button className="tombol tombol-utama" type="submit">Setujui</button>}>
            <input type="hidden" name="id" value={c.id} /><input type="hidden" name="versiId" value={versiId} />
            <label className="flex flex-col gap-1 grow"><span className="label">{ptp.gerbang.some((g) => !g.lulus) ? 'Alasan menimpa gerbang yang gagal (wajib, min. 10 huruf)' : 'Catatan (opsional)'}</span>
              <textarea name="alasan" className="isian" rows={2} /></label>
          </FormAksi>
        </div>
      )}
      {(c.status === 'diusulkan' || c.status === 'disetujui') && pemilik && (
        <FormAksi aksi={tolak} className="flex flex-wrap items-end gap-2" tombol={<button className="tombol" type="submit">Tolak</button>}>
          <input type="hidden" name="id" value={c.id} />
          <label className="flex flex-col gap-1 grow"><span className="label">Catatan penolakan</span><input name="catatan" className="isian" /></label>
        </FormAksi>
      )}
      {boleBatal && (
        <FormAksi aksi={batalkan} className="flex flex-wrap items-end gap-2" konfirmasi="Batalkan usulan ini?" tombol={<button className="tombol" type="submit">Batalkan</button>}>
          <input type="hidden" name="id" value={c.id} />
          <label className="flex flex-col gap-1 grow"><span className="label">Catatan (opsional)</span><input name="catatan" className="isian" /></label>
        </FormAksi>
      )}
      {c.status === 'disetujui' && pemilik && (
        <FormAksi aksi={catatKeluar} className="flex flex-wrap items-end gap-2 border-t pt-2" tombol={<button className="tombol tombol-utama" type="submit">Catat keluar</button>}>
          <input type="hidden" name="id" value={c.id} />
          <label className="flex flex-col gap-1"><span className="label">Bukti transfer (PDF/gambar)</span><input name="transfer" type="file" accept="application/pdf,image/*" className="isian" /></label>
          <label className="flex flex-col gap-1"><span className="label">Perjanjian (opsional)</span><input name="perjanjian" type="file" accept="application/pdf,image/*" className="isian" /></label>
          <label className="flex flex-col gap-1"><span className="label">Tanggal keluar</span><input name="tanggal" type="date" className="isian" defaultValue={p.hariIni} /></label>
        </FormAksi>
      )}
      {boleTerima && (
        <FormAksi aksi={terima} tombol={<button className="tombol tombol-utama" type="submit">Terima di PT</button>}>
          <input type="hidden" name="id" value={c.id} />
        </FormAksi>
      )}

      {pinjaman && (c.status === 'dicatat_keluar' || c.status === 'diterima_pt') && (
        <div className="flex flex-col gap-2 border-t pt-2" data-testid={`kembali-${c.id}`}>
          <b>Jadwal pengembalian</b>
          {kembali.length === 0 ? <p className="redup">Belum ada jadwal.</p> : (
            <div className="overflow-x-auto"><table className="tabel-uang">
              <thead><tr><th>Tanggal</th><th className="angka">Pokok</th><th className="angka">Bunga</th><th className="angka">Pokok diterima</th><th className="angka">Bunga diterima</th><th>Status</th>{pemilik && <th>Catat diterima</th>}</tr></thead>
              <tbody>{kembali.map((k) => <BarisKembali key={k.id} k={k} pemilik={pemilik} />)}</tbody>
            </table></div>
          )}
          {pemilik && (
            <FormAksi aksi={aturJadwal} className="flex flex-col gap-1" tombol={<button className="tombol" type="submit">Simpan jadwal kembali</button>}>
              <input type="hidden" name="id" value={c.id} />
              <span className="redup">Jumlah pokok semua baris harus sama dengan sisa pokok {rp(sisaPokok)}. Baris kosong diabaikan.</span>
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex flex-wrap gap-2">
                  <input name={`tanggal${i}`} type="date" className="isian" aria-label={`Tanggal ${i + 1}`} />
                  <input name={`pokok${i}`} className="isian angka" placeholder="Pokok" aria-label={`Pokok ${i + 1}`} />
                  <input name={`bunga${i}`} className="isian angka" placeholder="Bunga" aria-label={`Bunga ${i + 1}`} />
                </div>
              ))}
            </FormAksi>
          )}
        </div>
      )}

      <details>
        <summary className="cursor-pointer">Riwayat ({riwayat.length})</summary>
        <ol className="flex flex-col gap-2 mt-1" data-testid={`riwayat-${c.id}`}>
          {riwayat.map((e) => {
            const g = gerbangDari(e.gerbang);
            const oleh = isi.anggota.find((x) => x.userId === e.oleh)?.nama ?? '(pengguna)';
            return (
              <li key={e.id}>
                <b>{NAMA_STATUS[e.keStatus]}</b> · {oleh} ({e.peranOleh.replace('_', ' ')}) · <span className="redup">{waktu(e.waktu)}</span>
                {e.catatan && <div>{e.catatan}</div>}
                {g && (
                  <ul className="redup ml-3 list-disc">
                    {g.hasil.map((h) => <li key={h.kode}>{NAMA_GERBANG[h.kode] ?? h.kode}: {h.lulus ? 'lulus' : 'GAGAL'} — {h.rincian}</li>)}
                    {g.menimpa && <li>Alasan menimpa: {g.menimpa}</li>}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>
      </details>
    </article>
  );
}

function BarisKembali({ k, pemilik }: { k: KembaliRow; pemilik: boolean }) {
  return (
    <tr>
      <td>{labelTanggal(k.tanggal)}</td>
      <td className="angka"><Rp n={k.pokok} /></td><td className="angka"><Rp n={k.bunga} /></td>
      <td className="angka"><Rp n={k.pokokDiterima} /></td><td className="angka"><Rp n={k.bungaDiterima} /></td>
      <td>{k.status === 'rencana' ? 'rencana' : 'lunas'}</td>
      {pemilik && (
        <td>{k.status === 'rencana' && (
          <FormAksi aksi={catatKembali} className="flex flex-wrap items-center gap-1" tombol={<button className="tombol" type="submit">Catat</button>}>
            <input type="hidden" name="id" value={k.id} />
            <input name="pokok" className="isian angka" style={{ width: 110 }} defaultValue={String(k.pokok - k.pokokDiterima)} aria-label="Pokok diterima" />
            <input name="bunga" className="isian angka" style={{ width: 90 }} defaultValue={String(k.bunga)} aria-label="Bunga diterima" />
            <input name="tanggal" type="date" className="isian" aria-label="Tanggal diterima" />
          </FormAksi>
        )}</td>
      )}
    </tr>
  );
}
