/**
 * Pembuat seed.sql dari IsiData (REKAAN). Dijalankan sebagai pemilik basis data sesudah semua migrasi,
 * sehingga pemicu "hanya lewat fungsi" tidak menolak (current_user bukan peran API).
 * Urutan insert memenuhi FK dan pemicu (lihat supabase/migrations 0002-0009).
 */
import type { IsiData } from './model';

type Nilai = string | number | boolean | null | undefined | { json: unknown };

function lit(v: Nilai): string {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw new RangeError(`angka tidak sah untuk SQL: ${v}`);
    return String(v);
  }
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'string') return `'${v.replace(/'/g, "''")}'`;
  return `'${JSON.stringify(v.json).replace(/'/g, "''")}'::jsonb`;
}

const js = (x: unknown): Nilai => ({ json: x });

function ins(tabel: string, kolom: string[], baris: Nilai[][]): string {
  if (baris.length === 0) return '';
  const potong: string[] = [];
  for (let i = 0; i < baris.length; i += 200) {
    const isi = baris.slice(i, i + 200).map((r) => `  (${r.map(lit).join(', ')})`).join(',\n');
    potong.push(`insert into public.${tabel} (${kolom.join(', ')}) values\n${isi};`);
  }
  return potong.join('\n') + '\n';
}

export function keSeedSql(isi: IsiData): string {
  const b: string[] = [];
  const tulis = (s: string) => { if (s) b.push(s); };
  b.push('-- seed REKAAN — dibuat oleh packages/data/alat-seed.ts; JANGAN disunting tangan; tidak ada angka/nama asli');
  b.push('begin;');

  b.push('-- pengguna (tiruan auth.users untuk uji lokal)');
  b.push(
    `insert into auth.users (id, email) values\n${isi.anggota.map((a) => `  (${lit(a.userId)}, ${lit(a.email)})`).join(',\n')};`,
  );
  b.push('-- PT');
  tulis(ins('pt', ['id', 'nama', 'saldo_minimum', 'saldo_minimum_otomatis', 'urutan'], isi.pt.map((p) => [p.id, p.nama, p.saldoMinimum, p.saldoMinimumOtomatis, p.urutan])));
  b.push('-- anggota');
  tulis(ins('anggota', ['user_id', 'nama', 'peran', 'aktif'], isi.anggota.map((a) => [a.userId, a.nama, a.peran, a.aktif])));
  tulis(ins('anggota_pt', ['user_id', 'pt_id'], isi.anggota.flatMap((a) => a.ptIds.map((p) => [a.userId, p]))));
  b.push('-- pengaturan');
  tulis(ins('pengaturan', ['kunci', 'pt_id', 'nilai'], isi.pengaturan.map((p) => [p.kunci, p.ptId, js(p.nilai)])));
  b.push('-- lawan');
  tulis(ins('lawan', ['id', 'pt_id', 'nama', 'jenis', 'pt_grup_id', 'catatan'], isi.lawan.map((l) => [l.id, l.ptId, l.nama, l.jenis, l.ptGrupId, 'REKAAN'])));
  b.push('-- rekening');
  tulis(ins('rekening', ['id', 'pt_id', 'bank', 'nama_tampil', 'akhiran', 'aktif'], isi.rekening.map((r) => [r.id, r.ptId, r.bank, r.namaTampil, r.akhiran, r.aktif])));
  b.push('-- impor');
  tulis(ins('impor', ['id', 'pt_id', 'jenis', 'bank', 'nama_berkas', 'ringkasan', 'waktu'], isi.impor.map((i) => [i.id, i.ptId, i.jenis, i.bank, i.namaBerkas, js(i.ringkasan), i.waktu])));
  b.push('-- saldo awal');
  tulis(ins('saldo_awal', ['id', 'pt_id', 'rekening_id', 'tanggal', 'saldo', 'status', 'sumber', 'impor_id'], isi.saldoAwal.map((s) => [s.id, s.ptId, s.rekeningId, s.tanggal, s.saldo, s.status, s.sumber, s.imporId])));
  b.push('-- fasilitas');
  tulis(ins('fasilitas', ['id', 'pt_id', 'lawan_id', 'jenis', 'nama', 'plafon', 'saldo', 'saldo_tanggal', 'bunga_bps', 'mulai', 'tenor_bulan', 'keyakinan_jadwal', 'covenant_dscr_x100', 'pencairan_id', 'catatan'],
    isi.fasilitas.map((f) => [f.id, f.ptId, f.lawanId, f.jenis, f.nama, f.plafon, f.saldo, f.saldoTanggal, f.bungaBps, f.mulai, f.tenorBulan, f.keyakinanJadwal, f.covenantDscrX100, f.pencairanId, f.catatan])));
  tulis(ins('jadwal_fasilitas', ['fasilitas_id', 'pt_id', 'tanggal', 'pokok', 'bunga', 'keyakinan'], isi.jadwalFasilitas.map((j) => [j.fasilitasId, j.ptId, j.tanggal, j.pokok, j.bunga, j.keyakinan])));
  b.push('-- kategori');
  tulis(ins('kategori', ['id', 'pt_id', 'kode', 'nama', 'arah', 'kelompok', 'prioritas', 'lawan_id', 'fasilitas_id', 'pemilik_baris', 'urutan', 'aktif'],
    isi.kategori.map((k) => [k.id, k.ptId, k.kode, k.nama, k.arah, k.kelompok, k.prioritas, k.lawanId, k.fasilitasId, k.pemilikBaris, k.urutan, k.aktif])));
  b.push('-- persetujuan pihak terkait (sebelum sel yang merujuknya)');
  tulis(ins('persetujuan_terkait', ['id', 'pt_id', 'lawan_id', 'jumlah_maks', 'berlaku_mulai', 'berlaku_sampai', 'alasan', 'status', 'diajukan_oleh', 'diputuskan_oleh', 'waktu_putus', 'catatan_putus'],
    isi.persetujuanTerkait.map((p) => [p.id, p.ptId, p.lawanId, p.jumlahMaks, p.berlakuMulai, p.berlakuSampai, p.alasan, p.status, p.diajukanOleh, p.diputuskanOleh, p.waktuPutus, p.catatanPutus])));

  // Versi per PT berurutan: buat 'aktif', isi driver + sel, lalu arsipkan sebelum versi berikutnya
  // (indeks unik satu aktif per PT; pemicu melarang insert langsung 'arsip' dan sel di versi arsip).
  b.push('-- versi rencana, driver, sel (versi lama diisi dulu lalu diarsipkan satu per satu)');
  for (const p of isi.pt) {
    const vs = isi.versi.filter((v) => v.ptId === p.id).sort((x, y) => (x.w1 < y.w1 ? -1 : x.w1 > y.w1 ? 1 : 0));
    for (const v of vs) {
      tulis(ins('versi_rencana', ['id', 'pt_id', 'w1', 'status', 'catatan', 'dibuat'], [[v.id, v.ptId, v.w1, 'aktif', v.catatan, v.dibuat]]));
      tulis(ins('driver', ['id', 'versi_id', 'pt_id', 'kode', 'parameter'], isi.driver.filter((d) => d.versiId === v.id).map((d) => [d.id, d.versiId, d.ptId, d.kode, js(d.parameter)])));
      tulis(ins('sel', ['versi_id', 'pt_id', 'kategori_id', 'minggu', 'nilai', 'rendah', 'tinggi', 'keyakinan', 'asal', 'usd_sen', 'kurs_x100', 'catatan', 'persetujuan_id'],
        isi.sel.filter((s) => s.versiId === v.id).map((s) => [s.versiId, s.ptId, s.kategoriId, s.minggu, s.nilai, s.rendah, s.tinggi, s.keyakinan, s.asal, s.usdSen, s.kursX100, s.catatan, s.persetujuanId])));
      if (v.status === 'arsip') b.push(`update public.versi_rencana set status = 'arsip' where id = ${lit(v.id)};`);
      else if (v.status === 'draf') b.push(`-- (versi draf tidak dipakai seed)`);
    }
  }
  b.push('-- kunci minggu');
  tulis(ins('kunci_minggu', ['pt_id', 'minggu'], isi.kunciMinggu.map((k) => [k.ptId, k.minggu])));
  b.push('-- aturan cocok');
  tulis(ins('aturan_cocok', ['id', 'pt_id', 'pola', 'arah', 'kategori_id', 'bobot'], isi.aturanCocok.map((a) => [a.id, a.ptId, a.pola, a.arah, a.kategoriId, a.bobot])));
  b.push('-- mutasi');
  tulis(ins('mutasi', ['id', 'pt_id', 'rekening_id', 'impor_id', 'tanggal', 'keterangan', 'jumlah', 'saldo', 'sidik', 'kategori_id', 'cara_cocok', 'alasan_cocok', 'persetujuan_id'],
    isi.mutasi.map((m) => [m.id, m.ptId, m.rekeningId, m.imporId, m.tanggal, m.keterangan, m.jumlah, m.saldo, m.sidik, m.kategoriId, m.caraCocok, m.alasanCocok, m.persetujuanId])));
  b.push('-- aging AR');
  tulis(ins('aging_ar', ['id', 'pt_id', 'tanggal_laporan', 'nama_customer', 'belum_jt', 'h1_30', 'h31_60', 'h61_90', 'h90_lebih', 'umur_tertua'],
    isi.aging.map((a) => [a.id, a.ptId, a.tanggalLaporan, a.namaCustomer, a.belumJt, a.h1_30, a.h31_60, a.h61_90, a.h90Lebih, a.umurTertua])));
  b.push('-- Dana Pusat');
  tulis(ins('pusat_setoran', ['id', 'tanggal', 'jumlah', 'keterangan', 'dicatat_oleh'], isi.pusatSetoran.map((s) => [s.id, s.tanggal, s.jumlah, s.keterangan, isi.anggota.find((a) => a.peran === 'pemilik')?.userId ?? null])));
  tulis(ins('pusat_pengaturan', ['id', 'cadangan', 'cadangan_sampai', 'diubah_oleh'], [[true, isi.pusatPengaturan.cadangan, isi.pusatPengaturan.cadanganSampai, isi.anggota.find((a) => a.peran === 'pemilik')?.userId ?? null]]));
  tulis(ins('pusat_lepas_cadangan', ['id', 'jumlah', 'alasan', 'oleh', 'waktu'], isi.lepasCadangan.map((l) => [l.id, l.jumlah, l.alasan, l.oleh, l.waktu])));
  tulis(ins('skenario', ['id', 'nama', 'data', 'hasil', 'dibuat'], isi.skenario.map((s) => [s.id, s.nama, js(s.data), js(s.hasil), s.dibuat])));

  b.push('-- pencairan: insert selalu diusulkan; tiap perubahan status didahului peristiwa yang sama, lalu UPDATE');
  for (const c of isi.pencairan) {
    tulis(ins('pencairan', ['id', 'pt_id', 'jumlah', 'minggu', 'bentuk', 'bunga_bps', 'jatuh_tempo', 'alasan', 'status', 'versi_rencana_id', 'skenario_id', 'diusulkan_oleh', 'dibuat', 'bukti_perjanjian', 'bukti_transfer', 'tanggal_keluar'],
      [[c.id, c.ptId, c.jumlah, c.minggu, c.bentuk, c.bungaBps, c.jatuhTempo, c.alasan, 'diusulkan', c.versiRencanaId, c.skenarioId, c.diusulkanOleh, c.dibuat, c.buktiPerjanjian, c.buktiTransfer, c.tanggalKeluar]]));
    const ev = isi.peristiwa.filter((e) => e.pencairanId === c.id).sort((x, y) => x.id - y.id);
    for (const e of ev) {
      tulis(ins('pencairan_peristiwa', ['pencairan_id', 'pt_id', 'dari_status', 'ke_status', 'oleh', 'peran_oleh', 'waktu', 'versi_rencana_id', 'gerbang', 'catatan'],
        [[e.pencairanId, e.ptId, e.dariStatus, e.keStatus, e.oleh, e.peranOleh, e.waktu, e.versiRencanaId, e.gerbang === null ? null : js(e.gerbang), e.catatan]]));
      tulis(`insert into public.pencairan_rahasia (peristiwa_id, pencairan_id, dari_mana) values ((select max(id) from public.pencairan_peristiwa where pencairan_id = ${lit(c.id)}), ${lit(c.id)}, ${lit(js({ sumber: 'seed REKAAN' }))});\n`);
      if (e.dariStatus !== null) b.push(`update public.pencairan set status = ${lit(e.keStatus)} where id = ${lit(c.id)};`);
    }
  }
  tulis(ins('pencairan_kembali', ['id', 'pencairan_id', 'pt_id', 'tanggal', 'pokok', 'bunga', 'status', 'pokok_diterima', 'bunga_diterima', 'tanggal_diterima'],
    isi.kembali.map((k) => [k.id, k.pencairanId, k.ptId, k.tanggal, k.pokok, k.bunga, k.status, k.pokokDiterima, k.bungaDiterima, k.tanggalDiterima])));
  b.push('-- gerbang');
  tulis(ins('gerbang', ['pt_id', 'kode', 'aktif', 'parameter'], isi.gerbang.map((g) => [g.ptId, g.kode, g.aktif, js(g.parameter)])));
  b.push('-- saldo antarperusahaan');
  tulis(ins('ic_saldo', ['id', 'pt_id', 'lawan_id', 'tanggal', 'saldo', 'sumber'], isi.icSaldo.map((s) => [s.id, s.ptId, s.lawanId, s.tanggal, s.saldo, s.sumber])));
  b.push('-- pekerjaan (register)');
  tulis(ins('pekerjaan', ['id', 'pt_id', 'kunci', 'jenis', 'judul', 'rincian', 'kategori_id', 'rupiah_dibuka', 'pic', 'tenggat', 'status', 'asal', 'bukti_path', 'dibuat'],
    isi.pekerjaan.map((p) => [p.id, p.ptId, p.kunci, p.jenis, p.judul, p.rincian, p.kategoriId, p.rupiahDibuka, p.pic, p.tenggat, p.status, p.asal, p.buktiPath, p.dibuat])));

  b.push('commit;');
  return b.join('\n') + '\n';
}
