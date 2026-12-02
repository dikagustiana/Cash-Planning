'use client';
import { useActionState } from 'react';
import { sinkronSemua } from './aksi';

export function SinkronPekerjaan() {
  const [h, jalan, sibuk] = useActionState(sinkronSemua, null);
  return (
    <form action={jalan} className="flex items-center gap-2 text-xs">
      <button className="tombol" disabled={sibuk} data-testid="tombol-sinkron">Perbarui pekerjaan otomatis</button>
      {h && <span className={h.ok ? 'redup' : 'negatif'} role="status">{h.pesan}</span>}
    </form>
  );
}
