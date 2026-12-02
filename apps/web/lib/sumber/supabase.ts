/**
 * Sumber data SUPABASE: semua baca/tulis memakai sesi pengguna (kunci anon + JWT), jadi RLS
 * dan fungsi security definer di basis data yang memutuskan. Kunci layanan TIDAK dipakai di sini.
 */
import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { IsiData, Kategori, Sel, StatusKerja } from '@kas/data';
import { cocokkan, pelajari, sidikMutasi, seninDari, type HasilAging, type HasilUrai, type Pekerjaan, type Rupiah, type Tanggal } from '@kas/engine';
import { GalatAkses, GalatAturan, type KonteksPermintaan, type PaketAwal, type RingkasanImpor, type Sesi, type SumberData, type UsulanPencairan } from './jenis';
import { barisDariKategori } from '../pandangan';
import { terapkanPaket } from '../paket';

const RENTANG = new Set(['h1_30', 'h31_60', 'h61_90']);
const keCamel = (s: string) => (RENTANG.has(s) ? s : s.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase()));
const keSnake = (s: string) => (RENTANG.has(s) ? s : s.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase()));
function camel<T>(r: Record<string, unknown>): T {
  return Object.fromEntries(Object.entries(r).map(([k, v]) => [keCamel(k), v])) as T;
}
function snake(r: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(r)) if (v !== undefined) out[k === 'h1_30' || k === 'h31_60' || k === 'h61_90' ? k : keSnake(k)] = v;
  return out;
}

function galat(e: { message: string; code?: string } | null): never | void {
  if (!e) return;
  if (e.code === '42501' || /row-level security|permission denied|hanya|tidak boleh/i.test(e.message)) throw new GalatAkses(e.message);
  throw new GalatAturan(e.message);
}

export function hariIniWIB(): Tanggal {
  return new Intl.DateTimeFormat('en-CA', { timeZone: process.env.KAS_ZONA || 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

export class SumberSupabase implements SumberData {
  constructor(readonly sesi: Sesi, private sb: SupabaseClient) {}
  hariIni() { return hariIniWIB(); }

  private async semua<T>(tabel: string): Promise<T[]> {
    const out: T[] = [];
    // urutan stabil menurut kunci utama: halaman tidak menggandakan/melewatkan baris (P2 #5)
    const URUT: Record<string, string[]> = {
      anggota: ['user_id'], anggota_pt: ['user_id', 'pt_id'], sel: ['versi_id', 'kategori_id', 'minggu'], kunci_minggu: ['pt_id', 'minggu'],
      jadwal_fasilitas: ['fasilitas_id', 'tanggal'], gerbang: ['pt_id', 'kode'], pencairan_rahasia: ['peristiwa_id'], persetujuan_rahasia: ['persetujuan_id'],
    };
    for (let dari = 0; ; dari += 1000) {
      let q = this.sb.from(tabel).select('*');
      for (const k of URUT[tabel] ?? ['id']) q = q.order(k, { ascending: true });
      const { data, error } = await q.range(dari, dari + 999);
      galat(error);
      out.push(...(data ?? []).map((r) => camel<T>(r)));
      if (!data || data.length < 1000) break;
    }
    return out;
  }
  private async rpc<T = unknown>(fn: string, args: Record<string, unknown>): Promise<T> {
    const { data, error } = await this.sb.rpc(fn, args);
    galat(error);
    return data as T;
  }
  private dm(k?: KonteksPermintaan) { return k ? { ip: k.ip ?? null, agen: k.agen ?? null, layar: k.layar ?? null } : null; }

  async muat(): Promise<IsiData> {
    const [pt, anggota, anggotaPt, pengaturan, lawan, rekening, saldoAwal, kategori, versi, sel, driver, kunciMinggu, impor, aturanCocok, mutasi, aging,
      fasilitas, jadwalFasilitas, pusatSetoran, pusatPengaturan, lepasCadangan, pencairan, peristiwa, kembali, gerbang, icSaldo, persetujuanTerkait,
      pekerjaan, skenario, audit] = await Promise.all([
      this.semua<IsiData['pt'][number]>('pt'), this.semua<IsiData['anggota'][number]>('anggota'), this.semua<{ userId: string; ptId: string }>('anggota_pt'),
      this.semua<IsiData['pengaturan'][number]>('pengaturan'), this.semua<IsiData['lawan'][number]>('lawan'), this.semua<IsiData['rekening'][number]>('rekening'),
      this.semua<IsiData['saldoAwal'][number]>('saldo_awal'), this.semua<IsiData['kategori'][number]>('kategori'), this.semua<IsiData['versi'][number]>('versi_rencana'),
      this.semua<IsiData['sel'][number]>('sel'), this.semua<IsiData['driver'][number]>('driver'), this.semua<IsiData['kunciMinggu'][number]>('kunci_minggu'),
      this.semua<IsiData['impor'][number]>('impor'), this.semua<IsiData['aturanCocok'][number]>('aturan_cocok'), this.semua<IsiData['mutasi'][number]>('mutasi'),
      this.semua<IsiData['aging'][number]>('aging_ar'), this.semua<IsiData['fasilitas'][number]>('fasilitas'), this.semua<IsiData['jadwalFasilitas'][number]>('jadwal_fasilitas'),
      this.semua<IsiData['pusatSetoran'][number]>('pusat_setoran'), this.semua<{ cadangan: number; cadanganSampai: string | null }>('pusat_pengaturan'),
      this.semua<IsiData['lepasCadangan'][number]>('pusat_lepas_cadangan'), this.semua<IsiData['pencairan'][number]>('pencairan'),
      this.semua<IsiData['peristiwa'][number]>('pencairan_peristiwa'), this.semua<IsiData['kembali'][number]>('pencairan_kembali'),
      this.semua<IsiData['gerbang'][number]>('gerbang'), this.semua<IsiData['icSaldo'][number]>('ic_saldo'), this.semua<IsiData['persetujuanTerkait'][number]>('persetujuan_terkait'),
      this.semua<IsiData['pekerjaan'][number]>('pekerjaan'), this.semua<IsiData['skenario'][number]>('skenario'), this.semua<IsiData['audit'][number]>('audit_log'),
    ]);
    // nama kolom berbeda di tabel: dikunci_oleh dll. tidak dipakai; bersihkan bentuk yang beda
    return {
      pt, anggota: anggota.map((a) => ({ ...a, email: a.userId === this.sesi.anggota.userId ? this.sesi.anggota.email : '', ptIds: anggotaPt.filter((x) => x.userId === a.userId).map((x) => x.ptId) })),
      pengaturan, lawan, rekening, saldoAwal, kategori, versi, sel, driver, kunciMinggu, impor, aturanCocok, mutasi,
      aging: aging.map((x) => ({ ...x, h90Lebih: (x as unknown as { h90Lebih: number }).h90Lebih })),
      fasilitas, jadwalFasilitas, pusatSetoran, pusatPengaturan: pusatPengaturan[0] ?? { cadangan: 0, cadanganSampai: null }, lepasCadangan,
      pencairan, peristiwa, kembali, gerbang, icSaldo, persetujuanTerkait, pekerjaan, skenario, audit,
    };
  }

  async simpanSel(daftar: Sel[]) {
    if (!daftar.length) return;
    const rows = daftar.map((s) => snake({ versiId: s.versiId, ptId: s.ptId, kategoriId: s.kategoriId, minggu: s.minggu, nilai: s.nilai, rendah: s.rendah, tinggi: s.tinggi, keyakinan: s.keyakinan, asal: s.asal, usdSen: s.usdSen, kursX100: s.kursX100, catatan: s.catatan, persetujuanId: s.persetujuanId }));
    const { error } = await this.sb.from('sel').upsert(rows, { onConflict: 'versi_id,kategori_id,minggu' });
    galat(error);
  }
  async hapusSel(versiId: string, kategoriId: string, minggu: Tanggal) {
    const { error } = await this.sb.from('sel').delete().match({ versi_id: versiId, kategori_id: kategoriId, minggu });
    galat(error);
  }
  async simpanDriver(d: Omit<IsiData['driver'][number], 'id'>, selDriver: Sel[]) {
    const { error } = await this.sb.from('driver').upsert(snake({ versiId: d.versiId, ptId: d.ptId, kode: d.kode, parameter: d.parameter }), { onConflict: 'versi_id,kode' });
    galat(error);
    const { data: kunci } = await this.sb.from('kunci_minggu').select('minggu').eq('pt_id', d.ptId);
    const terkunci = new Set((kunci ?? []).map((k: { minggu: string }) => k.minggu));
    await this.simpanSel(selDriver.filter((s) => !terkunci.has(s.minggu)));
  }
  async simpanKategori(k: Omit<Kategori, 'id'> & { id?: string }) {
    const row = snake(k as unknown as Record<string, unknown>);
    const { data, error } = k.id
      ? await this.sb.from('kategori').update(row).eq('id', k.id).select('id').single()
      : await this.sb.from('kategori').insert(row).select('id').single();
    galat(error);
    return (data as { id: string }).id;
  }
  async simpanSaldoAwal(s: Omit<IsiData['saldoAwal'][number], 'id'>) {
    const { error } = await this.sb.from('saldo_awal').upsert(snake(s as unknown as Record<string, unknown>), { onConflict: 'rekening_id,tanggal,status' });
    galat(error);
  }
  async kunciMinggu(ptId: string, minggu: Tanggal) {
    const { error } = await this.sb.from('kunci_minggu').upsert({ pt_id: ptId, minggu }, { onConflict: 'pt_id,minggu', ignoreDuplicates: true });
    galat(error);
  }
  async gulir(ptId: string, w1Baru: Tanggal) {
    const h = await this.rpc<{ versi_baru: string; disalin: number; dilewati: number }>('gulir_rencana', { p_pt: ptId, p_w1_baru: w1Baru });
    return { versiBaru: h.versi_baru, disalin: h.disalin, dilewati: h.dilewati };
  }
  async aturSaldoMinimum(ptId: string, nilai: Rupiah, otomatis: boolean) {
    const { error, count } = await this.sb.from('pt').update({ saldo_minimum: nilai, saldo_minimum_otomatis: otomatis }, { count: 'exact' }).eq('id', ptId);
    galat(error);
    if (!count) throw new GalatAkses('hanya Pemilik yang mengatur saldo minimum');
  }
  async simpanPengaturan(kunci: string, ptId: string | null, nilai: unknown) {
    const del = this.sb.from('pengaturan').delete().eq('kunci', kunci);
    const { error: e1 } = ptId === null ? await del.is('pt_id', null) : await del.eq('pt_id', ptId);
    galat(e1);
    const { error } = await this.sb.from('pengaturan').insert({ kunci, pt_id: ptId, nilai });
    galat(error);
  }

  async imporRekeningKoran(ptId: string, rekeningId: string, hasil: HasilUrai, namaBerkas: string, storagePath: string) {
    const { data: imp, error: e0 } = await this.sb.from('impor').insert({ pt_id: ptId, jenis: 'rekening_koran', bank: hasil.bank, nama_berkas: namaBerkas, storage_path: storagePath, ringkasan: { mutasi: hasil.mutasi.length, peringatan: hasil.peringatan, periode: hasil.periode } }).select('id').single();
    galat(e0);
    const imporId = (imp as { id: string }).id;
    const isi = await this.muat();
    const ada = new Set(isi.mutasi.filter((m) => m.rekeningId === rekeningId).map((m) => m.sidik));
    const versi = isi.versi.find((v) => v.ptId === ptId && v.status === 'aktif');
    const baru = hasil.mutasi.map((m) => ({ m, sidik: sidikMutasi(rekeningId, m) })).filter((x) => !ada.has(x.sidik));
    const cocok = cocokkan(baru.map((x, i) => ({ id: String(i), tanggal: x.m.tanggal, keterangan: x.m.keterangan, jumlah: x.m.jumlah })), {
      baris: barisDariKategori(isi, ptId), w1: versi?.w1 ?? seninDari(this.hariIni()),
      aturan: isi.aturanCocok.filter((x) => x.ptId === ptId).map((x) => ({ id: x.id, pola: x.pola, arah: x.arah, barisId: x.kategoriId, bobot: x.bobot })),
      rencana: versi ? isi.sel.filter((s) => s.versiId === versi.id).map((s) => ({ barisId: s.kategoriId, minggu: s.minggu, nilai: s.nilai })) : [],
    });
    if (baru.length) {
      const { error } = await this.sb.from('mutasi').upsert(baru.map((x, i) => ({
        pt_id: ptId, rekening_id: rekeningId, impor_id: imporId, tanggal: x.m.tanggal, keterangan: x.m.keterangan, jumlah: x.m.jumlah, saldo: x.m.saldo,
        sidik: x.sidik, kategori_id: cocok[i]!.barisId, cara_cocok: cocok[i]!.cara, alasan_cocok: cocok[i]!.alasan, aturan_id: cocok[i]!.aturanId ?? null,
      })), { onConflict: 'rekening_id,sidik', ignoreDuplicates: true });
      galat(error);
    }
    const akhir = hasil.saldoAkhir !== null && hasil.periode ? { t: hasil.periode.sampai, s: hasil.saldoAkhir } : (() => { const m = [...hasil.mutasi].reverse().find((x) => x.saldo !== null); return m ? { t: m.tanggal, s: m.saldo! } : null; })();
    if (akhir) await this.simpanSaldoAwal({ ptId, rekeningId, tanggal: akhir.t, saldo: akhir.s, status: 'rekening_koran', sumber: namaBerkas, imporId });
    return { imporId, baru: baru.length, ganda: hasil.mutasi.length - baru.length, cocok: cocok.filter((c) => c.barisId).length };
  }
  async kategorikanMutasi(mutasiId: string, kategoriId: string | null, persetujuanId: string | null = null) {
    const { data: m, error: e0 } = await this.sb.from('mutasi').select('pt_id, keterangan, jumlah').eq('id', mutasiId).single();
    galat(e0);
    const { error, count } = await this.sb.from('mutasi').update({ kategori_id: kategoriId, cara_cocok: kategoriId ? 'manual' : null, alasan_cocok: kategoriId ? 'dikategorikan manual' : null, persetujuan_id: persetujuanId }, { count: 'exact' }).eq('id', mutasiId);
    galat(error);
    if (!count) throw new GalatAkses('tidak boleh mengubah mutasi ini');
    if (kategoriId && m) {
      const row = m as { pt_id: string; keterangan: string; jumlah: number };
      const { data: at } = await this.sb.from('aturan_cocok').select('*').eq('pt_id', row.pt_id);
      const aturan = (at ?? []).map((x: Record<string, unknown>) => ({ id: x.id as string, pola: x.pola as string, arah: x.arah as 'masuk' | 'keluar', barisId: x.kategori_id as string, bobot: x.bobot as number }));
      const h = pelajari(aturan, row.keterangan, row.jumlah, kategoriId, () => crypto.randomUUID());
      if (h.berubah) {
        const b = h.berubah;
        const { error: e2 } = await this.sb.from('aturan_cocok').upsert({ id: b.id, pt_id: row.pt_id, pola: b.pola, arah: b.arah, kategori_id: b.barisId, bobot: b.bobot }, { onConflict: 'id' });
        galat(e2);
      }
    }
  }
  async imporAging(ptId: string, hasil: HasilAging, namaBerkas: string) {
    const { data: imp, error: e0 } = await this.sb.from('impor').insert({ pt_id: ptId, jenis: 'aging_ar', nama_berkas: namaBerkas, ringkasan: { baris: hasil.baris.length, peringatan: hasil.peringatan } }).select('id').single();
    galat(e0);
    const tanggal = hasil.tanggalLaporan ?? this.hariIni();
    const { error } = await this.sb.from('aging_ar').insert(hasil.baris.map((b) => ({
      pt_id: ptId, impor_id: (imp as { id: string }).id, tanggal_laporan: tanggal, nama_customer: b.namaCustomer, belum_jt: b.belumJt,
      h1_30: b.h1_30, h31_60: b.h31_60, h61_90: b.h61_90, h90_lebih: b.h90Lebih,
      umur_tertua: b.h90Lebih > 0 ? 91 : b.h61_90 > 0 ? 61 : b.h31_60 > 0 ? 31 : b.h1_30 > 0 ? 1 : 0,
    })));
    galat(error);
    return { baris: hasil.baris.length };
  }

  async usulPencairan(u: UsulanPencairan, k?: KonteksPermintaan) {
    return this.rpc<string>('usul_pencairan', { p_pt: u.ptId, p_jumlah: u.jumlah, p_minggu: u.minggu, p_bentuk: u.bentuk, p_bunga_bps: u.bungaBps, p_jatuh_tempo: u.jatuhTempo, p_alasan: u.alasan, p_skenario: u.skenarioId ?? null, p_dari_mana: this.dm(k) });
  }
  async setujuiPencairan(id: string, versiId: string, alasanTimpa: string | null, k?: KonteksPermintaan) {
    await this.rpc('setujui_pencairan', { p_id: id, p_versi_rencana_id: versiId, p_alasan_timpa: alasanTimpa, p_dari_mana: this.dm(k) });
  }
  async tolakPencairan(id: string, catatan: string, k?: KonteksPermintaan) { await this.rpc('tolak_pencairan', { p_id: id, p_catatan: catatan, p_dari_mana: this.dm(k) }); }
  async batalkanPencairan(id: string, catatan: string, k?: KonteksPermintaan) { await this.rpc('batalkan_pencairan', { p_id: id, p_catatan: catatan, p_dari_mana: this.dm(k) }); }
  async catatKeluarPencairan(id: string, buktiTransfer: string, buktiPerjanjian: string | null, tanggal: Tanggal | null, k?: KonteksPermintaan) {
    await this.rpc('catat_keluar_pencairan', { p_id: id, p_bukti_transfer: buktiTransfer, p_bukti_perjanjian: buktiPerjanjian, p_tanggal: tanggal, p_dari_mana: this.dm(k) });
  }
  async terimaPencairan(id: string, k?: KonteksPermintaan) { await this.rpc('terima_pencairan', { p_id: id, p_dari_mana: this.dm(k) }); }
  async aturJadwalKembali(pencairanId: string, jadwal: { tanggal: Tanggal; pokok: Rupiah; bunga: Rupiah }[]) { await this.rpc('atur_jadwal_kembali', { p_pencairan: pencairanId, p_jadwal: jadwal }); }
  async catatKembaliDiterima(kembaliId: string, pokok: Rupiah, bunga: Rupiah, tanggal: Tanggal) { await this.rpc('catat_kembali_diterima', { p_kembali_id: kembaliId, p_pokok: pokok, p_bunga: bunga, p_tanggal: tanggal }); }
  async setorPusat(tanggal: Tanggal, jumlah: Rupiah, keterangan: string) { await this.rpc('setor_pusat', { p_tanggal: tanggal, p_jumlah: jumlah, p_keterangan: keterangan }); }
  async aturCadangan(jumlah: Rupiah, sampai: Tanggal) { await this.rpc('atur_cadangan', { p_jumlah: jumlah, p_sampai: sampai }); }
  async lepasCadangan(jumlah: Rupiah, alasan: string) { await this.rpc('lepas_cadangan', { p_jumlah: jumlah, p_alasan: alasan }); }
  async ajukanKeluarTerkait(i: { ptId: string; lawanId: string; jumlah: Rupiah; mulai: Tanggal; sampai: Tanggal; alasan: string }) {
    return this.rpc<string>('ajukan_keluar_terkait', { p_pt: i.ptId, p_lawan: i.lawanId, p_jumlah: i.jumlah, p_mulai: i.mulai, p_sampai: i.sampai, p_alasan: i.alasan });
  }
  async putuskanKeluarTerkait(id: string, setuju: boolean, catatan: string | null, k?: KonteksPermintaan) { await this.rpc('putuskan_keluar_terkait', { p_id: id, p_setuju: setuju, p_catatan: catatan, p_dari_mana: this.dm(k) }); }
  async cabutKeluarTerkait(id: string, catatan: string) { await this.rpc('cabut_keluar_terkait', { p_id: id, p_catatan: catatan }); }

  async sinkronPekerjaan(ptId: string | null, daftar: Pekerjaan[], jenis: readonly string[]) {
    return this.rpc<{ dibuat: number; diperbarui: number; ditutup: number }>('sinkron_pekerjaan', {
      p_pt: ptId, p_jenis: [...jenis],
      p_daftar: daftar.map((p) => ({ kunci: p.kunci, jenis: p.jenis, judul: p.judul, rincian: p.rincian, rupiah_dibuka: p.rupiahDibuka, tenggat: p.tenggat, kategori_id: p.barisId ?? null })),
    });
  }
  async tambahPekerjaan(p: { ptId: string | null; judul: string; jenis: string; pic: string | null; tenggat: Tanggal | null; rincian: string | null }) {
    const id = crypto.randomUUID();
    const { error } = await this.sb.from('pekerjaan').insert({ id, pt_id: p.ptId, kunci: `manual:${id}`, jenis: p.jenis || 'manual', judul: p.judul, rincian: p.rincian, pic: p.pic, tenggat: p.tenggat, asal: 'manual' });
    galat(error);
    return id;
  }
  async ubahPekerjaan(id: string, ubah: { status?: StatusKerja; pic?: string | null; tenggat?: Tanggal | null; buktiPath?: string | null }) {
    const { error, count } = await this.sb.from('pekerjaan').update(snake(ubah as Record<string, unknown>), { count: 'exact' }).eq('id', id);
    galat(error);
    if (!count) throw new GalatAkses('tidak boleh mengubah pekerjaan ini');
  }
  async simpanSkenario(nama: string, data: unknown, hasil: unknown) {
    const { data: r, error } = await this.sb.from('skenario').insert({ nama, data, hasil }).select('id').single();
    galat(error);
    return (r as { id: string }).id;
  }
  async unggah(bucket: 'bukti' | 'rekening-koran', path: string, isi: Uint8Array, jenisIsi: string) {
    if (path.includes('..')) throw new GalatAturan('jalur tidak sah');
    const { error } = await this.sb.storage.from(bucket).upload(path, isi, { contentType: jenisIsi, upsert: false });
    galat(error ? { message: error.message } : null);
    return path;
  }
  async imporPaketAwal(p: PaketAwal): Promise<RingkasanImpor> {
    if (this.sesi.anggota.peran !== 'pemilik') throw new GalatAkses('hanya Pemilik yang memuat paket impor awal');
    // Terapkan ke salinan kosong lalu tulis baris baru lewat sesi Pemilik (RLS tetap berlaku).
    const isi = await this.muat();
    const sebelum = new Map(Object.entries(isi).map(([k, v]) => [k, Array.isArray(v) ? v.length : 0]));
    const r = terapkanPaket(isi, p, () => crypto.randomUUID());
    const peta: [keyof IsiData, string][] = [['pt', 'pt'], ['lawan', 'lawan'], ['rekening', 'rekening'], ['saldoAwal', 'saldo_awal'], ['fasilitas', 'fasilitas'], ['jadwalFasilitas', 'jadwal_fasilitas'], ['kategori', 'kategori'], ['versi', 'versi_rencana'], ['driver', 'driver'], ['sel', 'sel'], ['aging', 'aging_ar'], ['icSaldo', 'ic_saldo'], ['pengaturan', 'pengaturan'], ['gerbang', 'gerbang'], ['pekerjaan', 'pekerjaan']];
    for (const [k, tabel] of peta) {
      const arr = isi[k] as unknown as Record<string, unknown>[];
      const baru = arr.slice(sebelum.get(k) ?? 0);
      if (!baru.length) continue;
      const rows = baru.map((x) => {
        const s = snake(x);
        if (tabel === 'versi_rencana') delete s.dibuat;
        if (tabel === 'sel') { delete s.diubah; delete s.diubah_oleh; }
        if (tabel === 'pekerjaan') { delete s.dibuat; delete s.ditutup; }
        return s;
      });
      const { error } = await this.sb.from(tabel).upsert(rows);
      galat(error);
    }
    return r;
  }
}
