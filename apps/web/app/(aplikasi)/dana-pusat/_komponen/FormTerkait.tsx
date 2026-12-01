'use client';
import { useState } from 'react';
import { FormAksi } from '@/komponen/FormAksi';
import { ajukanTerkait } from '../aksi';

export interface OpsiLawan { id: string; nama: string; ptId: string | null }

export function FormTerkait({ pts, lawan }: { pts: { id: string; nama: string }[]; lawan: OpsiLawan[] }) {
  const [ptId, setPtId] = useState(pts[0]?.id ?? '');
  const pilihan = lawan.filter((l) => l.ptId === null || l.ptId === ptId);
  return (
    <FormAksi aksi={ajukanTerkait} idUji="form-terkait" className="flex flex-col gap-2 text-xs"
      tombol={<button className="tombol tombol-utama" type="submit">Ajukan persetujuan</button>}>
      <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
        <label className="flex flex-col gap-1"><span className="label">PT</span>
          <select name="pt" className="isian" value={ptId} onChange={(e) => setPtId(e.target.value)}>
            {pts.map((x) => <option key={x.id} value={x.id}>{x.nama}</option>)}
          </select></label>
        <label className="flex flex-col gap-1"><span className="label">Lawan (pihak terkait / PT grup)</span>
          <select name="lawan" className="isian" key={ptId}>
            {pilihan.map((l) => <option key={l.id} value={l.id}>{l.nama}</option>)}
          </select></label>
        <label className="flex flex-col gap-1"><span className="label">Jumlah maksimum</span>
          <input name="jumlah" className="isian angka" inputMode="decimal" placeholder="145 jt" /></label>
        <label className="flex flex-col gap-1"><span className="label">Berlaku mulai</span>
          <input name="mulai" type="date" className="isian" /></label>
        <label className="flex flex-col gap-1"><span className="label">Berlaku sampai</span>
          <input name="sampai" type="date" className="isian" /></label>
      </div>
      <label className="flex flex-col gap-1"><span className="label">Alasan</span>
        <textarea name="alasan" className="isian" rows={2} /></label>
    </FormAksi>
  );
}
