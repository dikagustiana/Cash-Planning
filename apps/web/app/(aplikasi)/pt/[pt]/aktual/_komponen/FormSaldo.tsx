'use client';
import { FormAksi } from '@/komponen/FormAksi';
import { simpanSaldoManual } from '../aksi';

export function FormSaldo({ pt, rekening, hariIni }: { pt: string; rekening: { id: string; nama: string }[]; hariIni: string }) {
  return (
    <FormAksi aksi={simpanSaldoManual} className="flex flex-wrap items-end gap-2" idUji="form-saldo">
      <input type="hidden" name="pt" value={pt} />
      <label className="text-xs flex flex-col gap-1">Rekening
        <select name="rekening" className="isian" required data-testid="saldo-rekening">
          {rekening.map((r) => <option key={r.id} value={r.id}>{r.nama}</option>)}
        </select>
      </label>
      <label className="text-xs flex flex-col gap-1">Tanggal
        <input type="date" name="tanggal" defaultValue={hariIni} className="isian" required />
      </label>
      <label className="text-xs flex flex-col gap-1">Saldo
        <input name="saldo" className="isian angka" placeholder="mis. 1.500.000 atau 830 jt" required data-testid="saldo-nilai" />
      </label>
      <label className="text-xs flex flex-col gap-1">Status
        <select name="status" className="isian" defaultValue="perkiraan">
          <option value="tb">TB</option>
          <option value="perkiraan">perkiraan</option>
        </select>
      </label>
      <button type="submit" className="tombol" data-testid="saldo-simpan">Simpan saldo manual</button>
    </FormAksi>
  );
}
