'use client';
import { rpRingkas } from '@kas/engine';
import { Rp } from '@/komponen/Angka';
import { UnduhCsv } from '@/komponen/UnduhCsv';

export interface RingkasanLab {
  perPT: { ptId: string; totalAlokasi: number; terendahPesimis: number; terendahDasar: number; labaPerDana: number | null }[];
  sisaDana: number;
}
export interface SkenarioLab { id: string; nama: string; dibuat: string; data: unknown; hasil: unknown }

export function ringkasanDari(x: unknown): RingkasanLab | null {
  const r = x as RingkasanLab | null;
  return r && Array.isArray(r.perPT) && typeof r.sisaDana === 'number' ? r : null;
}

export function Perbandingan({ daftar, namaPT }: { daftar: SkenarioLab[]; namaPT: Record<string, string> }) {
  const kolom = daftar.map((s) => ({ s, r: ringkasanDari(s.hasil) }));
  const ptIds = [...new Set(kolom.flatMap((k) => k.r?.perPT.map((p) => p.ptId) ?? []))];
  const metrik: { kunci: 'totalAlokasi' | 'terendahPesimis' | 'terendahDasar' | 'labaPerDana'; label: string }[] = [
    { kunci: 'totalAlokasi', label: 'Total alokasi' }, { kunci: 'terendahPesimis', label: 'Terendah pesimis' },
    { kunci: 'terendahDasar', label: 'Terendah dasar' }, { kunci: 'labaPerDana', label: 'Laba per dana' },
  ];
  const baris: (string | number | null)[][] = [];
  for (const pt of ptIds) for (const m of metrik) {
    baris.push([namaPT[pt] ?? pt, m.label, ...kolom.map(({ r }) => {
      const x = r?.perPT.find((p) => p.ptId === pt)?.[m.kunci];
      return x === undefined || x === null ? null : x;
    })]);
  }
  baris.push(['Semua', 'Sisa dana', ...kolom.map(({ r }) => r?.sisaDana ?? null)]);
  return (
    <div className="flex flex-col gap-2" data-testid="perbandingan">
      <div className="overflow-x-auto">
        <table className="tabel-uang text-xs">
          <thead><tr><th>PT</th><th>Metrik</th>{kolom.map(({ s }) => <th key={s.id} className="angka">{s.nama}</th>)}</tr></thead>
          <tbody>
            {ptIds.flatMap((pt) => metrik.map((m, i) => (
              <tr key={`${pt}-${m.kunci}`}>
                <td>{i === 0 ? namaPT[pt] ?? pt : ''}</td><td className="redup">{m.label}</td>
                {kolom.map(({ s, r }) => {
                  const x = r?.perPT.find((p) => p.ptId === pt)?.[m.kunci];
                  return <td key={s.id} className="angka">{x === undefined ? '' : m.kunci === 'labaPerDana' ? (x === null ? '-' : Number(x).toFixed(2).replace('.', ',')) : <Rp n={x as number} ringkas />}</td>;
                })}
              </tr>
            )))}
            <tr><td><b>Semua</b></td><td className="redup">Sisa dana</td>{kolom.map(({ s, r }) => <td key={s.id} className="angka">{r ? rpRingkas(r.sisaDana) : ''}</td>)}</tr>
          </tbody>
        </table>
      </div>
      <div><UnduhCsv nama="perbandingan-skenario" kolom={['PT', 'Metrik', ...daftar.map((s) => s.nama)]} baris={baris} /></div>
    </div>
  );
}
