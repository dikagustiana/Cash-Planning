import type { Keyakinan, Warna } from '@kas/engine';

export function LencanaWarna({ warna, teks }: { warna: Warna; teks?: string }) {
  const label = teks ?? (warna === 'merah' ? 'Merah' : warna === 'kuning' ? 'Kuning' : 'Hijau');
  return <span className={`lencana lencana-${warna}`} data-warna={warna}>{label}</span>;
}

export function LencanaKeyakinan({ k }: { k: Keyakinan }) {
  const judul = k === 'A' ? 'A: dokumen/kontrak/aktual' : k === 'B' ? 'B: model/TB dengan dasar' : 'C: tebakan';
  const cls = k === 'A' ? 'lencana-hijau' : k === 'B' ? 'lencana-aksen' : 'lencana-kuning';
  return <span className={`lencana ${cls}`} title={judul}>{k}</span>;
}

export function Lencana({ children, nada = 'netral' }: { children: React.ReactNode; nada?: 'netral' | 'hijau' | 'kuning' | 'merah' | 'aksen' }) {
  return <span className={`lencana ${nada === 'netral' ? '' : `lencana-${nada}`}`}>{children}</span>;
}
