/**
 * Paket impor awal: validasi, penerapan (hanya menambah baris baru di akhir array), templat JSON/XLSX.
 * Semua contoh templat REKAAN. Berkas angka asli tidak pernah masuk repo.
 */
import type { Fasilitas, IsiData, JadwalFasilitas, Kategori, Lawan, PT, Rekening, SaldoAwal, Sel, VersiRencana, Driver, AgingRow, IcSaldo, Pengaturan, GerbangRow, PekerjaanRow } from '@kas/data';
import { REGISTER_AWAL } from '@kas/data';
import { seninDari, adalahSenin } from '@kas/engine';
import { GalatAturan, type PaketAwal, type RingkasanImpor } from './sumber/jenis';

type Galat = { jalur: string; pesan: string };

const ARAH = ['masuk', 'keluar'];
const KELOMPOK = [
  'penerimaan', 'pembelian_utama', 'deposit', 'uang_jalan', 'gaji', 'biaya_tetap', 'pajak', 'cicilan_pokok', 'cicilan_bunga',
  'capex', 'antarperusahaan', 'dana_pusat_masuk', 'dana_pusat_kembali', 'pindah_buku', 'lainnya',
];
const JENIS_LAWAN = ['customer', 'pemasok', 'bank', 'pihak_terkait', 'pt_grup', 'pusat', 'karyawan', 'pemerintah', 'lainnya'];
const JENIS_FASILITAS = ['bank_kmk', 'bank_ki', 'leasing', 'pemegang_saham', 'dana_pusat', 'antarperusahaan', 'lainnya'];
const STATUS_SALDO = ['rekening_koran', 'tb', 'perkiraan'];
const BANK = ['BCA', 'BNI', 'MANDIRI', 'OCBC', 'KAS', 'LAIN'];
const KEYAKINAN = ['A', 'B', 'C'];
const ASAL_SEL = ['kontrak', 'jadwal_bank', 'driver', 'tebakan', 'aktual', 'gulir'];
const KODE_DRIVER = ['gjp_trip', 'winata_telur', 'gastron_gas'];
const RE_PT = /^[A-Z]{2,12}$/;
const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BAGIAN = ['pt', 'lawan', 'rekening', 'saldoAwal', 'kategori', 'fasilitas', 'jadwalFasilitas', 'sel', 'driver', 'aging', 'icSaldo', 'pengaturan'] as const;

const adaObjek = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

function tanggalSah(t: unknown): boolean {
  if (typeof t !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(t)) return false;
  const d = new Date(`${t}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t;
}

export function validasiPaket(x: unknown): { paket: PaketAwal | null; galat: Galat[] } {
  const galat: Galat[] = [];
  const g = (jalur: string, pesan: string) => galat.push({ jalur, pesan });
  if (!adaObjek(x)) return { paket: null, galat: [{ jalur: '', pesan: 'paket harus berupa objek' }] };
  if (x.versi !== 1) g('versi', 'versi harus 1');
  for (const k of ['dibuat', 'catatan']) if (x[k] !== undefined && typeof x[k] !== 'string') g(k, 'harus teks');
  for (const k of Object.keys(x)) if (k !== 'versi' && k !== 'dibuat' && k !== 'catatan' && !(BAGIAN as readonly string[]).includes(k)) g(k, 'bagian tidak dikenal');

  const daftar = (nama: string): Record<string, unknown>[] => {
    const v = x[nama];
    if (v === undefined) return [];
    if (!Array.isArray(v)) { g(nama, 'harus berupa daftar'); return []; }
    const out: Record<string, unknown>[] = [];
    v.forEach((b, i) => { if (adaObjek(b)) out.push(Object.assign({}, b, { __i: i })); else g(`${nama}[${i}]`, 'harus berupa objek'); });
    return out;
  };
  const dengan = (nama: string, fn: (b: Record<string, unknown>, j: (k: string) => string) => void) => {
    for (const b of daftar(nama)) fn(b, (k) => `${nama}[${String(b.__i)}].${k}`);
  };
  const teks = (b: Record<string, unknown>, k: string, j: (k: string) => string, wajib = true) => {
    const v = b[k];
    if (v === undefined || v === null || v === '') { if (wajib) g(j(k), 'wajib diisi'); return; }
    if (typeof v !== 'string') g(j(k), 'harus teks');
  };
  const enumv = (b: Record<string, unknown>, k: string, j: (k: string) => string, ok: string[], wajib = true) => {
    const v = b[k];
    if (v === undefined || v === null) { if (wajib) g(j(k), 'wajib diisi'); return; }
    if (typeof v !== 'string' || !ok.includes(v)) g(j(k), `harus salah satu dari ${ok.join(', ')}`);
  };
  const bulat = (b: Record<string, unknown>, k: string, j: (k: string) => string, wajib = true) => {
    const v = b[k];
    if (v === undefined || v === null) { if (wajib) g(j(k), 'wajib diisi'); return; }
    if (typeof v !== 'number' || !Number.isSafeInteger(v)) g(j(k), 'harus bilangan bulat (rupiah tanpa pecahan)');
  };
  const tgl = (b: Record<string, unknown>, k: string, j: (k: string) => string, wajib = true) => {
    const v = b[k];
    if (v === undefined || v === null) { if (wajib) g(j(k), 'wajib diisi'); return; }
    if (!tanggalSah(v)) g(j(k), 'tanggal harus YYYY-MM-DD yang sah');
  };
  const idPt = (b: Record<string, unknown>, k: string, j: (k: string) => string, wajib = true) => {
    const v = b[k];
    if (v === undefined || v === null) { if (wajib) g(j(k), 'wajib diisi'); return; }
    if (typeof v !== 'string' || !RE_PT.test(v)) g(j(k), 'id PT harus 2-12 huruf kapital A-Z');
    else if (v === 'PUSAT') g(j(k), "id PT tidak boleh 'PUSAT'");
  };
  const kodeUnik = (nama: string, kunci: string) => {
    const lihat = new Set<string>();
    dengan(nama, (b, j) => {
      const v = b[kunci];
      if (typeof v !== 'string' || !v) return;
      if (lihat.has(v)) g(j(kunci), `kode '${v}' dipakai dua kali`);
      lihat.add(v);
    });
    return lihat;
  };
  /** Rujukan ke kode di paket, atau id (UUID) baris yang sudah ada di data. */
  const rujuk = (b: Record<string, unknown>, k: string, j: (k: string) => string, kode: Set<string>, nama: string, wajib = true) => {
    const v = b[k];
    if (v === undefined || v === null || v === '') { if (wajib) g(j(k), 'wajib diisi'); return; }
    if (typeof v !== 'string' || (!kode.has(v) && !RE_UUID.test(v))) g(j(k), `${nama} '${String(v)}' tidak dikenal (harus kode di bagian ${nama} paket)`);
  };

  dengan('pt', (b, j) => {
    idPt(b, 'id', j); teks(b, 'nama', j); bulat(b, 'saldoMinimum', j, false);
  });
  const idPaket = new Set<string>();
  dengan('pt', (b, j) => { if (typeof b.id === 'string') { if (idPaket.has(b.id)) g(j('id'), `id '${b.id}' dipakai dua kali`); idPaket.add(b.id); } });

  const kLawan = kodeUnik('lawan', 'kode');
  dengan('lawan', (b, j) => {
    teks(b, 'kode', j); teks(b, 'nama', j); enumv(b, 'jenis', j, JENIS_LAWAN); idPt(b, 'ptId', j, false); idPt(b, 'ptGrupId', j, false);
  });
  const kRek = kodeUnik('rekening', 'kode');
  dengan('rekening', (b, j) => {
    teks(b, 'kode', j); idPt(b, 'ptId', j); enumv(b, 'bank', j, BANK); teks(b, 'namaTampil', j);
  });
  dengan('saldoAwal', (b, j) => {
    rujuk(b, 'rekening', j, kRek, 'rekening'); tgl(b, 'tanggal', j); bulat(b, 'saldo', j); enumv(b, 'status', j, STATUS_SALDO);
  });
  dengan('kategori', (b, j) => {
    idPt(b, 'ptId', j); teks(b, 'kode', j); teks(b, 'nama', j); enumv(b, 'arah', j, ARAH); enumv(b, 'kelompok', j, KELOMPOK); bulat(b, 'prioritas', j, false);
    rujuk(b, 'lawan', j, kLawan, 'lawan', false);
  });
  const kFas = kodeUnik('fasilitas', 'kode');
  dengan('fasilitas', (b, j) => {
    teks(b, 'kode', j); idPt(b, 'ptId', j); enumv(b, 'jenis', j, JENIS_FASILITAS); teks(b, 'nama', j);
    bulat(b, 'plafon', j, false); bulat(b, 'saldo', j); tgl(b, 'saldoTanggal', j, false); bulat(b, 'bungaBps', j, false); tgl(b, 'mulai', j, false);
    bulat(b, 'tenorBulan', j, false); enumv(b, 'keyakinanJadwal', j, KEYAKINAN, false); bulat(b, 'covenantDscrX100', j, false);
    rujuk(b, 'lawan', j, kLawan, 'lawan', false);
  });
  dengan('jadwalFasilitas', (b, j) => {
    rujuk(b, 'fasilitas', j, kFas, 'fasilitas'); tgl(b, 'tanggal', j); bulat(b, 'pokok', j); bulat(b, 'bunga', j); enumv(b, 'keyakinan', j, KEYAKINAN, false);
  });
  dengan('sel', (b, j) => {
    idPt(b, 'ptId', j); teks(b, 'kategori', j); tgl(b, 'minggu', j);
    if (tanggalSah(b.minggu) && !adalahSenin(b.minggu as string)) g(j('minggu'), 'minggu harus berupa hari Senin');
    bulat(b, 'nilai', j); bulat(b, 'rendah', j, false); bulat(b, 'tinggi', j, false); enumv(b, 'keyakinan', j, KEYAKINAN);
    enumv(b, 'asal', j, ASAL_SEL, false); bulat(b, 'usdSen', j, false); bulat(b, 'kursX100', j, false);
  });
  dengan('driver', (b, j) => {
    idPt(b, 'ptId', j); enumv(b, 'kode', j, KODE_DRIVER);
    if (!adaObjek(b.parameter)) g(j('parameter'), 'harus berupa objek');
  });
  dengan('aging', (b, j) => {
    idPt(b, 'ptId', j); tgl(b, 'tanggalLaporan', j); teks(b, 'namaCustomer', j);
    for (const k of ['belumJt', 'h1_30', 'h31_60', 'h61_90', 'h90Lebih', 'umurTertua']) bulat(b, k, j, false);
  });
  dengan('icSaldo', (b, j) => {
    idPt(b, 'ptId', j); rujuk(b, 'lawan', j, kLawan, 'lawan'); tgl(b, 'tanggal', j); bulat(b, 'saldo', j);
  });
  dengan('pengaturan', (b, j) => {
    teks(b, 'kunci', j); idPt(b, 'ptId', j, false);
    if (b.nilai === undefined) g(j('nilai'), 'wajib diisi');
  });
  if (galat.length) return { paket: null, galat };
  return { paket: x as unknown as PaketAwal, galat: [] };
}

export function terapkanPaket(isi: IsiData, p: PaketAwal, uuid: () => string): RingkasanImpor {
  const v = validasiPaket(p);
  if (!v.paket) throw new GalatAturan(v.galat.map((x) => `${x.jalur}: ${x.pesan}`).join('; '));

  const peringatan: string[] = [];
  const ditambah: Record<string, number> = {};
  for (const k of [...BAGIAN, 'versi']) ditambah[k] = 0;
  const sekarang = new Date().toISOString();

  // Baris baru ditampung dulu; baru di-push ke isi bila seluruh paket lolos (tanpa setengah jadi).
  const baru = {
    pt: [] as PT[], lawan: [] as Lawan[], rekening: [] as Rekening[], saldoAwal: [] as SaldoAwal[], kategori: [] as Kategori[],
    fasilitas: [] as Fasilitas[], jadwalFasilitas: [] as JadwalFasilitas[], versi: [] as VersiRencana[], sel: [] as Sel[],
    driver: [] as Driver[], aging: [] as AgingRow[], icSaldo: [] as IcSaldo[], pengaturan: [] as Pengaturan[],
    gerbang: [] as GerbangRow[], pekerjaan: [] as PekerjaanRow[],
  };
  const semua = <K extends keyof typeof baru>(k: K): (typeof baru)[K] => [...(isi[k] as (typeof baru)[K]), ...baru[k]] as (typeof baru)[K];
  const tambah = <K extends keyof typeof baru>(k: K, baris: (typeof baru)[K][number]) => { (baru[k] as unknown[]).push(baris); ditambah[k] = (ditambah[k] ?? 0) + 1; };
  const lewati = (apa: string) => peringatan.push(`${apa} sudah ada, dilewati`);

  // ---- PT ----
  const ptAda = (id: string) => semua('pt').some((x) => x.id === id);
  for (const x of p.pt ?? []) {
    if (ptAda(x.id)) { lewati(`PT ${x.id}`); continue; }
    const urutan = Math.max(0, ...semua('pt').map((y) => y.urutan)) + 1;
    tambah('pt', { id: x.id, nama: x.nama, saldoMinimum: x.saldoMinimum ?? 0, saldoMinimumOtomatis: false, urutan });
    // PT baru: gerbang bawaan (docs/KEPUTUSAN.md butir 5) dan register pekerjaan awal (bagian 6) — P5 #4
    const kodeGerbang: GerbangRow['kode'][] = x.id === 'GASTRON' ? ['g1_rekening_koran', 'g2_aktual_cocok', 'g3_tanpa_keluar_terkait', 'g5_pertanyaan'] : ['g1_rekening_koran', 'g2_aktual_cocok', 'g3_tanpa_keluar_terkait', 'g4_aging_ar'];
    for (const kode of kodeGerbang) {
      if (semua('gerbang').some((g) => g.ptId === x.id && g.kode === kode)) continue;
      tambah('gerbang', { ptId: x.id, kode, aktif: true, parameter: kode === 'g5_pertanyaan' ? { kunci: 'gastron_bridge', pertanyaan: 'Status bridge pemegang saham (masih terutang atau tidak)' } : {} });
    }
    const daftar = (REGISTER_AWAL as Record<string, string[]>)[x.id] ?? [];
    daftar.forEach((judul, i) => {
      const kunci = `register:${x.id}:${i + 1}`;
      if (semua('pekerjaan').some((k) => k.kunci === kunci && k.ptId === x.id)) return;
      tambah('pekerjaan', { id: uuid(), ptId: x.id, kunci, jenis: 'register', judul, rincian: null, kategoriId: null, rupiahDibuka: 0, pic: null, tenggat: null, status: 'terbuka', asal: 'register', buktiPath: null, dibuat: sekarang, ditutup: null });
    });
  }
  if ((p.pt ?? []).length && !semua('pekerjaan').some((k) => k.kunci.startsWith('register:GRUP:'))) {
    REGISTER_AWAL.GRUP.forEach((judul, i) => tambah('pekerjaan', { id: uuid(), ptId: null, kunci: `register:GRUP:${i + 1}`, jenis: 'register', judul, rincian: null, kategoriId: null, rupiahDibuka: 0, pic: null, tenggat: null, status: 'terbuka', asal: 'register', buktiPath: null, dibuat: sekarang, ditutup: null }));
  }
  const wajibPt = (id: string | null | undefined, jalur: string) => {
    if (id && !ptAda(id)) throw new GalatAturan(`${jalur}: PT '${id}' tidak ada di paket maupun di data`);
  };

  // ---- lawan ----
  const petaLawan = new Map<string, string>();
  const lawanId = (rujukan: string, jalur: string): string => {
    const dariKode = petaLawan.get(rujukan);
    if (dariKode) return dariKode;
    if (semua('lawan').some((l) => l.id === rujukan)) return rujukan;
    throw new GalatAturan(`${jalur}: lawan '${rujukan}' tidak dikenal`);
  };
  (p.lawan ?? []).forEach((x, i) => {
    wajibPt(x.ptId, `lawan[${i}].ptId`); wajibPt(x.ptGrupId, `lawan[${i}].ptGrupId`);
    const ada = semua('lawan').find((l) => l.ptId === (x.ptId ?? null) && l.nama === x.nama);
    if (ada) { petaLawan.set(x.kode, ada.id); lewati(`lawan ${x.nama}`); return; }
    const id = uuid();
    petaLawan.set(x.kode, id);
    tambah('lawan', { id, ptId: x.ptId ?? null, nama: x.nama, jenis: x.jenis as Lawan['jenis'], ptGrupId: x.ptGrupId ?? null });
  });

  // ---- rekening ----
  const petaRek = new Map<string, string>();
  (p.rekening ?? []).forEach((x, i) => {
    wajibPt(x.ptId, `rekening[${i}].ptId`);
    const ada = semua('rekening').find((r) => r.ptId === x.ptId && r.bank === x.bank && r.namaTampil === x.namaTampil);
    if (ada) { petaRek.set(x.kode, ada.id); lewati(`rekening ${x.namaTampil}`); return; }
    const id = uuid();
    petaRek.set(x.kode, id);
    tambah('rekening', { id, ptId: x.ptId, bank: x.bank as Rekening['bank'], namaTampil: x.namaTampil, akhiran: x.akhiran ?? null, aktif: true });
  });

  // ---- fasilitas ----
  const petaFas = new Map<string, string>();
  (p.fasilitas ?? []).forEach((x, i) => {
    wajibPt(x.ptId, `fasilitas[${i}].ptId`);
    const ada = semua('fasilitas').find((f) => f.ptId === x.ptId && f.nama === x.nama);
    if (ada) { petaFas.set(x.kode, ada.id); lewati(`fasilitas ${x.nama}`); return; }
    const id = uuid();
    petaFas.set(x.kode, id);
    tambah('fasilitas', {
      id, ptId: x.ptId, lawanId: x.lawan ? lawanId(x.lawan, `fasilitas[${i}].lawan`) : null, jenis: x.jenis as Fasilitas['jenis'], nama: x.nama,
      plafon: x.plafon ?? null, saldo: x.saldo, saldoTanggal: x.saldoTanggal ?? null, bungaBps: x.bungaBps ?? 0, mulai: x.mulai ?? null,
      tenorBulan: x.tenorBulan ?? null, keyakinanJadwal: x.keyakinanJadwal ?? 'C', covenantDscrX100: x.covenantDscrX100 ?? null, pencairanId: null, catatan: null,
    });
  });
  (p.jadwalFasilitas ?? []).forEach((x, i) => {
    const fid = petaFas.get(x.fasilitas) ?? (semua('fasilitas').some((f) => f.id === x.fasilitas) ? x.fasilitas : null);
    if (!fid) throw new GalatAturan(`jadwalFasilitas[${i}].fasilitas: fasilitas '${x.fasilitas}' tidak dikenal`);
    if (semua('jadwalFasilitas').some((j) => j.fasilitasId === fid && j.tanggal === x.tanggal)) { lewati(`jadwal fasilitas ${x.tanggal}`); return; }
    const f = semua('fasilitas').find((y) => y.id === fid)!;
    tambah('jadwalFasilitas', { fasilitasId: fid, ptId: f.ptId, tanggal: x.tanggal, pokok: x.pokok, bunga: x.bunga, keyakinan: x.keyakinan ?? 'C' });
  });

  // ---- saldo awal ----
  (p.saldoAwal ?? []).forEach((x, i) => {
    const rid = petaRek.get(x.rekening) ?? (semua('rekening').some((r) => r.id === x.rekening) ? x.rekening : null);
    if (!rid) throw new GalatAturan(`saldoAwal[${i}].rekening: rekening '${x.rekening}' tidak dikenal`);
    if (semua('saldoAwal').some((s) => s.rekeningId === rid && s.tanggal === x.tanggal && s.status === x.status)) { lewati(`saldo awal ${x.tanggal}`); return; }
    const r = semua('rekening').find((y) => y.id === rid)!;
    tambah('saldoAwal', { id: uuid(), ptId: r.ptId, rekeningId: rid, tanggal: x.tanggal, saldo: x.saldo, status: x.status, sumber: x.sumber ?? 'paket impor awal', imporId: null });
  });

  // ---- kategori ----
  (p.kategori ?? []).forEach((x, i) => {
    wajibPt(x.ptId, `kategori[${i}].ptId`);
    if (semua('kategori').some((k) => k.ptId === x.ptId && k.kode === x.kode)) { lewati(`kategori ${x.ptId}/${x.kode}`); return; }
    const urutan = Math.max(0, ...semua('kategori').filter((k) => k.ptId === x.ptId).map((k) => k.urutan)) + 1;
    tambah('kategori', {
      id: uuid(), ptId: x.ptId, kode: x.kode, nama: x.nama, arah: x.arah, kelompok: x.kelompok as Kategori['kelompok'], prioritas: x.prioritas ?? 50,
      lawanId: x.lawan ? lawanId(x.lawan, `kategori[${i}].lawan`) : null, fasilitasId: null, pemilikBaris: x.pemilikBaris ?? null, urutan, aktif: true,
    });
  });

  // ---- versi aktif (untuk sel & driver) ----
  const w1Pengaturan = (): string | null => {
    const a = semua('pengaturan').find((y) => y.kunci === 'w1' && y.ptId === null)?.nilai;
    const b = (p.pengaturan ?? []).find((y) => y.kunci === 'w1' && (y.ptId ?? null) === null)?.nilai;
    const n = typeof a === 'string' ? a : typeof b === 'string' ? b : null;
    return n && adalahSenin(n) ? n : null;
  };
  const versiPt = (ptId: string): VersiRencana => {
    const ada = semua('versi').find((x) => x.ptId === ptId && x.status === 'aktif');
    if (ada) return ada;
    const minggu = (p.sel ?? []).filter((s) => s.ptId === ptId).map((s) => s.minggu).sort();
    const w1 = w1Pengaturan() ?? (minggu[0] ? seninDari(minggu[0]) : seninDari(sekarang.slice(0, 10)));
    const v: VersiRencana = { id: uuid(), ptId, w1, status: 'aktif', catatan: 'dibuat oleh paket impor awal', dibuat: sekarang };
    tambah('versi', v);
    return v;
  };

  // ---- sel ----
  (p.sel ?? []).forEach((x, i) => {
    wajibPt(x.ptId, `sel[${i}].ptId`);
    const kat = semua('kategori').find((k) => k.ptId === x.ptId && k.kode === x.kategori);
    if (!kat) throw new GalatAturan(`sel[${i}].kategori: kategori '${x.kategori}' tidak ada di PT ${x.ptId}`);
    if (kat.kelompok === 'dana_pusat_masuk' || kat.kelompok === 'dana_pusat_kembali') {
      peringatan.push(`sel[${i}] (${x.ptId}/${x.kategori}, ${x.minggu}) ditolak: baris Dana Pusat hanya diturunkan dari pencairan yang disetujui Pemilik`);
      return;
    }
    const l = kat.lawanId ? semua('lawan').find((y) => y.id === kat.lawanId) : undefined;
    if (kat.arah === 'keluar' && (kat.kelompok === 'antarperusahaan' || l?.jenis === 'pihak_terkait' || l?.jenis === 'pt_grup')) {
      peringatan.push(`sel[${i}] (${x.ptId}/${x.kategori}, ${x.minggu}) ditolak: keluar ke pihak terkait/PT grup perlu persetujuan Pemilik di aplikasi`);
      return;
    }
    const versi = versiPt(x.ptId);
    if (semua('sel').some((s) => s.versiId === versi.id && s.kategoriId === kat.id && s.minggu === x.minggu)) { lewati(`sel ${x.ptId}/${x.kategori} ${x.minggu}`); return; }
    tambah('sel', {
      versiId: versi.id, ptId: x.ptId, kategoriId: kat.id, minggu: x.minggu, nilai: x.nilai, rendah: x.rendah ?? null, tinggi: x.tinggi ?? null,
      keyakinan: x.keyakinan, asal: (x.asal ?? 'tebakan') as Sel['asal'], usdSen: x.usdSen ?? null, kursX100: x.kursX100 ?? null, catatan: x.catatan ?? null, persetujuanId: null,
    });
  });

  // ---- driver ----
  (p.driver ?? []).forEach((x, i) => {
    wajibPt(x.ptId, `driver[${i}].ptId`);
    const versi = versiPt(x.ptId);
    if (semua('driver').some((d) => d.versiId === versi.id && d.kode === x.kode)) { lewati(`driver ${x.ptId}/${x.kode}`); return; }
    tambah('driver', { id: uuid(), versiId: versi.id, ptId: x.ptId, kode: x.kode, parameter: x.parameter });
  });

  // ---- aging ----
  (p.aging ?? []).forEach((x, i) => {
    wajibPt(x.ptId, `aging[${i}].ptId`);
    if (semua('aging').some((a) => a.ptId === x.ptId && a.tanggalLaporan === x.tanggalLaporan && a.namaCustomer === x.namaCustomer)) { lewati(`aging ${x.namaCustomer}`); return; }
    tambah('aging', {
      id: uuid(), ptId: x.ptId, tanggalLaporan: x.tanggalLaporan, namaCustomer: x.namaCustomer, belumJt: x.belumJt ?? 0, h1_30: x.h1_30 ?? 0,
      h31_60: x.h31_60 ?? 0, h61_90: x.h61_90 ?? 0, h90Lebih: x.h90Lebih ?? 0, umurTertua: x.umurTertua ?? 0,
    });
  });

  // ---- saldo antarperusahaan ----
  (p.icSaldo ?? []).forEach((x, i) => {
    wajibPt(x.ptId, `icSaldo[${i}].ptId`);
    const lid = lawanId(x.lawan, `icSaldo[${i}].lawan`);
    if (semua('icSaldo').some((s) => s.ptId === x.ptId && s.lawanId === lid && s.tanggal === x.tanggal)) { lewati(`saldo antarperusahaan ${x.tanggal}`); return; }
    tambah('icSaldo', { id: uuid(), ptId: x.ptId, lawanId: lid, tanggal: x.tanggal, saldo: x.saldo, sumber: x.sumber ?? 'paket impor awal' });
  });

  // ---- pengaturan ----
  (p.pengaturan ?? []).forEach((x, i) => {
    wajibPt(x.ptId, `pengaturan[${i}].ptId`);
    if (semua('pengaturan').some((s) => s.kunci === x.kunci && s.ptId === (x.ptId ?? null))) { lewati(`pengaturan ${x.kunci}`); return; }
    tambah('pengaturan', { kunci: x.kunci, ptId: x.ptId ?? null, nilai: x.nilai });
  });

  // ---- komit: hanya menambah di akhir ----
  for (const k of Object.keys(baru) as (keyof typeof baru)[]) (isi[k] as unknown[]).push(...baru[k]);
  return { ditambah, peringatan };
}

// ---------------------------------------------------------------- templat & XLSX
const KOLOM: Record<(typeof BAGIAN)[number], string[]> = {
  pt: ['id', 'nama', 'saldoMinimum'],
  lawan: ['kode', 'ptId', 'nama', 'jenis', 'ptGrupId'],
  rekening: ['kode', 'ptId', 'bank', 'namaTampil', 'akhiran'],
  saldoAwal: ['rekening', 'tanggal', 'saldo', 'status', 'sumber'],
  kategori: ['ptId', 'kode', 'nama', 'arah', 'kelompok', 'prioritas', 'lawan', 'pemilikBaris'],
  fasilitas: ['kode', 'ptId', 'jenis', 'nama', 'plafon', 'saldo', 'saldoTanggal', 'bungaBps', 'mulai', 'tenorBulan', 'keyakinanJadwal', 'covenantDscrX100', 'lawan'],
  jadwalFasilitas: ['fasilitas', 'tanggal', 'pokok', 'bunga', 'keyakinan'],
  sel: ['ptId', 'kategori', 'minggu', 'nilai', 'rendah', 'tinggi', 'keyakinan', 'asal', 'usdSen', 'kursX100', 'catatan'],
  driver: ['ptId', 'kode', 'parameter'],
  aging: ['ptId', 'tanggalLaporan', 'namaCustomer', 'belumJt', 'h1_30', 'h31_60', 'h61_90', 'h90Lebih', 'umurTertua'],
  icSaldo: ['ptId', 'lawan', 'tanggal', 'saldo', 'sumber'],
  pengaturan: ['kunci', 'ptId', 'nilai'],
};
const KOLOM_JSON = new Set(['parameter', 'nilai']);

/** Contoh REKAAN kecil — bukan angka asli. Semua tanggal Senin W1 = 2026-12-07. */
export function templatPaket(): PaketAwal {
  return {
    versi: 1,
    dibuat: '2026-12-01',
    catatan: 'Contoh REKAAN: ganti seluruh isi dengan data sebenarnya di laptop Pemilik. Jangan menaruh berkas angka asli di repo.',
    pt: [{ id: 'CONTOH', nama: 'PT Contoh (REKAAN)', saldoMinimum: 100_000_000 }],
    lawan: [{ kode: 'L1', ptId: 'CONTOH', nama: 'Customer Contoh Satu (REKAAN)', jenis: 'customer' }],
    rekening: [{ kode: 'R1', ptId: 'CONTOH', bank: 'BCA', namaTampil: 'BCA operasional Contoh (REKAAN)', akhiran: '0000' }],
    saldoAwal: [{ rekening: 'R1', tanggal: '2026-12-07', saldo: 500_000_000, status: 'perkiraan', sumber: 'REKAAN' }],
    kategori: [
      { ptId: 'CONTOH', kode: 'JUAL', nama: 'Penerimaan penjualan', arah: 'masuk', kelompok: 'penerimaan', prioritas: 50, lawan: 'L1' },
      { ptId: 'CONTOH', kode: 'GAJI', nama: 'Gaji karyawan', arah: 'keluar', kelompok: 'gaji', prioritas: 10 },
    ],
    fasilitas: [{ kode: 'F1', ptId: 'CONTOH', jenis: 'bank_kmk', nama: 'KMK Contoh (REKAAN)', plafon: 800_000_000, saldo: 600_000_000, saldoTanggal: '2026-12-07', bungaBps: 900, keyakinanJadwal: 'C' }],
    sel: [
      { ptId: 'CONTOH', kategori: 'JUAL', minggu: '2026-12-07', nilai: 300_000_000, keyakinan: 'B', asal: 'tebakan' },
      { ptId: 'CONTOH', kategori: 'JUAL', minggu: '2026-12-14', nilai: 320_000_000, keyakinan: 'B', asal: 'tebakan' },
      { ptId: 'CONTOH', kategori: 'GAJI', minggu: '2026-12-07', nilai: 120_000_000, keyakinan: 'A', asal: 'kontrak' },
    ],
  };
}

const PETUNJUK = [
  'Petunjuk paket impor awal (templat berisi contoh REKAAN; ganti dengan data sebenarnya di laptop Pemilik).',
  'Lembar "info": versi harus 1; dibuat dan catatan boleh dikosongkan.',
  'Setiap lembar lain = satu bagian paket. Nama lembar dan judul kolom (baris 1) jangan diubah. Hapus baris contoh sebelum mengisi.',
  'Rupiah = bilangan bulat tanpa titik/koma/pecahan. Tanggal = teks YYYY-MM-DD. Kolom "minggu" pada lembar sel harus hari Senin.',
  'Id PT: 2-12 huruf kapital, bukan PUSAT. Kolom "kode" dipakai sebagai rujukan antarlembar (rekening, lawan, fasilitas).',
  'Kolom "parameter" (lembar driver) dan "nilai" (lembar pengaturan) berisi JSON.',
  'Pengimpor hanya MENAMBAH. Baris yang sudah ada dilewati. Sel Dana Pusat dan sel keluar ke pihak terkait/PT grup ditolak (perlu persetujuan Pemilik di aplikasi).',
  'Lembar yang tidak dipakai boleh dihapus. Berkas angka asli hanya disimpan di laptop Pemilik, tidak boleh masuk repo.',
];

export async function templatXlsx(): Promise<Uint8Array> {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  const t = templatPaket() as unknown as Record<string, unknown>;
  const ph = wb.addWorksheet('petunjuk');
  ph.getColumn(1).width = 120;
  for (const baris of PETUNJUK) ph.addRow([baris]);
  const info = wb.addWorksheet('info');
  info.addRow(['versi', 'dibuat', 'catatan']);
  info.addRow([t.versi, t.dibuat ?? null, t.catatan ?? null]);
  for (const nama of BAGIAN) {
    const ws = wb.addWorksheet(nama);
    const kolom = KOLOM[nama];
    ws.addRow(kolom);
    ws.getRow(1).font = { bold: true };
    kolom.forEach((_, i) => { ws.getColumn(i + 1).width = 18; });
    for (const b of (t[nama] as Record<string, unknown>[] | undefined) ?? []) {
      ws.addRow(kolom.map((k) => {
        const v = b[k];
        if (v === undefined || v === null) return null;
        return KOLOM_JSON.has(k) && typeof v === 'object' ? JSON.stringify(v) : (v as string | number);
      }));
    }
  }
  const buf = await wb.xlsx.writeBuffer();
  return new Uint8Array(buf as ArrayBuffer);
}

function nilaiSel(v: unknown): unknown {
  if (v === null || v === undefined) return undefined;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    const o = v as { result?: unknown; richText?: { text: string }[]; text?: unknown };
    if (o.richText) return o.richText.map((r) => r.text).join('');
    if ('result' in o) return nilaiSel(o.result);
    if (typeof o.text === 'string') return o.text;
    return undefined;
  }
  if (typeof v === 'string') { const s = v.trim(); return s === '' ? undefined : s; }
  return v;
}

export async function paketDariXlsx(isi: Uint8Array): Promise<unknown> {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(isi as unknown as ArrayBuffer);
  const paket: Record<string, unknown> = {};
  wb.eachSheet((ws) => {
    const nama = ws.name;
    const judul: string[] = [];
    ws.getRow(1).eachCell({ includeEmpty: false }, (c, i) => { judul[i - 1] = String(nilaiSel(c.value) ?? ''); });
    if (nama === 'info') {
      const r = ws.getRow(2);
      judul.forEach((k, i) => {
        const v = nilaiSel(r.getCell(i + 1).value);
        if (k && v !== undefined) paket[k] = v;
      });
      return;
    }
    if (!(BAGIAN as readonly string[]).includes(nama)) return;
    const daftar: Record<string, unknown>[] = [];
    ws.eachRow({ includeEmpty: false }, (row, n) => {
      if (n === 1) return;
      const o: Record<string, unknown> = {};
      judul.forEach((k, i) => {
        if (!k) return;
        let v = nilaiSel(row.getCell(i + 1).value);
        if (v === undefined) return;
        if (KOLOM_JSON.has(k) && typeof v === 'string') { try { v = JSON.parse(v); } catch { /* biarkan teks; validasi akan menolak */ } }
        o[k] = v;
      });
      if (Object.keys(o).length) daftar.push(o);
    });
    if (daftar.length) paket[nama] = daftar;
  });
  return paket;
}
