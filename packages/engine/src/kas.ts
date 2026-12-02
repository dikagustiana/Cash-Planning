/**
 * Mesin kas inti — murni, tanpa basis data, bilangan bulat rupiah.
 *
 * Aturan (lihat docs/KEPUTUSAN.md T4–T10):
 * - Saldo awal W1 = jumlah per rekening: saldo jangkar digulir ke batas W1 dengan mutasi
 *   rekening itu (mutasi sesudah jangkar & sebelum W1 ditambah; mutasi W1..jangkar dikurangi).
 *   Sesudah itu semua mutasi bertanggal >= W1 dihitung sebagai arus minggu — tidak pernah dua kali.
 * - Minggu terkunci: nilai = aktual (rentang nol, keyakinan A).
 * - Minggu tidak terkunci: nilai = aktual + max(0, rencana - aktual), sama untuk rendah/tinggi.
 * - Rentang bawaan bila kosong: A 0%, B 10%, C 30%.
 * - Pesimis = masuk rendah + keluar tinggi; optimis kebalikannya.
 * - Mutasi tanpa kategori tetap uang: masuk ke baris "Belum dikategorikan".
 * - Dana Pusat masuk/kembali diturunkan dari pencairan & jadwal kembali, bukan dari sel.
 */
import { bagiBulat, kaliBps, pastikanRupiah, usdKeRupiah, type Rupiah } from './uang';
import { daftarMinggu, indeksMinggu, keHari, tambahHari, type Tanggal } from './minggu';
import type { AsalSel, Baris, Keyakinan, Kembali, Mutasi, Pencairan, SaldoRekening, SelRencana } from './jenis';

export const PITA_BPS: Record<Keyakinan, number> = { A: 0, B: 1000, C: 3000 };
export const HARI_BASI = 7;

export type Lintasan = 'dasar' | 'pesimis' | 'optimis';
export type Tiga = Record<Lintasan, Rupiah>;
export type Warna = 'hijau' | 'kuning' | 'merah';
export type StatusMinggu = 'terkunci' | 'lewat' | 'berjalan' | 'depan';

export interface NilaiSel {
  nilai: Rupiah;
  rendah: Rupiah;
  tinggi: Rupiah;
  keyakinan: Keyakinan;
  asal: AsalSel;
  rencana: Rupiah | null; // nilai rencana asli (null bila tidak ada sel)
  aktual: Rupiah; // aktual minggu itu (besaran searah baris)
  status: 'rencana' | 'sebagian' | 'aktual' | 'kosong';
  usdSen?: number | null;
  kursX100?: number | null;
  catatan?: string | null;
}

export interface BarisHasil {
  baris: Baris;
  sel: NilaiSel[];
  total: { nilai: Rupiah; rendah: Rupiah; tinggi: Rupiah; aktual: Rupiah };
  sintetis?: boolean;
}

export interface MingguHasil {
  minggu: Tanggal;
  status: StatusMinggu;
  masuk: Tiga;
  keluar: Tiga;
  net: Tiga;
  saldoAwal: Tiga;
  saldoAkhir: Tiga;
  warna: Warna;
}

export interface RincianSaldoAwal {
  rekeningId: string;
  nama?: string;
  bank?: string;
  tanggalJangkar: Tanggal;
  saldoJangkar: Rupiah;
  status: SaldoRekening['status'];
  saldoW1: Rupiah;
  basi: boolean;
  umurHari: number;
}

export interface InputKasPT {
  ptId: string;
  w1: Tanggal;
  n?: number;
  hariIni: Tanggal;
  saldo: SaldoRekening[];
  saldoMinimum: Rupiah;
  baris: Baris[];
  sel: SelRencana[];
  mutasi: Mutasi[];
  mingguTerkunci: Tanggal[];
  pencairan?: Pencairan[];
  kembali?: Kembali[];
  /** Sertakan pencairan berstatus diusulkan (untuk Lab / pratinjau). */
  sertakanUsulan?: boolean;
  /** Injeksi tambahan per minggu (Lab), masuk sebagai baris Dana Pusat (keyakinan C). */
  injeksiLab?: Rupiah[];
}

export interface HasilKasPT {
  ptId: string;
  minggu: Tanggal[];
  saldoMinimum: Rupiah;
  saldoAwal: Rupiah;
  saldoAwalRinci: RincianSaldoAwal[];
  baris: BarisHasil[];
  mingguan: MingguHasil[];
  terendah: Record<Lintasan, { nilai: Rupiah; indeks: number }>;
  warna: Warna;
  mingguMerahPertama: number | null;
  mingguKuningPertama: number | null;
  peringatan: string[];
}

export const ID_BELUM_MASUK = '__belum_masuk';
export const ID_BELUM_KELUAR = '__belum_keluar';
export const ID_DANA_MASUK = '__dana_pusat_masuk';
export const ID_DANA_KEMBALI = '__dana_pusat_kembali';

const STATUS_KOMITMEN = new Set(['disetujui', 'dicatat_keluar', 'diterima_pt']);

function pita(nilai: Rupiah, k: Keyakinan): { rendah: Rupiah; tinggi: Rupiah } {
  const d = kaliBps(nilai, PITA_BPS[k]);
  return { rendah: Math.max(0, nilai - d), tinggi: nilai + d };
}

const nol = (): Tiga => ({ dasar: 0, pesimis: 0, optimis: 0 });

export function hitungKasPT(input: InputKasPT): HasilKasPT {
  const n = input.n ?? 13;
  const minggu = daftarMinggu(input.w1, n);
  const w1Hari = keHari(input.w1);
  const akhirHari = w1Hari + 7 * n; // eksklusif
  const hariIni = keHari(input.hariIni);
  const peringatan: string[] = [];
  const terkunci = new Set(input.mingguTerkunci);
  pastikanRupiah(input.saldoMinimum, 'saldoMinimum');

  const statusMinggu: StatusMinggu[] = minggu.map((m) => {
    if (terkunci.has(m)) return 'terkunci';
    const h = keHari(m);
    if (hariIni >= h + 7) return 'lewat';
    if (hariIni >= h) return 'berjalan';
    return 'depan';
  });
  statusMinggu.forEach((s, i) => {
    if (s === 'lewat') peringatan.push(`minggu ${minggu[i]} sudah lewat tapi belum dikunci`);
  });
  const iTerbuka = statusMinggu.findIndex((s) => s !== 'terkunci');
  /** Indeks minggu untuk komitmen Dana Pusat: yang lewat jadwal / jatuh di minggu terkunci digeser ke minggu terbuka pertama. */
  const mingguKomitmen = (t: Tanggal, apa: string): number | null => {
    const i = indeksMinggu(input.w1, t);
    if (i >= n) return null;
    if (i >= 0 && statusMinggu[i] !== 'terkunci') return i;
    if (iTerbuka < 0) return null;
    peringatan.push(`${apa} bertanggal ${t} belum terjadi; digeser ke W${iTerbuka + 1}`);
    return iTerbuka;
  };

  // ---- baris (termasuk sintetis) ----
  const baris: Baris[] = [...input.baris];
  const idBaris = new Map(baris.map((b) => [b.id, b]));
  const cariKelompok = (k: Baris['kelompok']) => baris.find((b) => b.kelompok === k);

  let barisDanaMasuk = cariKelompok('dana_pusat_masuk');
  let barisDanaKembali = cariKelompok('dana_pusat_kembali');
  const adaPencairan = (input.pencairan?.length ?? 0) > 0 || (input.injeksiLab?.some((x) => x !== 0) ?? false);
  if (!barisDanaMasuk && adaPencairan) {
    barisDanaMasuk = { id: ID_DANA_MASUK, kode: 'DANA_PUSAT_MASUK', nama: 'Masuk dari Dana Pusat', arah: 'masuk', kelompok: 'dana_pusat_masuk', prioritas: 0, lawanJenis: 'pusat' };
    baris.push(barisDanaMasuk);
  }
  if (!barisDanaKembali && (input.kembali?.length ?? 0) > 0) {
    barisDanaKembali = { id: ID_DANA_KEMBALI, kode: 'DANA_PUSAT_KEMBALI', nama: 'Kembali ke Dana Pusat', arah: 'keluar', kelompok: 'dana_pusat_kembali', prioritas: 95, lawanJenis: 'pusat' };
    baris.push(barisDanaKembali);
  }

  // ---- aktual per baris per minggu ----
  const aktual = new Map<string, Rupiah[]>(); // besaran searah baris
  const tambahAktual = (id: string, i: number, v: Rupiah) => {
    let a = aktual.get(id);
    if (!a) aktual.set(id, (a = new Array(n).fill(0)));
    a[i] = (a[i] ?? 0) + v;
  };
  let adaBelumMasuk = false;
  let adaBelumKeluar = false;
  const idMutasi = new Set<string>();
  const danaSebelumW1 = new Map<string, { tanggal: Tanggal; v: Rupiah }[]>();
  for (const m of input.mutasi) {
    pastikanRupiah(m.jumlah, 'jumlah mutasi');
    if (m.id) {
      if (idMutasi.has(m.id)) throw new Error(`mutasi ganda: ${m.id}`);
      idMutasi.add(m.id);
    }
    const h = keHari(m.tanggal);
    if (h < w1Hari) {
      const b0 = m.barisId ? idBaris.get(m.barisId) : undefined;
      if (b0 && (b0.kelompok === 'dana_pusat_masuk' || b0.kelompok === 'dana_pusat_kembali')) {
        const a = danaSebelumW1.get(b0.id) ?? [];
        a.push({ tanggal: m.tanggal, v: b0.arah === 'masuk' ? m.jumlah : -m.jumlah });
        danaSebelumW1.set(b0.id, a);
      }
      continue;
    }
    if (h >= akhirHari) continue;
    const i = Math.floor((h - w1Hari) / 7);
    const b = m.barisId ? idBaris.get(m.barisId) : undefined;
    if (m.barisId && !b) peringatan.push(`mutasi ${m.id ?? m.tanggal} menunjuk baris tidak dikenal; dianggap belum dikategorikan`);
    if (b) {
      tambahAktual(b.id, i, b.arah === 'masuk' ? m.jumlah : -m.jumlah);
    } else if (m.jumlah > 0) {
      adaBelumMasuk = true;
      tambahAktual(ID_BELUM_MASUK, i, m.jumlah);
    } else {
      adaBelumKeluar = true;
      tambahAktual(ID_BELUM_KELUAR, i, -m.jumlah);
    }
  }
  if (adaBelumMasuk) {
    const t = (aktual.get(ID_BELUM_MASUK) ?? []).reduce((x, y) => x + y, 0);
    peringatan.push(`masuk belum dikategorikan Rp${t.toLocaleString('id-ID')}: bisa jadi bagian rencana masuk (dihitung dua kali di lintasan dasar)`);
  }
  if (adaBelumMasuk) baris.push({ id: ID_BELUM_MASUK, kode: 'BELUM_MASUK', nama: 'Masuk belum dikategorikan', arah: 'masuk', kelompok: 'lainnya', prioritas: 99 });
  if (adaBelumKeluar) baris.push({ id: ID_BELUM_KELUAR, kode: 'BELUM_KELUAR', nama: 'Keluar belum dikategorikan', arah: 'keluar', kelompok: 'lainnya', prioritas: 99 });

  // ---- rencana per baris per minggu ----
  type Ren = { nilai: Rupiah; rendah: Rupiah; tinggi: Rupiah; keyakinan: Keyakinan; asal: AsalSel; usdSen?: number | null; kursX100?: number | null; catatan?: string | null };
  const rencana = new Map<string, (Ren | undefined)[]>();
  const setRen = (id: string, i: number, r: Ren, gabung = false) => {
    let a = rencana.get(id);
    if (!a) rencana.set(id, (a = new Array(n).fill(undefined)));
    const lama = a[i];
    if (lama && !gabung) throw new Error(`sel ganda untuk baris ${id} minggu ${minggu[i]}`);
    if (lama && gabung) {
      const urut: Keyakinan[] = ['A', 'B', 'C'];
      a[i] = {
        nilai: lama.nilai + r.nilai, rendah: lama.rendah + r.rendah, tinggi: lama.tinggi + r.tinggi,
        keyakinan: urut[Math.max(urut.indexOf(lama.keyakinan), urut.indexOf(r.keyakinan))]!,
        asal: lama.asal, catatan: [lama.catatan, r.catatan].filter(Boolean).join('; ') || null,
      };
    } else a[i] = r;
  };
  const danaIds = new Set([barisDanaMasuk?.id, barisDanaKembali?.id].filter(Boolean) as string[]);

  for (const s of input.sel) {
    const b = idBaris.get(s.barisId);
    if (!b) throw new Error(`sel menunjuk baris tidak dikenal: ${s.barisId}`);
    if (danaIds.has(b.id)) {
      peringatan.push(`sel diketik di baris Dana Pusat diabaikan (${s.minggu}); baris ini diturunkan dari pencairan`);
      continue;
    }
    const i = indeksMinggu(input.w1, s.minggu);
    if (i < 0 || i >= n) continue;
    let nilai = pastikanRupiah(s.nilai, 'nilai sel');
    if (s.usdSen != null && s.kursX100 != null) nilai = usdKeRupiah(s.usdSen, s.kursX100);
    if (nilai < 0) throw new RangeError(`nilai sel rencana harus >= 0 (${b.kode} ${s.minggu})`);
    const p = pita(nilai, s.keyakinan);
    // Bila sel USD punya rendah/tinggi rupiah sendiri, tetap dipakai; bila tidak, pita dari keyakinan.
    const rendah = s.rendah != null ? pastikanRupiah(s.rendah) : p.rendah;
    const tinggi = s.tinggi != null ? pastikanRupiah(s.tinggi) : p.tinggi;
    if (rendah > nilai || tinggi < nilai) throw new RangeError(`rentang sel tidak sah (${b.kode} ${s.minggu}): ${rendah} <= ${nilai} <= ${tinggi}`);
    setRen(b.id, i, { nilai, rendah, tinggi, keyakinan: s.keyakinan, asal: s.asal, usdSen: s.usdSen, kursX100: s.kursX100, catatan: s.catatan });
  }

  // Cakupan data bank: per rekening yang punya jangkar, tanggal terakhir yang sudah tercermin di saldo
  // (tanggal jangkar atau mutasi terimpor sesudahnya). Dipakai untuk pencairan yang sudah keluar (P5 #1).
  const cakupRek = new Map<string, Tanggal>();
  for (const s of input.saldo) {
    const l = cakupRek.get(s.rekeningId);
    if (!l || s.tanggal > l) cakupRek.set(s.rekeningId, s.tanggal);
  }
  for (const m of input.mutasi) {
    const l = cakupRek.get(m.rekeningId);
    if (l && m.tanggal > l) cakupRek.set(m.rekeningId, m.tanggal);
  }
  const cakupTerbaru = [...cakupRek.values()].reduce<Tanggal | null>((t, x) => (!t || x > t ? x : t), null);
  const cakupTerlama = [...cakupRek.values()].reduce<Tanggal | null>((t, x) => (!t || x < t ? x : t), null);

  // Pencairan Dana Pusat -> baris masuk (dua sisi: buku Pusat memakai data yang sama).
  // Waktu = tanggal keluar nyata bila ada, selain itu minggu rencana.
  // Pencairan yang sudah keluar dan tanggal keluarnya sudah tercakup data bank PT sudah ada di saldo
  // (lewat jangkar atau mutasi, berlabel atau belum): tidak direncanakan lagi; label Dana Pusat dinetralkan ke sini dulu.
  let tanggalDanaPertama: Tanggal | null = null;
  let danaTercermin = 0;
  for (const c of input.pencairan ?? []) {
    if (c.ptId !== input.ptId) continue;
    const ikut = STATUS_KOMITMEN.has(c.status) || (input.sertakanUsulan && c.status === 'diusulkan');
    if (!ikut || !barisDanaMasuk) continue;
    const t = c.tanggalKeluar ?? c.minggu;
    if (!tanggalDanaPertama || t < tanggalDanaPertama) tanggalDanaPertama = t;
    const sudahKeluar = c.status === 'dicatat_keluar' || c.status === 'diterima_pt';
    if (sudahKeluar && c.tanggalKeluar && cakupTerbaru && c.tanggalKeluar <= cakupTerbaru) {
      danaTercermin += c.jumlah;
      if (cakupTerlama && c.tanggalKeluar > cakupTerlama) {
        peringatan.push(`pencairan ${c.tanggalKeluar} dianggap sudah ada di saldo bank; ada rekening yang datanya belum sampai tanggal itu — impor rekening koran`);
      }
      continue;
    }
    const i = mingguKomitmen(t, `pencairan ${c.status}`);
    if (i === null) continue;
    const k: Keyakinan = c.status === 'diusulkan' ? 'C' : c.status === 'disetujui' ? 'B' : 'A';
    // Pencairan tidak diberi pita: jumlahnya pasti bila terjadi.
    setRen(barisDanaMasuk.id, i, { nilai: c.jumlah, rendah: c.jumlah, tinggi: c.jumlah, keyakinan: k, asal: 'kontrak', catatan: `pencairan ${c.status}` }, true);
  }
  if (input.injeksiLab && barisDanaMasuk) {
    input.injeksiLab.forEach((v, i) => {
      if (v > 0 && i < n) setRen(barisDanaMasuk!.id, i, { nilai: v, rendah: v, tinggi: v, keyakinan: 'C', asal: 'tebakan', catatan: 'injeksi Lab' }, true);
    });
  }
  // Jadwal kembali: hanya sisa yang belum diterima Pusat.
  for (const r of input.kembali ?? []) {
    if (r.ptId !== input.ptId || !barisDanaKembali || r.status === 'diterima_pusat') continue;
    const v = r.pokok + r.bunga - (r.pokokDiterima ?? 0) - (r.bungaDiterima ?? 0);
    if (v <= 0) continue;
    if (!tanggalDanaPertama || r.tanggal < tanggalDanaPertama) tanggalDanaPertama = r.tanggal;
    const i = mingguKomitmen(r.tanggal, 'pengembalian ke Dana Pusat');
    if (i === null) continue;
    setRen(barisDanaKembali.id, i, { nilai: v, rendah: v, tinggi: v, keyakinan: 'B', asal: 'kontrak', catatan: 'jadwal kembali (sisa)' }, true);
  }
  // Netting Dana Pusat: aktual di baris Dana Pusat (minggu mana pun, termasuk sesudah pencairan dan
  // sebelum W1) mengurangi rencana paling awal lebih dulu — tidak pernah dihitung dua kali.
  const sisaDana = new Map<string, Rupiah[]>();
  for (const id of [barisDanaMasuk?.id, barisDanaKembali?.id]) {
    if (!id) continue;
    const ren = rencana.get(id) ?? [];
    let kolam = (aktual.get(id) ?? []).reduce((t, x) => t + x, 0)
      + (danaSebelumW1.get(id) ?? []).filter((x) => tanggalDanaPertama !== null && x.tanggal >= tanggalDanaPertama).reduce((t, x) => t + x.v, 0);
    // label untuk pencairan yang sudah tercermin di saldo habis lebih dulu (pencairan itu paling awal)
    if (id === barisDanaMasuk?.id) kolam = Math.max(0, kolam - danaTercermin);
    const sisa = minggu.map((_, i) => {
      const r = ren[i];
      if (!r) return 0;
      const pakai = Math.max(0, Math.min(r.nilai, kolam));
      kolam -= pakai;
      return r.nilai - pakai;
    });
    sisaDana.set(id, sisa);
  }

  // ---- gabung rencana + aktual ----

  const hasilBaris: BarisHasil[] = baris.map((b) => {
    const ren = rencana.get(b.id) ?? [];
    const akt = aktual.get(b.id) ?? [];
    const sel: NilaiSel[] = minggu.map((_, i) => {
      const r = ren[i];
      const a = akt[i] ?? 0;
      if (statusMinggu[i] === 'terkunci') {
        return { nilai: a, rendah: a, tinggi: a, keyakinan: 'A', asal: 'aktual', rencana: r?.nilai ?? null, aktual: a, status: 'aktual' };
      }
      const sd = sisaDana.get(b.id);
      if (sd) {
        const v = a + sd[i]!;
        if (!r && a === 0) return { nilai: 0, rendah: 0, tinggi: 0, keyakinan: 'A', asal: 'aktual', rencana: null, aktual: 0, status: 'kosong' };
        return { nilai: v, rendah: v, tinggi: v, keyakinan: r?.keyakinan ?? 'A', asal: r?.asal ?? 'aktual', rencana: r?.nilai ?? null, aktual: a, status: a !== 0 ? 'sebagian' : 'rencana', catatan: r?.catatan };
      }
      if (!r) {
        if (a === 0) return { nilai: 0, rendah: 0, tinggi: 0, keyakinan: 'A', asal: 'aktual', rencana: null, aktual: 0, status: 'kosong' };
        // Masuk belum dikategorikan di minggu terbuka: lintasan pesimis menganggapnya bagian dari
        // penerimaan yang sudah direncanakan (bukan tambahan), supaya batas bawah tetap jujur.
        if (b.id === ID_BELUM_MASUK) return { nilai: a, rendah: 0, tinggi: a, keyakinan: 'C', asal: 'aktual', rencana: null, aktual: a, status: 'sebagian', catatan: 'pesimis: dianggap bagian dari rencana masuk' };
        return { nilai: a, rendah: a, tinggi: a, keyakinan: 'A', asal: 'aktual', rencana: null, aktual: a, status: 'sebagian' };
      }
      const tambah = (p: Rupiah) => a + Math.max(0, p - a);
      return {
        nilai: tambah(r.nilai), rendah: tambah(r.rendah), tinggi: tambah(r.tinggi),
        keyakinan: r.keyakinan, asal: r.asal, rencana: r.nilai, aktual: a,
        status: a !== 0 ? 'sebagian' : 'rencana', usdSen: r.usdSen, kursX100: r.kursX100, catatan: r.catatan,
      };
    });
    const total = sel.reduce(
      (t, s) => ({ nilai: t.nilai + s.nilai, rendah: t.rendah + s.rendah, tinggi: t.tinggi + s.tinggi, aktual: t.aktual + s.aktual }),
      { nilai: 0, rendah: 0, tinggi: 0, aktual: 0 },
    );
    const sintetis = b.id.startsWith('__');
    return { baris: b, sel, total, ...(sintetis ? { sintetis } : {}) };
  });

  // ---- saldo awal: jangkar per rekening digulir ke batas W1 ----
  const mutasiPerRek = new Map<string, Mutasi[]>();
  for (const m of input.mutasi) {
    const a = mutasiPerRek.get(m.rekeningId) ?? [];
    a.push(m);
    mutasiPerRek.set(m.rekeningId, a);
  }
  const jangkar = new Map<string, SaldoRekening>();
  for (const s of input.saldo) {
    pastikanRupiah(s.saldo, 'saldo');
    const lama = jangkar.get(s.rekeningId);
    // Jangkar terbaru menang; pada tanggal sama, rekening koran > tb > perkiraan.
    const peringkat = { rekening_koran: 3, tb: 2, perkiraan: 1 } as const;
    if (!lama || s.tanggal > lama.tanggal || (s.tanggal === lama.tanggal && peringkat[s.status] > peringkat[lama.status])) jangkar.set(s.rekeningId, s);
  }
  const saldoAwalRinci: RincianSaldoAwal[] = [];
  for (const s of jangkar.values()) {
    const jh = keHari(s.tanggal);
    let v = s.saldo;
    for (const m of mutasiPerRek.get(s.rekeningId) ?? []) {
      const h = keHari(m.tanggal);
      if (h > jh && h < w1Hari) v += m.jumlah; // sesudah jangkar, sebelum W1
      else if (h >= w1Hari && h <= jh) v -= m.jumlah; // jangkar di dalam/ sesudah W1: mundurkan
    }
    const umur = hariIni - jh;
    saldoAwalRinci.push({
      rekeningId: s.rekeningId, nama: s.nama, bank: s.bank, tanggalJangkar: s.tanggal, saldoJangkar: s.saldo,
      status: s.status, saldoW1: v, basi: umur > HARI_BASI || (s.status !== 'rekening_koran' && s.bank !== 'KAS'), umurHari: umur,
    });
  }
  for (const rek of mutasiPerRek.keys()) {
    if (!jangkar.has(rek)) peringatan.push(`rekening ${rek} punya mutasi tapi tanpa saldo jangkar`);
  }
  const saldoAwal = saldoAwalRinci.reduce((t, r) => t + r.saldoW1, 0);
  if (saldoAwalRinci.some((r) => r.basi)) peringatan.push('saldo awal basi: ada rekening yang saldonya bukan rekening koran ≤7 hari');

  // ---- lintasan mingguan ----
  const mingguan: MingguHasil[] = [];
  let berjalan: Tiga = { dasar: saldoAwal, pesimis: saldoAwal, optimis: saldoAwal };
  for (let i = 0; i < n; i++) {
    const masuk = nol();
    const keluar = nol();
    for (const bh of hasilBaris) {
      const s = bh.sel[i]!;
      if (bh.baris.arah === 'masuk') {
        masuk.dasar += s.nilai; masuk.pesimis += s.rendah; masuk.optimis += s.tinggi;
      } else {
        keluar.dasar += s.nilai; keluar.pesimis += s.tinggi; keluar.optimis += s.rendah;
      }
    }
    const net: Tiga = { dasar: masuk.dasar - keluar.dasar, pesimis: masuk.pesimis - keluar.pesimis, optimis: masuk.optimis - keluar.optimis };
    const awal = berjalan;
    const akhir: Tiga = { dasar: awal.dasar + net.dasar, pesimis: awal.pesimis + net.pesimis, optimis: awal.optimis + net.optimis };
    const warna: Warna = akhir.dasar < input.saldoMinimum ? 'merah' : akhir.pesimis < input.saldoMinimum ? 'kuning' : 'hijau';
    mingguan.push({ minggu: minggu[i]!, status: statusMinggu[i]!, masuk, keluar, net, saldoAwal: awal, saldoAkhir: akhir, warna });
    berjalan = akhir;
  }
  for (const m of mingguan) for (const l of ['dasar', 'pesimis', 'optimis'] as const) pastikanRupiah(m.saldoAkhir[l], 'saldo akhir');

  const terendah = (['dasar', 'pesimis', 'optimis'] as const).reduce(
    (acc, l) => {
      let best = { nilai: mingguan[0]?.saldoAkhir[l] ?? saldoAwal, indeks: 0 };
      mingguan.forEach((m, i) => { if (m.saldoAkhir[l] < best.nilai) best = { nilai: m.saldoAkhir[l], indeks: i }; });
      acc[l] = best;
      return acc;
    },
    {} as Record<Lintasan, { nilai: Rupiah; indeks: number }>,
  );
  const iMerah = mingguan.findIndex((m) => m.warna === 'merah');
  const iKuning = mingguan.findIndex((m) => m.warna !== 'hijau');
  const warna: Warna = iMerah >= 0 ? 'merah' : iKuning >= 0 ? 'kuning' : 'hijau';

  return {
    ptId: input.ptId, minggu, saldoMinimum: input.saldoMinimum, saldoAwal, saldoAwalRinci, baris: hasilBaris, mingguan,
    terendah, warna, mingguMerahPertama: iMerah >= 0 ? iMerah : null, mingguKuningPertama: iKuning >= 0 ? iKuning : null, peringatan,
  };
}

// ---------------- Konsolidasi ----------------

export interface HasilKonsolidasi {
  minggu: Tanggal[];
  saldoAwal: Rupiah;
  net: Tiga[];
  saldoAkhir: Tiga[];
  /** Arus antarperusahaan yang tidak saling hapus (harus 0). + berarti sisi penerima mencatat lebih. */
  selisihAntarperusahaan: Rupiah[];
  /** Arus Dana Pusat yang tidak saling hapus antara buku PT dan buku Pusat (harus 0). */
  selisihDanaPusat: Rupiah[];
}

export function adalahInternal(b: Baris): boolean {
  return b.kelompok === 'dana_pusat_masuk' || b.kelompok === 'dana_pusat_kembali' || b.lawanJenis === 'pt_grup' || b.lawanJenis === 'pusat';
}

/**
 * Konsolidasi grup = PT + Pusat. Arus internal (antar PT grup, PT<->Pusat) dikeluarkan.
 * Bila dua sisi tidak sama, selisihnya dilaporkan, tidak disembunyikan.
 */
export function konsolidasi(pts: HasilKasPT[], pusat?: HasilPusat): HasilKonsolidasi {
  const minggu = pts[0]?.minggu ?? pusat?.minggu ?? [];
  const n = minggu.length;
  const net: Tiga[] = minggu.map(() => nol());
  const selisihAntarperusahaan = new Array<Rupiah>(n).fill(0);
  const selisihDanaPusat = new Array<Rupiah>(n).fill(0);
  let saldoAwal = 0;
  for (const h of pts) {
    if (h.minggu.join() !== minggu.join()) throw new Error('konsolidasi butuh W1 yang sama untuk semua PT');
    saldoAwal += h.saldoAwal;
    for (const bh of h.baris) {
      const tanda = bh.baris.arah === 'masuk' ? 1 : -1;
      bh.sel.forEach((s, i) => {
        if (adalahInternal(bh.baris)) {
          if (bh.baris.lawanJenis === 'pt_grup') selisihAntarperusahaan[i]! += tanda * s.nilai;
          else selisihDanaPusat[i]! += tanda * s.nilai;
          return;
        }
        const t = net[i]!;
        t.dasar += tanda * s.nilai;
        t.pesimis += tanda * (tanda > 0 ? s.rendah : s.tinggi);
        t.optimis += tanda * (tanda > 0 ? s.tinggi : s.rendah);
      });
    }
  }
  if (pusat) {
    saldoAwal += pusat.saldoAwal;
    pusat.mingguan.forEach((m, i) => {
      const t = net[i]!;
      t.dasar += m.setoran; t.pesimis += m.setoran; t.optimis += m.setoran;
      selisihDanaPusat[i]! += m.masukKembali - m.keluar;
    });
  }
  const saldoAkhir: Tiga[] = [];
  let b: Tiga = { dasar: saldoAwal, pesimis: saldoAwal, optimis: saldoAwal };
  for (const x of net) {
    b = { dasar: b.dasar + x.dasar, pesimis: b.pesimis + x.pesimis, optimis: b.optimis + x.optimis };
    saldoAkhir.push(b);
  }
  return { minggu, saldoAwal, net, saldoAkhir, selisihAntarperusahaan, selisihDanaPusat };
}

// ---------------- Buku Dana Pusat ----------------

export interface InputPusat {
  w1: Tanggal;
  n?: number;
  hariIni: Tanggal;
  setoran: { tanggal: Tanggal; jumlah: Rupiah }[];
  pencairan: Pencairan[];
  kembali: Kembali[];
  cadangan: Rupiah;
  cadanganSampai: Tanggal | null;
  lepasCadangan: Rupiah;
}

export interface MingguPusat {
  minggu: Tanggal;
  setoran: Rupiah;
  keluar: Rupiah; // pencairan berkomitmen yang keluar minggu ini
  usulan: Rupiah; // pencairan diusulkan minggu ini (belum komitmen)
  masukKembali: Rupiah;
  saldoAkhir: Rupiah;
  cadangan: Rupiah;
  tersedia: Rupiah; // saldo akhir - cadangan - komitmen minggu-minggu sesudahnya
}

export interface HasilPusat {
  minggu: Tanggal[];
  saldoAwal: Rupiah;
  mingguan: MingguPusat[];
  sekarang: { setoran: Rupiah; komitmen: Rupiah; keluar: Rupiah; kembali: Rupiah; saldoBank: Rupiah; terikat: Rupiah; cadangan: Rupiah; tersedia: Rupiah };
  utangPT: Record<string, Rupiah>;
}

/** Cadangan efektif pada hari h (sama dengan SQL privat.hitung_pusat). */
export function cadanganEfektif(i: Pick<InputPusat, 'cadangan' | 'cadanganSampai' | 'lepasCadangan'>, hari: Tanggal): Rupiah {
  if (!i.cadanganSampai || hari > i.cadanganSampai) return 0;
  return Math.max(0, i.cadangan - i.lepasCadangan);
}

export function hitungPusat(input: InputPusat): HasilPusat {
  const n = input.n ?? 13;
  const minggu = daftarMinggu(input.w1, n);
  const w1 = keHari(input.w1);
  const komit = input.pencairan.filter((c) => STATUS_KOMITMEN.has(c.status));
  const iOf = (t: Tanggal) => Math.floor((keHari(t) - w1) / 7);
  const sudahKeluar = (c: Pencairan) => c.status === 'dicatat_keluar' || c.status === 'diterima_pt';
  const tKeluar = (c: Pencairan) => c.tanggalKeluar ?? c.minggu;
  /** minggu keluar: yang sudah keluar memakai tanggal nyata; yang disetujui tapi lewat jadwal digeser ke W1 */
  const iKeluar = (c: Pencairan) => (sudahKeluar(c) ? iOf(tKeluar(c)) : Math.max(0, iOf(c.minggu)));
  const diterima = (k: Kembali) => (k.pokokDiterima ?? 0) + (k.bungaDiterima ?? 0);
  const sisaKembali = (k: Kembali) => (k.status === 'diterima_pusat' ? 0 : Math.max(0, k.pokok + k.bunga - diterima(k)));

  let saldoAwal = 0;
  for (const s of input.setoran) if (iOf(s.tanggal) < 0) saldoAwal += s.jumlah;
  for (const c of komit) if (sudahKeluar(c) && iOf(tKeluar(c)) < 0) saldoAwal -= c.jumlah;
  for (const k of input.kembali) if (k.tanggalDiterima && iOf(k.tanggalDiterima) < 0) saldoAwal += diterima(k);

  const mingguan: MingguPusat[] = [];
  let saldo = saldoAwal;
  for (let i = 0; i < n; i++) {
    const setoran = input.setoran.filter((s) => iOf(s.tanggal) === i).reduce((t, s) => t + s.jumlah, 0);
    const keluar = komit.filter((c) => iKeluar(c) === i).reduce((t, c) => t + c.jumlah, 0);
    const usulan = input.pencairan.filter((c) => c.status === 'diusulkan' && Math.max(0, iOf(c.minggu)) === i).reduce((t, c) => t + c.jumlah, 0);
    const masukKembali = input.kembali.reduce((t, k) => t
      + (k.tanggalDiterima && iOf(k.tanggalDiterima) === i ? diterima(k) : 0)
      + (Math.max(0, iOf(k.tanggal)) === i ? sisaKembali(k) : 0), 0);
    saldo = saldo + setoran - keluar + masukKembali;
    const akhirMinggu = tambahHari(minggu[i]!, 6);
    const cad = cadanganEfektif(input, akhirMinggu);
    const komitSesudah = komit.filter((c) => iKeluar(c) > i).reduce((t, c) => t + c.jumlah, 0);
    mingguan.push({ minggu: minggu[i]!, setoran, keluar, usulan, masukKembali, saldoAkhir: saldo, cadangan: cad, tersedia: saldo - cad - komitSesudah });
  }

  // "Sekarang" — sama persis dengan SQL privat.hitung_pusat (kembali = yang benar-benar diterima).
  const setoranT = input.setoran.reduce((t, s) => t + s.jumlah, 0);
  const komitmen = komit.reduce((t, c) => t + c.jumlah, 0);
  const keluarT = input.pencairan.filter(sudahKeluar).reduce((t, c) => t + c.jumlah, 0);
  const kembaliT = input.kembali.reduce((t, k) => t + diterima(k), 0);
  const cad = cadanganEfektif(input, input.hariIni);
  const utangPT: Record<string, Rupiah> = {};
  for (const c of input.pencairan) {
    if (!sudahKeluar(c) || c.bentuk === 'setoran_modal') continue;
    utangPT[c.ptId] = (utangPT[c.ptId] ?? 0) + c.jumlah;
  }
  for (const k of input.kembali) if (k.pokokDiterima) utangPT[k.ptId] = (utangPT[k.ptId] ?? 0) - k.pokokDiterima;

  return {
    minggu, saldoAwal, mingguan, utangPT,
    sekarang: {
      setoran: setoranT, komitmen, keluar: keluarT, kembali: kembaliT, saldoBank: setoranT - keluarT + kembaliT,
      terikat: komitmen - keluarT, cadangan: cad, tersedia: setoranT + kembaliT - komitmen - cad,
    },
  };
}

/** Bunga sederhana pinjaman Dana Pusat (sama dengan SQL catat_keluar_pencairan). */
export function bungaSederhana(pokok: Rupiah, bps: number, hari: number): Rupiah {
  return Number(bagiBulat(BigInt(pastikanRupiah(pokok)) * BigInt(bps) * BigInt(hari), 3_650_000n));
}
