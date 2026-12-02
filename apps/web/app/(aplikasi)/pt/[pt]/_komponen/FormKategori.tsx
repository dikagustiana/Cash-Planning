'use client';
import type { Kelompok } from '@kas/engine';
import { FormAksi } from '@/komponen/FormAksi';
import { simpanKategori } from '../aksi';

const KELOMPOK: Record<Kelompok, string> = {
  penerimaan: 'Penerimaan', pembelian_utama: 'Pembelian utama', deposit: 'Deposit', uang_jalan: 'Uang jalan', gaji: 'Gaji', biaya_tetap: 'Biaya tetap',
  pajak: 'Pajak', cicilan_pokok: 'Cicilan pokok', cicilan_bunga: 'Cicilan bunga', capex: 'Capex', antarperusahaan: 'Antarperusahaan',
  dana_pusat_masuk: 'Dana Pusat masuk', dana_pusat_kembali: 'Dana Pusat kembali', pindah_buku: 'Pindah buku', lainnya: 'Lainnya',
};

export function FormKategori({ ptId, lawan }: { ptId: string; lawan: { id: string; nama: string; jenis: string }[] }) {
  return (
    <FormAksi aksi={simpanKategori} idUji="form-kategori" className="flex flex-col gap-2 text-xs"
      tombol={<button type="submit" className="tombol tombol-utama" data-testid="simpan-kategori">Tambah kategori</button>}>
      <input type="hidden" name="ptId" value={ptId} />
      <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))' }}>
        <label className="label">Kode (HURUF_BESAR)<input className="isian" name="kode" pattern="[A-Z][A-Z0-9_]*" required /></label>
        <label className="label">Nama<input className="isian" name="nama" required /></label>
        <label className="label">Arah
          <select className="isian" name="arah" defaultValue="keluar"><option value="masuk">Masuk</option><option value="keluar">Keluar</option></select>
        </label>
        <label className="label">Kelompok
          <select className="isian" name="kelompok" defaultValue="lainnya">
            {(Object.keys(KELOMPOK) as Kelompok[]).map((k) => <option key={k} value={k}>{KELOMPOK[k]}</option>)}
          </select>
        </label>
        <label className="label">Prioritas (0-999)<input className="isian angka" name="prioritas" type="number" min={0} max={999} defaultValue={50} /></label>
        <label className="label">Lawan
          <select className="isian" name="lawanId" defaultValue=""><option value="">(tanpa lawan)</option>
            {lawan.map((l) => <option key={l.id} value={l.id}>{l.nama} ({l.jenis})</option>)}
          </select>
        </label>
        <label className="label">Pemilik baris<input className="isian" name="pemilik" /></label>
      </div>
    </FormAksi>
  );
}
