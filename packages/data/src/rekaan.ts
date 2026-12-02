/**
 * Data REKAAN Kas Grup: seluruh nama, angka, dan rekening dikarang (PRNG berbenih), tidak ada data asli.
 * Dipakai demo, seed.sql, dan uji. Deterministik: dua panggilan menghasilkan isi yang sama persis.
 *
 * Gambaran bisnis yang dibangun (hari ini = Senin 7 Des 2026 = W1):
 *  - GJP: saldo ±0,6 M, saldo minimum 400 jt, piutang besar, bunga KMK + cicilan KI + gaji, modal kerja terikat
 *    termin customer -> kas turun di bawah minimum (merah) bila tanpa Dana Pusat.
 *  - Winata: margin telur tipis setelah pakan; pita keyakinan B membuat lintasan pesimis menembus minimum.
 *  - Gastron: pokok bank mulai Jan 2027 padahal marjin gas hampir nol -> merah.
 */
import {
  daftarMinggu, driverGJP, driverGastron, driverWinata, jadwalKeMinggu, jadwalPokokTetap, sidikMutasi, tambahBulan,
  tambahHari, driverKeSel,
  type HasilDriver, type Keyakinan, type ParamGJP, type ParamGastron, type ParamWinata, type Tanggal,
} from '@kas/engine';
import type {
  Anggota, AgingRow, AturanCocokRow, Driver, Fasilitas, GerbangRow, IcSaldo, Impor, IsiData, JadwalFasilitas, Kategori,
  KunciMinggu, Lawan, MutasiRow, PekerjaanRow, PencairanRow, PeristiwaPencairan, PersetujuanTerkait, Pengaturan, PT,
  Rekening, SaldoAwal, Sel, VersiRencana,
} from './model';

export const HARI_DEMO = '2026-12-07'; // "hari ini" data demo (Senin W1)
export const W1_DEMO = '2026-12-07';

export const ID_PENGGUNA = {
  pemilik: '00000000-0000-4000-8000-000000000001',
  kontroler: '00000000-0000-4000-8000-000000000002',
  keuGJP: '00000000-0000-4000-8000-000000000003',
  keuWinata: '00000000-0000-4000-8000-000000000004',
  keuGastron: '00000000-0000-4000-8000-000000000005',
  pengamatGJP: '00000000-0000-4000-8000-000000000006',
};

const SEMUA_PT = ['GJP', 'WINATA', 'GASTRON'] as const;
const W1_ARSIP = ['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30'] as const;
/** Seberapa optimis versi arsip ke-i pada penerimaan (lihat parameterVersi). */
const OPTIMIS = [0.14, 0.11, 0.08, 0.05] as const;
const KODE_TEBAKAN = new Set(['TERIMA_PIUTANG_LAMA', 'JUAL_ASET_LAMA', 'TEBAKAN_DEPOSIT_KEMBALI']);

function mulberry32(a: number): () => number {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Daftar register pekerjaan awal (salinan bagian 6 docs/PROMPT-MULAI.md; bukan angka/nama asli). */
export const REGISTER_AWAL: Record<'GJP' | 'WINATA' | 'GASTRON' | 'GRUP', string[]> = {
  GJP: [
    'Rekening koran terbaru semua rekening (saldo awal masih TB Juni)',
    'Aging AR per customer dari Accurate; tagih piutang lama customer besar',
    'Bukti pelunasan OCBC dan asal dana pelunasannya (RS-01, RS-07)',
    'Perjanjian dan jadwal BNI KI dan KMK (RS-03)',
    'Jadwal cicilan per kontrak leasing (RS-15, TBC-84)',
    'Konfirmasi saldo dan perjanjian tiap pihak terkait (TBC-63 s.d. 68), termasuk pembalikan salah satu pihak terkait',
    'Rekon GJP-Gastron (selisih dua sisi) dan reklasifikasi piutang Winata dari dagang ke pihak terkait (RS-06, RS-12)',
    'Status tanah yang naik di 2026 (RS-08, TBC-67)',
    'Termin peternak sebenarnya (TBC-02), batas uang muka peternak (TBC-41), batas kredit customer (TBC-56), saldo minimum (TBC-62), register pembayaran rutin (TBC-80)',
    'Selisih laba Jan-Jun TB vs laporan manajemen; biaya angkut 2026 yang nol di TB (RS-14); volume kg tidak tercatat (RS-16)',
    'Posisi pajak dengan konsultan (TBC-61, 85)',
  ],
  WINATA: [
    'Rekening koran terbaru; rekonsiliasi bank yang belum pernah dibuat',
    'Penjelasan margin Juni yang anjlok (RS-02); opname telur (RS-05)',
    'Jadwal pokok Mandiri KI dan status KMK (RS-10)',
    'Perjanjian, bunga, jatuh tempo pinjaman dua pemegang saham (RS-07, 08, 09)',
    'Termin dan kontrak harga pakan dua pemasok (TBC-03); stok pengaman',
    'Rencana afkir dan isi ulang per flok, pullet vs DOC dan harganya (TBC-21, 22, 24, 25)',
    'Posisi pajak (RS-16); isi akun "Investasi" (RS-14)',
    'Batas kredit dan termin per customer; saldo minimum',
  ],
  GASTRON: [
    'Rekening koran terbaru',
    'Status bridge pemegang saham (masih terutang atau tidak) karena tranche investor batal',
    'Status covenant DSCR Bank Mandiri dan permohonan waiver',
    'Jadwal cicilan dan wording covenant sebenarnya',
    'Deposit jalur gas yang bisa ditarik kembali bila jalur tidak dipakai',
    'Rencana usaha tanpa stasiun kompresor (rencana lama bergantung pada dana investor yang batal)',
    'Siapa pemegang keputusan di Gastron untuk pencairan dari Dana Pusat (Pemilik tidak tercatat sebagai pemegang saham)',
    'Rekon Gastron-GJP',
  ],
  GRUP: [
    'Bentuk hukum tiap pencairan Dana Pusat (perjanjian pinjaman/setoran) dan siapa yang menandatangani di tiap PT',
  ],
};

export function buatRekaan(): IsiData {
  const acak = mulberry32(20261207);
  const int = (a: number, b: number) => a + Math.floor(acak() * (b - a + 1));
  /** Nilai sekitar target (±spread), bukan angka bulat. */
  const sekitar = (target: number, spread = 0.07) => Math.round(target * (1 - spread + 2 * spread * acak()));
  let cacah = 0;
  const uid = (awalan: string) => `${awalan}0000000-0000-4000-8000-${String(++cacah).padStart(12, '0')}`;
  const pilih = <T,>(a: readonly T[]): T => a[Math.floor(acak() * a.length)]!;
  /** Pecah total jadi n bagian acak yang jumlahnya persis total (bagian terakhir menyerap sisa). */
  const pecah = (total: number, n: number): number[] => {
    const bobot = Array.from({ length: n }, () => 0.5 + acak());
    const s = bobot.reduce((x, y) => x + y, 0);
    const hasil: number[] = [];
    let sisa = total;
    for (let i = 0; i < n - 1; i++) { const v = Math.round((total * bobot[i]!) / s); hasil.push(v); sisa -= v; }
    hasil.push(sisa);
    return hasil;
  };

  // ---------------- PT, anggota, pengaturan ----------------
  const pt: PT[] = [
    { id: 'GJP', nama: 'GJP (REKAAN)', saldoMinimum: 400_000_000, saldoMinimumOtomatis: false, urutan: 1 },
    { id: 'WINATA', nama: 'Winata (REKAAN)', saldoMinimum: 250_000_000, saldoMinimumOtomatis: false, urutan: 2 },
    { id: 'GASTRON', nama: 'Gastron (REKAAN)', saldoMinimum: 150_000_000, saldoMinimumOtomatis: false, urutan: 3 },
  ];
  const A = ID_PENGGUNA;
  const anggota: Anggota[] = [
    { userId: A.pemilik, nama: 'Pemilik REKAAN', email: 'pemilik@contoh.test', peran: 'pemilik', aktif: true, ptIds: [...SEMUA_PT] },
    { userId: A.kontroler, nama: 'Kontroler REKAAN', email: 'kontroler@contoh.test', peran: 'kontroler', aktif: true, ptIds: [...SEMUA_PT] },
    { userId: A.keuGJP, nama: 'Keuangan GJP REKAAN', email: 'keuangan.gjp@contoh.test', peran: 'keuangan_pt', aktif: true, ptIds: ['GJP'] },
    { userId: A.keuWinata, nama: 'Keuangan Winata REKAAN', email: 'keuangan.winata@contoh.test', peran: 'keuangan_pt', aktif: true, ptIds: ['WINATA'] },
    { userId: A.keuGastron, nama: 'Keuangan Gastron REKAAN', email: 'keuangan.gastron@contoh.test', peran: 'keuangan_pt', aktif: true, ptIds: ['GASTRON'] },
    { userId: A.pengamatGJP, nama: 'Pengamat GJP REKAAN', email: 'pengamat.gjp@contoh.test', peran: 'pengamat', aktif: true, ptIds: ['GJP'] },
  ];
  const pengaturan: Pengaturan[] = [
    { kunci: 'w1', ptId: null, nilai: W1_DEMO },
    { kunci: 'ambang_aging_hari', ptId: 'GJP', nilai: 21 },
    { kunci: 'ambang_aging_hari', ptId: 'WINATA', nilai: 14 },
    { kunci: 'ambang_aging_hari', ptId: 'GASTRON', nilai: 21 },
  ];

  // ---------------- lawan ----------------
  const lawan: Lawan[] = [];
  const tambahLawan = (ptId: string | null, nama: string, jenis: Lawan['jenis'], ptGrupId: string | null = null): Lawan => {
    const l: Lawan = { id: uid('1'), ptId, nama, jenis, ptGrupId };
    lawan.push(l);
    return l;
  };
  const pusat = tambahLawan(null, 'Dana Pusat', 'pusat');
  const ptGrup = {
    GJP_Gastron: tambahLawan('GJP', 'Gastron (grup)', 'pt_grup', 'GASTRON'),
    GJP_Winata: tambahLawan('GJP', 'Winata (grup)', 'pt_grup', 'WINATA'),
    Winata_GJP: tambahLawan('WINATA', 'GJP (grup)', 'pt_grup', 'GJP'),
    Gastron_GJP: tambahLawan('GASTRON', 'GJP (grup)', 'pt_grup', 'GJP'),
  };
  const sinar = tambahLawan(null, 'PT Sinar Kenari REKAAN', 'pihak_terkait');
  const tigaBintang = tambahLawan(null, 'CV Tiga Bintang REKAAN', 'pihak_terkait');
  const lembah = tambahLawan(null, 'Koperasi Lembah REKAAN', 'pihak_terkait');
  const bank1 = tambahLawan(null, 'Bank Mitra Satu (REKAAN)', 'bank');
  const bank2 = tambahLawan(null, 'Bank Mitra Dua (REKAAN)', 'bank');
  const bank3 = tambahLawan(null, 'Bank Mitra Tiga (REKAAN)', 'bank');
  const leasingL = tambahLawan('GJP', 'Leasing Kendaraan Contoh (REKAAN)', 'lainnya');
  const psA = tambahLawan('WINATA', 'Pemegang Saham Satu (REKAAN)', 'lainnya');
  const psB = tambahLawan('WINATA', 'Pemegang Saham Dua (REKAAN)', 'lainnya');
  const cGJP = ['RPA Contoh Satu', 'RPA Contoh Dua', 'Pengepul Rekaan Dua', 'Pedagang Pasar Rekaan', 'RPA Contoh Tiga', 'Pengepul Rekaan Satu']
    .map((n) => tambahLawan('GJP', `${n} (REKAAN)`, 'customer'));
  const cWinata = ['Agen Telur Rekaan', 'Bakul Telur Rekaan Dua', 'Toko Grosir Rekaan', 'Agen Telur Rekaan Tiga', 'Warung Besar Rekaan']
    .map((n) => tambahLawan('WINATA', `${n} (REKAAN)`, 'customer'));
  const cGastron = ['Pabrik Keramik Rekaan', 'Pabrik Kaca Rekaan'].map((n) => tambahLawan('GASTRON', `${n} (REKAAN)`, 'customer'));
  const pemasokPakan = ['Pemasok Pakan Rekaan Satu', 'Pemasok Pakan Rekaan Dua'].map((n) => tambahLawan('WINATA', `${n} (REKAAN)`, 'pemasok'));
  const stasiunGas = tambahLawan('GASTRON', 'Stasiun Gas Rekaan (REKAAN)', 'pemasok');
  void pemasokPakan; void stasiunGas; void cGastron[1];

  // ---------------- rekening & saldo awal ----------------
  const rekening: Rekening[] = [];
  const tambahRek = (ptId: string, bank: Rekening['bank'], nama: string): Rekening => {
    const r: Rekening = { id: uid('2'), ptId, bank, namaTampil: `${nama} (REKAAN)`, akhiran: bank === 'KAS' ? null : String(int(1000, 9999)), aktif: true };
    rekening.push(r);
    return r;
  };
  const rGJP = {
    bca: tambahRek('GJP', 'BCA', 'BCA operasional GJP'),
    bni: tambahRek('GJP', 'BNI', 'BNI GJP'),
    mandiri: tambahRek('GJP', 'MANDIRI', 'Mandiri GJP'),
    ocbc: tambahRek('GJP', 'OCBC', 'OCBC GJP'),
    kas: tambahRek('GJP', 'KAS', 'Kas kecil GJP'),
  };
  const rWin = {
    mandiri: tambahRek('WINATA', 'MANDIRI', 'Mandiri Winata'),
    bni: tambahRek('WINATA', 'BNI', 'BNI Winata'),
    kas: tambahRek('WINATA', 'KAS', 'Kas kandang Winata'),
  };
  const rGas = {
    mandiri: tambahRek('GASTRON', 'MANDIRI', 'Mandiri Gastron'),
    bca: tambahRek('GASTRON', 'BCA', 'BCA Gastron'),
  };

  const impor: Impor[] = [];
  const tambahImpor = (ptId: string, bank: string): string => {
    const id = uid('3');
    impor.push({ id, ptId, jenis: 'rekening_koran', bank, namaBerkas: `rekaan-${bank.toLowerCase()}-2026-12-05.csv`, ringkasan: { catatan: 'REKAAN', periode: '2026-11-09..2026-12-05' }, waktu: '2026-12-05T10:15:00+07:00' });
    return id;
  };
  const iBcaGJP = tambahImpor('GJP', 'BCA');
  const iBniGJP = tambahImpor('GJP', 'BNI');
  const iMandiriWin = tambahImpor('WINATA', 'MANDIRI');
  const iMandiriGas = tambahImpor('GASTRON', 'MANDIRI');
  const imporRek = new Map<string, string>([[rGJP.bca.id, iBcaGJP], [rGJP.bni.id, iBniGJP], [rWin.mandiri.id, iMandiriWin], [rGas.mandiri.id, iMandiriGas]]);

  const saldoAwal: SaldoAwal[] = [];
  const tambahSaldo = (r: Rekening, target: number, segar: boolean) => {
    saldoAwal.push({
      id: uid('4'), ptId: r.ptId, rekeningId: r.id, tanggal: segar ? '2026-12-05' : '2026-06-30', saldo: sekitar(target, 0.06),
      status: segar ? 'rekening_koran' : 'tb', sumber: segar ? 'impor rekening koran REKAAN' : 'TB Juni REKAAN', imporId: segar ? (imporRek.get(r.id) ?? null) : null,
    });
  };
  // Total GJP ±0,6 M; Winata ±0,4 M; Gastron ±0,3 M.
  tambahSaldo(rGJP.bca, 241_000_000, true); tambahSaldo(rGJP.bni, 152_000_000, true);
  tambahSaldo(rGJP.mandiri, 118_000_000, false); tambahSaldo(rGJP.ocbc, 68_000_000, false); tambahSaldo(rGJP.kas, 21_000_000, false);
  tambahSaldo(rWin.mandiri, 236_000_000, true); tambahSaldo(rWin.bni, 131_000_000, false); tambahSaldo(rWin.kas, 33_000_000, false);
  tambahSaldo(rGas.mandiri, 187_000_000, true); tambahSaldo(rGas.bca, 113_000_000, false);

  // ---------------- aging (dulu: piutang awal driver mengikuti total aging) ----------------
  const aging: AgingRow[] = [];
  const tambahAging = (ptId: string, tgl: Tanggal, nama: string, total: number, umur: number) => {
    // Sebaran ember sesuai umur tertua.
    const belumJt = Math.round(total * (0.28 + 0.1 * acak()));
    let sisa = total - belumJt;
    let h1 = 0, h31 = 0, h61 = 0, h90 = 0;
    if (umur <= 30) h1 = sisa;
    else if (umur <= 60) { h31 = Math.round(sisa * (0.22 + 0.2 * acak())); h1 = sisa - h31; }
    else if (umur <= 90) { h61 = Math.round(sisa * 0.2); h31 = Math.round(sisa * 0.3); h1 = sisa - h61 - h31; }
    else { h90 = Math.round(sisa * 0.2); h61 = Math.round(sisa * 0.2); h31 = Math.round(sisa * 0.2); h1 = sisa - h90 - h61 - h31; }
    sisa = 0;
    aging.push({ id: uid('5'), ptId, tanggalLaporan: tgl, namaCustomer: nama, belumJt, h1_30: h1, h31_60: h31, h61_90: h61, h90Lebih: h90, umurTertua: umur });
  };
  const umurGJP = [34, 27, 17, 12, 8];
  const targetGJP = [610_000_000, 497_000_000, 413_000_000, 281_000_000, 204_000_000];
  cGJP.slice(0, 5).forEach((c, i) => tambahAging('GJP', '2026-12-04', c.nama, sekitar(targetGJP[i]!, 0.05), umurGJP[i]!));
  const umurWin = [11, 16, 9];
  const targetWin = [214_000_000, 163_000_000, 118_000_000];
  cWinata.slice(0, 3).forEach((c, i) => tambahAging('WINATA', '2026-11-20', c.nama, sekitar(targetWin[i]!, 0.05), umurWin[i]!));
  tambahAging('GASTRON', '2026-12-05', cGastron[0]!.nama, sekitar(1_184_000_000, 0.04), 12);
  const totalAging = (p: string) => aging.filter((a) => a.ptId === p).reduce((s, a) => s + a.belumJt + a.h1_30 + a.h31_60 + a.h61_90 + a.h90Lebih, 0);

  // ---------------- fasilitas & jadwal ----------------
  const fasilitas: Fasilitas[] = [];
  const jadwal: JadwalFasilitas[] = [];
  const tambahFas = (f: Omit<Fasilitas, 'id' | 'pencairanId'>): Fasilitas => {
    const x: Fasilitas = { ...f, id: uid('6'), pencairanId: null };
    fasilitas.push(x);
    return x;
  };
  const jadwalBunga = (f: Fasilitas, awal: Tanggal, kali: number, kyn: Keyakinan) => {
    for (let i = 0; i < kali; i++) {
      jadwal.push({ fasilitasId: f.id, ptId: f.ptId, tanggal: tambahBulan(awal, i), pokok: 0, bunga: Math.round((f.saldo * f.bungaBps) / 120000), keyakinan: kyn });
    }
  };
  const jadwalPokok = (f: Fasilitas, awal: Tanggal, tenor: number, kyn: Keyakinan) => {
    for (const a of jadwalPokokTetap({ saldo: f.saldo, bungaBps: f.bungaBps, bayarPertama: awal, tenorBulan: tenor })) {
      jadwal.push({ fasilitasId: f.id, ptId: f.ptId, tanggal: a.tanggal, pokok: a.pokok, bunga: a.bunga, keyakinan: kyn });
    }
  };
  const fKMK = tambahFas({ ptId: 'GJP', lawanId: bank1.id, jenis: 'bank_kmk', nama: 'KMK Bank Mitra Satu (REKAAN)', plafon: 6_350_000_000, saldo: sekitar(5_126_000_000, 0.02), saldoTanggal: '2026-06-30', bungaBps: 1175, mulai: '2024-03-04', tenorBulan: 12, keyakinanJadwal: 'B', covenantDscrX100: null, catatan: 'REKAAN: bunga bulanan, jadwal 13 minggu' });
  jadwalBunga(fKMK, '2026-11-28', 5, 'B');
  const fKI = tambahFas({ ptId: 'GJP', lawanId: bank2.id, jenis: 'bank_ki', nama: 'KI Bank Mitra Dua (REKAAN)', plafon: 3_200_000_000, saldo: sekitar(2_418_000_000, 0.02), saldoTanggal: '2026-06-30', bungaBps: 1050, mulai: '2025-05-26', tenorBulan: 36, keyakinanJadwal: 'B', covenantDscrX100: null, catatan: 'REKAAN: pokok tetap bulanan' });
  jadwalPokok(fKI, '2026-11-26', 36, 'B');
  const fLeasing = tambahFas({ ptId: 'GJP', lawanId: leasingL.id, jenis: 'leasing', nama: 'Leasing kendaraan (REKAAN)', plafon: null, saldo: sekitar(868_000_000, 0.03), saldoTanggal: '2026-06-30', bungaBps: 960, mulai: null, tenorBulan: null, keyakinanJadwal: 'C', covenantDscrX100: null, catatan: 'REKAAN: jadwal per kontrak belum ada' });
  const fWinKI = tambahFas({ ptId: 'WINATA', lawanId: bank3.id, jenis: 'bank_ki', nama: 'KI Bank Mitra Tiga (REKAAN)', plafon: 5_200_000_000, saldo: sekitar(4_087_000_000, 0.02), saldoTanggal: '2026-06-30', bungaBps: 1025, mulai: null, tenorBulan: null, keyakinanJadwal: 'C', covenantDscrX100: null, catatan: 'REKAAN: jadwal pokok belum diketahui, hanya bunga' });
  jadwalBunga(fWinKI, '2026-11-25', 5, 'C');
  const fPSA = tambahFas({ ptId: 'WINATA', lawanId: psA.id, jenis: 'pemegang_saham', nama: 'Pinjaman pemegang saham satu (REKAAN)', plafon: null, saldo: sekitar(6_912_000_000, 0.02), saldoTanggal: '2026-06-30', bungaBps: 0, mulai: null, tenorBulan: null, keyakinanJadwal: 'C', covenantDscrX100: null, catatan: 'REKAAN: tanpa perjanjian' });
  const fPSB = tambahFas({ ptId: 'WINATA', lawanId: psB.id, jenis: 'pemegang_saham', nama: 'Pinjaman pemegang saham dua (REKAAN)', plafon: null, saldo: sekitar(3_377_000_000, 0.02), saldoTanggal: '2026-06-30', bungaBps: 0, mulai: null, tenorBulan: null, keyakinanJadwal: 'C', covenantDscrX100: null, catatan: 'REKAAN: tanpa perjanjian' });
  const fMandiri = tambahFas({ ptId: 'GASTRON', lawanId: bank1.id, jenis: 'bank_ki', nama: 'KI Bank Mitra Satu Gastron (REKAAN)', plafon: 9_000_000_000, saldo: sekitar(7_846_000_000, 0.02), saldoTanggal: '2026-08-31', bungaBps: 1125, mulai: '2024-09-02', tenorBulan: 60, keyakinanJadwal: 'B', covenantDscrX100: 120, catatan: 'REKAAN: pokok mulai Jan 2027' });
  jadwalBunga(fMandiri, '2026-11-28', 2, 'B');
  jadwalPokok(fMandiri, '2027-01-28', 60, 'B');

  // ---------------- kategori ----------------
  const kategori: Kategori[] = [];
  const urutan: Record<string, number> = {};
  const kat = (ptId: string, kode: string, nama: string, arah: Kategori['arah'], kelompok: Kategori['kelompok'], prioritas: number,
    opsi: { lawan?: Lawan; fas?: Fasilitas; pemilik?: string | null } = {}): Kategori => {
    urutan[ptId] = (urutan[ptId] ?? 0) + 1;
    const k: Kategori = {
      id: uid('7'), ptId, kode, nama, arah, kelompok, prioritas, lawanId: opsi.lawan?.id ?? null, fasilitasId: opsi.fas?.id ?? null,
      pemilikBaris: opsi.pemilik === undefined ? null : opsi.pemilik, urutan: urutan[ptId]!, aktif: true,
    };
    kategori.push(k);
    return k;
  };
  const cicilan = (ptId: string, sufiks: string, nama: string, f: Fasilitas, prPokok: number, prBunga: number, pemilik: string | null) => {
    kat(ptId, `POKOK_${sufiks}`, `Pokok ${nama}`, 'keluar', 'cicilan_pokok', prPokok, { fas: f, lawan: f.lawanId ? lawan.find((l) => l.id === f.lawanId) : undefined, pemilik });
    kat(ptId, `BUNGA_${sufiks}`, `Bunga ${nama}`, 'keluar', 'cicilan_bunga', prBunga, { fas: f, lawan: f.lawanId ? lawan.find((l) => l.id === f.lawanId) : undefined, pemilik });
  };
  const danaPusat = (ptId: string) => {
    kat(ptId, 'DANA_PUSAT_MASUK', 'Masuk dari Dana Pusat', 'masuk', 'dana_pusat_masuk', 0, { lawan: pusat, pemilik: 'Pemilik' });
    kat(ptId, 'DANA_PUSAT_KEMBALI', 'Kembali ke Dana Pusat', 'keluar', 'dana_pusat_kembali', 95, { lawan: pusat, pemilik: 'Pemilik' });
  };
  // GJP
  const KG = 'Keuangan GJP';
  kat('GJP', 'TERIMA_CUSTOMER', 'Terima dari customer', 'masuk', 'penerimaan', 0, { pemilik: KG });
  kat('GJP', 'TERIMA_PIUTANG_LAMA', 'Penerimaan piutang lama', 'masuk', 'penerimaan', 0, { pemilik: 'Pemilik' });
  kat('GJP', 'BELI_PETERNAK', 'Beli ayam dari peternak', 'keluar', 'pembelian_utama', 5, { pemilik: KG });
  kat('GJP', 'UANG_JALAN', 'Uang jalan trip', 'keluar', 'uang_jalan', 6, { pemilik: KG });
  kat('GJP', 'GAJI', 'Gaji karyawan', 'keluar', 'gaji', 10, { pemilik: KG });
  cicilan('GJP', 'KMK', 'KMK', fKMK, 20, 20, KG);
  cicilan('GJP', 'KI', 'KI', fKI, 20, 20, KG);
  cicilan('GJP', 'LEASING', 'leasing kendaraan', fLeasing, 20, 20, null);
  kat('GJP', 'BIAYA_TETAP', 'Biaya tetap', 'keluar', 'biaya_tetap', 40, { pemilik: KG });
  kat('GJP', 'PAJAK', 'Pajak', 'keluar', 'pajak', 40, { pemilik: null });
  const icSinarGJP = kat('GJP', 'IC_SINAR_KENARI', 'Keluar ke PT Sinar Kenari REKAAN', 'keluar', 'antarperusahaan', 90, { lawan: sinar, pemilik: 'Pemilik' });
  const icTigaGJP = kat('GJP', 'IC_TIGA_BINTANG', 'Keluar ke CV Tiga Bintang REKAAN', 'keluar', 'antarperusahaan', 90, { lawan: tigaBintang, pemilik: 'Pemilik' });
  kat('GJP', 'IC_KOPERASI_LEMBAH', 'Keluar ke Koperasi Lembah REKAAN', 'keluar', 'antarperusahaan', 90, { lawan: lembah, pemilik: 'Pemilik' });
  kat('GJP', 'IC_GASTRON_KELUAR', 'Keluar ke Gastron (grup)', 'keluar', 'antarperusahaan', 90, { lawan: ptGrup.GJP_Gastron, pemilik: 'Pemilik' });
  kat('GJP', 'IC_GASTRON_MASUK', 'Masuk dari Gastron (grup)', 'masuk', 'antarperusahaan', 90, { lawan: ptGrup.GJP_Gastron, pemilik: 'Pemilik' });
  kat('GJP', 'IC_WINATA_KELUAR', 'Keluar ke Winata (grup)', 'keluar', 'antarperusahaan', 90, { lawan: ptGrup.GJP_Winata, pemilik: 'Pemilik' });
  kat('GJP', 'IC_WINATA_MASUK', 'Masuk dari Winata (grup)', 'masuk', 'antarperusahaan', 90, { lawan: ptGrup.GJP_Winata, pemilik: 'Pemilik' });
  danaPusat('GJP');
  // Winata
  const KW = 'Keuangan Winata';
  kat('WINATA', 'TERIMA_TELUR', 'Terima penjualan telur', 'masuk', 'penerimaan', 0, { pemilik: KW });
  kat('WINATA', 'TERIMA_AFKIR', 'Terima penjualan ayam afkir', 'masuk', 'penerimaan', 0, { pemilik: KW });
  kat('WINATA', 'JUAL_ASET_LAMA', 'Penjualan aset tak terpakai', 'masuk', 'lainnya', 0, { pemilik: 'Pemilik' });
  kat('WINATA', 'BELI_PAKAN', 'Beli pakan', 'keluar', 'pembelian_utama', 10, { pemilik: KW });
  kat('WINATA', 'GAJI', 'Gaji karyawan', 'keluar', 'gaji', 10, { pemilik: KW });
  cicilan('WINATA', 'KI', 'KI', fWinKI, 20, 20, KW);
  kat('WINATA', 'OBAT_VAKSIN', 'Obat dan vaksin', 'keluar', 'lainnya', 30, { pemilik: KW });
  kat('WINATA', 'BIAYA_TETAP', 'Biaya tetap kandang', 'keluar', 'biaya_tetap', 30, { pemilik: KW });
  kat('WINATA', 'PAJAK', 'Pajak', 'keluar', 'pajak', 30, { pemilik: null });
  cicilan('WINATA', 'PS1', 'pinjaman pemegang saham satu', fPSA, 90, 90, 'Pemilik');
  cicilan('WINATA', 'PS2', 'pinjaman pemegang saham dua', fPSB, 90, 90, 'Pemilik');
  kat('WINATA', 'IC_SINAR_KENARI', 'Keluar ke PT Sinar Kenari REKAAN', 'keluar', 'antarperusahaan', 90, { lawan: sinar, pemilik: 'Pemilik' });
  const icLembahWin = kat('WINATA', 'IC_KOPERASI_LEMBAH', 'Keluar ke Koperasi Lembah REKAAN', 'keluar', 'antarperusahaan', 90, { lawan: lembah, pemilik: 'Pemilik' });
  kat('WINATA', 'IC_GJP_KELUAR', 'Keluar ke GJP (grup)', 'keluar', 'antarperusahaan', 90, { lawan: ptGrup.Winata_GJP, pemilik: 'Pemilik' });
  kat('WINATA', 'IC_GJP_MASUK', 'Masuk dari GJP (grup)', 'masuk', 'antarperusahaan', 90, { lawan: ptGrup.Winata_GJP, pemilik: 'Pemilik' });
  danaPusat('WINATA');
  // Gastron
  const KS = 'Keuangan Gastron';
  kat('GASTRON', 'TERIMA_GAS', 'Terima tagihan gas (USD)', 'masuk', 'penerimaan', 0, { pemilik: KS });
  kat('GASTRON', 'TERIMA_GAS_TAGIHAN', 'Terima tagihan gas yang sudah terbit', 'masuk', 'penerimaan', 0, { pemilik: KS });
  kat('GASTRON', 'TEBAKAN_DEPOSIT_KEMBALI', 'Deposit jalur ditarik kembali', 'masuk', 'deposit', 0, { pemilik: 'Pemilik' });
  kat('GASTRON', 'BELI_GAS', 'Beli gas di stasiun', 'keluar', 'pembelian_utama', 1, { pemilik: KS });
  kat('GASTRON', 'DEPOSIT_JALUR', 'Deposit jalur gas', 'keluar', 'deposit', 1, { pemilik: KS });
  kat('GASTRON', 'GAJI', 'Gaji karyawan', 'keluar', 'gaji', 2, { pemilik: KS });
  kat('GASTRON', 'BIAYA_JALAN', 'Biaya jalan truk', 'keluar', 'uang_jalan', 3, { pemilik: KS });
  cicilan('GASTRON', 'MANDIRI', 'KI bank', fMandiri, 5, 4, KS);
  kat('GASTRON', 'BIAYA_TETAP', 'Biaya tetap', 'keluar', 'biaya_tetap', 6, { pemilik: KS });
  kat('GASTRON', 'PAJAK', 'Pajak', 'keluar', 'pajak', 6, { pemilik: null });
  kat('GASTRON', 'IC_GJP_KELUAR', 'Keluar ke GJP (grup)', 'keluar', 'antarperusahaan', 7, { lawan: ptGrup.Gastron_GJP, pemilik: 'Pemilik' });
  kat('GASTRON', 'IC_GJP_MASUK', 'Masuk dari GJP (grup)', 'masuk', 'antarperusahaan', 7, { lawan: ptGrup.Gastron_GJP, pemilik: 'Pemilik' });
  danaPusat('GASTRON');
  const K = (ptId: string, kode: string): Kategori => {
    const k = kategori.find((x) => x.ptId === ptId && x.kode === kode);
    if (!k) throw new Error(`kategori tidak ada: ${ptId}/${kode}`);
    return k;
  };

  // ---------------- persetujuan pihak terkait ----------------
  const persetujuanTerkait: PersetujuanTerkait[] = [
    {
      id: uid('8'), ptId: 'GJP', lawanId: tigaBintang.id, jumlahMaks: 200_000_000, berlakuMulai: '2026-12-07', berlakuSampai: '2027-01-31',
      alasan: 'REKAAN: pembayaran sewa gudang terkait, tiga minggu', status: 'disetujui', diajukanOleh: A.keuGJP, diputuskanOleh: A.pemilik,
      waktuPutus: '2026-12-04T15:20:00+07:00', catatanPutus: 'Disetujui (REKAAN)',
    },
    {
      id: uid('8'), ptId: 'WINATA', lawanId: lembah.id, jumlahMaks: 145_000_000, berlakuMulai: '2026-12-14', berlakuSampai: '2027-01-17',
      alasan: 'REKAAN: iuran anggota koperasi, menunggu keputusan Pemilik', status: 'diajukan', diajukanOleh: A.keuWinata, diputuskanOleh: null,
      waktuPutus: null, catatanPutus: null,
    },
  ];
  const persetujuanGJP = persetujuanTerkait[0]!;

  // ---------------- parameter driver ----------------
  const baseGJP: ParamGJP = {
    tripPerHari: 3, hariKerjaPerMinggu: 6, kgPerTrip: 3350, susutPersen: 4.2, hargaBeli: 21_460, hargaJual: 23_350,
    terminCustomerHari: 11, terminPeternakHari: 0, uangJalanPerTrip: 612_000, piutangAwal: totalAging('GJP'),
  };
  const baseWin: ParamWinata = {
    populasi: 118_400, hdpPersen: 83.4, gramPerButir: 61.5, hargaTelurPerKg: 22_100, porsiTunaiPersen: 72, terminKreditHari: 11,
    pakanGramPerEkorHari: 118, hargaPakanPerKg: 8_350, terminPakanHari: 0, piutangAwal: totalAging('WINATA'),
    afkir: [{ mingguKe: 5, ekor: 6_200, hargaPerEkor: 41_500 }, { mingguKe: 10, ekor: 5_800, hargaPerEkor: 40_200 }],
  };
  const baseGas: ParamGastron = {
    customer: [{ nama: cGastron[0]!.nama, sm3PerBulan: 410_000, usdPerMmbtuSen: 1_185 }],
    kursX100: 1_624_000, mmbtuPerSm3: 0.0371, terminHari: 14, keterlambatanTagihHari: 5, hargaBeliPerSm3: 4_900,
    bayarDimukaHari: 7, biayaJalanPerSm3: 1_410, piutangAwal: 0,
  };
  /** i = 0..3 versi arsip (makin tua makin optimis di penerimaan), 4 = aktif. */
  const paramGJP = (i: number): ParamGJP => {
    if (i >= 4) return baseGJP;
    const o = OPTIMIS[i]!;
    return { ...baseGJP, kgPerTrip: Math.round(baseGJP.kgPerTrip * (1 + o)), terminCustomerHari: baseGJP.terminCustomerHari - [3, 2, 2, 1][i]!, piutangAwal: Math.round(baseGJP.piutangAwal * (1 + o)) };
  };
  const paramWin = (i: number): ParamWinata => {
    if (i >= 4) return baseWin;
    const o = OPTIMIS[i]!;
    return { ...baseWin, hdpPersen: Math.round((baseWin.hdpPersen + o * 40) * 10) / 10, hargaTelurPerKg: Math.round(baseWin.hargaTelurPerKg * (1 + o / 2)), porsiTunaiPersen: Math.min(100, baseWin.porsiTunaiPersen + 5), piutangAwal: Math.round(baseWin.piutangAwal * (1 + o)) };
  };
  const paramGas = (i: number): ParamGastron => {
    if (i >= 4) return baseGas;
    const o = OPTIMIS[i]!;
    return { ...baseGas, customer: baseGas.customer.map((c) => ({ ...c, sm3PerBulan: Math.round(c.sm3PerBulan * (1 + o)) })), keterlambatanTagihHari: baseGas.keterlambatanTagihHari - [3, 3, 2, 1][i]! };
  };

  // ---------------- versi, driver, sel ----------------
  const gajiNilai = { GJP: sekitar(96_300_000, 0.04), WINATA: sekitar(168_000_000, 0.04), GASTRON: sekitar(74_400_000, 0.04) };
  const tetapNilai = { GJP: sekitar(9_400_000, 0.05), WINATA: sekitar(22_100_000, 0.05), GASTRON: sekitar(18_700_000, 0.05) };
  const pajakNilai = { GJP: sekitar(22_300_000, 0.05), WINATA: sekitar(18_200_000, 0.05), GASTRON: sekitar(9_100_000, 0.05) };
  const obatNilai = sekitar(55_200_000, 0.05);
  const depositGas = sekitar(142_000_000, 0.05);
  const tebakanBesar = { GJP: sekitar(240_000_000, 0.05), WINATA: sekitar(180_000_000, 0.05), GASTRON: sekitar(120_000_000, 0.05) };
  const tagihanGas = totalAging('GASTRON');

  const versi: VersiRencana[] = [];
  const driver: Driver[] = [];
  const sel: Sel[] = [];

  /** Indeks minggu (0..12) yang memuat tanggal ke-`hari` pada suatu bulan. */
  const mingguMemuat = (w1: Tanggal, hari: number): number[] => {
    const hasil = new Set<number>();
    for (let d = 0; d < 91; d++) if (Number(tambahHari(w1, d).slice(8, 10)) === hari) hasil.add(Math.floor(d / 7));
    return [...hasil].sort((a, b) => a - b);
  };

  const jadwalFas = (f: Fasilitas) => jadwal.filter((j) => j.fasilitasId === f.id);

  function buatVersi(ptId: 'GJP' | 'WINATA' | 'GASTRON', w1: Tanggal, i: number): void {
    const vid = uid('9');
    const aktif = i >= 4;
    versi.push({ id: vid, ptId, w1, status: aktif ? 'aktif' : 'arsip', catatan: aktif ? 'Versi berjalan (REKAAN)' : `Versi lama W1 ${w1} (REKAAN), penerimaan terlalu optimis`, dibuat: `${w1}T08:00:00+07:00` });
    const minggu = daftarMinggu(w1);
    const tambah = (kode: string, m: Tanggal, nilai: number, keyakinan: Keyakinan, asal: Sel['asal'], opsi: Partial<Sel> = {}) => {
      if (nilai < 0) throw new Error('nilai negatif');
      sel.push({ versiId: vid, ptId, kategoriId: K(ptId, kode).id, minggu: m, nilai, rendah: null, tinggi: null, keyakinan, asal, usdSen: null, kursX100: null, catatan: null, persetujuanId: null, ...opsi });
    };
    // 1) driver
    let hasil: HasilDriver;
    let parameter: Record<string, unknown>;
    let kodeDriver: Driver['kode'];
    if (ptId === 'GJP') { const p = paramGJP(i); hasil = driverGJP(w1, p); parameter = { ...p }; kodeDriver = 'gjp_trip'; }
    else if (ptId === 'WINATA') { const p = paramWin(i); hasil = driverWinata(w1, p); parameter = { ...p }; kodeDriver = 'winata_telur'; }
    else { const p = paramGas(i); hasil = driverGastron(w1, p); parameter = { ...p }; kodeDriver = 'gastron_gas'; }
    driver.push({ id: uid('a'), versiId: vid, ptId, kode: kodeDriver, parameter: JSON.parse(JSON.stringify(parameter)) as Record<string, unknown> });
    const peta: Record<string, string> = {};
    for (const b of hasil.baris) peta[b.kode] = K(ptId, b.kode).id;
    for (const s of driverKeSel(hasil, w1, peta)) {
      const k = kategori.find((x) => x.id === s.barisId)!;
      if (s.nilai === 0 && k.kode !== 'BELI_PAKAN' && k.kelompok !== 'penerimaan' && k.kelompok !== 'pembelian_utama' && k.kelompok !== 'uang_jalan') continue;
      sel.push({
        versiId: vid, ptId, kategoriId: s.barisId, minggu: s.minggu, nilai: s.nilai, rendah: null, tinggi: null, keyakinan: s.keyakinan, asal: 'driver',
        usdSen: s.usdSen ?? null, kursX100: s.kursX100 ?? null, catatan: s.catatan, persetujuanId: null,
      });
    }
    // 2) gaji (bulanan, tgl 25), biaya tetap (mingguan), pajak (tgl 15)
    for (const m of mingguMemuat(w1, 25)) tambah('GAJI', minggu[m]!, gajiNilai[ptId], 'A', 'kontrak', { catatan: 'gaji bulanan REKAAN' });
    for (let m = 0; m < 13; m++) tambah('BIAYA_TETAP', minggu[m]!, tetapNilai[ptId], 'B', 'gulir', { catatan: 'biaya tetap mingguan REKAAN' });
    for (const m of mingguMemuat(w1, 15)) tambah('PAJAK', minggu[m]!, pajakNilai[ptId], 'C', 'tebakan', { catatan: 'pajak bulanan, perkiraan REKAAN' });
    // 3) cicilan dari jadwal fasilitas
    for (const f of fasilitas.filter((x) => x.ptId === ptId)) {
      const jf = jadwalFas(f);
      if (jf.length === 0) continue;
      const { pokok, bunga } = jadwalKeMinggu(jf, w1);
      const sufiks = kategori.find((k) => k.ptId === ptId && k.fasilitasId === f.id && k.kelompok === 'cicilan_pokok')!.kode.replace('POKOK_', '');
      for (let m = 0; m < 13; m++) {
        const kyn = f.keyakinanJadwal;
        if (pokok[m]! > 0) tambah(`POKOK_${sufiks}`, minggu[m]!, pokok[m]!, kyn, 'jadwal_bank');
        if (bunga[m]! > 0) tambah(`BUNGA_${sufiks}`, minggu[m]!, bunga[m]!, kyn, 'jadwal_bank');
      }
    }
    // 4) baris khusus PT + satu tebakan besar keyakinan C
    const o = aktif ? 1 : 1 + OPTIMIS[i]!;
    if (ptId === 'GJP') {
      tambah('TERIMA_PIUTANG_LAMA', minggu[5]!, Math.round(tebakanBesar.GJP * o), 'C', 'tebakan', { catatan: 'Penerimaan piutang lama, tebakan REKAAN' });
      tambah('TERIMA_PIUTANG_LAMA', minggu[6]!, Math.round(tebakanBesar.GJP * o * 0.8), 'C', 'tebakan', { catatan: 'Penerimaan piutang lama, tebakan REKAAN' });
      if (aktif) for (const m of [1, 2, 3]) tambah('IC_TIGA_BINTANG', minggu[m]!, 50_000_000, 'B', 'kontrak', { persetujuanId: persetujuanGJP.id, catatan: 'sesuai persetujuan Pemilik (REKAAN)' });
    } else if (ptId === 'WINATA') {
      for (const m of mingguMemuat(w1, 5)) tambah('OBAT_VAKSIN', minggu[m]!, obatNilai, 'B', 'gulir', { catatan: 'obat dan vaksin bulanan REKAAN' });
      tambah('JUAL_ASET_LAMA', minggu[7]!, Math.round(tebakanBesar.WINATA * o), 'C', 'tebakan', { catatan: 'penjualan aset tak terpakai, tebakan REKAAN' });
    } else {
      // Tagihan terbit sebelum W1 ditagih dalam tiga minggu pertama (rupiah, bukan USD karena sudah dikonversi saat terbit).
      const bagi = [0.45, 0.35, 0.2];
      bagi.forEach((b, m) => tambah('TERIMA_GAS_TAGIHAN', minggu[m]!, Math.round(tagihanGas * o * b), 'B', 'kontrak', { catatan: 'tagihan terbit sebelum W1, REKAAN' }));
      tambah('DEPOSIT_JALUR', minggu[2]!, depositGas, 'B', 'kontrak', { catatan: 'deposit satu bulan per jalur REKAAN' });
      tambah('TEBAKAN_DEPOSIT_KEMBALI', minggu[8]!, Math.round(tebakanBesar.GASTRON * o), 'C', 'tebakan', { catatan: 'deposit jalur tidak terpakai ditarik, tebakan REKAAN' });
    }
  }
  for (const p of SEMUA_PT) {
    W1_ARSIP.forEach((w1, i) => buatVersi(p, w1, i));
    buatVersi(p, W1_DEMO, 4);
  }
  const versiAktif = (p: string) => versi.find((v) => v.ptId === p && v.status === 'aktif')!;
  const kunciMinggu: KunciMinggu[] = SEMUA_PT.flatMap((p) => W1_ARSIP.map((m) => ({ ptId: p, minggu: m })));

  // ---------------- aturan cocok ----------------
  const aturanCocok: AturanCocokRow[] = [];
  const tambahAturan = (ptId: string, kode: string, pola: string, arah: 'masuk' | 'keluar') => {
    aturanCocok.push({ id: uid('b'), ptId, pola, arah, kategoriId: K(ptId, kode).id, bobot: 1 });
  };
  tambahAturan('GJP', 'TERIMA_CUSTOMER', 'trf masuk', 'masuk');
  tambahAturan('GJP', 'BELI_PETERNAK', 'bayar peternak', 'keluar');
  tambahAturan('GJP', 'UANG_JALAN', 'uang jalan', 'keluar');
  tambahAturan('GJP', 'GAJI', 'gaji', 'keluar');
  tambahAturan('GJP', 'BUNGA_KMK', 'bunga kmk', 'keluar');
  tambahAturan('WINATA', 'TERIMA_TELUR', 'trf masuk', 'masuk');
  tambahAturan('WINATA', 'BELI_PAKAN', 'bayar pakan', 'keluar');
  tambahAturan('WINATA', 'GAJI', 'gaji', 'keluar');
  tambahAturan('GASTRON', 'TERIMA_GAS_TAGIHAN', 'trf masuk', 'masuk');
  tambahAturan('GASTRON', 'BELI_GAS', 'bayar gas', 'keluar');
  tambahAturan('GASTRON', 'GAJI', 'gaji', 'keluar');

  // ---------------- mutasi (minggu terkunci 9 Nov - 6 Des) ----------------
  const mutasi: MutasiRow[] = [];
  const rekMutasi: Record<string, Rekening[]> = { GJP: [rGJP.bca, rGJP.bni], WINATA: [rWin.mandiri], GASTRON: [rGas.mandiri] };
  const urutRek = new Map<string, number>();
  const tambahMutasi = (ptId: string, r: Rekening, tanggal: Tanggal, keterangan: string, jumlah: number, kategoriId: string | null, cara: MutasiRow['caraCocok'], alasan: string | null) => {
    if (jumlah === 0) return;
    const u = urutRek.get(r.id) ?? 0;
    urutRek.set(r.id, u + 1);
    mutasi.push({
      id: uid('c'), ptId, rekeningId: r.id, imporId: imporRek.get(r.id) ?? null, tanggal, keterangan, jumlah, saldo: null,
      sidik: sidikMutasi(r.id, { urutan: u, tanggal, keterangan, jumlah, saldo: null }), kategoriId, caraCocok: kategoriId ? cara : null, alasanCocok: kategoriId ? alasan : null, persetujuanId: null,
    });
  };
  const namaCust = (ptId: string) => lawan.filter((l) => l.ptId === ptId && l.jenis === 'customer').map((l) => l.nama.toUpperCase());
  const KATA: Record<string, string> = {
    penerimaan: 'TRF MASUK', pembelian_utama: 'BAYAR', uang_jalan: 'UANG JALAN TRIP', gaji: 'GAJI KARYAWAN', biaya_tetap: 'BIAYA TETAP',
    pajak: 'SETOR PAJAK', cicilan_pokok: 'ANGSURAN POKOK', cicilan_bunga: 'BUNGA', deposit: 'DEPOSIT', lainnya: 'BAYAR',
  };
  for (const p of SEMUA_PT) {
    W1_ARSIP.forEach((w1, i) => {
      const v = versi.find((x) => x.ptId === p && x.w1 === w1)!;
      const minggu0 = sel.filter((s) => s.versiId === v.id && s.minggu === w1 && s.nilai > 0);
      for (const s of minggu0) {
        const k = kategori.find((x) => x.id === s.kategoriId)!;
        if (KODE_TEBAKAN.has(k.kode)) continue;
        const masuk = k.arah === 'masuk';
        const kontrak = k.kelompok === 'cicilan_pokok' || k.kelompok === 'cicilan_bunga';
        // Rencana lama optimis di penerimaan: aktual lebih rendah; pengeluaran sedikit di sekitar rencana.
        const faktor = kontrak ? 1 : masuk ? 0.8 + 0.17 * acak() : 0.92 + 0.13 * acak();
        const total = Math.round(s.nilai * faktor);
        const bagian = kontrak || k.kelompok === 'gaji' || k.kelompok === 'pajak' || k.kelompok === 'biaya_tetap' ? 1 : masuk || k.kelompok === 'pembelian_utama' ? 3 : 2;
        const nominal = pecah(total, bagian);
        const hari = Array.from({ length: bagian }, () => int(0, 4)).sort((a, b) => a - b);
        nominal.forEach((n, j) => {
          const tgl = kontrak ? jadwal.find((x) => x.fasilitasId === k.fasilitasId && x.tanggal >= w1 && x.tanggal <= tambahHari(w1, 6))?.tanggal ?? tambahHari(w1, 3) : tambahHari(w1, hari[j]!);
          const r = k.kelompok === 'gaji' || k.kelompok === 'pajak' ? rekMutasi[p]![0]! : pilih(rekMutasi[p]!);
          const nama = masuk && k.kelompok === 'penerimaan' ? pilih(namaCust(p)) : k.nama.toUpperCase();
          const ket = `${KATA[k.kelompok] ?? 'BAYAR'} ${nama}`;
          const cara = pilih(['aturan', 'aturan', 'aturan', 'jumlah', 'lawan', 'manual'] as const);
          const alasan = cara === 'aturan' ? 'pola keterangan cocok' : cara === 'jumlah' ? 'jumlah sama dengan rencana' : cara === 'lawan' ? 'nama lawan cocok' : `dikoreksi Keuangan ${p}`;
          tambahMutasi(p, r, tgl, ket, masuk ? n : -n, k.id, cara, alasan);
        });
      }
      // Sebagian kecil tanpa kategori di minggu 30 Nov - 6 Des.
      if (i === 3) {
        const contoh = [['SETOR TUNAI REKAAN', 1], ['BIAYA ADMIN BANK REKAAN', -1], ['TRF TIDAK DIKENAL REKAAN', 1], ['TARIK TUNAI REKAAN', -1]] as const;
        for (const [ket, tanda] of contoh) {
          tambahMutasi(p, rekMutasi[p]![0]!, tambahHari(w1, int(0, 4)), ket, tanda * int(1_200_000, 14_800_000) + int(1, 999), null, null, null);
        }
      }
    });
  }
  // Temuan merah: keluar GJP ke pihak terkait tanpa persetujuan.
  tambahMutasi('GJP', rGJP.bca, '2026-12-03', 'TRF KELUAR PT SINAR KENARI REKAAN', -sekitar(287_000_000, 0.05), icSinarGJP.id, 'manual', 'dikoreksi Keuangan GJP');
  void icTigaGJP; void icLembahWin;
  mutasi.sort((a, b) => (a.tanggal < b.tanggal ? -1 : a.tanggal > b.tanggal ? 1 : 0));

  // ---------------- Dana Pusat, pencairan, gerbang ----------------
  const pusatSetoran = [{ id: uid('d'), tanggal: '2026-12-01', jumlah: 15_000_000_000, keterangan: 'Dana Pusat (REKAAN)' }];
  const pusatPengaturan = { cadangan: 4_500_000_000, cadanganSampai: '2027-01-03' };
  const pencairan: PencairanRow[] = [];
  const peristiwa: PeristiwaPencairan[] = [];
  let idPeristiwa = 0;
  const cair = (ptId: string, jumlah: number, minggu: Tanggal, bentuk: PencairanRow['bentuk'], bunga: number, alasan: string, status: PencairanRow['status'], usul: string): PencairanRow => {
    const c: PencairanRow = {
      id: uid('e'), ptId, jumlah, minggu, bentuk, bungaBps: bunga, jatuhTempo: null, alasan, status, versiRencanaId: versiAktif(ptId).id, skenarioId: null,
      diusulkanOleh: usul, dibuat: '2026-12-04T09:00:00+07:00', buktiPerjanjian: null, buktiTransfer: null, tanggalKeluar: null,
    };
    pencairan.push(c);
    return c;
  };
  const peristiwaBaru = (c: PencairanRow, dari: PeristiwaPencairan['dariStatus'], ke: PeristiwaPencairan['keStatus'], oleh: string, peran: PeristiwaPencairan['peranOleh'], waktu: string, catatan: string | null, gerbang: unknown = null) => {
    peristiwa.push({ id: ++idPeristiwa, pencairanId: c.id, ptId: c.ptId, dariStatus: dari, keStatus: ke, oleh, peranOleh: peran, waktu, versiRencanaId: c.versiRencanaId, gerbang, catatan });
  };
  const cGJPc = cair('GJP', 1_500_000_000, '2026-12-14', 'pinjaman_antarperusahaan', 1000, 'REKAAN: menutup modal kerja pembelian ayam dan cicilan bank', 'disetujui', A.keuGJP);
  peristiwaBaru(cGJPc, null, 'diusulkan', A.keuGJP, 'keuangan_pt', '2026-12-04T09:00:00+07:00', 'diusulkan Keuangan GJP (REKAAN)');
  peristiwaBaru(cGJPc, 'diusulkan', 'disetujui', A.pemilik, 'pemilik', '2026-12-04T16:30:00+07:00', 'disetujui Pemilik (REKAAN)', {
    hasil: [
      { kode: 'g1_rekening_koran', lulus: true, rincian: 'rekening koran tertua 2026-12-05' },
      { kode: 'g2_aktual_cocok', lulus: false, rincian: '10 dari 14 mutasi minggu lalu cocok' },
      { kode: 'g3_tanpa_keluar_terkait', lulus: false, rincian: '1 keluar ke pihak terkait tanpa persetujuan' },
      { kode: 'g4_aging_ar', lulus: true, rincian: 'aging terakhir 2026-12-04' },
    ],
    menimpa: 'REKAAN: Pemilik menimpa gerbang g2 dan g3 karena kas minggu depan tidak cukup untuk membeli ayam',
  });
  const cGas = cair('GASTRON', 600_000_000, '2026-12-21', 'pinjaman_pemegang_saham', 0, 'REKAAN: menutup cicilan pokok bank bulan Januari', 'diusulkan', A.keuGastron);
  peristiwaBaru(cGas, null, 'diusulkan', A.keuGastron, 'keuangan_pt', '2026-12-05T10:00:00+07:00', 'diusulkan Keuangan Gastron (REKAAN)');
  const cWin = cair('WINATA', 300_000_000, '2026-12-07', 'pinjaman_antarperusahaan', 800, 'REKAAN: menutup pembayaran pakan minggu pertama', 'ditolak', A.keuWinata);
  peristiwaBaru(cWin, null, 'diusulkan', A.keuWinata, 'keuangan_pt', '2026-12-03T11:00:00+07:00', 'diusulkan Keuangan Winata (REKAAN)');
  peristiwaBaru(cWin, 'diusulkan', 'ditolak', A.pemilik, 'pemilik', '2026-12-04T14:00:00+07:00', 'ditolak: kas Winata cukup bila pakan dibayar bertahap (REKAAN)');

  const param = (kode: GerbangRow['kode']): Record<string, unknown> => ({
    g1_rekening_koran: { maks_hari: 7 }, g2_aktual_cocok: { min_persen: 80 }, g3_tanpa_keluar_terkait: { hari: 14 }, g4_aging_ar: { maks_hari: 7 }, g5_pertanyaan: { kunci: 'gastron_bridge', pertanyaan: 'Status bridge pemegang saham' },
  })[kode]!;
  const gerbang: GerbangRow[] = [];
  for (const [p, kode] of [['GJP', ['g1_rekening_koran', 'g2_aktual_cocok', 'g3_tanpa_keluar_terkait', 'g4_aging_ar']], ['WINATA', ['g1_rekening_koran', 'g2_aktual_cocok', 'g3_tanpa_keluar_terkait', 'g4_aging_ar']], ['GASTRON', ['g1_rekening_koran', 'g2_aktual_cocok', 'g3_tanpa_keluar_terkait', 'g5_pertanyaan']]] as const) {
    for (const k of kode) gerbang.push({ ptId: p, kode: k, aktif: true, parameter: param(k) });
  }

  // ---------------- saldo antarperusahaan ----------------
  const icX = sekitar(1_126_000_000, 0.03);
  const icSaldo: IcSaldo[] = [
    { id: uid('f'), ptId: 'GJP', lawanId: ptGrup.GJP_Gastron.id, tanggal: '2026-06-30', saldo: icX, sumber: 'buku GJP (REKAAN)' },
    { id: uid('f'), ptId: 'GASTRON', lawanId: ptGrup.Gastron_GJP.id, tanggal: '2026-06-30', saldo: -(icX + int(21_000_000, 48_000_000)), sumber: 'buku Gastron (REKAAN)' },
    { id: uid('f'), ptId: 'GJP', lawanId: sinar.id, tanggal: '2026-06-30', saldo: sekitar(2_374_000_000, 0.03), sumber: 'TB Juni REKAAN' },
    { id: uid('f'), ptId: 'GJP', lawanId: ptGrup.GJP_Winata.id, tanggal: '2026-06-30', saldo: sekitar(412_000_000, 0.03), sumber: 'TB Juni REKAAN' },
    { id: uid('f'), ptId: 'WINATA', lawanId: lembah.id, tanggal: '2026-06-30', saldo: sekitar(643_000_000, 0.03), sumber: 'TB Juni REKAAN' },
    { id: uid('f'), ptId: 'WINATA', lawanId: sinar.id, tanggal: '2026-06-30', saldo: -sekitar(881_000_000, 0.03), sumber: 'TB Juni REKAAN' },
  ];

  // ---------------- pekerjaan register ----------------
  const pekerjaan: PekerjaanRow[] = [];
  for (const wilayah of ['GJP', 'WINATA', 'GASTRON', 'GRUP'] as const) {
    REGISTER_AWAL[wilayah].forEach((judul, i) => {
      pekerjaan.push({
        id: uid('a'), ptId: wilayah === 'GRUP' ? null : wilayah, kunci: `register:${wilayah}:${i + 1}`, jenis: 'register', judul, rincian: null, kategoriId: null,
        rupiahDibuka: 0, pic: null, tenggat: null, status: 'terbuka', asal: 'register', buktiPath: null, dibuat: '2026-12-01T08:00:00+07:00', ditutup: null,
      });
    });
  }

  return {
    pt, anggota, pengaturan, lawan, rekening, saldoAwal, kategori, versi, sel, driver, kunciMinggu, impor, aturanCocok, mutasi, aging, fasilitas,
    jadwalFasilitas: jadwal, pusatSetoran, pusatPengaturan, lepasCadangan: [], pencairan, peristiwa, kembali: [], gerbang, icSaldo, persetujuanTerkait,
    pekerjaan, skenario: [], audit: [],
  };
}
