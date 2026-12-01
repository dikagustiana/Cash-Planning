'use client';
/** Formulir yang memanggil server action dan menampilkan pesan hasil (ok / ditolak). */
import { useActionState } from 'react';

export interface HasilAksi { ok: boolean; pesan: string }
type Aksi = (prev: HasilAksi | null, fd: FormData) => Promise<HasilAksi>;

export function FormAksi({ aksi, children, className = '', tombol, konfirmasi, idUji }: { aksi: Aksi; children?: React.ReactNode; className?: string; tombol?: React.ReactNode; konfirmasi?: string; idUji?: string }) {
  const [hasil, jalan, sibuk] = useActionState(aksi, null);
  return (
    <form action={jalan} className={className} data-testid={idUji}
      onSubmit={(e) => { if (konfirmasi && !window.confirm(konfirmasi)) e.preventDefault(); }}>
      {children}
      {tombol !== undefined && <span className="inline-flex">{tombol}</span>}
      {sibuk && <span className="redup text-xs ml-2">memproses…</span>}
      {hasil && (
        <div role="status" className={`text-xs mt-1 ${hasil.ok ? '' : 'negatif'}`} data-hasil={hasil.ok ? 'ok' : 'gagal'}>{hasil.pesan}</div>
      )}
    </form>
  );
}
