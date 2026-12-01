// Uji data REKAAN. Semua angka karangan; harapan dihitung tangan di komentar.
import { describe, expect, it } from 'vitest';
import { hitungKasPT, type InputKasPT } from '@kas/engine';
import { buatRekaan, HARI_DEMO, W1_DEMO, ID_PENGGUNA } from '../src/index';
import type { IsiData } from '../src/index';

const PT = ['GJP', 'WINATA', 'GASTRON'];

/** Susun masukan mesin kas dari IsiData: versi aktif, mutasi, saldo, kunci minggu, pencairan (opsional). */
function hitung(d: IsiData, ptId: string, denganPencairan: boolean) {
  const p = d.pt.find((x) => x.id === ptId)!;
  const v = d.versi.find((x) => x.ptId === ptId && x.status === 'aktif')!;
  const baris = d.kategori.filter((k) => k.ptId === ptId).map((k) => {
    const l = d.lawan.find((x) => x.id === k.lawanId);
    return { id: k.id, kode: k.kode, nama: k.nama, arah: k.arah, kelompok: k.kelompok, prioritas: k.prioritas, lawanJenis: l?.jenis ?? null, lawanPt: l?.ptGrupId ?? null, fasilitasId: k.fasilitasId };
  });
  const masukan: InputKasPT = {
    ptId, w1: W1_DEMO, hariIni: HARI_DEMO, saldoMinimum: p.saldoMinimum,
    saldo: d.saldoAwal.filter((s) => s.ptId === ptId).map((s) => ({ rekeningId: s.rekeningId, tanggal: s.tanggal, saldo: s.saldo, status: s.status })),
    baris,
    sel: d.sel.filter((s) => s.versiId === v.id).map((s) => ({ barisId: s.kategoriId, minggu: s.minggu, nilai: s.nilai, keyakinan: s.keyakinan, asal: s.asal, usdSen: s.usdSen, kursX100: s.kursX100, persetujuanId: s.persetujuanId })),
    mutasi: d.mutasi.filter((m) => m.ptId === ptId).map((m) => ({ id: m.id, rekeningId: m.rekeningId, barisId: m.kategoriId, tanggal: m.tanggal, jumlah: m.jumlah })),
    mingguTerkunci: d.kunciMinggu.filter((k) => k.ptId === ptId).map((k) => k.minggu),
    pencairan: denganPencairan ? d.pencairan.filter((c) => c.ptId === ptId).map((c) => ({ id: c.id, ptId: c.ptId, jumlah: c.jumlah, minggu: c.minggu, status: c.status })) : [],
  };
  return hitungKasPT(masukan);
}

describe('buatRekaan: deterministik', () => {
  it('dua panggilan menghasilkan JSON yang sama persis', () => {
    expect(JSON.stringify(buatRekaan())).toBe(JSON.stringify(buatRekaan()));
  });
  it('konstanta hari demo: Senin W1', () => {
    expect(HARI_DEMO).toBe('2026-12-07');
    expect(W1_DEMO).toBe('2026-12-07');
    expect(new Date('2026-12-07T00:00:00Z').getUTCDay()).toBe(1); // Senin
  });
});

describe('buatRekaan: bentuk isi', () => {
  const d = buatRekaan();
  it('3 PT dengan saldo minimum tetap (400 jt / 250 jt / 150 jt)', () => {
    expect(d.pt.map((p) => [p.id, p.saldoMinimum, p.saldoMinimumOtomatis])).toEqual([
      ['GJP', 400_000_000, false], ['WINATA', 250_000_000, false], ['GASTRON', 150_000_000, false],
    ]);
  });
  it('6 anggota dengan UUID tetap dan email @contoh.test', () => {
    expect(d.anggota).toHaveLength(6);
    expect(d.anggota.every((a) => a.email.endsWith('@contoh.test') && a.nama.includes('REKAAN'))).toBe(true);
    expect(d.anggota.find((a) => a.peran === 'pemilik')!.userId).toBe(ID_PENGGUNA.pemilik);
    expect(d.anggota.filter((a) => a.peran === 'pemilik')).toHaveLength(1);
  });
  it('tiap PT: 5 versi (4 arsip + 1 aktif), W1 aktif 2026-12-07, kunci 4 minggu', () => {
    for (const p of PT) {
      const vs = d.versi.filter((v) => v.ptId === p);
      expect(vs).toHaveLength(5);
      expect(vs.filter((v) => v.status === 'aktif').map((v) => v.w1)).toEqual(['2026-12-07']);
      expect(vs.filter((v) => v.status === 'arsip').map((v) => v.w1).sort()).toEqual(['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30']);
      expect(d.kunciMinggu.filter((k) => k.ptId === p).map((k) => k.minggu)).toEqual(['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30']);
      expect(d.driver.filter((x) => x.ptId === p)).toHaveLength(5); // satu driver per versi
    }
  });
  it('kategori wajib ada: kode driver, cicilan per fasilitas, antarperusahaan, Dana Pusat', () => {
    const kode = (p: string) => new Set(d.kategori.filter((k) => k.ptId === p).map((k) => k.kode));
    for (const k of ['TERIMA_CUSTOMER', 'BELI_PETERNAK', 'UANG_JALAN', 'GAJI', 'BIAYA_TETAP', 'PAJAK', 'DANA_PUSAT_MASUK', 'DANA_PUSAT_KEMBALI', 'POKOK_KMK', 'BUNGA_KI']) expect(kode('GJP').has(k)).toBe(true);
    for (const k of ['TERIMA_TELUR', 'TERIMA_AFKIR', 'BELI_PAKAN', 'OBAT_VAKSIN']) expect(kode('WINATA').has(k)).toBe(true);
    for (const k of ['TERIMA_GAS', 'BELI_GAS', 'BIAYA_JALAN', 'DEPOSIT_JALUR', 'POKOK_MANDIRI']) expect(kode('GASTRON').has(k)).toBe(true);
    // kode unik per PT
    for (const p of PT) expect(d.kategori.filter((k) => k.ptId === p).length).toBe(kode(p).size);
    // Prioritas air terjun Gastron (KEPUTUSAN.md butir 6): gas 1, gaji 2, uang jalan 3, bunga 4, pokok 5, umum 6, pihak terkait 7.
    const pr = (kd: string) => d.kategori.find((k) => k.ptId === 'GASTRON' && k.kode === kd)!.prioritas;
    expect([pr('BELI_GAS'), pr('GAJI'), pr('BIAYA_JALAN'), pr('BUNGA_MANDIRI'), pr('POKOK_MANDIRI'), pr('BIAYA_TETAP'), pr('IC_GJP_KELUAR')]).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
  it('Gastron: sel TERIMA_GAS membawa usdSen dan kursX100', () => {
    const k = d.kategori.find((x) => x.ptId === 'GASTRON' && x.kode === 'TERIMA_GAS')!;
    const v = d.versi.find((x) => x.ptId === 'GASTRON' && x.status === 'aktif')!;
    const s = d.sel.filter((x) => x.versiId === v.id && x.kategoriId === k.id && x.nilai > 0);
    expect(s.length).toBeGreaterThan(0);
    expect(s.every((x) => x.usdSen !== null && x.kursX100 !== null)).toBe(true);
  });
  it('saldo awal campur (tb basi 2026-06-30 + rekening koran 2026-12-05 beserta impor) dan total sesuai target', () => {
    const jumlah = (p: string) => d.saldoAwal.filter((s) => s.ptId === p).reduce((t, s) => t + s.saldo, 0);
    // Target: GJP ±0,6 M; Winata ±0,4 M; Gastron ±0,3 M; toleransi ±8% (tiap rekening diacak ±6%).
    expect(jumlah('GJP')).toBeGreaterThan(552_000_000); expect(jumlah('GJP')).toBeLessThan(648_000_000);
    expect(jumlah('WINATA')).toBeGreaterThan(368_000_000); expect(jumlah('WINATA')).toBeLessThan(432_000_000);
    expect(jumlah('GASTRON')).toBeGreaterThan(276_000_000); expect(jumlah('GASTRON')).toBeLessThan(324_000_000);
    for (const s of d.saldoAwal) {
      if (s.status === 'rekening_koran') { expect(s.tanggal).toBe('2026-12-05'); expect(s.imporId).not.toBeNull(); expect(d.impor.find((i) => i.id === s.imporId)!.jenis).toBe('rekening_koran'); }
      else { expect(s.status).toBe('tb'); expect(s.tanggal).toBe('2026-06-30'); expect(s.imporId).toBeNull(); }
    }
    expect(d.saldoAwal.some((s) => s.status === 'tb')).toBe(true);
    expect(d.saldoAwal.some((s) => s.status === 'rekening_koran')).toBe(true);
  });
  it('pencairan: GJP disetujui 1,5 M, Gastron diusulkan 600 jt, Winata ditolak 300 jt, peristiwa sesuai urutan status', () => {
    const c = (p: string) => d.pencairan.find((x) => x.ptId === p)!;
    expect([c('GJP').status, c('GJP').jumlah, c('GJP').minggu, c('GJP').bentuk, c('GJP').bungaBps]).toEqual(['disetujui', 1_500_000_000, '2026-12-14', 'pinjaman_antarperusahaan', 1000]);
    expect([c('GASTRON').status, c('GASTRON').jumlah, c('GASTRON').minggu, c('GASTRON').bentuk, c('GASTRON').bungaBps]).toEqual(['diusulkan', 600_000_000, '2026-12-21', 'pinjaman_pemegang_saham', 0]);
    expect([c('WINATA').status, c('WINATA').jumlah, c('WINATA').minggu]).toEqual(['ditolak', 300_000_000, '2026-12-07']);
    const urut = (p: string) => d.peristiwa.filter((e) => e.pencairanId === c(p).id).sort((a, b) => a.id - b.id).map((e) => `${e.dariStatus}>${e.keStatus}:${e.peranOleh}`);
    expect(urut('GJP')).toEqual(['null>diusulkan:keuangan_pt', 'diusulkan>disetujui:pemilik']);
    expect(urut('GASTRON')).toEqual(['null>diusulkan:keuangan_pt']);
    expect(urut('WINATA')).toEqual(['null>diusulkan:keuangan_pt', 'diusulkan>ditolak:pemilik']);
    const pers = d.peristiwa.find((e) => e.pencairanId === c('GJP').id && e.keStatus === 'disetujui')!;
    expect(pers.oleh).toBe(ID_PENGGUNA.pemilik);
    expect(pers.gerbang).not.toBeNull(); // gerbang tersimpan
  });
  it('Dana Pusat: setoran 15 M tanggal 1 Des, cadangan 4,5 M sampai 3 Jan 2027', () => {
    expect(d.pusatSetoran).toHaveLength(1);
    expect([d.pusatSetoran[0]!.jumlah, d.pusatSetoran[0]!.tanggal]).toEqual([15_000_000_000, '2026-12-01']);
    expect(d.pusatPengaturan).toEqual({ cadangan: 4_500_000_000, cadanganSampai: '2027-01-03' });
  });
  it('gerbang: GJP/Winata g1-g4, Gastron g1,g2,g3,g5 (g5 menanyakan bridge)', () => {
    const kode = (p: string) => d.gerbang.filter((g) => g.ptId === p).map((g) => g.kode);
    expect(kode('GJP')).toEqual(['g1_rekening_koran', 'g2_aktual_cocok', 'g3_tanpa_keluar_terkait', 'g4_aging_ar']);
    expect(kode('WINATA')).toEqual(kode('GJP'));
    expect(kode('GASTRON')).toEqual(['g1_rekening_koran', 'g2_aktual_cocok', 'g3_tanpa_keluar_terkait', 'g5_pertanyaan']);
    expect(d.gerbang.find((g) => g.kode === 'g5_pertanyaan')!.parameter).toEqual({ kunci: 'gastron_bridge', pertanyaan: 'Status bridge pemegang saham' });
    expect(d.pengaturan.some((p) => p.kunci === 'gastron_bridge')).toBe(false); // belum dijawab
    expect(d.pengaturan.find((p) => p.kunci === 'w1')!.nilai).toBe('2026-12-07');
  });
  it('aging: GJP 5 customer (2 tertua >21 hari), Winata basi 2026-11-20, Gastron 1 customer 2026-12-05', () => {
    const g = d.aging.filter((a) => a.ptId === 'GJP');
    expect(g).toHaveLength(5);
    expect(new Set(g.map((a) => a.tanggalLaporan))).toEqual(new Set(['2026-12-04']));
    expect(g.filter((a) => a.umurTertua > 21)).toHaveLength(2);
    expect(d.aging.filter((a) => a.ptId === 'WINATA').every((a) => a.tanggalLaporan === '2026-11-20')).toBe(true);
    expect(d.aging.filter((a) => a.ptId === 'GASTRON')).toHaveLength(1);
    expect(d.aging.find((a) => a.ptId === 'GASTRON')!.tanggalLaporan).toBe('2026-12-05');
  });
  it('saldo antarperusahaan: GJP piutang ke Gastron, Gastron utang ke GJP dengan selisih kecil', () => {
    const gjp = d.icSaldo.find((s) => s.ptId === 'GJP' && d.lawan.find((l) => l.id === s.lawanId)!.ptGrupId === 'GASTRON')!;
    const gas = d.icSaldo.find((s) => s.ptId === 'GASTRON' && d.lawan.find((l) => l.id === s.lawanId)!.ptGrupId === 'GJP')!;
    expect(gjp.saldo).toBeGreaterThan(0);
    expect(gas.saldo).toBeLessThan(0);
    const selisih = -gas.saldo - gjp.saldo; // utang Gastron melebihi piutang GJP
    expect(selisih).toBeGreaterThan(0);
    expect(selisih).toBeLessThan(gjp.saldo / 10);
  });
  it('persetujuan terkait: GJP disetujui 200 jt ke CV Tiga Bintang, Winata diajukan ke Koperasi Lembah', () => {
    const a = d.persetujuanTerkait.find((p) => p.ptId === 'GJP')!;
    expect([a.status, a.jumlahMaks, a.berlakuMulai, a.berlakuSampai]).toEqual(['disetujui', 200_000_000, '2026-12-07', '2027-01-31']);
    expect(d.lawan.find((l) => l.id === a.lawanId)!.nama).toBe('CV Tiga Bintang REKAAN');
    const w = d.persetujuanTerkait.find((p) => p.ptId === 'WINATA')!;
    expect(w.status).toBe('diajukan');
    expect(d.lawan.find((l) => l.id === w.lawanId)!.nama).toBe('Koperasi Lembah REKAAN');
  });
  it('pekerjaan register: 28 butir (GJP 11, Winata 8, Gastron 8, Grup 1), terbuka, tanpa angka', () => {
    expect(d.pekerjaan).toHaveLength(28);
    expect(d.pekerjaan.every((p) => p.asal === 'register' && p.status === 'terbuka' && p.rupiahDibuka === 0)).toBe(true);
    expect(d.pekerjaan.filter((p) => p.ptId === null)).toHaveLength(1);
    expect(d.pekerjaan.find((p) => p.kunci === 'register:GJP:1')!.judul).toMatch(/Rekening koran terbaru/);
    expect(new Set(d.pekerjaan.map((p) => `${p.ptId ?? 'GRUP'}|${p.kunci}`)).size).toBe(28);
  });
});

describe('buatRekaan: integritas', () => {
  const d = buatRekaan();
  const id = <T extends { id: string }>(a: T[]) => new Map(a.map((x) => [x.id, x]));
  it('semua id unik (dalam tiap tabel) dan berbentuk UUID', () => {
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    for (const tabel of [d.lawan, d.rekening, d.saldoAwal, d.kategori, d.versi, d.driver, d.impor, d.aturanCocok, d.mutasi, d.aging, d.fasilitas, d.pencairan, d.icSaldo, d.persetujuanTerkait, d.pekerjaan] as { id: string }[][]) {
      expect(new Set(tabel.map((x) => x.id)).size).toBe(tabel.length);
      expect(tabel.every((x) => uuid.test(x.id))).toBe(true);
    }
  });
  it('FK: sel (PT versi = PT kategori = PT sel), minggu Senin & dalam jendela 13 minggu versinya, tanpa sel ganda', () => {
    const versi = id(d.versi), kat = id(d.kategori);
    const kunci = new Set<string>();
    for (const s of d.sel) {
      expect(versi.get(s.versiId)!.ptId).toBe(s.ptId);
      expect(kat.get(s.kategoriId)!.ptId).toBe(s.ptId);
      const w1 = versi.get(s.versiId)!.w1;
      const hari = (Date.parse(s.minggu) - Date.parse(w1)) / 86_400_000;
      expect(hari % 7).toBe(0);
      expect(hari).toBeGreaterThanOrEqual(0);
      expect(hari).toBeLessThanOrEqual(84);
      expect(s.nilai).toBeGreaterThanOrEqual(0);
      const k = `${s.versiId}|${s.kategoriId}|${s.minggu}`;
      expect(kunci.has(k)).toBe(false);
      kunci.add(k);
    }
  });
  it('FK: mutasi (rekening milik PT sama, kategori PT sama, sidik unik per rekening, tanda sesuai arah)', () => {
    const rek = id(d.rekening), kat = id(d.kategori);
    const sidik = new Set<string>();
    for (const m of d.mutasi) {
      expect(rek.get(m.rekeningId)!.ptId).toBe(m.ptId);
      if (m.kategoriId) {
        const k = kat.get(m.kategoriId)!;
        expect(k.ptId).toBe(m.ptId);
        expect(m.jumlah > 0).toBe(k.arah === 'masuk');
      }
      expect(sidik.has(`${m.rekeningId}|${m.sidik}`)).toBe(false);
      sidik.add(`${m.rekeningId}|${m.sidik}`);
      expect(Number.isSafeInteger(m.jumlah) && m.jumlah !== 0).toBe(true);
    }
  });
  it('FK: kategori.lawanId & fasilitasId ada dan sepemilik; kategori antarperusahaan berlawan pihak terkait/PT grup; Dana Pusat berlawan Pusat', () => {
    const lw = id(d.lawan), fs = id(d.fasilitas);
    for (const k of d.kategori) {
      if (k.lawanId) {
        const l = lw.get(k.lawanId)!;
        expect(l).toBeDefined();
        if (l.ptId) expect(l.ptId).toBe(k.ptId);
      }
      if (k.fasilitasId) expect(fs.get(k.fasilitasId)!.ptId).toBe(k.ptId);
      if (k.kelompok === 'antarperusahaan') expect(['pihak_terkait', 'pt_grup']).toContain(lw.get(k.lawanId!)!.jenis);
      if (k.kelompok === 'dana_pusat_masuk') { expect(lw.get(k.lawanId!)!.jenis).toBe('pusat'); expect(k.arah).toBe('masuk'); }
      if (k.kelompok === 'dana_pusat_kembali') { expect(lw.get(k.lawanId!)!.jenis).toBe('pusat'); expect(k.arah).toBe('keluar'); }
    }
    for (const l of d.lawan) expect((l.jenis === 'pt_grup') === (l.ptGrupId !== null)).toBe(true);
    for (const l of d.lawan) if (!l.ptId) expect(['pihak_terkait', 'pt_grup', 'pusat', 'bank', 'pemerintah']).toContain(l.jenis);
  });
  it('FK: jadwal, driver, saldo awal, impor, aturan menunjuk induk sepemilik', () => {
    const fs = id(d.fasilitas), versi = id(d.versi), rek = id(d.rekening), kat = id(d.kategori), imp = id(d.impor);
    for (const j of d.jadwalFasilitas) expect(fs.get(j.fasilitasId)!.ptId).toBe(j.ptId);
    for (const x of d.driver) expect(versi.get(x.versiId)!.ptId).toBe(x.ptId);
    for (const s of d.saldoAwal) { expect(rek.get(s.rekeningId)!.ptId).toBe(s.ptId); if (s.imporId) expect(imp.get(s.imporId)!.ptId).toBe(s.ptId); }
    for (const a of d.aturanCocok) expect(kat.get(a.kategoriId)!.ptId).toBe(a.ptId);
    for (const p of d.pencairan) expect(versi.get(p.versiRencanaId!)!.ptId).toBe(p.ptId);
  });
  it('rekening: GJP 4 bank + KAS, Winata Mandiri/BNI + KAS, Gastron Mandiri + BCA; akhiran 4 digit', () => {
    const bank = (p: string) => d.rekening.filter((r) => r.ptId === p).map((r) => r.bank).sort();
    expect(bank('GJP')).toEqual(['BCA', 'BNI', 'KAS', 'MANDIRI', 'OCBC']);
    expect(bank('WINATA')).toEqual(['BNI', 'KAS', 'MANDIRI']);
    expect(bank('GASTRON')).toEqual(['BCA', 'MANDIRI']);
    for (const r of d.rekening) expect(r.bank === 'KAS' ? r.akhiran === null : /^\d{4}$/.test(r.akhiran ?? '')).toBe(true);
  });
  it('mutasi hanya di minggu terkunci (9 Nov - 6 Des 2026); tanpa kategori hanya 30 Nov - 6 Des; ada satu keluar GJP ke Sinar Kenari 3 Des tanpa persetujuan', () => {
    for (const m of d.mutasi) { expect(m.tanggal >= '2026-11-09' && m.tanggal <= '2026-12-06').toBe(true); }
    const tanpa = d.mutasi.filter((m) => m.kategoriId === null);
    expect(tanpa.length).toBeGreaterThan(0);
    expect(tanpa.every((m) => m.tanggal >= '2026-11-30')).toBe(true);
    const merah = d.mutasi.filter((m) => m.ptId === 'GJP' && m.tanggal === '2026-12-03' && m.jumlah < 0 && m.keterangan.includes('SINAR KENARI'));
    expect(merah).toHaveLength(1);
    expect(merah[0]!.persetujuanId).toBeNull();
    const k = d.kategori.find((x) => x.id === merah[0]!.kategoriId)!;
    expect(k.kelompok).toBe('antarperusahaan');
    expect(d.lawan.find((l) => l.id === k.lawanId)!.nama).toBe('PT Sinar Kenari REKAAN');
  });
  it('rencana versi lama terlalu optimis: penerimaan rencana minggu terkunci > aktual (tiap PT, jumlah seluruh minggu)', () => {
    for (const p of PT) {
      let rencana = 0, aktual = 0;
      for (const w1 of ['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30']) {
        const v = d.versi.find((x) => x.ptId === p && x.w1 === w1)!;
        for (const s of d.sel.filter((x) => x.versiId === v.id && x.minggu === w1)) {
          const k = d.kategori.find((x) => x.id === s.kategoriId)!;
          if (k.kelompok === 'penerimaan') rencana += s.nilai;
        }
        for (const m of d.mutasi) {
          const k = d.kategori.find((x) => x.id === m.kategoriId);
          if (m.ptId === p && k?.kelompok === 'penerimaan' && m.tanggal >= w1 && m.tanggal <= `${new Date(Date.parse(w1) + 6 * 86_400_000).toISOString().slice(0, 10)}`) aktual += m.jumlah;
        }
      }
      expect(rencana).toBeGreaterThan(0);
      expect(aktual).toBeLessThan(rencana); // aktual = rencana x 0,80-0,97 sehingga selalu di bawah
      expect(aktual).toBeGreaterThan(rencana * 0.78);
    }
  });
});

describe('buatRekaan: hitungan bisnis lewat hitungKasPT', () => {
  const d = buatRekaan();
  it('GJP merah tanpa pencairan: saldo awal ±0,6 M hanya 1,5x saldo minimum 400 jt, lalu bunga KMK + KI + gaji + modal kerja menggerus kas di bawah 400 jt', () => {
    const h = hitung(d, 'GJP', false);
    expect(h.warna).toBe('merah');
    expect(h.mingguMerahPertama).not.toBeNull();
    expect(h.terendah.dasar.nilai).toBeLessThan(400_000_000);
  });
  it('GJP: saldo dasar W13 dengan pencairan disetujui lebih tinggi tepat 1.500.000.000', () => {
    // Pencairan disetujui masuk baris Dana Pusat minggu 14 Des tanpa pita; tidak ada jadwal kembali di data ini,
    // jadi satu-satunya beda antara dua hitungan adalah +1.500.000.000 pada saldo semua minggu mulai W2.
    const tanpa = hitung(d, 'GJP', false);
    const dengan = hitung(d, 'GJP', true);
    expect(dengan.mingguan[12]!.saldoAkhir.dasar - tanpa.mingguan[12]!.saldoAkhir.dasar).toBe(1_500_000_000);
    expect(dengan.mingguan[0]!.saldoAkhir.dasar).toBe(tanpa.mingguan[0]!.saldoAkhir.dasar); // W1 belum terpengaruh
  });
  it('Gastron merah: marjin gas hampir nol, pokok bank (KI Mandiri) mulai Jan 2027, deposit jalur ditebus di muka', () => {
    const h = hitung(d, 'GASTRON', false);
    expect(h.warna).toBe('merah');
    // Pokok baru terlihat di 28 Jan 2027 (minggu ke-8, indeks 7): kas di minggu itu turun lebih dalam dari minggu sebelumnya.
    expect(h.mingguan[7]!.saldoAkhir.dasar).toBeLessThan(h.mingguan[6]!.saldoAkhir.dasar);
    const pokok = h.baris.find((b) => b.baris.kode === 'POKOK_MANDIRI')!;
    expect(pokok.sel.slice(0, 7).every((s) => s.nilai === 0)).toBe(true);
    expect(pokok.sel[7]!.nilai).toBeGreaterThan(0);
  });
  it('Winata bukan hijau: pita keyakinan B pada telur dan pakan menurunkan lintasan pesimis di bawah saldo minimum 250 jt', () => {
    const h = hitung(d, 'WINATA', false);
    expect(h.warna).not.toBe('hijau');
    expect(['kuning', 'merah']).toContain(h.warna);
  });
  it('tidak ada peringatan sel ganda / baris tak dikenal; saldo awal basi diberi tahu', () => {
    for (const p of PT) {
      const h = hitung(d, p, true);
      expect(h.peringatan.some((x) => x.includes('tidak dikenal'))).toBe(false);
      expect(h.peringatan.some((x) => x.includes('saldo awal basi'))).toBe(true);
    }
  });
});

describe('buatRekaan: aturan keluar pihak terkait dan Dana Pusat', () => {
  const d = buatRekaan();
  it('tidak ada sel untuk kategori dana_pusat_masuk / dana_pusat_kembali', () => {
    const dilarang = new Set(d.kategori.filter((k) => k.kelompok === 'dana_pusat_masuk' || k.kelompok === 'dana_pusat_kembali').map((k) => k.id));
    expect(dilarang.size).toBe(6);
    expect(d.sel.filter((s) => dilarang.has(s.kategoriId))).toHaveLength(0);
  });
  it('sel keluar ke pihak terkait / PT grup: persetujuan disetujui, lawan sama, dalam masa berlaku, jumlah <= jumlahMaks', () => {
    // GJP: 3 minggu x 50.000.000 = 150.000.000 <= 200.000.000.
    const terpakai = new Map<string, number>();
    let ada = 0;
    for (const s of d.sel) {
      const k = d.kategori.find((x) => x.id === s.kategoriId)!;
      const l = d.lawan.find((x) => x.id === k.lawanId);
      if (k.arah !== 'keluar' || !l || (l.jenis !== 'pihak_terkait' && l.jenis !== 'pt_grup') || s.nilai <= 0) continue;
      ada++;
      expect(s.persetujuanId).not.toBeNull();
      const p = d.persetujuanTerkait.find((x) => x.id === s.persetujuanId)!;
      expect(p.status).toBe('disetujui');
      expect(p.lawanId).toBe(k.lawanId);
      expect(p.ptId).toBe(s.ptId);
      expect(Date.parse(s.minggu) + 6 * 86_400_000).toBeGreaterThanOrEqual(Date.parse(p.berlakuMulai));
      expect(Date.parse(s.minggu)).toBeLessThanOrEqual(Date.parse(p.berlakuSampai));
      terpakai.set(p.id, (terpakai.get(p.id) ?? 0) + s.nilai);
    }
    expect(ada).toBe(3);
    for (const [pid, total] of terpakai) expect(total).toBeLessThanOrEqual(d.persetujuanTerkait.find((x) => x.id === pid)!.jumlahMaks);
    expect([...terpakai.values()]).toEqual([150_000_000]);
  });
});

describe('buatRekaan: tidak ada nomor rekening lengkap', () => {
  it('tak ada string bernilai \\d{8,} (kecuali UUID, sidik, dan tanggal)', () => {
    const d = buatRekaan();
    const uuid = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
    const curiga: string[] = [];
    const jalan = (x: unknown, kunci = ''): void => {
      if (typeof x === 'string') {
        if (kunci === 'sidik') return; // uuid:hash heksadesimal
        const bersih = x.replace(uuid, '').replace(/\d{4}-\d{2}-\d{2}(T[\d:.+Z-]+)?/g, '');
        if (/\d{8,}/.test(bersih)) curiga.push(`${kunci}=${x}`);
      } else if (Array.isArray(x)) x.forEach((e) => jalan(e, kunci));
      else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) jalan(v, k);
    };
    jalan(JSON.parse(JSON.stringify(d)));
    expect(curiga).toEqual([]);
  });
  it('pendeteksi benar-benar menangkap nomor rekening (uji tolak)', () => {
    const uuid = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
    expect(/\d{8,}/.test('rekening 1234567890'.replace(uuid, ''))).toBe(true);
    expect(/\d{8,}/.test('aaaaaaaa-0000-4000-8000-000000000012'.replace(uuid, ''))).toBe(false);
  });
});
