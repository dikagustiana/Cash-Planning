'use client';
import { startTransition, useActionState, useState } from 'react';
import type { HasilImpor } from '../aksi';

type Aksi = (prev: HasilImpor | null, fd: FormData) => Promise<HasilImpor>;

export function FormImpor({ periksa, muat }: { periksa: Aksi; muat: Aksi }) {
  const [berkas, setBerkas] = useState<File | null>(null);
  const [hp, jalanPeriksa, sibukP] = useActionState(periksa, null);
  const [hm, jalanMuat, sibukM] = useActionState(muat, null);
  const [sudahDiperiksa, setSudah] = useState<File | null>(null);
  const kirim = (jalan: (fd: FormData) => void) => {
    if (!berkas) return;
    const fd = new FormData();
    fd.set('berkas', berkas);
    startTransition(() => jalan(fd));
  };
  const siapMuat = hp?.ok && berkas !== null && sudahDiperiksa === berkas && !hm?.ok;
  const hasil = hm ?? hp;
  return (
    <div className="flex flex-col gap-3" data-testid="form-impor">
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); setSudah(berkas); kirim(jalanPeriksa); }}>
        <label className="label">Berkas paket (.json atau .xlsx)
          <input className="isian" style={{ height: 'auto', padding: 4 }} type="file" name="berkas" accept=".json,.xlsx" data-testid="berkas-paket"
            onChange={(e) => { setBerkas(e.target.files?.[0] ?? null); setSudah(null); }} />
        </label>
        <button type="submit" className="tombol" disabled={!berkas || sibukP} data-testid="tombol-periksa">Periksa</button>
        <button type="button" className="tombol tombol-utama" disabled={!siapMuat || sibukM} data-testid="tombol-muat" onClick={() => kirim(jalanMuat)}>Muat</button>
        {(sibukP || sibukM) && <span className="redup text-xs">memproses…</span>}
      </form>

      {hasil && (
        <div role="status" data-hasil={hasil.ok ? 'ok' : 'gagal'} className={`text-xs ${hasil.ok ? '' : 'negatif'}`} data-testid="hasil-impor">{hasil.pesan}</div>
      )}

      {hp && !hp.ok && hp.galat && !hm && (
        <ul className="text-xs flex flex-col gap-1" data-testid="daftar-galat">
          {hp.galat.map((g, i) => <li key={i}><code>{g.jalur || '(paket)'}</code> — {g.pesan}</li>)}
        </ul>
      )}

      {hp?.ok && hp.pratinjau && !hm?.ok && (
        <table className="tabel-uang text-xs" data-testid="pratinjau-paket">
          <thead><tr><th>Bagian</th><th className="angka">Baris</th></tr></thead>
          <tbody>{Object.entries(hp.pratinjau).map(([k, v]) => <tr key={k}><td>{k}</td><td className="angka">{v}</td></tr>)}</tbody>
        </table>
      )}

      {hm?.ok && hm.ditambah && (
        <table className="tabel-uang text-xs" data-testid="ringkasan-impor">
          <thead><tr><th>Bagian</th><th className="angka">Ditambah</th></tr></thead>
          <tbody>{Object.entries(hm.ditambah).filter(([, v]) => v > 0).map(([k, v]) => <tr key={k}><td>{k}</td><td className="angka">{v}</td></tr>)}</tbody>
        </table>
      )}
      {hm?.peringatan && hm.peringatan.length > 0 && (
        <ul className="text-xs list-disc pl-4" data-testid="peringatan-impor">{hm.peringatan.map((w, i) => <li key={i}>{w}</li>)}</ul>
      )}
    </div>
  );
}
