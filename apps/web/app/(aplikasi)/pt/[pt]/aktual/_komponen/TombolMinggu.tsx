'use client';
import { FormAksi } from '@/komponen/FormAksi';
import { gulirAksi, kunciMingguAksi } from '../aksi';

export function TombolKunci({ pt, minggu }: { pt: string; minggu: string }) {
  return (
    <FormAksi aksi={kunciMingguAksi} className="inline-flex items-center gap-1" konfirmasi={`Kunci minggu ${minggu}? Mutasi di minggu itu tidak bisa diubah lagi.`}>
      <input type="hidden" name="pt" value={pt} />
      <input type="hidden" name="minggu" value={minggu} />
      <button type="submit" className="tombol" data-testid={`kunci-${minggu}`}>Kunci minggu</button>
    </FormAksi>
  );
}

export function TombolGulir({ pt }: { pt: string }) {
  return (
    <FormAksi aksi={gulirAksi} className="inline-flex items-center gap-2" konfirmasi="Gulir rencana satu minggu ke depan?" idUji="form-gulir">
      <input type="hidden" name="pt" value={pt} />
      <button type="submit" className="tombol" data-testid="tombol-gulir">Gulir rencana ke W1 berikutnya</button>
    </FormAksi>
  );
}
