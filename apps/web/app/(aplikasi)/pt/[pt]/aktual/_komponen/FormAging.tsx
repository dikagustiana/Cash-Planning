'use client';
import { FormAksi } from '@/komponen/FormAksi';
import { imporAgingAksi } from '../aksi';

export function FormAging({ pt }: { pt: string }) {
  return (
    <FormAksi aksi={imporAgingAksi} className="flex flex-wrap items-end gap-2" idUji="form-aging">
      <input type="hidden" name="pt" value={pt} />
      <label className="text-xs flex flex-col gap-1">Berkas aging AR (CSV/XLSX)
        <input type="file" name="berkas" accept=".csv,.txt,.xlsx" className="isian" required data-testid="aging-berkas" />
      </label>
      <button type="submit" className="tombol tombol-utama" data-testid="aging-kirim">Impor aging</button>
    </FormAksi>
  );
}
