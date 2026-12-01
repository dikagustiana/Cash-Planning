'use client';
export function TombolCetak() {
  return <button type="button" className="tombol tombol-utama tak-cetak" data-testid="tombol-cetak" onClick={() => window.print()}>Cetak / Simpan PDF</button>;
}
