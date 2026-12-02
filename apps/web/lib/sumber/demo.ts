/**
 * Sumber data DEMO: data REKAAN di memori proses server. Aturan akses & uang dicerminkan dari
 * migrasi (RLS + fungsi + pemicu) supaya layar berperilaku sama dengan Supabase. Pagar sebenarnya
 * tetap di basis data (diuji di supabase/tests).
 */
import { buatRekaan, HARI_DEMO } from '@kas/data';
import type { Anggota, IsiData, Kategori, MutasiRow, PencairanRow, Sel, StatusKerja } from '@kas/data';
import {
  cocokkan, pelajari, periksaGerbang, hitungPusat, sidikMutasi, seninDari, tambahHari, bungaSederhana,
  JENIS_OTOMATIS, type HasilAging, type HasilUrai, type Pekerjaan, type Rupiah, type Tanggal,
} from '@kas/engine';
import { GalatAkses, GalatAturan, type KonteksPermintaan, type PaketAwal, type RingkasanImpor, type Sesi, type SumberData, type UsulanPencairan } from './jenis';
import { bolehBacaPt, bolehKerjaPt, bolehTulisPt, isGrup, isPemilik } from './akses';
import { barisDariKategori, dataGerbang, kembaliKeEngine, pencairanKeEngine } from '../pandangan';
import { terapkanPaket } from '../paket';

type Global = { __kasDemo?: IsiData; __kasDemoBerkas?: Map<string, Uint8Array> };
const g = globalThis as Global;

export function dataDemo(): IsiData {
  if (!g.__kasDemo) g.__kasDemo = buatRekaan();
  return g.__kasDemo;
}
export function resetDemo() { g.__kasDemo = buatRekaan(); }
function berkas(): Map<string, Uint8Array> {
  if (!g.__kasDemoBerkas) g.__kasDemoBerkas = new Map();
  return g.__kasDemoBerkas;
}

const uuid = () => crypto.randomUUID();
/** Sama dengan demoBolehDataAsli() di lib/sesi (tanpa impor server-only agar bisa diuji). */
const demoIzinkanData = () => process.env.KAS_UJI === '1' || process.env.NODE_ENV !== 'production';
const sekarang = () => new Date().toISOString();

export class SumberDemo implements SumberData {
  constructor(readonly sesi: Sesi) {}
  private get a(): Anggota { return this.sesi.anggota; }
  private get d(): IsiData { return dataDemo(); }
  hariIni(): string { return HARI_DEMO; }

  private audit(tabel: string, aksi: string, ptId: string | null, lama: unknown, baru: unknown) {
    const id = (this.d.audit.at(-1)?.id ?? 0) + 1;
    this.d.audit.push({ id, tabel, aksi, ptId, baris: null, lama: lama ?? null, baru: baru ?? null, oleh: this.a.userId, waktu: sekarang() });
  }
  private wajibTulis(pt: string) { if (!bolehTulisPt(this.a, pt)) throw new GalatAkses(`tidak boleh menulis data ${pt}`); }
  private wajibPemilik(apa: string) { if (!isPemilik(this.a)) throw new GalatAkses(`hanya Pemilik yang ${apa}`); }

  async muat(): Promise<IsiData> {
    const a = this.a, d = this.d;
    const pt = (x: { ptId: string | null }) => x.ptId !== null && bolehBacaPt(a, x.ptId);
    const grup = isGrup(a);
    return structuredClone({
      pt: d.pt.filter((p) => bolehBacaPt(a, p.id)),
      anggota: d.anggota.filter((x) => x.userId === a.userId || grup),
      pengaturan: d.pengaturan.filter((p) => p.ptId === null || bolehBacaPt(a, p.ptId)),
      lawan: d.lawan.filter((l) => l.ptId === null || bolehBacaPt(a, l.ptId)),
      rekening: d.rekening.filter(pt), saldoAwal: d.saldoAwal.filter(pt), kategori: d.kategori.filter(pt),
      versi: d.versi.filter(pt), sel: d.sel.filter(pt), driver: d.driver.filter(pt), kunciMinggu: d.kunciMinggu.filter(pt),
      impor: d.impor.filter(pt), aturanCocok: d.aturanCocok.filter(pt), mutasi: d.mutasi.filter(pt), aging: d.aging.filter(pt),
      fasilitas: d.fasilitas.filter(pt), jadwalFasilitas: d.jadwalFasilitas.filter(pt),
      pusatSetoran: grup ? d.pusatSetoran : [], pusatPengaturan: grup ? d.pusatPengaturan : { cadangan: 0, cadanganSampai: null },
      lepasCadangan: grup ? d.lepasCadangan : [], pencairan: d.pencairan.filter(pt), peristiwa: d.peristiwa.filter(pt),
      kembali: d.kembali.filter(pt), gerbang: d.gerbang.filter(pt), icSaldo: d.icSaldo.filter(pt),
      persetujuanTerkait: d.persetujuanTerkait.filter(pt),
      pekerjaan: d.pekerjaan.filter((p) => (p.ptId === null ? grup : bolehBacaPt(a, p.ptId))),
      skenario: grup ? d.skenario : [],
      audit: d.audit.filter((x) => grup || (x.ptId !== null && x.ptId !== 'PUSAT' && bolehBacaPt(a, x.ptId))),
    });
  }

  // ---------------- rencana ----------------
  private terkunci(pt: string, minggu: Tanggal) { return this.d.kunciMinggu.some((k) => k.ptId === pt && k.minggu === minggu); }

  private jagaSel(s: Sel) {
    const d = this.d;
    const v = d.versi.find((x) => x.id === s.versiId);
    if (!v || v.ptId !== s.ptId) throw new GalatAturan('versi tidak ada');
    if (v.status === 'arsip') throw new GalatAkses('versi rencana yang diarsip tidak boleh diubah');
    if (this.terkunci(s.ptId, s.minggu)) throw new GalatAkses(`minggu ${s.minggu} sudah dikunci`);
    if (s.minggu < v.w1 || s.minggu > tambahHari(v.w1, 84)) throw new GalatAturan('minggu di luar jendela versi');
    const k = d.kategori.find((x) => x.id === s.kategoriId);
    if (!k || k.ptId !== s.ptId) throw new GalatAturan('kategori tidak ada di PT ini');
    if (!Number.isSafeInteger(s.nilai) || s.nilai < 0) throw new GalatAturan('nilai harus rupiah bulat >= 0');
    if (s.rendah != null && s.rendah > s.nilai) throw new GalatAturan('rendah > nilai');
    if (s.tinggi != null && s.tinggi < s.nilai) throw new GalatAturan('tinggi < nilai');
    if (s.asal === 'aktual') throw new GalatAturan('aktual hanya dari mutasi rekening koran');
    if (k.kelompok === 'dana_pusat_masuk' || k.kelompok === 'dana_pusat_kembali') throw new GalatAkses('baris Dana Pusat diturunkan dari pencairan yang disetujui, tidak diketik');
    const l = k.lawanId ? d.lawan.find((x) => x.id === k.lawanId) : undefined;
    if (k.arah === 'keluar' && l && (l.jenis === 'pihak_terkait' || l.jenis === 'pt_grup') && Math.max(s.nilai, s.tinggi ?? 0) > 0) {
      if (!s.persetujuanId) throw new GalatAkses('keluar ke pihak terkait butuh persetujuan Pemilik');
      const p = d.persetujuanTerkait.find((x) => x.id === s.persetujuanId);
      const akhir = tambahHari(s.minggu, 6);
      if (!p || p.status !== 'disetujui' || p.lawanId !== k.lawanId || p.ptId !== s.ptId || akhir < p.berlakuMulai || s.minggu > p.berlakuSampai) throw new GalatAkses('persetujuan pihak terkait tidak berlaku untuk sel ini');
      const aktif = new Set(d.versi.filter((x) => x.status === 'aktif').map((x) => x.id));
      const terpakai = d.sel.filter((x) => x.persetujuanId === p.id && aktif.has(x.versiId) && !this.terkunci(x.ptId, x.minggu) && !(x.versiId === s.versiId && x.kategoriId === s.kategoriId && x.minggu === s.minggu)).reduce((t, x) => t + Math.max(x.nilai, x.tinggi ?? x.nilai), 0)
        + d.mutasi.filter((m) => m.persetujuanId === p.id && m.jumlah < 0).reduce((t, m) => t - m.jumlah, 0);
      if (terpakai + Math.max(s.nilai, s.tinggi ?? s.nilai) > p.jumlahMaks) throw new GalatAkses(`jumlah melampaui persetujuan pihak terkait (sisa ${p.jumlahMaks - terpakai})`);
    }
  }

  async simpanSel(daftar: Sel[]) {
    for (const s0 of daftar) {
      const s = { ...s0 };
      this.wajibTulis(s.ptId);
      if (s.usdSen != null && s.kursX100 != null) s.nilai = Math.round((s.usdSen * s.kursX100) / 10000);
      this.jagaSel(s);
      const i = this.d.sel.findIndex((x) => x.versiId === s.versiId && x.kategoriId === s.kategoriId && x.minggu === s.minggu);
      const lama = i >= 0 ? this.d.sel[i] : null;
      const baru = { ...s, diubah: sekarang(), diubahOleh: this.a.userId };
      if (i >= 0) this.d.sel[i] = baru; else this.d.sel.push(baru);
      this.audit('sel', i >= 0 ? 'UPDATE' : 'INSERT', s.ptId, lama, baru);
    }
  }
  async hapusSel(versiId: string, kategoriId: string, minggu: Tanggal) {
    const i = this.d.sel.findIndex((x) => x.versiId === versiId && x.kategoriId === kategoriId && x.minggu === minggu);
    if (i < 0) return;
    const s = this.d.sel[i]!;
    this.wajibTulis(s.ptId);
    if (this.d.versi.find((v) => v.id === versiId)?.status === 'arsip') throw new GalatAkses('versi arsip beku');
    if (this.terkunci(s.ptId, minggu)) throw new GalatAkses('minggu terkunci');
    this.d.sel.splice(i, 1);
    this.audit('sel', 'DELETE', s.ptId, s, null);
  }
  async simpanDriver(dr: Omit<IsiData['driver'][number], 'id'>, selDriver: Sel[]) {
    this.wajibTulis(dr.ptId);
    const v = this.d.versi.find((x) => x.id === dr.versiId);
    if (!v || v.status === 'arsip') throw new GalatAkses('driver versi arsip tidak boleh diubah');
    const i = this.d.driver.findIndex((x) => x.versiId === dr.versiId && x.kode === dr.kode);
    const baru = { ...dr, id: i >= 0 ? this.d.driver[i]!.id : uuid() };
    if (i >= 0) this.d.driver[i] = baru; else this.d.driver.push(baru);
    this.audit('driver', i >= 0 ? 'UPDATE' : 'INSERT', dr.ptId, null, baru);
    await this.simpanSel(selDriver.filter((s) => !this.terkunci(s.ptId, s.minggu)));
  }
  async simpanKategori(k: Omit<Kategori, 'id'> & { id?: string }) {
    this.wajibTulis(k.ptId);
    const l = k.lawanId ? this.d.lawan.find((x) => x.id === k.lawanId) : undefined;
    if (k.kelompok === 'antarperusahaan' && !(l && (l.jenis === 'pihak_terkait' || l.jenis === 'pt_grup'))) throw new GalatAturan('kategori antarperusahaan wajib punya lawan pihak terkait atau PT grup');
    if ((k.kelompok === 'dana_pusat_masuk' || k.kelompok === 'dana_pusat_kembali') && l?.jenis !== 'pusat') throw new GalatAturan('kategori Dana Pusat wajib berlawan PUSAT');
    if (k.id) {
      const i = this.d.kategori.findIndex((x) => x.id === k.id);
      const lama = this.d.kategori[i];
      if (!lama || lama.ptId !== k.ptId) throw new GalatAturan('kategori tidak ada');
      const dipakai = this.d.sel.some((s) => s.kategoriId === k.id) || this.d.mutasi.some((m) => m.kategoriId === k.id);
      if (dipakai && (lama.lawanId !== k.lawanId || lama.arah !== k.arah || lama.kelompok !== k.kelompok)) throw new GalatAturan('arah, kelompok, dan lawan kategori yang sudah dipakai tidak boleh diganti; buat kategori baru');
      this.d.kategori[i] = { ...lama, ...k, id: k.id };
      this.audit('kategori', 'UPDATE', k.ptId, lama, this.d.kategori[i]);
      return k.id;
    }
    if (this.d.kategori.some((x) => x.ptId === k.ptId && x.kode === k.kode)) throw new GalatAturan(`kode ${k.kode} sudah ada`);
    const id = uuid();
    this.d.kategori.push({ ...k, id });
    this.audit('kategori', 'INSERT', k.ptId, null, k);
    return id;
  }
  async simpanSaldoAwal(s: Omit<IsiData['saldoAwal'][number], 'id'>) {
    this.wajibTulis(s.ptId);
    if (!this.d.rekening.some((r) => r.id === s.rekeningId && r.ptId === s.ptId)) throw new GalatAturan('rekening tidak ada di PT ini');
    const baru = { ...s, id: uuid() };
    this.d.saldoAwal = this.d.saldoAwal.filter((x) => !(x.rekeningId === s.rekeningId && x.tanggal === s.tanggal && x.status === s.status));
    this.d.saldoAwal.push(baru);
    this.audit('saldo_awal', 'INSERT', s.ptId, null, baru);
  }
  async kunciMinggu(ptId: string, minggu: Tanggal) {
    this.wajibTulis(ptId);
    if (seninDari(minggu) !== minggu) throw new GalatAturan('minggu harus Senin');
    if (tambahHari(minggu, 6) >= this.hariIni()) throw new GalatAturan(`minggu ${minggu} belum lewat; kunci sesudah Minggu ${tambahHari(minggu, 6)}`);
    if (!this.terkunci(ptId, minggu)) { this.d.kunciMinggu.push({ ptId, minggu }); this.audit('kunci_minggu', 'INSERT', ptId, null, { minggu }); }
  }
  async gulir(ptId: string, w1Baru: Tanggal) {
    this.wajibTulis(ptId);
    if (seninDari(w1Baru) !== w1Baru) throw new GalatAturan('W1 harus Senin');
    if (w1Baru > seninDari(this.hariIni())) throw new GalatAturan('tidak boleh menggulir ke minggu yang belum dimulai');
    const lama = this.d.versi.find((v) => v.ptId === ptId && v.status === 'aktif');
    if (lama && w1Baru !== tambahHari(lama.w1, 7)) throw new GalatAturan(`gulir satu minggu per langkah: W1 baru harus ${tambahHari(lama.w1, 7)}`);
    const versiBaru = uuid();
    let disalin = 0, dilewati = 0, dibawa = 0;
    if (lama) lama.status = 'arsip';
    this.d.versi.push({ id: versiBaru, ptId, w1: w1Baru, status: 'aktif', catatan: `gulir dari ${lama?.w1 ?? '-'}`, dibuat: sekarang() });
    if (lama) {
      const w13 = tambahHari(w1Baru, 84);
      const kat = new Map(this.d.kategori.map((k) => [k.id, k]));
      for (const s of this.d.sel.filter((x) => x.versiId === lama.id && x.minggu >= w1Baru && x.minggu < w13)) {
        try { this.jagaSel({ ...s, versiId: versiBaru }); } catch { dilewati++; continue; }
        this.d.sel.push({ ...s, versiId: versiBaru }); disalin++;
      }
      // sisa minggu yang dikunci (rencana - aktual) dibawa ke W1 baru (P2 #7, sama dengan SQL 0011)
      const dikunci = tambahHari(w1Baru, -7);
      for (const s0 of this.d.sel.filter((x) => x.versiId === lama.id && x.minggu === dikunci && x.nilai > 0)) {
        const k = kat.get(s0.kategoriId);
        const l = k?.lawanId ? this.d.lawan.find((x) => x.id === k.lawanId) : undefined;
        if (!k || ['dana_pusat_masuk', 'dana_pusat_kembali', 'pindah_buku'].includes(k.kelompok) || (k.arah === 'keluar' && l && (l.jenis === 'pihak_terkait' || l.jenis === 'pt_grup'))) continue;
        const akt = this.d.mutasi.filter((m) => m.kategoriId === k.id && m.tanggal >= dikunci && m.tanggal <= tambahHari(dikunci, 6)).reduce((t, m) => t + (k.arah === 'masuk' ? m.jumlah : -m.jumlah), 0);
        const sisa = s0.nilai - akt;
        if (sisa <= 0) continue;
        const ada = this.d.sel.find((x) => x.versiId === versiBaru && x.kategoriId === k.id && x.minggu === w1Baru);
        if (ada) Object.assign(ada, { nilai: ada.nilai + sisa, rendah: null, tinggi: null, keyakinan: 'C', usdSen: null, kursX100: null, catatan: `${ada.catatan ? ada.catatan + '; ' : ''}sisa minggu ${dikunci} yang belum terjadi` });
        else this.d.sel.push({ versiId: versiBaru, ptId, kategoriId: k.id, minggu: w1Baru, nilai: sisa, rendah: null, tinggi: null, keyakinan: 'C', asal: 'gulir', usdSen: null, kursX100: null, catatan: `sisa minggu ${dikunci} yang belum terjadi`, persetujuanId: null });
        dibawa++;
      }
      const per = new Map<string, number>();
      for (const s of this.d.sel.filter((x) => x.versiId === lama.id && x.minggu >= tambahHari(w13, -28) && x.minggu < w13 && (x.asal === 'tebakan' || x.asal === 'gulir'))) {
        const k = kat.get(s.kategoriId);
        const l = k?.lawanId ? this.d.lawan.find((x) => x.id === k.lawanId) : undefined;
        if (!k || k.kelompok === 'dana_pusat_masuk' || k.kelompok === 'dana_pusat_kembali' || (k.arah === 'keluar' && l && (l.jenis === 'pihak_terkait' || l.jenis === 'pt_grup'))) continue;
        per.set(s.kategoriId, (per.get(s.kategoriId) ?? 0) + s.nilai);
      }
      for (const [kategoriId, jumlah] of per) this.d.sel.push({ versiId: versiBaru, ptId, kategoriId, minggu: w13, nilai: Math.round(jumlah / 4), rendah: null, tinggi: null, keyakinan: 'C', asal: 'gulir', usdSen: null, kursX100: null, catatan: 'rata-rata 4 minggu (gulir otomatis)', persetujuanId: null });
      for (const dr of this.d.driver.filter((x) => x.versiId === lama.id)) this.d.driver.push({ ...dr, id: uuid(), versiId: versiBaru });
    }
    await this.kunciMinggu(ptId, tambahHari(w1Baru, -7));
    this.audit('versi_rencana', 'INSERT', ptId, null, { versiBaru, w1Baru });
    void dibawa;
    return { versiBaru, disalin, dilewati };
  }
  async aturSaldoMinimum(ptId: string, nilai: Rupiah, otomatis: boolean) {
    this.wajibPemilik('mengatur saldo minimum');
    const p = this.d.pt.find((x) => x.id === ptId);
    if (!p) throw new GalatAturan('PT tidak ada');
    const lama = { ...p };
    p.saldoMinimum = nilai; p.saldoMinimumOtomatis = otomatis;
    this.audit('pt', 'UPDATE', ptId, lama, p);
  }
  async simpanPengaturan(kunci: string, ptId: string | null, nilai: unknown) {
    this.wajibPemilik('mengubah pengaturan');
    this.d.pengaturan = this.d.pengaturan.filter((p) => !(p.kunci === kunci && p.ptId === ptId));
    this.d.pengaturan.push({ kunci, ptId, nilai });
    this.audit('pengaturan', 'UPDATE', ptId, null, { kunci, nilai });
  }

  // ---------------- aktual ----------------
  async imporRekeningKoran(ptId: string, rekeningId: string, hasil: HasilUrai, namaBerkas: string, storagePath: string) {
    this.wajibTulis(ptId);
    if (!storagePath?.startsWith(`${ptId}/`) || !berkas().has(`rekening-koran/${storagePath}`)) throw new GalatAturan(`impor rekening koran wajib menunjuk berkas yang sudah diunggah ke folder ${ptId}`);
    const rek = this.d.rekening.find((r) => r.id === rekeningId && r.ptId === ptId);
    if (!rek) throw new GalatAturan('rekening tidak ada di PT ini');
    const imporId = uuid();
    this.d.impor.push({ id: imporId, ptId, jenis: 'rekening_koran', bank: hasil.bank, namaBerkas, ringkasan: { mutasi: hasil.mutasi.length, peringatan: hasil.peringatan, periode: hasil.periode }, waktu: sekarang() });
    const ada = new Set(this.d.mutasi.filter((m) => m.rekeningId === rekeningId).map((m) => m.sidik));
    const baris = barisDariKategori(this.d, ptId);
    const versi = this.d.versi.find((v) => v.ptId === ptId && v.status === 'aktif');
    const aturan = this.d.aturanCocok.filter((x) => x.ptId === ptId).map((x) => ({ id: x.id, pola: x.pola, arah: x.arah, barisId: x.kategoriId, bobot: x.bobot }));
    const rencana = versi ? this.d.sel.filter((s) => s.versiId === versi.id).map((s) => ({ barisId: s.kategoriId, minggu: s.minggu, nilai: s.nilai })) : [];
    const baru = hasil.mutasi.map((m) => ({ m, sidik: sidikMutasi(rekeningId, m) })).filter((x) => !ada.has(x.sidik));
    const cocok = cocokkan(baru.map((x, i) => ({ id: String(i), tanggal: x.m.tanggal, keterangan: x.m.keterangan, jumlah: x.m.jumlah })), { aturan, baris, rencana, w1: versi?.w1 ?? seninDari(this.hariIni()) });
    let nCocok = 0;
    baru.forEach((x, i) => {
      const c = cocok[i]!;
      if (c.barisId) nCocok++;
      const row: MutasiRow = { id: uuid(), ptId, rekeningId, imporId, tanggal: x.m.tanggal, keterangan: x.m.keterangan, jumlah: x.m.jumlah, saldo: x.m.saldo, sidik: x.sidik, kategoriId: c.barisId, caraCocok: c.cara, alasanCocok: c.alasan, persetujuanId: null };
      this.d.mutasi.push(row);
    });
    if (hasil.saldoAkhir !== null && hasil.periode) {
      await this.simpanSaldoAwal({ ptId, rekeningId, tanggal: hasil.periode.sampai, saldo: hasil.saldoAkhir, status: 'rekening_koran', sumber: namaBerkas, imporId });
    } else {
      const terakhir = [...hasil.mutasi].reverse().find((m) => m.saldo !== null);
      if (terakhir) await this.simpanSaldoAwal({ ptId, rekeningId, tanggal: terakhir.tanggal, saldo: terakhir.saldo!, status: 'rekening_koran', sumber: namaBerkas, imporId });
    }
    this.audit('mutasi', 'INSERT', ptId, null, { imporId, baru: baru.length });
    return { imporId, baru: baru.length, ganda: hasil.mutasi.length - baru.length, cocok: nCocok };
  }
  async kategorikanMutasi(mutasiId: string, kategoriId: string | null, persetujuanId: string | null = null) {
    const m = this.d.mutasi.find((x) => x.id === mutasiId);
    if (!m) throw new GalatAturan('mutasi tidak ada');
    this.wajibTulis(m.ptId);
    if (this.d.kunciMinggu.some((k) => k.ptId === m.ptId && m.tanggal >= k.minggu && m.tanggal <= tambahHari(k.minggu, 6))) throw new GalatAkses('mutasi di minggu terkunci tidak boleh diubah');
    if (kategoriId && !this.d.kategori.some((k) => k.id === kategoriId && k.ptId === m.ptId)) throw new GalatAturan('kategori tidak ada di PT ini');
    const kat = kategoriId ? this.d.kategori.find((x) => x.id === kategoriId) : undefined;
    if (kat?.kelompok === 'dana_pusat_masuk' && (m.jumlah <= 0 || !this.d.pencairan.some((c) => c.ptId === m.ptId && (c.status === 'dicatat_keluar' || c.status === 'diterima_pt')))) {
      throw new GalatAturan('mutasi hanya boleh berlabel Dana Pusat masuk bila ada pencairan yang sudah dicatat keluar ke PT ini');
    }
    if (kat?.kelompok === 'dana_pusat_kembali' && (m.jumlah >= 0 || !this.d.pencairan.some((c) => c.ptId === m.ptId && (c.status === 'dicatat_keluar' || c.status === 'diterima_pt') && c.bentuk !== 'setoran_modal'))) {
      throw new GalatAturan('mutasi hanya boleh berlabel kembali ke Dana Pusat bila PT punya pinjaman Dana Pusat');
    }
    if (persetujuanId) {
      const p = this.d.persetujuanTerkait.find((x) => x.id === persetujuanId);
      const k = kat;
      if (!p || p.status !== 'disetujui' || p.ptId !== m.ptId || p.lawanId !== k?.lawanId || m.tanggal < p.berlakuMulai || m.tanggal > p.berlakuSampai || m.jumlah >= 0) throw new GalatAkses('persetujuan tidak berlaku untuk mutasi ini');
      const aktif = new Set(this.d.versi.filter((x) => x.status === 'aktif').map((x) => x.id));
      const terpakai = this.d.sel.filter((x) => x.persetujuanId === p.id && aktif.has(x.versiId) && !this.terkunci(x.ptId, x.minggu)).reduce((t, x) => t + Math.max(x.nilai, x.tinggi ?? x.nilai), 0)
        + this.d.mutasi.filter((x) => x.persetujuanId === p.id && x.jumlah < 0 && x.id !== m.id).reduce((t, x) => t - x.jumlah, 0);
      if (terpakai - m.jumlah > p.jumlahMaks) throw new GalatAkses('mutasi melampaui kuota persetujuan pihak terkait');
    }
    const lama = { ...m };
    m.kategoriId = kategoriId; m.caraCocok = kategoriId ? 'manual' : null; m.alasanCocok = kategoriId ? 'dikategorikan manual' : null; m.persetujuanId = persetujuanId;
    if (kategoriId) {
      const aturan = this.d.aturanCocok.filter((x) => x.ptId === m.ptId).map((x) => ({ id: x.id, pola: x.pola, arah: x.arah, barisId: x.kategoriId, bobot: x.bobot }));
      const h = pelajari(aturan, m.keterangan, m.jumlah, kategoriId, uuid);
      if (h.berubah) {
        const b = h.berubah;
        const i = this.d.aturanCocok.findIndex((x) => x.id === b.id);
        const row = { id: b.id, ptId: m.ptId, pola: b.pola, arah: b.arah, kategoriId: b.barisId, bobot: b.bobot };
        if (i >= 0) this.d.aturanCocok[i] = row; else this.d.aturanCocok.push(row);
      }
    }
    this.audit('mutasi', 'UPDATE', m.ptId, lama, m);
  }
  async imporAging(ptId: string, hasil: HasilAging, namaBerkas: string) {
    this.wajibTulis(ptId);
    const tanggal = hasil.tanggalLaporan ?? this.hariIni();
    const imporId = uuid();
    this.d.impor.push({ id: imporId, ptId, jenis: 'aging_ar', bank: null, namaBerkas, ringkasan: { baris: hasil.baris.length, peringatan: hasil.peringatan }, waktu: sekarang() });
    for (const b of hasil.baris) {
      const umur = b.h90Lebih > 0 ? 91 : b.h61_90 > 0 ? 61 : b.h31_60 > 0 ? 31 : b.h1_30 > 0 ? 1 : 0;
      this.d.aging.push({ id: uuid(), ptId, tanggalLaporan: tanggal, namaCustomer: b.namaCustomer, belumJt: b.belumJt, h1_30: b.h1_30, h31_60: b.h31_60, h61_90: b.h61_90, h90Lebih: b.h90Lebih, umurTertua: umur });
    }
    this.audit('aging_ar', 'INSERT', ptId, null, { baris: hasil.baris.length });
    return { baris: hasil.baris.length };
  }

  // ---------------- Dana Pusat ----------------
  private peristiwa(c: PencairanRow, ke: PencairanRow['status'], catatan: string | null, gerbang: unknown = null, versiId: string | null = null) {
    const id = (this.d.peristiwa.at(-1)?.id ?? 0) + 1;
    this.d.peristiwa.push({ id, pencairanId: c.id, ptId: c.ptId, dariStatus: c.id && this.d.peristiwa.some((e) => e.pencairanId === c.id) ? c.status : null, keStatus: ke, oleh: this.a.userId, peranOleh: this.a.peran, waktu: sekarang(), versiRencanaId: versiId, gerbang, catatan });
    const lama = { ...c };
    c.status = ke;
    this.audit('pencairan', 'UPDATE', c.ptId, lama, c);
  }
  private pencairan(id: string) {
    const c = this.d.pencairan.find((x) => x.id === id);
    if (!c) throw new GalatAturan('pencairan tidak ada');
    return c;
  }
  private pusatSekarang() {
    const d = this.d;
    return hitungPusat({ w1: seninDari(this.hariIni()), hariIni: this.hariIni(), setoran: d.pusatSetoran, pencairan: pencairanKeEngine(d), kembali: kembaliKeEngine(d), cadangan: d.pusatPengaturan.cadangan, cadanganSampai: d.pusatPengaturan.cadanganSampai, lepasCadangan: d.lepasCadangan.reduce((s, l) => s + l.jumlah, 0) }).sekarang;
  }
  async usulPencairan(u: UsulanPencairan, _k?: KonteksPermintaan) {
    if (this.a.peran === 'pengamat' || !(isGrup(this.a) || bolehTulisPt(this.a, u.ptId))) throw new GalatAkses(`tidak boleh mengusulkan pencairan untuk ${u.ptId}`);
    if (!u.alasan || u.alasan.trim().length < 5) throw new GalatAturan('alasan pencairan wajib diisi');
    if (!Number.isSafeInteger(u.jumlah) || u.jumlah <= 0) throw new GalatAturan('jumlah harus rupiah bulat > 0');
    if (seninDari(u.minggu) !== u.minggu) throw new GalatAturan('minggu harus Senin');
    const versi = this.d.versi.find((v) => v.ptId === u.ptId && v.status === 'aktif');
    const c: PencairanRow = { id: uuid(), ptId: u.ptId, jumlah: u.jumlah, minggu: u.minggu, bentuk: u.bentuk, bungaBps: u.bungaBps, jatuhTempo: u.jatuhTempo, alasan: u.alasan, status: 'diusulkan', versiRencanaId: versi?.id ?? null, skenarioId: u.skenarioId ?? null, diusulkanOleh: this.a.userId, dibuat: sekarang(), buktiPerjanjian: null, buktiTransfer: null, tanggalKeluar: null };
    this.d.pencairan.push(c);
    const id = (this.d.peristiwa.at(-1)?.id ?? 0) + 1;
    this.d.peristiwa.push({ id, pencairanId: c.id, ptId: c.ptId, dariStatus: null, keStatus: 'diusulkan', oleh: this.a.userId, peranOleh: this.a.peran, waktu: sekarang(), versiRencanaId: c.versiRencanaId, gerbang: null, catatan: u.alasan });
    this.audit('pencairan', 'INSERT', c.ptId, null, c);
    return c.id;
  }
  async setujuiPencairan(id: string, versiId: string, alasanTimpa: string | null, _k?: KonteksPermintaan) {
    this.wajibPemilik('menyetujui pencairan');
    const c = this.pencairan(id);
    if (c.status !== 'diusulkan') throw new GalatAturan(`pencairan berstatus ${c.status}, bukan diusulkan`);
    if (!this.d.versi.some((v) => v.id === versiId && v.ptId === c.ptId && v.status === 'aktif')) throw new GalatAturan('versi rencana aktif yang dilihat saat menyetujui wajib disebut');
    const pusat = this.pusatSekarang();
    if (c.jumlah > pusat.tersedia) throw new GalatAturan(`Dana Pusat tersedia ${pusat.tersedia} kurang dari ${c.jumlah}`);
    const gerbang = periksaGerbang(this.d.gerbang.filter((x) => x.ptId === c.ptId), dataGerbang(this.d, c.ptId, this.hariIni()));
    const gagal = gerbang.filter((x) => !x.lulus).length;
    if (gagal > 0 && (!alasanTimpa || alasanTimpa.trim().length < 10)) throw new GalatAturan(`${gagal} gerbang gagal; tulis alasan menimpa (min. 10 huruf)`);
    c.versiRencanaId = versiId;
    this.peristiwa(c, 'disetujui', alasanTimpa, { hasil: gerbang, gagal }, versiId);
  }
  async tolakPencairan(id: string, catatan: string) {
    this.wajibPemilik('menolak pencairan');
    const c = this.pencairan(id);
    if (c.status !== 'diusulkan' && c.status !== 'disetujui') throw new GalatAturan(`pencairan berstatus ${c.status} tidak bisa ditolak`);
    this.peristiwa(c, 'ditolak', catatan);
  }
  async batalkanPencairan(id: string, catatan: string) {
    const c = this.pencairan(id);
    if (!(isPemilik(this.a) || (c.diusulkanOleh === this.a.userId && bolehBacaPt(this.a, c.ptId)))) throw new GalatAkses('tidak boleh membatalkan pencairan ini');
    if (c.status !== 'diusulkan') throw new GalatAturan('hanya usulan yang bisa dibatalkan');
    this.peristiwa(c, 'dibatalkan', catatan);
  }
  async catatKeluarPencairan(id: string, buktiTransfer: string, buktiPerjanjian: string | null, tanggal: Tanggal | null) {
    this.wajibPemilik('mencatat dana keluar');
    const c = this.pencairan(id);
    if (c.status !== 'disetujui') throw new GalatAturan(`pencairan harus disetujui dulu (status ${c.status})`);
    if (!buktiTransfer?.startsWith('PUSAT/')) throw new GalatAturan('bukti transfer wajib (berkas di folder PUSAT/)');
    if (!berkas().has(`bukti/${buktiTransfer}`)) throw new GalatAturan(`bukti transfer ${buktiTransfer} tidak ada di penyimpanan bukti`);
    c.buktiTransfer = buktiTransfer; c.buktiPerjanjian = buktiPerjanjian ?? c.buktiPerjanjian; c.tanggalKeluar = tanggal ?? this.hariIni();
    this.peristiwa(c, 'dicatat_keluar', null);
    if (c.bentuk !== 'setoran_modal') {
      const lawanPusat = this.d.lawan.find((l) => l.jenis === 'pusat' && l.ptId === null);
      const fasId = uuid();
      this.d.fasilitas.push({ id: fasId, ptId: c.ptId, lawanId: lawanPusat?.id ?? null, jenis: 'dana_pusat', nama: `Dana Pusat ${c.minggu}`, plafon: c.jumlah, saldo: c.jumlah, saldoTanggal: this.hariIni(), bungaBps: c.bungaBps, mulai: c.minggu, tenorBulan: null, keyakinanJadwal: c.jatuhTempo ? 'B' : 'C', covenantDscrX100: null, pencairanId: c.id, catatan: null });
      if (c.jatuhTempo) {
        const hari = Math.max(0, (Date.parse(c.jatuhTempo) - Date.parse(c.minggu)) / 86400000);
        const bunga = bungaSederhana(c.jumlah, c.bungaBps, hari);
        this.d.kembali.push({ id: uuid(), pencairanId: c.id, ptId: c.ptId, tanggal: c.jatuhTempo, pokok: c.jumlah, bunga, status: 'rencana', pokokDiterima: 0, bungaDiterima: 0, tanggalDiterima: null });
        this.d.jadwalFasilitas.push({ fasilitasId: fasId, ptId: c.ptId, tanggal: c.jatuhTempo, pokok: c.jumlah, bunga, keyakinan: 'B' });
      }
    }
  }
  async terimaPencairan(id: string) {
    const c = this.pencairan(id);
    if (!bolehTulisPt(this.a, c.ptId)) throw new GalatAkses('hanya keuangan PT penerima atau Pemilik');
    if (c.status !== 'dicatat_keluar') throw new GalatAturan(`pencairan belum dicatat keluar (status ${c.status})`);
    this.peristiwa(c, 'diterima_pt', null);
  }
  async aturJadwalKembali(pencairanId: string, jadwal: { tanggal: Tanggal; pokok: Rupiah; bunga: Rupiah }[]) {
    this.wajibPemilik('mengatur jadwal kembali');
    const c = this.pencairan(pencairanId);
    if (!['dicatat_keluar', 'diterima_pt'].includes(c.status) || c.bentuk === 'setoran_modal') throw new GalatAturan('jadwal kembali hanya untuk pinjaman yang sudah keluar');
    const diterima = this.d.kembali.filter((k) => k.pencairanId === c.id).reduce((s, k) => s + k.pokokDiterima, 0);
    const total = jadwal.reduce((s, j) => s + j.pokok, 0);
    if (total !== c.jumlah - diterima) throw new GalatAturan(`jumlah pokok jadwal (${total}) harus sama dengan sisa pokok`);
    // P5 #3 (cermin SQL 0013): baris terbayar sebagian ditutup sebesar yang diterima
    for (const k of this.d.kembali) {
      if (k.pencairanId === c.id && k.status === 'rencana' && k.pokokDiterima > 0) { k.pokok = k.pokokDiterima; k.bunga = k.bungaDiterima; k.status = 'diterima_pusat'; }
    }
    this.d.kembali = this.d.kembali.filter((k) => !(k.pencairanId === c.id && k.status === 'rencana' && k.pokokDiterima === 0));
    const fas = this.d.fasilitas.find((f) => f.pencairanId === c.id);
    if (fas) { this.d.jadwalFasilitas = this.d.jadwalFasilitas.filter((j) => j.fasilitasId !== fas.id); fas.keyakinanJadwal = 'B'; }
    for (const j of jadwal) {
      this.d.kembali.push({ id: uuid(), pencairanId: c.id, ptId: c.ptId, tanggal: j.tanggal, pokok: j.pokok, bunga: j.bunga, status: 'rencana', pokokDiterima: 0, bungaDiterima: 0, tanggalDiterima: null });
      if (fas) this.d.jadwalFasilitas.push({ fasilitasId: fas.id, ptId: c.ptId, tanggal: j.tanggal, pokok: j.pokok, bunga: j.bunga, keyakinan: 'B' });
    }
  }
  async catatKembaliDiterima(kembaliId: string, pokok: Rupiah, bunga: Rupiah, tanggal: Tanggal) {
    this.wajibPemilik('mencatat pengembalian');
    const k = this.d.kembali.find((x) => x.id === kembaliId);
    if (!k || k.status !== 'rencana') throw new GalatAturan('jadwal kembali tidak ada atau sudah lunas');
    if (pokok < 0 || bunga < 0 || k.pokokDiterima + pokok > k.pokok) throw new GalatAturan('pokok diterima melebihi jadwal');
    k.pokokDiterima += pokok; k.bungaDiterima += bunga; k.tanggalDiterima = tanggal;
    if (k.pokokDiterima >= k.pokok) k.status = 'diterima_pusat';
    const f = this.d.fasilitas.find((x) => x.pencairanId === k.pencairanId);
    if (f) { f.saldo -= pokok; f.saldoTanggal = tanggal; }
  }
  async setorPusat(tanggal: Tanggal, jumlah: Rupiah, keterangan: string) {
    this.wajibPemilik('mencatat setoran Dana Pusat');
    if (!Number.isSafeInteger(jumlah) || jumlah === 0) throw new GalatAturan('jumlah setoran harus rupiah bulat bukan nol');
    if (!keterangan?.trim()) throw new GalatAturan('keterangan setoran wajib');
    const baris = { id: uuid(), tanggal, jumlah, keterangan };
    this.d.pusatSetoran.push(baris);
    this.audit('pusat_setoran', 'INSERT', 'PUSAT', null, baris);
  }
  async aturCadangan(jumlah: Rupiah, sampai: Tanggal) {
    this.wajibPemilik('mengatur cadangan');
    const lama = this.pusatSekarang().cadangan;
    const baru = this.hariIni() <= sampai ? jumlah : 0;
    if (baru < lama) throw new GalatAturan(`cadangan aktif ${lama} tidak boleh turun lewat atur cadangan; pakai lepas cadangan dengan alasan tertulis`);
    const lepas = this.d.lepasCadangan.reduce((s, l) => s + l.jumlah, 0);
    this.d.pusatPengaturan = { cadangan: jumlah + lepas, cadanganSampai: sampai };
    this.audit('pusat_pengaturan', 'UPDATE', 'PUSAT', null, this.d.pusatPengaturan);
  }
  async lepasCadangan(jumlah: Rupiah, alasan: string) {
    this.wajibPemilik('melepas cadangan');
    if (!alasan || alasan.trim().length < 10) throw new GalatAturan('alasan tertulis minimal 10 huruf');
    const cad = this.pusatSekarang().cadangan;
    if (jumlah <= 0 || jumlah > cad) throw new GalatAturan(`cadangan aktif hanya ${cad}`);
    this.d.lepasCadangan.push({ id: uuid(), jumlah, alasan, oleh: this.a.userId, waktu: sekarang() });
    this.audit('pusat_lepas_cadangan', 'INSERT', 'PUSAT', null, { jumlah, alasan });
  }
  async ajukanKeluarTerkait(i: { ptId: string; lawanId: string; jumlah: Rupiah; mulai: Tanggal; sampai: Tanggal; alasan: string }) {
    if (!(bolehTulisPt(this.a, i.ptId) || isGrup(this.a)) || this.a.peran === 'pengamat') throw new GalatAkses(`tidak boleh mengajukan untuk ${i.ptId}`);
    const l = this.d.lawan.find((x) => x.id === i.lawanId);
    if (!l || (l.jenis !== 'pihak_terkait' && l.jenis !== 'pt_grup')) throw new GalatAturan('lawan bukan pihak terkait / PT grup');
    if (i.sampai < i.mulai) throw new GalatAturan('tanggal berlaku terbalik');
    const id = uuid();
    this.d.persetujuanTerkait.push({ id, ptId: i.ptId, lawanId: i.lawanId, jumlahMaks: i.jumlah, berlakuMulai: i.mulai, berlakuSampai: i.sampai, alasan: i.alasan, status: 'diajukan', diajukanOleh: this.a.userId, diputuskanOleh: null, waktuPutus: null, catatanPutus: null });
    this.audit('persetujuan_terkait', 'INSERT', i.ptId, null, i);
    return id;
  }
  async putuskanKeluarTerkait(id: string, setuju: boolean, catatan: string | null) {
    this.wajibPemilik('memutuskan keluar ke pihak terkait');
    const p = this.d.persetujuanTerkait.find((x) => x.id === id);
    if (!p || p.status !== 'diajukan') throw new GalatAturan('pengajuan tidak ada atau sudah diputuskan');
    p.status = setuju ? 'disetujui' : 'ditolak'; p.diputuskanOleh = this.a.userId; p.waktuPutus = sekarang(); p.catatanPutus = catatan;
    this.audit('persetujuan_terkait', 'UPDATE', p.ptId, null, p);
  }
  async cabutKeluarTerkait(id: string, catatan: string) {
    this.wajibPemilik('mencabut persetujuan');
    const p = this.d.persetujuanTerkait.find((x) => x.id === id);
    if (!p || p.status !== 'disetujui') throw new GalatAturan('persetujuan tidak aktif');
    p.status = 'dicabut'; p.catatanPutus = catatan; p.waktuPutus = sekarang();
    this.audit('persetujuan_terkait', 'UPDATE', p.ptId, null, p);
  }

  // ---------------- kendali ----------------
  async sinkronPekerjaan(ptId: string | null, daftar: Pekerjaan[], jenis: readonly string[] = JENIS_OTOMATIS) {
    if (!isGrup(this.a)) throw new GalatAkses('sinkron pekerjaan otomatis hanya pemilik/kontroler');
    let dibuat = 0, diperbarui = 0, ditutup = 0;
    const kunci = new Set(daftar.map((x) => x.kunci));
    for (const p of daftar) {
      const ada = this.d.pekerjaan.find((x) => x.kunci === p.kunci && x.ptId === ptId && (x.status === 'terbuka' || x.status === 'proses'));
      if (ada) { ada.judul = p.judul; ada.rincian = p.rincian; ada.rupiahDibuka = p.rupiahDibuka; diperbarui++; continue; }
      const sebelum = this.d.pekerjaan.filter((x) => x.kunci === p.kunci && x.ptId === ptId).sort((a, b) => b.dibuat.localeCompare(a.dibuat));
      const batal30 = sebelum.some((x) => x.status === 'batal' && x.ditutup && Date.parse(x.ditutup) > Date.now() - 30 * 86400000);
      if (batal30) continue;
      this.d.pekerjaan.push({ id: uuid(), ptId, kunci: p.kunci, jenis: p.jenis, judul: p.judul, rincian: p.rincian, kategoriId: p.barisId ?? null, rupiahDibuka: p.rupiahDibuka, pic: sebelum[0]?.pic ?? null, tenggat: p.tenggat, status: 'terbuka', asal: 'otomatis', buktiPath: null, dibuat: sekarang(), ditutup: null });
      dibuat++;
    }
    for (const x of this.d.pekerjaan) {
      if (x.asal !== 'otomatis' || x.ptId !== ptId || (x.status !== 'terbuka' && x.status !== 'proses')) continue;
      if (kunci.has(x.kunci) || !jenis.includes(x.jenis)) continue;
      x.status = 'ditutup_otomatis'; x.ditutup = sekarang(); ditutup++;
    }
    return { dibuat, diperbarui, ditutup };
  }
  async tambahPekerjaan(p: { ptId: string | null; judul: string; jenis: string; pic: string | null; tenggat: Tanggal | null; rincian: string | null }) {
    if (!bolehKerjaPt(this.a, p.ptId)) throw new GalatAkses('tidak boleh menambah pekerjaan di sini');
    const id = uuid();
    this.d.pekerjaan.push({ id, ptId: p.ptId, kunci: `manual:${id}`, jenis: p.jenis || 'manual', judul: p.judul, rincian: p.rincian, kategoriId: null, rupiahDibuka: 0, pic: p.pic, tenggat: p.tenggat, status: 'terbuka', asal: 'manual', buktiPath: null, dibuat: sekarang(), ditutup: null });
    this.audit('pekerjaan', 'INSERT', p.ptId, null, p);
    return id;
  }
  async ubahPekerjaan(id: string, ubah: { status?: StatusKerja; pic?: string | null; tenggat?: Tanggal | null; buktiPath?: string | null }) {
    const p = this.d.pekerjaan.find((x) => x.id === id);
    if (!p || !bolehKerjaPt(this.a, p.ptId)) throw new GalatAkses('tidak boleh mengubah pekerjaan ini');
    const baru = { ...p, ...ubah };
    if (baru.status === 'selesai' && !baru.buktiPath) throw new GalatAturan('bukti wajib untuk menutup pekerjaan');
    if (!isGrup(this.a) && Object.keys(ubah).some((k) => !['status', 'pic', 'tenggat', 'buktiPath'].includes(k))) throw new GalatAkses('keuangan PT hanya boleh mengubah status, PIC, tenggat, dan bukti pekerjaan');
    if (baru.buktiPath && !baru.buktiPath.startsWith(`${p.ptId ?? 'PUSAT'}/`)) throw new GalatAturan('bukti harus di folder PT pekerjaan');
    if (baru.status === 'selesai' && (ubah.buktiPath !== undefined || p.status !== 'selesai') && !berkas().has(`bukti/${baru.buktiPath}`)) throw new GalatAturan(`bukti wajib: berkas ${baru.buktiPath} tidak ada di penyimpanan bukti`);
    if (ubah.status === 'batal' && !isGrup(this.a)) throw new GalatAkses('membatalkan pekerjaan hanya pemilik/kontroler');
    if (ubah.status === 'ditutup_otomatis') throw new GalatAkses('tutup otomatis hanya lewat sinkron');
    if (['selesai', 'ditutup_otomatis', 'batal'].includes(p.status) && ['terbuka', 'proses'].includes(baru.status) && !isGrup(this.a)) throw new GalatAkses('pekerjaan yang sudah ditutup hanya dibuka lagi oleh pemilik/kontroler');
    if (baru.status !== p.status && ['selesai', 'batal'].includes(baru.status)) baru.ditutup = sekarang();
    Object.assign(p, baru);
    this.audit('pekerjaan', 'UPDATE', p.ptId, null, p);
  }
  async simpanSkenario(nama: string, data: unknown, hasil: unknown) {
    if (!isGrup(this.a)) throw new GalatAkses('skenario hanya pemilik/kontroler');
    const id = uuid();
    this.d.skenario.push({ id, nama, data, hasil, dibuat: sekarang() });
    return id;
  }
  async unggah(bucket: 'bukti' | 'rekening-koran', path: string, isi: Uint8Array, _jenis: string) {
    if (!demoIzinkanData()) throw new GalatAkses('mode demo produksi tidak menyimpan berkas; pasang Supabase (docs/PASANG.md)');
    const folder = path.split('/')[0] ?? '';
    const boleh = bolehTulisPt(this.a, folder) || (bucket === 'bukti' && folder !== 'PUSAT' && bolehKerjaPt(this.a, folder)) || (bucket === 'bukti' && folder === 'PUSAT' && isPemilik(this.a));
    if (!boleh || path.includes('..')) throw new GalatAkses(`tidak boleh mengunggah ke ${folder}/`);
    berkas().set(`${bucket}/${path}`, isi);
    return path;
  }
  async imporPaketAwal(p: PaketAwal): Promise<RingkasanImpor> {
    this.wajibPemilik('memuat paket impor awal');
    if (!demoIzinkanData()) throw new GalatAkses('mode demo tidak menerima paket angka asli (data akan terbuka bagi siapa pun); pasang Supabase dulu (docs/PASANG.md)');
    const r = terapkanPaket(this.d, p, uuid);
    this.audit('paket_awal', 'INSERT', null, null, r.ditambah);
    return r;
  }
}

export function bacaBerkasDemo(bucket: string, path: string) { return berkas().get(`${bucket}/${path}`) ?? null; }
