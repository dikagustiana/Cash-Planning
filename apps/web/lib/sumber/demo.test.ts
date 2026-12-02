// Cermin aturan di mode demo harus sejalan dengan RLS/fungsi di supabase/tests/rls.test.ts.
import { beforeEach, describe, expect, it } from 'vitest';
import { ID_PENGGUNA } from '@kas/data';
import { SumberDemo, dataDemo, resetDemo } from './demo';
import { GalatAkses, GalatAturan } from './jenis';
import { bangunPandangan } from '../pandangan';

const sumber = (id: string) => {
  const a = dataDemo().anggota.find((x) => x.userId === id)!;
  return new SumberDemo({ mode: 'demo', anggota: a });
};

beforeEach(() => resetDemo());

describe('baca disaring per PT', () => {
  it('keuangan GJP hanya melihat GJP, tanpa buku Pusat & skenario', async () => {
    const isi = await sumber(ID_PENGGUNA.keuGJP).muat();
    expect(isi.pt.map((p) => p.id)).toEqual(['GJP']);
    for (const t of ['sel', 'mutasi', 'rekening', 'kategori', 'pencairan', 'aging', 'fasilitas', 'icSaldo', 'saldoAwal'] as const) {
      expect((isi[t] as { ptId: string }[]).every((r) => r.ptId === 'GJP')).toBe(true);
    }
    expect(isi.pusatSetoran).toEqual([]);
    expect(isi.lawan.every((l) => l.ptId === null || l.ptId === 'GJP')).toBe(true);
    expect(isi.pekerjaan.every((k) => k.ptId === 'GJP')).toBe(true);
    const p = bangunPandangan(isi, '2026-12-07');
    expect(p.pt.map((x) => x.pt.id)).toEqual(['GJP']);
    expect(p.pusat).toBeNull();
  });
  it('pemilik melihat tiga PT dan Pusat', async () => {
    const isi = await sumber(ID_PENGGUNA.pemilik).muat();
    expect(isi.pt).toHaveLength(3);
    expect(isi.pusatSetoran.length).toBeGreaterThan(0);
  });
});

describe('tulis ditolak sesuai peran', () => {
  it('keuangan GJP tidak bisa menulis sel WINATA; pengamat & kontroler tidak bisa menulis rencana', async () => {
    const d = dataDemo();
    const s = d.sel.find((x) => x.ptId === 'WINATA' && d.versi.find((v) => v.id === x.versiId)?.status === 'aktif')!;
    await expect(sumber(ID_PENGGUNA.keuGJP).simpanSel([{ ...s, nilai: 1 }])).rejects.toBeInstanceOf(GalatAkses);
    const g = d.sel.find((x) => x.ptId === 'GJP' && d.versi.find((v) => v.id === x.versiId)?.status === 'aktif')!;
    await expect(sumber(ID_PENGGUNA.pengamatGJP).simpanSel([{ ...g, nilai: 1 }])).rejects.toBeInstanceOf(GalatAkses);
    await expect(sumber(ID_PENGGUNA.kontroler).simpanSel([{ ...g, nilai: 1 }])).rejects.toBeInstanceOf(GalatAkses);
  });
  it('sel versi arsip & Dana Pusat ditolak', async () => {
    const d = dataDemo();
    const arsip = d.sel.find((x) => x.ptId === 'GJP' && d.versi.find((v) => v.id === x.versiId)?.status === 'arsip')!;
    await expect(sumber(ID_PENGGUNA.pemilik).simpanSel([{ ...arsip, nilai: 1 }])).rejects.toThrow(/arsip|dikunci/);
    const versi = d.versi.find((v) => v.ptId === 'GJP' && v.status === 'aktif')!;
    const dana = d.kategori.find((k) => k.ptId === 'GJP' && k.kelompok === 'dana_pusat_masuk')!;
    await expect(sumber(ID_PENGGUNA.pemilik).simpanSel([{ versiId: versi.id, ptId: 'GJP', kategoriId: dana.id, minggu: versi.w1, nilai: 5, rendah: null, tinggi: null, keyakinan: 'A', asal: 'tebakan', usdSen: null, kursX100: null, catatan: null, persetujuanId: null }])).rejects.toThrow(/diturunkan dari pencairan/);
  });
});

describe('Dana Pusat', () => {
  it('hanya Pemilik menyetujui; gerbang gagal butuh alasan; alur sampai diterima PT', async () => {
    const d = dataDemo();
    const c = d.pencairan.find((x) => x.status === 'diusulkan')!;
    const versi = d.versi.find((v) => v.ptId === c.ptId && v.status === 'aktif')!;
    await expect(sumber(ID_PENGGUNA.kontroler).setujuiPencairan(c.id, versi.id, null)).rejects.toThrow(/hanya Pemilik/);
    await expect(sumber(ID_PENGGUNA.keuGastron).setujuiPencairan(c.id, versi.id, null)).rejects.toThrow(/hanya Pemilik/);
    await expect(sumber(ID_PENGGUNA.pemilik).setujuiPencairan(c.id, versi.id, null)).rejects.toThrow(/gerbang gagal/);
    await sumber(ID_PENGGUNA.pemilik).setujuiPencairan(c.id, versi.id, 'alasan menimpa REKAAN cukup panjang');
    await expect(sumber(ID_PENGGUNA.pemilik).catatKeluarPencairan(c.id, 'GASTRON/x.pdf', null, null)).rejects.toThrow(/PUSAT/);
    await expect(sumber(ID_PENGGUNA.pemilik).catatKeluarPencairan(c.id, 'PUSAT/tf.pdf', null, null)).rejects.toThrow(/tidak ada di penyimpanan/);
    await sumber(ID_PENGGUNA.pemilik).unggah('bukti', 'PUSAT/tf.pdf', new Uint8Array([1]), 'application/pdf');
    await sumber(ID_PENGGUNA.pemilik).catatKeluarPencairan(c.id, 'PUSAT/tf.pdf', null, null);
    await expect(sumber(ID_PENGGUNA.keuGJP).terimaPencairan(c.id)).rejects.toBeInstanceOf(GalatAkses);
    await sumber(ID_PENGGUNA.keuGastron).terimaPencairan(c.id);
    expect(d.pencairan.find((x) => x.id === c.id)!.status).toBe('diterima_pt');
    expect(d.peristiwa.filter((e) => e.pencairanId === c.id).map((e) => e.keStatus)).toEqual(['diusulkan', 'disetujui', 'dicatat_keluar', 'diterima_pt']);
  });
  it('melebihi tersedia ditolak', async () => {
    const id = await sumber(ID_PENGGUNA.keuGJP).usulPencairan({ ptId: 'GJP', jumlah: 99_000_000_000, minggu: '2026-12-14', bentuk: 'setoran_modal', bungaBps: 0, jatuhTempo: null, alasan: 'uji REKAAN' });
    const versi = dataDemo().versi.find((v) => v.ptId === 'GJP' && v.status === 'aktif')!;
    await expect(sumber(ID_PENGGUNA.pemilik).setujuiPencairan(id, versi.id, 'alasan panjang REKAAN')).rejects.toThrow(/tersedia/);
  });
  it('cadangan tidak turun lewat atur; lepas butuh alasan', async () => {
    const s = sumber(ID_PENGGUNA.pemilik);
    await expect(s.aturCadangan(1, '2027-01-03')).rejects.toBeInstanceOf(GalatAturan);
    await expect(s.lepasCadangan(1, 'pendek')).rejects.toThrow(/alasan/);
    await s.lepasCadangan(1_000_000_000, 'alasan tertulis REKAAN');
  });
});

describe('pihak terkait & pekerjaan', () => {
  it('keuangan PT tidak memutuskan; sinkron hanya grup; selesai butuh bukti di folder PT', async () => {
    const d = dataDemo();
    const p = d.persetujuanTerkait.find((x) => x.status === 'diajukan')!;
    await expect(sumber(ID_PENGGUNA.keuWinata).putuskanKeluarTerkait(p.id, true, null)).rejects.toThrow(/hanya Pemilik/);
    await expect(sumber(ID_PENGGUNA.keuGJP).sinkronPekerjaan('GJP', [], ['saldo_basi'])).rejects.toThrow(/pemilik\/kontroler/);
    const k = d.pekerjaan.find((x) => x.ptId === 'GJP')!;
    await expect(sumber(ID_PENGGUNA.keuGJP).ubahPekerjaan(k.id, { status: 'selesai' })).rejects.toThrow(/bukti/);
    await expect(sumber(ID_PENGGUNA.keuGJP).ubahPekerjaan(k.id, { status: 'selesai', buktiPath: 'WINATA/x.pdf' })).rejects.toThrow(/folder/);
    // bukti harus benar-benar diunggah dulu (P4 #13)
    await expect(sumber(ID_PENGGUNA.keuGJP).ubahPekerjaan(k.id, { status: 'selesai', buktiPath: 'GJP/belum-ada.pdf' })).rejects.toThrow(/tidak ada di penyimpanan/);
    await sumber(ID_PENGGUNA.keuGJP).unggah('bukti', 'GJP/x.pdf', new Uint8Array([1]), 'application/pdf');
    await sumber(ID_PENGGUNA.keuGJP).ubahPekerjaan(k.id, { status: 'selesai', buktiPath: 'GJP/x.pdf' });
    await expect(sumber(ID_PENGGUNA.keuGJP).unggah('bukti', 'WINATA/x.pdf', new Uint8Array([1]), 'application/pdf')).rejects.toBeInstanceOf(GalatAkses);
  });
  it('sinkron tidak menggandakan dan menutup yang beres', async () => {
    const s = sumber(ID_PENGGUNA.kontroler);
    const p = { kunci: 'saldo_basi:GJP:x', ptId: 'GJP', jenis: 'saldo_basi' as const, judul: 'uji', rincian: '', rupiahDibuka: 1, tenggat: '2026-12-09' };
    expect(await s.sinkronPekerjaan('GJP', [p], ['saldo_basi'])).toEqual({ dibuat: 1, diperbarui: 0, ditutup: 0 });
    expect(await s.sinkronPekerjaan('GJP', [p], ['saldo_basi'])).toEqual({ dibuat: 0, diperbarui: 1, ditutup: 0 });
    expect(await s.sinkronPekerjaan('GJP', [], ['saldo_basi'])).toEqual({ dibuat: 0, diperbarui: 0, ditutup: 1 });
  });
});

describe('pandangan dari data REKAAN', () => {
  it('keadaan bisnis yang dirancang: Gastron merah, GJP & Winata tidak hijau, pekerjaan & pola meleset muncul', async () => {
    const p = bangunPandangan(await sumber(ID_PENGGUNA.pemilik).muat(), '2026-12-07');
    const w = Object.fromEntries(p.pt.map((x) => [x.pt.id, x.kas.warna]));
    expect(w.GASTRON).toBe('merah');
    expect(w.GJP).not.toBe('hijau');
    expect(w.WINATA).not.toBe('hijau');
    expect(p.pekerjaanBaru.length).toBeGreaterThan(3);
    expect(p.pekerjaanBaru.some((k) => k.jenis === 'keluar_terkait')).toBe(true);
    expect(p.pekerjaanBaru.some((k) => k.jenis === 'rekon_ic')).toBe(true);
    expect(p.akurasi.pola.length).toBeGreaterThan(0);
    // konsolidasi = Σ saldo PT + Pusat bila arus internal saling hapus
    const k = p.konsolidasi!;
    const n = k.minggu.length - 1;
    const jumlahPt = p.pt.reduce((s, x) => s + x.kas.mingguan[n]!.saldoAkhir.dasar, 0) + p.pusat!.mingguan[n]!.saldoAkhir;
    const selisih = k.selisihAntarperusahaan.reduce((a, b) => a + b, 0) + k.selisihDanaPusat.reduce((a, b) => a + b, 0);
    expect(k.saldoAkhir[n]!.dasar + selisih).toBe(jumlahPt);
  });
});

describe('jadwal kembali (cermin SQL 0013, P5 #3)', () => {
  it('diatur ulang sesudah bayar sebagian: sisa pokok tidak dihitung dua kali', async () => {
    const p = sumber(ID_PENGGUNA.pemilik);
    const d = dataDemo();
    const versi = d.versi.find((v) => v.ptId === 'GJP' && v.status === 'aktif')!;
    await p.usulPencairan({ ptId: 'GJP', jumlah: 1_000, minggu: versi.w1, bentuk: 'pinjaman_antarperusahaan', bungaBps: 1000, jatuhTempo: '2027-03-01', alasan: 'uji jadwal kembali REKAAN' } as never);
    const c = d.pencairan.find((x) => x.alasan === 'uji jadwal kembali REKAAN')!;
    await p.setujuiPencairan(c.id, versi.id, 'uji: menimpa gerbang REKAAN');
    await p.catatKeluarPencairan(c.id, 'PUSAT/tf.pdf', 'PUSAT/perjanjian.pdf', null);
    const k = d.kembali.find((x) => x.pencairanId === c.id)!;
    await p.catatKembaliDiterima(k.id, 400, 10, versi.w1);
    await p.aturJadwalKembali(c.id, [{ tanggal: '2027-01-04', pokok: 300, bunga: 5 }, { tanggal: '2027-02-01', pokok: 300, bunga: 5 }]);
    const baris = d.kembali.filter((x) => x.pencairanId === c.id);
    // tangan: rencana tersisa 300 + 300 = 600 (bukan 1.200); baris lama ditutup 400/10
    expect(baris.filter((x) => x.status === 'rencana').reduce((t, x) => t + x.pokok - x.pokokDiterima, 0)).toBe(600);
    expect(baris.find((x) => x.id === k.id)).toMatchObject({ pokok: 400, bunga: 10, status: 'diterima_pusat' });
  });
});

describe('pemasangan (P5 #4)', () => {
  it('setoran Dana Pusat hanya Pemilik; impor PT baru membawa gerbang bawaan dan register', async () => {
    await expect(sumber(ID_PENGGUNA.kontroler).setorPusat('2026-12-07', 5, 'uji')).rejects.toThrow(/hanya Pemilik/);
    await sumber(ID_PENGGUNA.pemilik).setorPusat('2026-12-07', 1_000, 'setoran uji REKAAN');
    const r = await sumber(ID_PENGGUNA.pemilik).imporPaketAwal({ versi: 1, pt: [{ id: 'BARU', nama: 'Baru REKAAN' }] });
    expect(r.ditambah.pt).toBe(1);
    expect(r.ditambah.gerbang).toBe(4);
    expect(dataDemo().gerbang.filter((g) => g.ptId === 'BARU').map((g) => g.kode).sort()).toEqual(['g1_rekening_koran', 'g2_aktual_cocok', 'g3_tanpa_keluar_terkait', 'g4_aging_ar']);
  });
});
