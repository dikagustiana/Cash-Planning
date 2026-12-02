/**
 * Uang: semua nilai rupiah adalah bilangan bulat (number yang aman).
 * Aturan pembulatan tunggal: setengah menjauhi nol, sekali per sel.
 * USD disimpan dalam sen (USD x 100), kurs disimpan x100 (Rp per USD x 100).
 */

export type Rupiah = number;

export function pastikanRupiah(n: number, label = 'nilai'): Rupiah {
  if (!Number.isSafeInteger(n)) {
    throw new RangeError(`${label} harus bilangan bulat rupiah yang aman, didapat ${n}`);
  }
  return n;
}

/** Bulatkan setengah menjauhi nol: 2,5 -> 3; -2,5 -> -3; 2,4999 -> 2. */
export function bulatkan(x: number): Rupiah {
  if (!Number.isFinite(x)) throw new RangeError(`tidak bisa membulatkan ${x}`);
  const r = x < 0 ? -Math.round(-x) : Math.round(x);
  // Math.round(2.5) = 3, Math.round(-2.5) = -2 -> ditangani lewat cabang negatif di atas.
  // Koreksi galat biner: 1.005*100 dsb. tidak dipakai; driver membulatkan hasil akhir sel.
  return pastikanRupiah(r === 0 ? 0 : r, 'hasil pembulatan');
}

/** Pembagian bilangan bulat besar dengan pembulatan setengah menjauhi nol. */
export function bagiBulat(a: bigint, b: bigint): bigint {
  if (b === 0n) throw new RangeError('bagi nol');
  const neg = (a < 0n) !== (b < 0n);
  const aa = a < 0n ? -a : a;
  const bb = b < 0n ? -b : b;
  const q = (2n * aa + bb) / (2n * bb);
  return neg ? -q : q;
}

/** Rp = USD sen x kurs x100 / 10.000, dibulatkan setengah menjauhi nol (BigInt agar tidak meluap). */
export function usdKeRupiah(usdSen: number, kursX100: number): Rupiah {
  pastikanRupiah(usdSen, 'usdSen');
  pastikanRupiah(kursX100, 'kursX100');
  if (kursX100 <= 0) throw new RangeError('kurs harus positif');
  const hasil = bagiBulat(BigInt(usdSen) * BigInt(kursX100), 10000n);
  return pastikanRupiah(Number(hasil), 'hasil konversi USD');
}

export function jumlahkan(xs: readonly number[]): Rupiah {
  let t = 0;
  for (const x of xs) t += pastikanRupiah(x);
  return pastikanRupiah(t, 'jumlah');
}

/** Persen dalam basis poin: kaliBps(1000, 1000) = 100 (10%). */
export function kaliBps(n: Rupiah, bps: number): Rupiah {
  return Number(bagiBulat(BigInt(pastikanRupiah(n)) * BigInt(Math.round(bps)), 10000n));
}

/** Pembulatan ke atas ke kelipatan (untuk injeksi dana, saldo minimum). */
export function bulatKeAtas(n: Rupiah, kelipatan: Rupiah): Rupiah {
  if (kelipatan <= 0) return n;
  if (n <= 0) return n;
  return Math.ceil(n / kelipatan) * kelipatan;
}
