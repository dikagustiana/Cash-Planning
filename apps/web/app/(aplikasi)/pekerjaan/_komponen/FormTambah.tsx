'use client';
import { FormAksi } from '@/komponen/FormAksi';
import { tambahKerja } from '../aksi';

export function FormTambah({ pilihanPt, bolehGrup }: { pilihanPt: { id: string; nama: string }[]; bolehGrup: boolean }) {
  return (
    <FormAksi aksi={tambahKerja} idUji="form-tambah-kerja" className="flex flex-wrap items-end gap-2 text-xs" tombol={<button className="tombol tombol-utama">Tambah pekerjaan</button>}>
      <label className="label">PT
        <select name="ptId" className="isian" defaultValue={bolehGrup ? '' : pilihanPt[0]?.id}>
          {bolehGrup && <option value="">Grup</option>}
          {pilihanPt.map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}
        </select>
      </label>
      <label className="label">Judul<input name="judul" className="isian" style={{ width: 240 }} /></label>
      <label className="label">PIC<input name="pic" className="isian" style={{ width: 100 }} /></label>
      <label className="label">Tenggat<input type="date" name="tenggat" className="isian" /></label>
      <label className="label">Rincian<input name="rincian" className="isian" style={{ width: 200 }} /></label>
    </FormAksi>
  );
}
