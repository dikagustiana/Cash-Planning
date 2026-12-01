import { modeAplikasi } from '@/lib/sesi';
import { dataDemo } from '@/lib/sumber/demo';
import { NAMA_PERAN } from '@/lib/sumber/akses';
import { masukDemo } from './aksi';
import { FormMasuk } from './FormMasuk';

export const dynamic = 'force-dynamic';

export default function Masuk() {
  const mode = modeAplikasi();
  return (
    <main className="min-h-screen flex items-center justify-center p-4">
      <div className="panel p-6 w-full max-w-md">
        <h1 className="text-lg font-bold mb-1">Kas Grup</h1>
        <p className="redup text-xs mb-4">Rencana kas 13 minggu terpusat — tiga PT + Dana Pusat.</p>
        {mode === 'demo' ? (
          <>
            <p className="text-xs mb-3 p-2 rounded" style={{ background: 'var(--kuning-lembut)', color: 'var(--kuning)' }}>
              MODE DEMO: Supabase belum dipasang. Pilih peran untuk mencoba; semua data REKAAN.
            </p>
            <div className="flex flex-col gap-2">
              {dataDemo().anggota.map((a) => (
                <form key={a.userId} action={masukDemo}>
                  <input type="hidden" name="pengguna" value={a.userId} />
                  <button className="tombol w-full justify-between" type="submit" data-testid={`masuk-${a.peran}${a.ptIds.length === 1 && a.peran !== 'pemilik' ? '-' + a.ptIds[0] : ''}`}>
                    <span>{a.nama}</span><span className="redup">{NAMA_PERAN[a.peran]}{a.ptIds.length && a.peran !== 'pemilik' && a.peran !== 'kontroler' ? ` · ${a.ptIds.join(', ')}` : ''}</span>
                  </button>
                </form>
              ))}
            </div>
          </>
        ) : (
          <FormMasuk />
        )}
      </div>
    </main>
  );
}
