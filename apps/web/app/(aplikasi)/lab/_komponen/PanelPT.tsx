'use client';
import { rp } from '@kas/engine';
import type { HasilLabPT } from '../hitungLab';
import { type DefTuas } from '../hitungLab';
import { Rp } from '@/komponen/Angka';
import { StripMinggu } from '@/komponen/StripMinggu';

export function formatTuas(d: DefTuas, v: number): string {
  if (d.satuan === 'rupiah') return rp(v);
  if (d.satuan === 'kurs') return rp(Math.round(v / 100));
  if (d.satuan === 'persen') return `${v.toFixed(1).replace('.', ',')}%`;
  if (d.satuan === 'angka') return v.toFixed(1).replace('.', ',');
  return `${Math.round(v)} hari`;
}

export const LANGKAH_ALOKASI = 50_000_000;

export function PanelPT({ ptId, nama, saldoMinimum, defs, tuas, hasil, total, bentuk, maksAlokasi, onTuas, onTotal, onBentuk }: {
  ptId: string; nama: string; saldoMinimum: number; defs: DefTuas[]; tuas: Record<string, number>; hasil: HasilLabPT;
  total: number; bentuk: 'tepat' | 'sekaligus'; maksAlokasi: number;
  onTuas: (kunci: string, v: number) => void; onTotal: (v: number) => void; onBentuk: (b: 'tepat' | 'sekaligus') => void;
}) {
  const warna = hasil.terendahDasar < saldoMinimum ? 'var(--merah)' : hasil.terendahPesimis < saldoMinimum ? 'var(--kuning)' : 'var(--hijau)';
  return (
    <section className="panel p-3 flex flex-col gap-2" data-testid={`panel-${ptId}`}>
      <h2 className="font-bold text-sm">{nama}</h2>

      <div className="flex flex-col gap-2">
        <label className="label">
          <span className="flex justify-between"><span>Alokasi Dana Pusat</span><b className="angka" data-testid={`total-${ptId}`}>{rp(total)}</b></span>
          <input type="range" min={0} max={maksAlokasi} step={LANGKAH_ALOKASI} value={total} data-testid={`alokasi-${ptId}`}
            onChange={(e) => onTotal(Number(e.target.value))} aria-label={`Alokasi ${nama}`} />
        </label>
        <label className="label">Dibagi ke minggu
          <select className="isian" value={bentuk} onChange={(e) => onBentuk(e.target.value as 'tepat' | 'sekaligus')} data-testid={`bentuk-${ptId}`}>
            <option value="tepat">Tepat waktu (bentuk injeksi minimum)</option>
            <option value="sekaligus">Sekaligus W1</option>
          </select>
        </label>
        {defs.map((d) => {
          const v = tuas[d.kunci] ?? d.basis;
          return (
            <label key={d.kunci} className="label">
              <span className="flex justify-between gap-2"><span>{d.label}</span>
                <span className="angka"><b data-testid={`nilai-${ptId}-${d.kunci}`}>{formatTuas(d, v)}</b>{Math.abs(v - d.basis) > 1e-9 && <span className="redup"> (basis {formatTuas(d, d.basis)})</span>}</span>
              </span>
              <input type="range" min={d.min} max={d.maks} step={d.langkah} value={v} data-testid={`tuas-${ptId}-${d.kunci}`}
                onChange={(e) => onTuas(d.kunci, Number(e.target.value))} aria-label={`${d.label} ${nama}`} />
            </label>
          );
        })}
      </div>

      <StripMinggu mingguan={hasil.kas.mingguan} />
      <div className="text-xs flex flex-col gap-1" data-testid={`terendah-${ptId}`} style={{ borderLeft: `4px solid ${warna}`, paddingLeft: 8 }}>
        <span>Saldo terendah pesimis <b><Rp n={hasil.terendahPesimis} ringkas /></b> · dasar <b><Rp n={hasil.terendahDasar} ringkas /></b></span>
        <span className="redup">Minimum <Rp n={saldoMinimum} ringkas /></span>
      </div>
      <div className="text-xs" data-testid={`laba-${ptId}`}>
        Laba per rupiah dana: <b className="angka">{hasil.labaPerDana === null ? '-' : hasil.labaPerDana === 0 ? '0 (dana menutup defisit)' : `Rp ${hasil.labaPerDana.toFixed(2).replace('.', ',')}`}</b>
      </div>
    </section>
  );
}
