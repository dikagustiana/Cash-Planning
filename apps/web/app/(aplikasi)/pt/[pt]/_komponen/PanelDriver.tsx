'use client';
import { useMemo, useState } from 'react';
import { METRIK_DRIVER as METRIK, formatMetrik } from '@/lib/metrikDriver';
import { jalankanDriver, labelTanggal, type CustomerGas, type KodeDriver } from '@kas/engine';
import { Rp } from '@/komponen/Angka';
import { FormAksi } from '@/komponen/FormAksi';
import { simpanDriver } from '../aksi';

interface Props {
  ptId: string;
  versiId: string;
  w1: string;
  minggu: string[];
  kode: KodeDriver;
  parameter: Record<string, unknown>;
  bolehTulis: boolean;
  namaBaris: Record<string, string>;
}

const NAMA_DRIVER: Record<KodeDriver, string> = { gjp_trip: 'Driver trip', winata_telur: 'Driver telur', gastron_gas: 'Driver gas' };

export function PanelDriver({ ptId, versiId, w1, minggu, kode, parameter, bolehTulis, namaBaris }: Props) {
  const [param, setParam] = useState<Record<string, unknown>>(parameter);
  const angka = Object.entries(param).filter(([, v]) => typeof v === 'number') as [string, number][];
  const customer = Array.isArray(param.customer) ? (param.customer as CustomerGas[]) : null;

  const hasil = useMemo(() => {
    try { return { h: jalankanDriver(kode, w1, param), galat: null as string | null }; }
    catch (e) { return { h: null, galat: (e as Error).message }; }
  }, [kode, w1, param]);

  const ubahAngka = (k: string, v: string) => setParam((p) => ({ ...p, [k]: v === '' ? 0 : Number(v) }));
  const ubahCustomer = (idx: number, k: 'sm3PerBulan' | 'usdPerMmbtuSen', v: string) =>
    setParam((p) => ({ ...p, customer: (p.customer as CustomerGas[]).map((c, j) => (j === idx ? { ...c, [k]: v === '' ? 0 : Number(v) } : c)) }));

  return (
    <div className="flex flex-col gap-3 text-xs" data-testid="panel-driver">
      <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))' }}>
        {angka.map(([k, v]) => (
          <label key={k} className="label">{k}
            <input className="isian angka" type="number" step="any" value={v} disabled={!bolehTulis} data-testid={`param-${k}`} onChange={(e) => ubahAngka(k, e.target.value)} />
          </label>
        ))}
      </div>
      {customer && (
        <div className="overflow-x-auto"><table className="tabel-uang" data-testid="tabel-customer">
          <thead><tr><th>Customer</th><th className="angka">Sm3 per bulan</th><th className="angka">USD x100 per MMBTU</th></tr></thead>
          <tbody>
            {customer.map((c, idx) => (
              <tr key={idx}>
                <td>{c.nama}</td>
                <td className="angka"><input className="isian angka" type="number" step="any" value={c.sm3PerBulan} disabled={!bolehTulis} onChange={(e) => ubahCustomer(idx, 'sm3PerBulan', e.target.value)} /></td>
                <td className="angka"><input className="isian angka" type="number" step="any" value={c.usdPerMmbtuSen} disabled={!bolehTulis} onChange={(e) => ubahCustomer(idx, 'usdPerMmbtuSen', e.target.value)} /></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}

      {hasil.galat && <p className="negatif" role="alert">Parameter tidak sah: {hasil.galat}</p>}
      {hasil.h && (
        <>
          <div className="overflow-x-auto"><table className="tabel-uang" data-testid="pratinjau-driver">
            <thead><tr><th>Pratinjau</th>{minggu.map((m, i) => <th key={m} className="angka">W{i + 1}<br /><span style={{ fontWeight: 400 }}>{labelTanggal(m)}</span></th>)}</tr></thead>
            <tbody>
              {hasil.h.baris.map((b) => (
                <tr key={b.kode}><td>{namaBaris[b.kode] ?? b.kode}</td>{b.nilai.map((v, i) => <td key={i} className="angka"><Rp n={v} ringkas /></td>)}</tr>
              ))}
            </tbody>
          </table></div>
          <div className="flex flex-wrap gap-4">
            {Object.entries(hasil.h.metrik).map(([k, v]) => {
              const m = METRIK[k];
              return <span key={k} data-testid={`metrik-${k}`}><span className="redup">{m?.label ?? k}</span> {!m || m.jenis === 'rp' ? <Rp n={v} ringkas /> : <span className="angka">{formatMetrik(m.jenis, v)}</span>}</span>;
            })}
          </div>
        </>
      )}

      {bolehTulis ? (
        <FormAksi aksi={simpanDriver} idUji="form-driver" tombol={<button type="submit" className="tombol tombol-utama" disabled={!!hasil.galat} data-testid="simpan-driver">Simpan {NAMA_DRIVER[kode].toLowerCase()}</button>}>
          <input type="hidden" name="ptId" value={ptId} />
          <input type="hidden" name="versiId" value={versiId} />
          <input type="hidden" name="kode" value={kode} />
          <input type="hidden" name="parameter" value={JSON.stringify(param)} />
        </FormAksi>
      ) : <p className="redup">Hanya baca.</p>}
    </div>
  );
}
