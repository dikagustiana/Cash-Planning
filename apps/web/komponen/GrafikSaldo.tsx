import { labelTanggal, rpRingkas } from '@kas/engine';

export interface TitikSaldo { minggu: string; dasar: number; pesimis: number; optimis: number }

/** Grafik saldo 13 minggu: pita pesimis–optimis, garis dasar, garis minimum. SVG murni, tema dari token. */
export function GrafikSaldo({ titik, minimum, tinggi = 140, label = 'saldo', lebar = 640 }: { titik: TitikSaldo[]; minimum: number; tinggi?: number; label?: string; lebar?: number }) {
  const L = lebar, P = { kiri: 56, kanan: 8, atas: 8, bawah: 20 };
  const nilai = titik.flatMap((t) => [t.pesimis, t.optimis, t.dasar]).concat(minimum, 0);
  let lo = Math.min(...nilai), hi = Math.max(...nilai);
  if (hi === lo) { hi += 1; lo -= 1; }
  const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
  const x = (i: number) => P.kiri + (i * (L - P.kiri - P.kanan)) / Math.max(1, titik.length - 1);
  const y = (v: number) => P.atas + ((hi - v) * (tinggi - P.atas - P.bawah)) / (hi - lo);
  const pita = titik.map((t, i) => `${x(i)},${y(t.optimis)}`).join(' ') + ' ' + [...titik].reverse().map((t, j) => `${x(titik.length - 1 - j)},${y(t.pesimis)}`).join(' ');
  const garis = titik.map((t, i) => `${i ? 'L' : 'M'}${x(i)},${y(t.dasar)}`).join(' ');
  const sumbu = [hi - pad, (hi + lo) / 2, lo + pad];
  return (
    <svg viewBox={`0 0 ${L} ${tinggi}`} width="100%" role="img" aria-label={`grafik ${label} 13 minggu`} style={{ display: 'block' }}>
      {sumbu.map((v) => (
        <g key={v}>
          <line x1={P.kiri} x2={L - P.kanan} y1={y(v)} y2={y(v)} stroke="var(--garis)" strokeWidth={1} />
          <text x={P.kiri - 6} y={y(v) + 3} textAnchor="end" fontSize={10} fill="var(--teks-2)">{rpRingkas(Math.round(v))}</text>
        </g>
      ))}
      <polygon points={pita} fill="var(--aksen)" opacity={0.12} />
      <line x1={P.kiri} x2={L - P.kanan} y1={y(minimum)} y2={y(minimum)} stroke="var(--merah)" strokeDasharray="4 3" strokeWidth={1} />
      <line x1={P.kiri} x2={L - P.kanan} y1={y(0)} y2={y(0)} stroke="var(--teks-2)" strokeWidth={0.5} />
      <path d={garis} fill="none" stroke="var(--aksen)" strokeWidth={2} />
      {titik.map((t, i) => (
        <g key={t.minggu}>
          <circle cx={x(i)} cy={y(t.dasar)} r={2.5} fill={t.dasar < minimum ? 'var(--merah)' : 'var(--aksen)'}>
            <title>{`W${i + 1} ${labelTanggal(t.minggu)}: dasar ${rpRingkas(t.dasar)}, pesimis ${rpRingkas(t.pesimis)}, optimis ${rpRingkas(t.optimis)}`}</title>
          </circle>
          {i % 2 === 0 && <text x={x(i)} y={tinggi - 6} textAnchor="middle" fontSize={10} fill="var(--teks-2)">W{i + 1}</text>}
        </g>
      ))}
    </svg>
  );
}
