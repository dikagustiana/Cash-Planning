/**
 * Pandangan: dari IsiData (yang sudah disaring hak akses) ke semua angka layar.
 * Murni — diuji dengan data REKAAN. Dikerjakan mandor.
 */
import { gulirSementara } from './gulirSementara';
import type { IsiData, Kategori, PT, VersiRencana } from '@kas/data';
import {
  hitungKasPT, hitungPusat, konsolidasi, putusanPT, periksaGerbang, dscr, injeksiMinimum, airTerjun,
  skorPer, polaMeleset, bangkitkanPekerjaan, seninDari, tambahHari, keHari, daftarMinggu,
  type Baris, type DataGerbang, type HasilGerbang, type HasilKasPT, type HasilPusat, type HasilKonsolidasi,
  type HasilDSCR, type PasanganAkurasi, type PolaMeleset, type Pekerjaan, type Skor, type HasilAirTerjun,
  type Mutasi, type SelRencana, type Pencairan, type Kembali, type PotretPT, type Tanggal, type Rupiah,
} from '@kas/engine';

export interface PandanganPT {
  pt: PT;
  versi: VersiRencana | null;
  baris: Baris[];
  kategori: Kategori[];
  kas: HasilKasPT;
  /** kas bila usulan pencairan yang menunggu ikut disetujui */
  kasDenganUsulan: HasilKasPT;
  putusan: string;
  gerbang: HasilGerbang[];
  dscr: HasilDSCR;
  covenantX100: number | null;
  injeksiDasar: Rupiah[];
  injeksiPesimis: Rupiah[];
  airTerjun: HasilAirTerjun | null;
  usulanPending: Rupiah;
  mutasiBelumCocok: number;
  temuan: string[];
}

export interface Pandangan {
  hariIni: Tanggal;
  w1: Tanggal;
  minggu: Tanggal[];
  pt: PandanganPT[];
  pusat: HasilPusat | null;
  konsolidasi: HasilKonsolidasi | null;
  pekerjaanBaru: Pekerjaan[];
  akurasi: { perPT: Record<string, Skor>; perPemilik: Record<string, Skor>; mingguLalu: Record<string, Skor>; pola: PolaMeleset[]; pasangan: PasanganAkurasi[] };
  menunggu: { pencairan: IsiData['pencairan']; persetujuan: IsiData['persetujuanTerkait'] };
}

export function bacaW1(isi: IsiData, hariIni: Tanggal): Tanggal {
  const p = isi.pengaturan.find((x) => x.kunci === 'w1' && x.ptId === null);
  // W1 tidak pernah lebih awal dari Senin minggu ini: jendela 13 minggu ikut bergulir dengan waktu (P2 #9).
  const kini = seninDari(hariIni);
  const w = typeof p?.nilai === 'string' ? seninDari(p.nilai) : kini;
  return w > kini ? w : kini;
}

export function barisDariKategori(isi: IsiData, ptId: string): Baris[] {
  const lawan = new Map(isi.lawan.map((l) => [l.id, l]));
  return isi.kategori
    // kategori nonaktif tetap ikut bila masih punya sel atau mutasi (P2 #12)
    .filter((k) => k.ptId === ptId && (k.aktif || isi.sel.some((s) => s.kategoriId === k.id) || isi.mutasi.some((m) => m.kategoriId === k.id)))
    .sort((a, b) => a.urutan - b.urutan || a.kode.localeCompare(b.kode))
    .map((k) => {
      const l = k.lawanId ? lawan.get(k.lawanId) : undefined;
      return {
        id: k.id, kode: k.kode, nama: k.nama, arah: k.arah, kelompok: k.kelompok, prioritas: k.prioritas,
        lawanJenis: l?.jenis ?? null, lawanPt: l?.ptGrupId ?? null, lawanNama: l?.nama ?? null,
        pemilik: k.pemilikBaris, fasilitasId: k.fasilitasId,
      };
    });
}

export function mutasiKeEngine(isi: IsiData, ptId: string): Mutasi[] {
  return isi.mutasi.filter((m) => m.ptId === ptId).map((m) => ({ id: m.id, rekeningId: m.rekeningId, barisId: m.kategoriId, tanggal: m.tanggal, jumlah: m.jumlah, keterangan: m.keterangan }));
}

export function selKeEngine(isi: IsiData, versiId: string): SelRencana[] {
  return isi.sel.filter((s) => s.versiId === versiId).map(selDataKeEngine);
}

/** Sel versi aktif untuk mesin pada jendela W1 layar; versi yang tertinggal digulir sementara (P5 #2). */
export function selUntukJendela(isi: IsiData, ptId: string, versi: VersiRencana | null, w1: Tanggal): SelRencana[] {
  return versi ? gulirSementara(isi, ptId, versi, w1).sel.map(selDataKeEngine) : [];
}

function selDataKeEngine(s: IsiData['sel'][number]): SelRencana {
  return {
    barisId: s.kategoriId, minggu: s.minggu, nilai: s.nilai, rendah: s.rendah, tinggi: s.tinggi, keyakinan: s.keyakinan,
    asal: s.asal, usdSen: s.usdSen, kursX100: s.kursX100, catatan: s.catatan, persetujuanId: s.persetujuanId,
  };
}

export function pencairanKeEngine(isi: IsiData): Pencairan[] {
  return isi.pencairan.map((c) => ({ id: c.id, ptId: c.ptId, jumlah: c.jumlah, minggu: c.minggu, status: c.status, bentuk: c.bentuk, bungaBps: c.bungaBps, jatuhTempo: c.jatuhTempo, tanggalKeluar: c.tanggalKeluar }));
}

export function kembaliKeEngine(isi: IsiData): Kembali[] {
  return isi.kembali.map((k) => ({ pencairanId: k.pencairanId, ptId: k.ptId, tanggal: k.tanggal, pokok: k.pokok, bunga: k.bunga, status: k.status, pokokDiterima: k.pokokDiterima, bungaDiterima: k.bungaDiterima, tanggalDiterima: k.tanggalDiterima }));
}

/** Nama-nama pihak terkait / PT grup yang dikenal (untuk deteksi keluar di keterangan bank). */
function namaTerkait(isi: IsiData, ptId: string): string[] {
  return isi.lawan.filter((l) => (l.jenis === 'pihak_terkait' || l.jenis === 'pt_grup') && (l.ptId === null || l.ptId === ptId) && l.nama.length >= 4).map((l) => l.nama.toLowerCase());
}

export function keluarTerkaitTanpaIzin(isi: IsiData, ptId: string) {
  const kat = new Map(isi.kategori.map((k) => [k.id, k]));
  const lawan = new Map(isi.lawan.map((l) => [l.id, l]));
  const nama = namaTerkait(isi, ptId);
  return isi.mutasi.filter((m) => {
    if (m.ptId !== ptId || m.jumlah >= 0 || m.persetujuanId) return false;
    const k = m.kategoriId ? kat.get(m.kategoriId) : undefined;
    const l = k?.lawanId ? lawan.get(k.lawanId) : undefined;
    if (l && (l.jenis === 'pihak_terkait' || l.jenis === 'pt_grup')) return true;
    const ket = m.keterangan.toLowerCase();
    return nama.some((n) => ket.includes(n));
  });
}

export function dataGerbang(isi: IsiData, ptId: string, hariIni: Tanggal): DataGerbang {
  const terkait = new Set(keluarTerkaitTanpaIzin(isi, ptId).map((m) => m.id));
  const rek = isi.rekening.filter((r) => r.ptId === ptId && r.aktif && r.bank !== 'KAS');
  const jawaban: Record<string, string | null> = {};
  for (const p of isi.pengaturan) {
    if (p.ptId !== null && p.ptId !== ptId) continue;
    const j = (p.nilai as { jawaban?: unknown } | null)?.jawaban;
    if (typeof j === 'string' || j === null) jawaban[p.kunci] = j as string | null;
  }
  const aging = isi.aging.filter((a) => a.ptId === ptId).map((a) => a.tanggalLaporan).sort();
  return {
    hariIni,
    rekeningKoran: rek.map((r) => {
      const t = isi.saldoAwal.filter((s) => s.rekeningId === r.id && s.status === 'rekening_koran' && s.imporId).map((s) => s.tanggal).sort();
      return t.at(-1) ?? null;
    }),
    mutasi: isi.mutasi.filter((m) => m.ptId === ptId).map((m) => ({ tanggal: m.tanggal, cocok: m.kategoriId !== null, keluarTerkaitTanpaIzin: terkait.has(m.id) })),
    agingTerakhir: aging.at(-1) ?? null,
    jawaban,
  };
}

/** Saldo minimum otomatis: 2 minggu rata-rata keluar tetap (gaji + biaya tetap + cicilan), dibulatkan ke atas Rp10 jt. */
export function saldoMinimumOtomatis(kas: HasilKasPT): Rupiah {
  const tetap = new Set(['gaji', 'biaya_tetap', 'cicilan_pokok', 'cicilan_bunga']);
  let total = 0;
  for (const b of kas.baris) if (b.baris.arah === 'keluar' && tetap.has(b.baris.kelompok)) total += b.total.nilai;
  const perMinggu = total / Math.max(1, kas.minggu.length);
  return Math.ceil((2 * perMinggu) / 10_000_000) * 10_000_000;
}

export function pasanganAkurasi(isi: IsiData, ptId: string, baris: Baris[]): PasanganAkurasi[] {
  const kunci = isi.kunciMinggu.filter((k) => k.ptId === ptId).map((k) => k.minggu).sort();
  const versi = isi.versi.filter((v) => v.ptId === ptId && v.status === 'arsip');
  const barisById = new Map(baris.map((b) => [b.id, b]));
  const out: PasanganAkurasi[] = [];
  for (const L of kunci) {
    // proyeksi satu minggu sebelumnya (versi W1 = L-7), bila tidak ada pakai versi W1 = L
    const v = versi.find((x) => x.w1 === tambahHari(L, -7)) ?? versi.find((x) => x.w1 === L);
    if (!v) continue;
    const ren = new Map<string, number>();
    for (const s of isi.sel) if (s.versiId === v.id && s.minggu === L) ren.set(s.kategoriId, s.nilai);
    const akt = new Map<string, number>();
    const h0 = keHari(L);
    for (const m of isi.mutasi) {
      if (m.ptId !== ptId || !m.kategoriId) continue;
      const h = keHari(m.tanggal);
      if (h < h0 || h >= h0 + 7) continue;
      const b = barisById.get(m.kategoriId);
      if (!b) continue;
      akt.set(b.id, (akt.get(b.id) ?? 0) + (b.arah === 'masuk' ? m.jumlah : -m.jumlah));
    }
    for (const id of new Set([...ren.keys(), ...akt.keys()])) {
      const b = barisById.get(id);
      if (!b || b.kelompok === 'dana_pusat_masuk' || b.kelompok === 'dana_pusat_kembali' || b.kelompok === 'pindah_buku') continue;
      out.push({ ptId, barisId: id, namaBaris: b.nama, kelompok: b.kelompok, arah: b.arah, pemilik: b.pemilik ?? null, minggu: L, rencana: ren.get(id) ?? 0, aktual: akt.get(id) ?? 0 });
    }
  }
  return out;
}

export function bangunPandangan(isi: IsiData, hariIni: Tanggal, opsi: { injeksiLab?: Record<string, Rupiah[]> } = {}): Pandangan {
  const w1 = bacaW1(isi, hariIni);
  const minggu = daftarMinggu(w1, 13);
  const pencairan = pencairanKeEngine(isi);
  const kembali = kembaliKeEngine(isi);
  const pts = [...isi.pt].sort((a, b) => a.urutan - b.urutan);
  const hasil: PandanganPT[] = [];
  const pasangan: PasanganAkurasi[] = [];

  for (const pt of pts) {
    const versi = isi.versi.find((v) => v.ptId === pt.id && v.status === 'aktif') ?? null;
    const baris = barisDariKategori(isi, pt.id);
    const rekAktif = new Set(isi.rekening.filter((r) => r.ptId === pt.id && r.aktif).map((r) => r.id));
    const saldo = isi.saldoAwal.filter((s) => s.ptId === pt.id && rekAktif.has(s.rekeningId)).map((s) => {
      const r = isi.rekening.find((x) => x.id === s.rekeningId);
      return { rekeningId: s.rekeningId, nama: r?.namaTampil, bank: r?.bank, tanggal: s.tanggal, saldo: s.saldo, status: s.status };
    });
    // versi yang belum digulir ke W1 layar: gulir sementara di memori (P5 #2)
    const gs = versi ? gulirSementara(isi, pt.id, versi, w1) : null;
    const dasar = {
      ptId: pt.id, w1, n: 13, hariIni, saldo, baris, sel: gs ? gs.sel.map(selDataKeEngine) : [], mutasi: mutasiKeEngine(isi, pt.id),
      mingguTerkunci: isi.kunciMinggu.filter((k) => k.ptId === pt.id).map((k) => k.minggu), pencairan, kembali,
      injeksiLab: opsi.injeksiLab?.[pt.id],
    };
    const kas0 = hitungKasPT({ ...dasar, saldoMinimum: pt.saldoMinimum });
    const saldoMin = pt.saldoMinimumOtomatis ? saldoMinimumOtomatis(kas0) : pt.saldoMinimum;
    const kas = saldoMin === pt.saldoMinimum ? kas0 : hitungKasPT({ ...dasar, saldoMinimum: saldoMin });
    const kasDenganUsulan = hitungKasPT({ ...dasar, saldoMinimum: saldoMin, sertakanUsulan: true });
    const gerbangPT = isi.gerbang.filter((g) => g.ptId === pt.id).map((g) => ({ kode: g.kode, aktif: g.aktif, parameter: g.parameter }));
    const gerbang = periksaGerbang(gerbangPT, dataGerbang(isi, pt.id, hariIni));
    const fas = isi.fasilitas.filter((f) => f.ptId === pt.id && f.covenantDscrX100);
    const covenantX100 = fas.length ? Math.max(...fas.map((f) => f.covenantDscrX100!)) : null;
    const d = dscr(kas, { jendela: 4, ambang: covenantX100 ? covenantX100 / 100 : null });
    const injeksiDasar = injeksiMinimum(kas.mingguan.map((m) => m.saldoAkhir.dasar), saldoMin);
    const injeksiPesimis = injeksiMinimum(kas.mingguan.map((m) => m.saldoAkhir.pesimis), saldoMin);
    const at = kas.warna === 'merah' ? airTerjun({
      minggu, saldoAwal: kas.saldoAwal, batas: 0,
      masuk: kas.mingguan.map((m) => m.masuk.dasar),
      keluar: kas.baris.filter((b) => b.baris.arah === 'keluar').map((b) => ({ barisId: b.baris.id, nama: b.baris.nama, prioritas: b.baris.prioritas, nilai: b.sel.map((s) => s.nilai) })),
    }) : null;
    const usulanPending = isi.pencairan.filter((c) => c.ptId === pt.id && c.status === 'diusulkan').reduce((s, c) => s + c.jumlah, 0);
    const belum = isi.mutasi.filter((m) => m.ptId === pt.id && !m.kategoriId).length;
    const temuan: string[] = [...kas.peringatan];
    const tanpaIzin = keluarTerkaitTanpaIzin(isi, pt.id);
    if (tanpaIzin.length) temuan.unshift(`${tanpaIzin.length} keluar ke pihak terkait tanpa persetujuan Pemilik`);
    if (d.langgar) temuan.push(`DSCR di bawah covenant ${(covenantX100! / 100).toFixed(2).replace('.', ',')}x`);
    if (!versi) temuan.unshift('belum ada versi rencana aktif');
    if (versi && gs && gs.minggu > 0) temuan.unshift(`rencana belum digulir: versi aktif mulai ${versi.w1}, layar mulai ${w1}. Angka memakai gulir sementara (${gs.dibawa} sisa minggu lalu dibawa ke W1, keyakinan C) — tekan Gulir di layar Aktual`);
    const putusan = versi ? putusanPT(kas, pt.nama) : `${pt.nama}: belum ada rencana aktif — angka hanya dari saldo dan aktual.`;
    hasil.push({ pt: { ...pt, saldoMinimum: saldoMin }, versi, baris, kategori: isi.kategori.filter((k) => k.ptId === pt.id), kas, kasDenganUsulan, putusan, gerbang, dscr: d, covenantX100, injeksiDasar, injeksiPesimis, airTerjun: at, usulanPending, mutasiBelumCocok: belum, temuan });
    pasangan.push(...pasanganAkurasi(isi, pt.id, baris));
  }

  const lihatPusat = isi.pusatSetoran.length > 0;
  const pusat = lihatPusat ? hitungPusat({
    w1, n: 13, hariIni, setoran: isi.pusatSetoran.map((s) => ({ tanggal: s.tanggal, jumlah: s.jumlah })), pencairan, kembali,
    cadangan: isi.pusatPengaturan.cadangan, cadanganSampai: isi.pusatPengaturan.cadanganSampai,
    lepasCadangan: isi.lepasCadangan.reduce((s, l) => s + l.jumlah, 0),
  }) : null;
  const kons = hasil.length ? konsolidasi(hasil.map((h) => h.kas), pusat ?? undefined) : null;

  // pekerjaan yang dibangkitkan dari data
  const potret: PotretPT[] = hasil.map((h) => {
    const id = h.pt.id;
    const agingPT = isi.aging.filter((a) => a.ptId === id);
    const tglAging = agingPT.map((a) => a.tanggalLaporan).sort().at(-1) ?? null;
    const ambang = isi.pengaturan.find((p) => p.kunci === 'ambang_aging_hari' && p.ptId === id)?.nilai;
    const kunciCabut = new Set(isi.persetujuanTerkait.filter((p) => p.status === 'dicabut').map((p) => p.id));
    const selCabut = h.versi ? isi.sel.filter((s) => s.versiId === h.versi!.id && s.persetujuanId && kunciCabut.has(s.persetujuanId)) : [];
    const perBaris = new Map<string, number>();
    for (const s of selCabut) perBaris.set(s.kategoriId, (perBaris.get(s.kategoriId) ?? 0) + s.nilai);
    return {
      ptId: id, nama: h.pt.nama, kas: h.kas,
      rekening: isi.rekening.filter((r) => r.ptId === id && r.aktif).map((r) => {
        const s = isi.saldoAwal.filter((x) => x.rekeningId === r.id).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
        const rk = s.filter((x) => x.status === 'rekening_koran' && x.imporId).at(-1);
        return { id: r.id, nama: r.namaTampil, bank: r.bank, tanggalRekeningKoran: rk?.tanggal ?? null, saldo: s.at(-1)?.saldo ?? 0 };
      }),
      aging: { tanggal: tglAging, baris: gabungAging(agingPT.filter((a) => a.tanggalLaporan === tglAging)) },
      ambangAgingHari: typeof ambang === 'number' ? ambang : 21,
      pakaiAging: isi.gerbang.some((g) => g.ptId === id && g.kode === 'g4_aging_ar' && g.aktif) || agingPT.length > 0,
      gerbang: h.gerbang,
      // hanya usulan yang tiba paling lambat di minggu merah pertama yang dihitung menutup (P4 #3)
      usulanPending: h.kas.mingguMerahPertama === null ? h.usulanPending
        : isi.pencairan.filter((c) => c.ptId === id && c.status === 'diusulkan' && c.minggu <= h.kas.minggu[h.kas.mingguMerahPertama!]!).reduce((t, c) => t + c.jumlah, 0),
      fasilitas: isi.fasilitas.filter((f) => f.ptId === id && f.jenis !== 'dana_pusat').map((f) => {
        // jadwal dianggap ada bila ada baris pokok/bunga ke depan (P4 #4, #9)
        const adaJadwal = isi.jadwalFasilitas.some((j) => j.fasilitasId === f.id && j.tanggal >= hariIni && (j.pokok > 0 || j.bunga > 0));
        // rupiah dibuka = rencana C di baris cicilan fasilitas ini; bila belum ada baris, perkiraan bunga 13 minggu (P4 #8)
        const barisF = new Set(h.baris.filter((b) => b.fasilitasId === f.id).map((b) => b.id));
        const nilaiC = h.kas.baris.filter((b) => barisF.has(b.baris.id)).reduce((t, b) => t + b.sel.reduce((u, c) => u + (c.keyakinan === 'C' ? c.nilai : 0), 0), 0);
        const rupiah = nilaiC > 0 ? nilaiC : Math.round((f.saldo * f.bungaBps * 91) / 3_650_000);
        return { id: f.id, nama: f.nama, saldo: f.saldo, adaJadwal, rupiahDibuka: rupiah };
      }),
      mingguTerkunciTanpaAktual: isi.kunciMinggu.filter((k) => k.ptId === id && k.minggu >= tambahHari(seninDari(hariIni), -28)
        && !isi.mutasi.some((m) => m.ptId === id && m.tanggal >= k.minggu && m.tanggal <= tambahHari(k.minggu, 6))).map((k) => k.minggu),
      mutasiBelumCocok: { jumlah: h.mutasiBelumCocok, nilai: isi.mutasi.filter((m) => m.ptId === id && !m.kategoriId).reduce((s, m) => s + Math.abs(m.jumlah), 0) },
      keluarTerkaitTanpaIzin: keluarTerkaitTanpaIzin(isi, id).map((m) => ({ id: m.id, tanggal: m.tanggal, jumlah: m.jumlah, keterangan: m.keterangan })),
      selPersetujuanDicabut: [...perBaris].map(([barisId, nilai]) => ({ barisId, barisNama: h.baris.find((b) => b.id === barisId)?.nama ?? barisId, nilai })),
      pencairanTanpaPerjanjian: isi.pencairan.filter((c) => c.ptId === id && (c.status === 'dicatat_keluar' || c.status === 'diterima_pt') && !c.buktiPerjanjian).map((c) => ({ id: c.id, jumlah: c.jumlah, minggu: c.minggu })),
    };
  });
  const ic = pasanganIc(isi);
  // pekerjaan yang dibatalkan grup dalam 30 hari tidak dibangkitkan lagi (P4 #10)
  const batal = new Set(isi.pekerjaan.filter((k) => k.status === 'batal' && k.ditutup && k.ditutup.slice(0, 10) >= tambahHari(hariIni, -30)).map((k) => `${k.ptId ?? 'GRUP'}|${k.kunci}`));
  const pekerjaanBaru = bangkitkanPekerjaan({ hariIni, pt: potret, ic }).filter((k) => !batal.has(`${k.ptId ?? 'GRUP'}|${k.kunci}`));

  const minggLalu = tambahHari(seninDari(hariIni), -7);
  const akurasi = {
    perPT: skorPer(pasangan, (p) => p.ptId),
    perPemilik: skorPer(pasangan, (p) => p.pemilik ?? '(tanpa pemilik)'),
    mingguLalu: skorPer(pasangan.filter((p) => p.minggu === minggLalu), (p) => p.ptId),
    pola: polaMeleset(pasangan, { label: (k) => { const [pt, kel] = k.split('·'); return `${isi.pt.find((x) => x.id === pt)?.nama ?? pt} · ${kel?.replace(/_/g, ' ')}`; } }),
    pasangan,
  };

  return {
    hariIni, w1, minggu, pt: hasil, pusat, konsolidasi: kons, pekerjaanBaru, akurasi,
    menunggu: {
      pencairan: isi.pencairan.filter((c) => c.status === 'diusulkan' || c.status === 'disetujui'),
      persetujuan: isi.persetujuanTerkait.filter((p) => p.status === 'diajukan'),
    },
  };
}

/** Aging dijumlah per customer (beberapa baris faktur satu customer -> satu baris) (P4 #2). */
function gabungAging(rows: IsiData['aging']) {
  const m = new Map<string, { namaCustomer: string; h1_30: number; h31_60: number; h61_90: number; h90Lebih: number; umurTertua: number }>();
  for (const a of rows) {
    const k = a.namaCustomer.trim().toLowerCase();
    const x = m.get(k) ?? { namaCustomer: a.namaCustomer.trim(), h1_30: 0, h31_60: 0, h61_90: 0, h90Lebih: 0, umurTertua: 0 };
    x.h1_30 += a.h1_30; x.h31_60 += a.h31_60; x.h61_90 += a.h61_90; x.h90Lebih += a.h90Lebih; x.umurTertua = Math.max(x.umurTertua, a.umurTertua);
    m.set(k, x);
  }
  return [...m.values()];
}

/** Pasangan saldo antarperusahaan dua sisi (hanya PT grup yang terlihat pengguna). */
export function pasanganIc(isi: IsiData) {
  const lawan = new Map(isi.lawan.map((l) => [l.id, l]));
  const terbaru = new Map<string, { saldo: number; tanggal: string }>();
  for (const s of isi.icSaldo) {
    const l = lawan.get(s.lawanId);
    if (!l || l.jenis !== 'pt_grup' || !l.ptGrupId) continue;
    const k = `${s.ptId}>${l.ptGrupId}`;
    const lama = terbaru.get(k);
    if (!lama || s.tanggal > lama.tanggal) terbaru.set(k, { saldo: s.saldo, tanggal: s.tanggal });
  }
  const out: { ptA: string; ptB: string; namaA: string; namaB: string; saldoA: number; saldoB: number; satuSisi?: boolean }[] = [];
  const nama = (id: string) => isi.pt.find((p) => p.id === id)?.nama ?? id;
  const sudah = new Set<string>();
  for (const [k, v] of terbaru) {
    const [a, b] = k.split('>') as [string, string];
    const pasang = [a, b].sort().join('-');
    if (sudah.has(pasang)) continue;
    sudah.add(pasang);
    const sisiB = terbaru.get(`${b}>${a}`);
    if (!sisiB) {
      // sisi lain belum dicatat: hanya dilaporkan bila kedua PT terlihat (bukan karena hak akses) (P4 #1)
      if (isi.pt.some((p) => p.id === b) && isi.pt.some((p) => p.id === a)) out.push({ ptA: a, ptB: b, namaA: nama(a), namaB: nama(b), saldoA: v.saldo, saldoB: 0, satuSisi: true });
      continue;
    }
    out.push({ ptA: a, ptB: b, namaA: nama(a), namaB: nama(b), saldoA: v.saldo, saldoB: sisiB.saldo });
  }
  return out;
}
