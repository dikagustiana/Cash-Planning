'use client';
import { useRef, useState } from 'react';
import { FormAksi } from '@/komponen/FormAksi';
import { imporKoran, tebakBankBerkas } from '../aksi';

const BANK = ['BCA', 'BNI', 'MANDIRI', 'OCBC'];

export function FormImpor({ pt, rekening }: { pt: string; rekening: { id: string; nama: string; bank: string }[] }) {
  const [rek, setRek] = useState(rekening[0]?.id ?? '');
  const [bank, setBank] = useState<string | null>(null);
  const [tebakan, setTebakan] = useState('');
  const form = useRef<HTMLFormElement | null>(null);
  const bankRek = rekening.find((r) => r.id === rek)?.bank ?? '';
  const bankEfektif = bank ?? (BANK.includes(bankRek) ? bankRek : 'BCA');

  const tebak = async () => {
    const f = form.current;
    if (!f) return;
    const fd = new FormData();
    const berkas = (f.elements.namedItem('berkas') as HTMLInputElement | null)?.files?.[0];
    if (berkas) fd.set('berkas', berkas);
    const h = await tebakBankBerkas(fd);
    setTebakan(h.pesan);
    if (h.bank) setBank(h.bank);
  };

  return (
    <div ref={(el) => { form.current = el?.querySelector('form') ?? null; }}>
      <FormAksi aksi={imporKoran} className="flex flex-wrap items-end gap-2" idUji="form-impor">
        <input type="hidden" name="pt" value={pt} />
        <label className="text-xs flex flex-col gap-1">Rekening
          <select name="rekening" className="isian" value={rek} onChange={(e) => { setRek(e.target.value); setBank(null); }} data-testid="impor-rekening">
            {rekening.map((r) => <option key={r.id} value={r.id}>{r.nama}</option>)}
          </select>
        </label>
        <label className="text-xs flex flex-col gap-1">Bank
          <select name="bank" className="isian" value={bankEfektif} onChange={(e) => setBank(e.target.value)} data-testid="impor-bank">
            {BANK.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
        </label>
        <button type="button" className="tombol" onClick={tebak} data-testid="impor-tebak">Tebak bank</button>
        <label className="text-xs flex flex-col gap-1">Berkas (CSV/XLSX)
          <input type="file" name="berkas" accept=".csv,.txt,.xlsx" className="isian" required data-testid="impor-berkas" />
        </label>
        <button type="submit" className="tombol tombol-utama" data-testid="impor-kirim">Impor rekening koran</button>
        {tebakan && <span className="redup text-xs" data-testid="impor-tebakan">{tebakan}</span>}
      </FormAksi>
    </div>
  );
}
