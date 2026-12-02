'use client';
import { useEffect, useMemo, useState } from 'react';
import { labelTanggal, rp, type BarisHasil, type HasilKasPT, type NilaiSel } from '@kas/engine';
import { Rp } from '@/komponen/Angka';
import { LencanaKeyakinan } from '@/komponen/Lencana';
import { UnduhCsv } from '@/komponen/UnduhCsv';
import { FormAksi } from '@/komponen/FormAksi';
import { hapusSel, simpanSel } from '../aksi';

export interface SelAda {
  kategoriId: string; minggu: string; persetujuanId: string | null; rendah: number | null; tinggi: number | null;
  usdSen: number | null; kursX100: number | null; asal: string;
}
export interface Izin { id: string; lawanId: string; lawanNama: string; jumlahMaks: number; berlakuMulai: string; berlakuSampai: string }

interface Props {
  ptId: string;
  versiId: string | null;
  bolehTulis: boolean;
  kas: HasilKasPT;
  selAda: SelAda[];
  izin: Izin[];
  /** id baris -> id lawan (hanya baris dengan lawan) */
  lawanPerBaris: Record<string, string>;
}

const WARNA: Record<string, string> = { hijau: 'var(--hijau)', kuning: 'var(--kuning)', merah: 'var(--merah)' };
const KELOMPOK_DANA = new Set(['dana_pusat_masuk', 'dana_pusat_kembali']);

function judulSel(s: NilaiSel): string {
  return `${rp(s.rendah)}–${rp(s.tinggi)} · keyakinan ${s.keyakinan} · ${s.asal} · ${s.catatan ?? ''}`;
}

export function GridKlien({ ptId, versiId, bolehTulis, kas, selAda, izin, lawanPerBaris }: Props) {
  const [penuh, setPenuh] = useState(false);
  const [peta, setPeta] = useState(false);
  const [pilih, setPilih] = useState<{ kode: string; i: number } | null>(null);

  useEffect(() => {
    const tutup = (e: KeyboardEvent) => { if (e.key === 'Escape') setPilih(null); };
    window.addEventListener('keydown', tutup);
    return () => window.removeEventListener('keydown', tutup);
  }, []);

  const urut = (a: BarisHasil, b: BarisHasil) => (peta ? (b.total.tinggi - b.total.rendah) - (a.total.tinggi - a.total.rendah) : 0);
  const masuk = useMemo(() => kas.baris.filter((b) => b.baris.arah === 'masuk').sort(urut), [kas, peta]); // eslint-disable-line react-hooks/exhaustive-deps
  const keluar = useMemo(() => kas.baris.filter((b) => b.baris.arah === 'keluar').sort(urut), [kas, peta]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = kas.mingguan.length;

  const kolomCsv = useMemo(() => ['Arah', 'Kode', 'Baris', 'Pemilik', ...kas.mingguan.map((m, i) => `W${i + 1} ${m.minggu}`), 'Total'], [kas]);
  const csv = useMemo(() => {
    const baris = kas.baris.map((b) => [b.baris.arah, b.baris.kode, b.baris.nama, b.baris.pemilik ?? '', ...b.sel.map((s) => s.nilai), b.total.nilai]);
    const jumlah = (nama: string, f: (m: HasilKasPT['mingguan'][number]) => number) => ['', '', nama, '', ...kas.mingguan.map(f), ''];
    return [...baris,
      jumlah('Saldo awal', (m) => m.saldoAwal.dasar), jumlah('Total masuk', (m) => m.masuk.dasar), jumlah('Total keluar', (m) => m.keluar.dasar),
      jumlah('Arus bersih', (m) => m.net.dasar), jumlah('Saldo akhir dasar', (m) => m.saldoAkhir.dasar),
      jumlah('Saldo akhir pesimis', (m) => m.saldoAkhir.pesimis), jumlah('Saldo akhir optimis', (m) => m.saldoAkhir.optimis),
    ];
  }, [kas]);

  const sel = pilih ? kas.baris.find((b) => b.baris.kode === pilih.kode) : undefined;

  const barisSel = (b: BarisHasil) => (
    <tr key={b.baris.id}>
      <td className="lekat" title={b.baris.nama}>{b.baris.nama}{b.sintetis && <span className="redup"> · otomatis</span>}</td>
      <td className="redup">{b.baris.pemilik ?? ''}</td>
      {b.sel.map((s, i) => {
        const aktif = pilih?.kode === b.baris.kode && pilih.i === i;
        return (
          <td key={i} data-testid={`sel-${b.baris.kode}-${i}`} tabIndex={0} role="button" title={judulSel(s)}
            className={`angka cursor-pointer ${s.status === 'aktual' ? 'sel-aktual' : `ky-${s.keyakinan}`}`}
            style={aktif ? { outline: '2px solid var(--aksen)', outlineOffset: -2 } : undefined}
            onClick={() => setPilih({ kode: b.baris.kode, i })}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPilih({ kode: b.baris.kode, i }); } }}>
            {s.status === 'sebagian' && <span className="redup" title="sebagian sudah aktual" style={{ fontSize: 9, marginRight: 2 }}>◐</span>}
            <Rp n={s.nilai} ringkas={!penuh} />
          </td>
        );
      })}
      <td className="angka"><Rp n={b.total.nilai} ringkas={!penuh} /></td>
    </tr>
  );

  const jumlahBaris = (nama: string, f: (m: HasilKasPT['mingguan'][number]) => number, opsi: { kelas?: string; uji?: string; total?: number } = {}) => (
    <tr className={opsi.kelas ?? 'jumlah'} data-testid={opsi.uji}>
      <td className="lekat">{nama}</td><td />
      {kas.mingguan.map((m, i) => (
        <td key={i} className="angka" data-testid={opsi.uji ? `${opsi.uji}-${i}` : undefined}><Rp n={f(m)} ringkas={!penuh} /></td>
      ))}
      <td className="angka">{opsi.total !== undefined && <Rp n={opsi.total} ringkas={!penuh} />}</td>
    </tr>
  );

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3 text-xs tak-cetak">
        <label className="flex items-center gap-1"><input type="checkbox" data-testid="toggle-penuh" checked={penuh} onChange={(e) => setPenuh(e.target.checked)} /> Angka penuh (tanpa ringkas)</label>
        <label className="flex items-center gap-1"><input type="checkbox" data-testid="toggle-peta" checked={peta} onChange={(e) => setPeta(e.target.checked)} /> Peta ketidakpastian (urut menurut lebar rentang)</label>
        <span className="ml-auto"><UnduhCsv nama={`grid-${ptId}`} kolom={kolomCsv} baris={csv} /></span>
      </div>

      <div className="overflow-x-auto panel">
        <table className="tabel-uang text-xs" data-testid="grid">
          <thead>
            <tr>
              <th className="lekat">Baris</th><th>Pemilik</th>
              {kas.mingguan.map((m, i) => (
                <th key={m.minggu} className="angka" title={m.status === 'terkunci' ? 'minggu terkunci (aktual)' : m.status === 'berjalan' ? 'minggu berjalan' : undefined}>
                  W{i + 1}<br /><span className="redup" style={{ fontWeight: 400 }}>{labelTanggal(m.minggu)}</span>
                  {m.status === 'terkunci' && <><br /><span className="lencana lencana-aksen">terkunci</span></>}
                  {m.status === 'berjalan' && <><br /><span className="lencana lencana-kuning">berjalan</span></>}
                </th>
              ))}
              <th className="angka">Total</th>
            </tr>
          </thead>
          <tbody>
            <tr><td className="lekat judul-bagian" colSpan={n + 3}>Masuk</td></tr>
            {masuk.map(barisSel)}
            <tr><td className="lekat judul-bagian" colSpan={n + 3}>Keluar</td></tr>
            {keluar.map(barisSel)}
            {jumlahBaris('Saldo awal', (m) => m.saldoAwal.dasar)}
            {jumlahBaris('Total masuk', (m) => m.masuk.dasar)}
            {jumlahBaris('Total keluar', (m) => m.keluar.dasar)}
            {jumlahBaris('Arus bersih', (m) => m.net.dasar)}
            {jumlahBaris('Saldo akhir dasar', (m) => m.saldoAkhir.dasar, { kelas: 'saldo', uji: 'saldo-dasar' })}
            {jumlahBaris('Saldo akhir pesimis', (m) => m.saldoAkhir.pesimis, { kelas: 'saldo' })}
            {jumlahBaris('Saldo akhir optimis', (m) => m.saldoAkhir.optimis, { kelas: 'saldo' })}
            {jumlahBaris('Saldo minimum', () => kas.saldoMinimum, { kelas: 'redup' })}
            <tr data-testid="baris-warna">
              <td className="lekat">Warna terhadap minimum</td><td />
              {kas.mingguan.map((m, i) => (
                <td key={i} className="angka"><span data-warna={m.warna} title={`W${i + 1}: ${m.warna}`} style={{ display: 'inline-block', width: 14, height: 14, borderRadius: 3, background: WARNA[m.warna] }} /></td>
              ))}
              <td />
            </tr>
          </tbody>
        </table>
      </div>

      {pilih && sel && (
        <Laci key={`${pilih.kode}-${pilih.i}`} ptId={ptId} versiId={versiId} bolehTulis={bolehTulis} kas={kas} b={sel} i={pilih.i}
          selAda={selAda.find((x) => x.kategoriId === sel.baris.id && x.minggu === kas.minggu[pilih.i])}
          izin={izin.filter((z) => z.lawanId === lawanPerBaris[sel.baris.id])} tutup={() => setPilih(null)} />
      )}
    </div>
  );
}

function Laci({ ptId, versiId, bolehTulis, kas, b, i, selAda, izin, tutup }: {
  ptId: string; versiId: string | null; bolehTulis: boolean; kas: HasilKasPT; b: BarisHasil; i: number;
  selAda: SelAda | undefined; izin: Izin[]; tutup: () => void;
}) {
  const s = b.sel[i]!;
  const m = kas.mingguan[i]!;
  const minggu = kas.minggu[i]!;
  const butuhIzin = b.baris.arah === 'keluar' && (b.baris.lawanJenis === 'pihak_terkait' || b.baris.lawanJenis === 'pt_grup');
  let alasan: string | null = null;
  if (!bolehTulis) alasan = 'hanya baca: peran Anda tidak boleh mengubah rencana PT ini';
  else if (KELOMPOK_DANA.has(b.baris.kelompok)) alasan = 'baris Dana Pusat diturunkan dari pencairan yang disetujui, tidak diketik';
  else if (b.sintetis) alasan = 'baris otomatis diturunkan dari mutasi rekening koran, tidak diketik';
  else if (m.status === 'terkunci') alasan = 'minggu terkunci';
  else if (s.status === 'aktual') alasan = 'sel sudah berstatus aktual';
  else if (!versiId) alasan = 'tidak ada versi rencana aktif';

  return (
    <aside role="dialog" aria-label="Rincian sel" data-testid="laci" className="panel fixed right-0 top-0 z-50 h-full overflow-y-auto p-3 flex flex-col gap-2 text-xs"
      style={{ width: 'min(420px, 100vw)', boxShadow: '-4px 0 16px rgba(0,0,0,.18)' }}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-bold text-sm">{b.baris.nama}</h2>
          <div className="redup">W{i + 1} · {labelTanggal(minggu)}{b.baris.pemilik ? ` · pemilik ${b.baris.pemilik}` : ''}</div>
        </div>
        <button type="button" className="tombol" onClick={tutup} aria-label="Tutup laci">Tutup</button>
      </div>

      <table className="tabel-uang">
        <tbody>
          <tr><td>Nilai</td><td className="angka"><Rp n={s.nilai} /></td></tr>
          <tr><td>Rendah</td><td className="angka"><Rp n={s.rendah} /></td></tr>
          <tr><td>Tinggi</td><td className="angka"><Rp n={s.tinggi} /></td></tr>
          <tr><td>Keyakinan</td><td className="angka"><LencanaKeyakinan k={s.keyakinan} /></td></tr>
          <tr><td>Asal</td><td className="angka">{s.asal}</td></tr>
          <tr><td>Status</td><td className="angka">{s.status}</td></tr>
          <tr><td>Rencana asli</td><td className="angka">{s.rencana === null ? <span className="redup">tidak ada</span> : <Rp n={s.rencana} />}</td></tr>
          <tr><td>Aktual minggu ini</td><td className="angka"><Rp n={s.aktual} /></td></tr>
        </tbody>
      </table>
      {s.catatan && <p><span className="redup">Catatan / rumus: </span>{s.catatan}</p>}

      {alasan && <p data-testid="alasan-tak-bisa" className="redup">Tidak bisa diubah: {alasan}.</p>}

      {!alasan && versiId && (
        <>
          <FormAksi aksi={simpanSel} className="flex flex-col gap-2" idUji="form-ubah"
            tombol={<button type="submit" className="tombol tombol-utama" data-testid="simpan-sel">Simpan</button>}>
            <input type="hidden" name="versiId" value={versiId} />
            <input type="hidden" name="ptId" value={ptId} />
            <input type="hidden" name="kategoriId" value={b.baris.id} />
            <input type="hidden" name="minggu" value={minggu} />
            <input type="hidden" name="nilaiAsli" value={s.status === 'kosong' ? '' : s.nilai} />
            <input type="hidden" name="asalAsli" value={s.asal} />
            <input type="hidden" name="usdSen" value={selAda?.usdSen ?? ''} />
            <input type="hidden" name="kursX100" value={selAda?.kursX100 ?? ''} />
            <label className="label">Nilai (rupiah, mis. 1.500.000 atau 830 jt)
              <input className="isian angka" name="nilai" data-testid="isi-nilai" inputMode="decimal" defaultValue={s.status === 'kosong' ? '' : String(s.nilai)} required />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="label">Rendah (opsional)
                <input className="isian angka" name="rendah" data-testid="isi-rendah" inputMode="decimal" defaultValue={selAda?.rendah ?? ''} />
              </label>
              <label className="label">Tinggi (opsional)
                <input className="isian angka" name="tinggi" data-testid="isi-tinggi" inputMode="decimal" defaultValue={selAda?.tinggi ?? ''} />
              </label>
            </div>
            <label className="label">Keyakinan
              <select className="isian" name="keyakinan" data-testid="isi-keyakinan" defaultValue={s.status === 'kosong' ? 'C' : s.keyakinan}>
                <option value="A">A: dokumen/kontrak/aktual</option>
                <option value="B">B: model/TB dengan dasar</option>
                <option value="C">C: tebakan</option>
              </select>
            </label>
            {butuhIzin && (
              <label className="label">Persetujuan Pemilik (keluar ke {b.baris.lawanNama ?? 'pihak terkait'})
                <select className="isian" name="persetujuanId" data-testid="isi-persetujuan" defaultValue={selAda?.persetujuanId ?? ''}>
                  <option value="">(tanpa persetujuan)</option>
                  {izin.map((z) => <option key={z.id} value={z.id}>{z.lawanNama} · maks {rp(z.jumlahMaks)} · {labelTanggal(z.berlakuMulai)}–{labelTanggal(z.berlakuSampai)}</option>)}
                </select>
              </label>
            )}
            <label className="label">Catatan
              <textarea className="isian" name="catatan" data-testid="isi-catatan" rows={2} defaultValue={s.catatan ?? ''} />
            </label>
          </FormAksi>
          {s.status !== 'kosong' && s.rencana !== null && (
            <FormAksi aksi={hapusSel} idUji="form-hapus" konfirmasi="Hapus sel ini dari rencana?"
              tombol={<button type="submit" className="tombol tombol-bahaya" data-testid="hapus-sel">Hapus sel</button>}>
              <input type="hidden" name="versiId" value={versiId} />
              <input type="hidden" name="ptId" value={ptId} />
              <input type="hidden" name="kategoriId" value={b.baris.id} />
              <input type="hidden" name="minggu" value={minggu} />
            </FormAksi>
          )}
        </>
      )}
    </aside>
  );
}
