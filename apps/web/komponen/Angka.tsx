import { rp, rpRingkas } from '@kas/engine';

/** Angka rupiah padat: rata kanan, tabular, negatif dalam kurung & merah, nol "-". */
export function Rp({ n, ringkas = false, className = '' }: { n: number | null | undefined; ringkas?: boolean; className?: string }) {
  const neg = (n ?? 0) < 0;
  return <span className={`angka ${neg ? 'negatif' : ''} ${className}`}>{ringkas ? rpRingkas(n) : rp(n)}</span>;
}
