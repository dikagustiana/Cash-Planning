import Link from 'next/link';
import { notFound } from 'next/navigation';
import { muatSemua } from '@/lib/muat';
import { isPemilik } from '@/lib/sumber/akses';
import { Bagian } from '@/komponen/Bagian';
import { FormImpor } from './_komponen/FormImpor';
import { muatPaket, periksaPaket } from './aksi';

export default async function ImporAwal() {
  const { sesi } = await muatSemua();
  if (!isPemilik(sesi.anggota)) notFound();
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-lg font-bold">Impor awal</h1>
      <Bagian judul="Cara memakai">
        <ol className="text-xs list-decimal pl-4 flex flex-col gap-1">
          <li>Unduh templat, isi di laptop Pemilik, simpan sebagai .json atau .xlsx.</li>
          <li>Unggah dan tekan Periksa. Bila ada galat, daftar jalur dan pesan ditampilkan dan tidak ada yang disimpan.</li>
          <li>Bila sah, periksa jumlah per bagian lalu tekan Muat. Pengimpor hanya menambah; baris yang sudah ada dilewati.</li>
        </ol>
        <p className="redup text-xs mt-2">Berkas angka asli hanya dari laptop Dika dan tidak pernah masuk repo. Templat di bawah berisi contoh REKAAN.</p>
        <div className="flex gap-2 mt-2">
          <Link className="tombol" href="/impor-awal-templat/json" prefetch={false} download data-testid="templat-json">Templat JSON</Link>
          <Link className="tombol" href="/impor-awal-templat/xlsx" prefetch={false} download data-testid="templat-xlsx">Templat XLSX</Link>
        </div>
      </Bagian>
      <Bagian judul="Unggah paket">
        <FormImpor periksa={periksaPaket} muat={muatPaket} />
      </Bagian>
    </div>
  );
}
