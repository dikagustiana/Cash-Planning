'use client';
import { useActionState } from 'react';
import { masukSupabase } from './aksi';

export function FormMasuk() {
  const [h, jalan, sibuk] = useActionState(masukSupabase, null);
  return (
    <form action={jalan} className="flex flex-col gap-3">
      <label className="label">Surel<input className="isian" name="email" type="email" required autoComplete="email" /></label>
      <label className="label">Kata sandi<input className="isian" name="sandi" type="password" required autoComplete="current-password" /></label>
      <button className="tombol tombol-utama justify-center" disabled={sibuk}>Masuk</button>
      {h?.pesan && <p className="negatif text-xs" role="alert">{h.pesan}</p>}
    </form>
  );
}
