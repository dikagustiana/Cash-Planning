'use client';
import { useState } from 'react';
import { labelTanggal, rp } from '@kas/engine';
import { FormAksi } from '@/komponen/FormAksi';
import { usulkan } from '../aksi';

export interface OpsiPT { id: string; nama: string; bentuk: string; bungaPersen: string; saran: number[] }

/** Bentuk & bunga bawaan per PT mengikuti docs/KEPUTUSAN.md butir 4. */
export function FormUsulan({ pts, minggu }: { pts: OpsiPT[]; minggu: string[] }) {
  const [ptId, setPtId] = useState(pts[0]?.id ?? '');
  const [iMinggu, setIMinggu] = useState(0);
  const [bentuk, setBentuk] = useState<string | null>(null);
  const [bunga, setBunga] = useState<string | null>(null);
  const [jumlah, setJumlah] = useState('');
  const pt = pts.find((x) => x.id === ptId);
  const saran = pt?.saran[iMinggu] ?? 0;
  return (
    <FormAksi aksi={usulkan} idUji="form-usulan" className="flex flex-col gap-2 text-xs"
      tombol={<button className="tombol tombol-utama" type="submit">Ajukan usulan</button>}>
      <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
        <label className="flex flex-col gap-1"><span className="label">PT</span>
          <select name="pt" className="isian" value={ptId} onChange={(e) => { setPtId(e.target.value); setBentuk(null); setBunga(null); }}>
            {pts.map((x) => <option key={x.id} value={x.id}>{x.nama}</option>)}
          </select></label>
        <label className="flex flex-col gap-1"><span className="label">Minggu keluar</span>
          <select name="minggu" className="isian" value={minggu[iMinggu]} onChange={(e) => setIMinggu(minggu.indexOf(e.target.value))}>
            {minggu.map((m, i) => <option key={m} value={m}>W{i + 1} · {labelTanggal(m)}</option>)}
          </select></label>
        <label className="flex flex-col gap-1"><span className="label">Jumlah</span>
          <input name="jumlah" className="isian angka" inputMode="decimal" placeholder="600 jt" value={jumlah} onChange={(e) => setJumlah(e.target.value)} /></label>
        <label className="flex flex-col gap-1"><span className="label">Bentuk</span>
          <select name="bentuk" className="isian" value={bentuk ?? pt?.bentuk ?? ''} onChange={(e) => setBentuk(e.target.value)}>
            <option value="pinjaman_pemegang_saham">Pinjaman pemegang saham</option>
            <option value="pinjaman_antarperusahaan">Pinjaman antarperusahaan</option>
            <option value="setoran_modal">Setoran modal</option>
          </select></label>
        <label className="flex flex-col gap-1"><span className="label">Bunga (%/th)</span>
          <input name="bunga" className="isian angka" inputMode="decimal" value={bunga ?? pt?.bungaPersen ?? '0'} onChange={(e) => setBunga(e.target.value)} /></label>
        <label className="flex flex-col gap-1"><span className="label">Jatuh tempo (opsional)</span>
          <input name="jatuhTempo" type="date" className="isian" /></label>
      </div>
      <p className="redup" data-testid="saran-jumlah">
        Saran injeksi minimum pesimis untuk W{iMinggu + 1}: <b className="angka">{rp(saran)}</b>{' '}
        {saran > 0 && <button type="button" className="tombol" onClick={() => setJumlah(String(saran))}>Pakai saran</button>}
      </p>
      <label className="flex flex-col gap-1"><span className="label">Alasan</span>
        <textarea name="alasan" className="isian" rows={2} /></label>
    </FormAksi>
  );
}
