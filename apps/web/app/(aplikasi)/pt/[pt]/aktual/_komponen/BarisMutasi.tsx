'use client';
import { createContext, useContext, useState, useTransition } from 'react';
import { Rp } from '@/komponen/Angka';
import { Lencana } from '@/komponen/Lencana';
import { kategorikan } from '../aksi';

export interface OpsiKategori { id: string; nama: string; arah: 'masuk' | 'keluar'; lawanId: string | null; terkait: boolean }
export interface OpsiPersetujuan { id: string; lawanId: string; label: string; mulai: string; sampai: string }
interface Konteks { pt: string; kategori: OpsiKategori[]; persetujuan: OpsiPersetujuan[] }
const Ctx = createContext<Konteks>({ pt: '', kategori: [], persetujuan: [] });

/** Menyediakan daftar kategori & persetujuan PT sekali untuk semua baris. */
export function PenyediaMutasi({ pt, kategori, persetujuan, children }: Konteks & { children: React.ReactNode }) {
  return <Ctx.Provider value={{ pt, kategori, persetujuan }}>{children}</Ctx.Provider>;
}

export interface DataMutasi {
  id: string; tanggal: string; rekeningNama: string; keterangan: string; jumlah: number;
  kategoriId: string | null; caraCocok: string | null; alasanCocok: string | null; persetujuanId: string | null;
}

export function BarisMutasi({ m, terkunci, bolehTulis, tanpaIzin }: { m: DataMutasi; terkunci: boolean; bolehTulis: boolean; tanpaIzin: boolean }) {
  const { pt, kategori, persetujuan } = useContext(Ctx);
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null);
  const [sibuk, mulai] = useTransition();
  const arah = m.jumlah >= 0 ? 'masuk' : 'keluar';
  const opsi = kategori.filter((k) => k.arah === arah);
  const terpilih = kategori.find((k) => k.id === m.kategoriId);
  const butuhIzin = !!terpilih?.terkait && m.jumlah < 0;
  const izin = persetujuan.filter((p) => p.lawanId === terpilih?.lawanId && m.tanggal >= p.mulai && m.tanggal <= p.sampai);
  const bisaUbah = bolehTulis && !terkunci;

  const simpan = (kategoriId: string | null, persetujuanId: string | null) => {
    mulai(async () => {
      const h = await kategorikan(pt, m.id, kategoriId, persetujuanId);
      setPesan({ ok: h.ok, teks: h.pesan });
    });
  };

  return (
    <tr data-testid={`mutasi-${m.id}`} data-kategori={m.kategoriId ?? ''}>
      <td>{m.tanggal}</td>
      <td className="redup">{m.rekeningNama}</td>
      <td style={{ whiteSpace: 'normal', minWidth: 180 }}>{m.keterangan}</td>
      <td className="angka"><Rp n={m.jumlah} /></td>
      <td>
        {bisaUbah ? (
          <select
            key={`${m.kategoriId}-${m.persetujuanId}-${m.caraCocok}`}
            className="isian" defaultValue={m.kategoriId ?? ''} disabled={sibuk} data-testid="pilih-kategori"
            onChange={(e) => simpan(e.target.value || null, null)}
          >
            <option value="">(belum cocok)</option>
            {opsi.map((k) => <option key={k.id} value={k.id}>{k.nama}</option>)}
          </select>
        ) : (
          <span>{terpilih?.nama ?? <span className="redup">(belum cocok)</span>}{terkunci && <span className="redup"> · terkunci</span>}</span>
        )}
        {pesan && <div className={`text-xs ${pesan.ok ? 'redup' : 'negatif'}`} role="status">{pesan.teks}</div>}
      </td>
      <td className="text-xs" style={{ whiteSpace: 'normal', minWidth: 140 }} data-testid="cara-cocok">
        {m.caraCocok ? <><b>{m.caraCocok}</b><span className="redup"> {m.alasanCocok}</span></> : <span className="redup">-</span>}
      </td>
      <td>
        {butuhIzin ? (
          bisaUbah ? (
            <select
              key={`${m.persetujuanId}`}
              className="isian" defaultValue={m.persetujuanId ?? ''} disabled={sibuk} data-testid="pilih-persetujuan"
              onChange={(e) => simpan(m.kategoriId, e.target.value || null)}
            >
              <option value="">(tanpa persetujuan)</option>
              {izin.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          ) : (
            <span className="text-xs">{persetujuan.find((p) => p.id === m.persetujuanId)?.label ?? <span className="redup">-</span>}</span>
          )
        ) : <span className="redup">-</span>}
      </td>
      <td>{tanpaIzin && <Lencana nada="merah">keluar terkait tanpa izin</Lencana>}</td>
    </tr>
  );
}

