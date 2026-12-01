import { labelTanggal, rpRingkas, type MingguHasil } from '@kas/engine';

const WARNA: Record<string, string> = { hijau: 'var(--hijau)', kuning: 'var(--kuning)', merah: 'var(--merah)' };

/** Strip 13 kotak merah/kuning/hijau terhadap saldo minimum. */
export function StripMinggu({ mingguan, kecil = false }: { mingguan: MingguHasil[]; kecil?: boolean }) {
  return (
    <div className="flex gap-[3px]" role="img" aria-label={`strip 13 minggu: ${mingguan.map((m, i) => `W${i + 1} ${m.warna}`).join(', ')}`}>
      {mingguan.map((m, i) => (
        <div key={m.minggu} title={`W${i + 1} ${labelTanggal(m.minggu)} · dasar ${rpRingkas(m.saldoAkhir.dasar)} · pesimis ${rpRingkas(m.saldoAkhir.pesimis)}${m.status === 'terkunci' ? ' · aktual' : ''}`}
          data-warna={m.warna}
          style={{ background: WARNA[m.warna], opacity: m.status === 'terkunci' ? 0.55 : 1, width: kecil ? 10 : 18, height: kecil ? 10 : 18, borderRadius: 3 }} />
      ))}
    </div>
  );
}
