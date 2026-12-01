'use client';
import { FormAksi } from '@/komponen/FormAksi';
import { ubahRincianKerja, ubahStatusKerja, tutupKerja } from '../aksi';

export function AksiBaris({ id, ptId, pic, tenggat, status, grup }: { id: string; ptId: string | null; pic: string | null; tenggat: string | null; status: string; grup: boolean }) {
  const terbuka = status === 'terbuka' || status === 'proses';
  return (
    <details className="text-xs">
      <summary className="cursor-pointer" style={{ color: 'var(--aksen)' }}>Aksi</summary>
      <div className="flex flex-col gap-2 mt-1 p-2 panel" style={{ minWidth: 260, whiteSpace: 'normal' }}>
        <FormAksi aksi={ubahRincianKerja} className="flex flex-wrap items-end gap-1" tombol={<button className="tombol">Simpan</button>}>
          <input type="hidden" name="id" value={id} />
          <label className="label">PIC<input name="pic" defaultValue={pic ?? ''} className="isian" style={{ width: 90 }} /></label>
          <label className="label">Tenggat<input type="date" name="tenggat" defaultValue={tenggat ?? ''} className="isian" /></label>
        </FormAksi>
        {terbuka && (
          <>
            {status === 'terbuka' && (
              <FormAksi aksi={ubahStatusKerja} tombol={<button className="tombol">Mulai proses</button>}>
                <input type="hidden" name="id" value={id} /><input type="hidden" name="status" value="proses" />
              </FormAksi>
            )}
            <FormAksi aksi={tutupKerja} className="flex flex-wrap items-end gap-1" tombol={<button className="tombol tombol-utama">Tutup dengan bukti</button>}>
              <input type="hidden" name="id" value={id} /><input type="hidden" name="ptId" value={ptId ?? ''} />
              <input type="file" name="berkas" className="isian" accept=".pdf,.png,.jpg,.jpeg,.xlsx,.csv" />
            </FormAksi>
            {grup && (
              <FormAksi aksi={ubahStatusKerja} konfirmasi="Batalkan pekerjaan ini?" tombol={<button className="tombol">Batal</button>}>
                <input type="hidden" name="id" value={id} /><input type="hidden" name="status" value="batal" />
              </FormAksi>
            )}
          </>
        )}
      </div>
    </details>
  );
}
