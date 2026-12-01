/**
 * Mesin pembangkit pekerjaan — murni. Masukan: potret data. Keluaran: daftar pekerjaan dengan
 * `kunci` stabil (sama datanya -> sama kuncinya -> tidak menggandakan diri). Pekerjaan yang tidak
 * lagi dibangkitkan ditutup otomatis oleh sinkronisasi (`sinkron_pekerjaan`).
 *
 * Urutan: rupiah dibuka = rupiah rencana yang keyakinannya naik (C -> A) bila pekerjaan selesai.
 */
import type { Rupiah } from './uang';
import { tambahHari, type Tanggal, labelTanggal } from './minggu';
import type { HasilKasPT } from './kas';
import type { HasilGerbang } from './gerbang';
import { NAMA_GERBANG } from './gerbang';
import { rpRingkas } from './format';
import { injeksiMinimum } from './pengoptimal';

export const JENIS_OTOMATIS = [
  'saldo_basi', 'tagih', 'aging_basi', 'rekon_ic', 'konfirmasi_baris', 'gerbang', 'jadwal_fasilitas',
  'cocokkan_mutasi', 'keluar_terkait', 'persetujuan_dicabut', 'perjanjian_pencairan', 'minggu_merah', 'kunci_minggu',
  'aktual_kosong',
] as const;
export type JenisOtomatis = (typeof JENIS_OTOMATIS)[number];

export interface Pekerjaan {
  kunci: string;
  ptId: string | null;
  jenis: JenisOtomatis;
  judul: string;
  rincian: string;
  rupiahDibuka: Rupiah;
  tenggat: Tanggal;
  barisId?: string;
}

export interface PotretPT {
  ptId: string;
  nama: string;
  kas?: HasilKasPT;
  rekening: { id: string; nama: string; bank: string; tanggalRekeningKoran: Tanggal | null; saldo: Rupiah }[];
  aging: { tanggal: Tanggal | null; baris: { namaCustomer: string; h1_30: Rupiah; h31_60: Rupiah; h61_90: Rupiah; h90Lebih: Rupiah; umurTertua: number }[] };
  ambangAgingHari: number;
  pakaiAging: boolean;
  gerbang: HasilGerbang[];
  usulanPending: Rupiah;
  fasilitas: { id: string; nama: string; saldo: Rupiah; adaJadwal: boolean; rupiahDibuka?: Rupiah }[];
  /** minggu terkunci (4 minggu terakhir) yang belum punya satu pun mutasi rekening koran */
  mingguTerkunciTanpaAktual?: Tanggal[];
  mutasiBelumCocok: { jumlah: number; nilai: Rupiah };
  keluarTerkaitTanpaIzin: { id: string; tanggal: Tanggal; jumlah: Rupiah; keterangan: string }[];
  selPersetujuanDicabut: { barisId: string; barisNama: string; nilai: Rupiah }[];
  pencairanTanpaPerjanjian: { id: string; jumlah: Rupiah; minggu: Tanggal }[];
}

export interface PotretGrup {
  hariIni: Tanggal;
  pt: PotretPT[];
  /** selisih saldo antarperusahaan dua sisi; ptA mencatat piutang, ptB mencatat utang */
  ic: { ptA: string; ptB: string; namaA: string; namaB: string; saldoA: Rupiah; saldoB: Rupiah; satuSisi?: boolean }[];
  /** ambang rupiah minimum untuk "konfirmasi baris" (bawaan Rp50 jt) */
  ambangKonfirmasi?: Rupiah;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
/** FNV-1a 32-bit: kunci tidak bertabrakan walau slug sama (P4 #2). */
function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
const kunciNama = (s: string) => `${slug(s)}-${hash(s.trim().toLowerCase())}`;

export function bangkitkanPekerjaan(p: PotretGrup): Pekerjaan[] {
  const out: Pekerjaan[] = [];
  const t = (hari: number) => tambahHari(p.hariIni, hari);
  const ambangKonf = p.ambangKonfirmasi ?? 50_000_000;

  for (const x of p.pt) {
    // 1. saldo basi -> kirim rekening koran
    for (const r of x.rekening) {
      if (r.bank === 'KAS') continue;
      const umur = r.tanggalRekeningKoran ? (Date.parse(p.hariIni) - Date.parse(r.tanggalRekeningKoran)) / 86400000 : Infinity;
      if (umur > 7) {
        out.push({
          kunci: `saldo_basi:${x.ptId}:${r.id}`, ptId: x.ptId, jenis: 'saldo_basi',
          judul: `Kirim rekening koran ${r.bank} ${r.nama} — ${x.nama}`,
          rincian: r.tanggalRekeningKoran ? `rekening koran terakhir ${r.tanggalRekeningKoran}` : 'belum pernah ada rekening koran hasil impor',
          rupiahDibuka: Math.abs(r.saldo), tenggat: t(2),
        });
      }
    }
    // 2. aging
    if (x.pakaiAging) {
      const umurAging = x.aging.tanggal ? (Date.parse(p.hariIni) - Date.parse(x.aging.tanggal)) / 86400000 : Infinity;
      if (umurAging > 7) {
        const totalAr = x.aging.baris.reduce((s, b) => s + b.h1_30 + b.h31_60 + b.h61_90 + b.h90Lebih, 0);
        out.push({
          kunci: `aging_basi:${x.ptId}`, ptId: x.ptId, jenis: 'aging_basi', judul: `Kirim aging AR dari Accurate — ${x.nama}`,
          rincian: x.aging.tanggal ? `aging terakhir ${x.aging.tanggal}` : 'aging AR belum pernah dikirim', rupiahDibuka: totalAr, tenggat: t(2),
        });
      }
      for (const b of x.aging.baris) {
        if (b.umurTertua <= x.ambangAgingHari) continue;
        const lewat = b.h31_60 + b.h61_90 + b.h90Lebih + (x.ambangAgingHari < 30 ? b.h1_30 : 0);
        if (lewat <= 0) continue;
        out.push({
          kunci: `tagih:${x.ptId}:${kunciNama(b.namaCustomer)}`, ptId: x.ptId, jenis: 'tagih',
          judul: `Tagih ${b.namaCustomer} untuk ${x.nama}`,
          rincian: `piutang tertua ${b.umurTertua} hari (ambang ${x.ambangAgingHari}); ${rpRingkas(lewat)} di ember lewat ambang; aging per ${x.aging.tanggal ?? '-'}`,
          rupiahDibuka: lewat, tenggat: t(3),
        });
      }
    }
    // 3. gerbang gagal — tidak dibangkitkan bila pekerjaan spesifik untuk sebab yang sama sudah ada (P4 #7)
    const spesifik: Record<string, JenisOtomatis> = { g1_rekening_koran: 'saldo_basi', g2_aktual_cocok: 'cocokkan_mutasi', g3_tanpa_keluar_terkait: 'keluar_terkait', g4_aging_ar: 'aging_basi' };
    for (const g of x.gerbang) {
      if (g.lulus) continue;
      const j = spesifik[g.kode];
      if (j && out.some((o) => o.ptId === x.ptId && o.jenis === j)) continue;
      out.push({
        kunci: `gerbang:${x.ptId}:${g.kode}`, ptId: x.ptId, jenis: 'gerbang', judul: `Lengkapi gerbang: ${NAMA_GERBANG[g.kode]} — ${x.nama}`,
        rincian: g.rincian, rupiahDibuka: x.usulanPending, tenggat: t(2),
      });
    }
    // 4. fasilitas tanpa jadwal
    for (const f of x.fasilitas) {
      if (f.adaJadwal || f.saldo <= 0) continue;
      out.push({
        kunci: `jadwal_fasilitas:${x.ptId}:${f.id}`, ptId: x.ptId, jenis: 'jadwal_fasilitas', judul: `Minta jadwal cicilan ${f.nama} — ${x.nama}`,
        rincian: `saldo ${rpRingkas(f.saldo)} tanpa jadwal pokok/bunga ke depan; grid memakai tebakan`, rupiahDibuka: f.rupiahDibuka ?? f.saldo, tenggat: t(7),
      });
    }
    // 4b. minggu terkunci tanpa satu pun aktual (gulir mengunci tanpa rekening koran) (P4 #14)
    for (const m of x.mingguTerkunciTanpaAktual ?? []) {
      out.push({
        kunci: `aktual_kosong:${x.ptId}:${m}`, ptId: x.ptId, jenis: 'aktual_kosong', judul: `Impor rekening koran minggu ${labelTanggal(m)} — ${x.nama}`,
        rincian: 'minggu sudah dikunci tetapi belum ada mutasi; grid memakai aktual nol untuk minggu itu', rupiahDibuka: 0, tenggat: t(2),
      });
    }
    // 5. mutasi belum cocok
    if (x.mutasiBelumCocok.jumlah > 0) {
      out.push({
        kunci: `cocokkan_mutasi:${x.ptId}`, ptId: x.ptId, jenis: 'cocokkan_mutasi', judul: `Kategorikan ${x.mutasiBelumCocok.jumlah} mutasi — ${x.nama}`,
        rincian: 'mutasi rekening koran tanpa baris rencana; koreksi manual menjadi aturan baru', rupiahDibuka: x.mutasiBelumCocok.nilai, tenggat: t(2),
      });
    }
    // 6. keluar ke pihak terkait tanpa izin (temuan merah)
    for (const m of x.keluarTerkaitTanpaIzin) {
      out.push({
        kunci: `keluar_terkait:${x.ptId}:${m.id}`, ptId: x.ptId, jenis: 'keluar_terkait',
        judul: `Jelaskan keluar ke pihak terkait tanpa persetujuan ${labelTanggal(m.tanggal)} — ${x.nama}`,
        rincian: `${rpRingkas(Math.abs(m.jumlah))}: ${m.keterangan}`, rupiahDibuka: Math.abs(m.jumlah), tenggat: t(1),
      });
    }
    for (const s of x.selPersetujuanDicabut) {
      out.push({
        kunci: `persetujuan_dicabut:${x.ptId}:${s.barisId}`, ptId: x.ptId, jenis: 'persetujuan_dicabut', barisId: s.barisId,
        judul: `Hapus/ajukan ulang rencana ${s.barisNama}: persetujuan dicabut — ${x.nama}`,
        rincian: 'sel rencana masih merujuk persetujuan pihak terkait yang dicabut', rupiahDibuka: s.nilai, tenggat: t(2),
      });
    }
    for (const c of x.pencairanTanpaPerjanjian) {
      out.push({
        kunci: `perjanjian_pencairan:${x.ptId}:${c.id}`, ptId: null, jenis: 'perjanjian_pencairan',
        judul: `Unggah perjanjian pencairan ${rpRingkas(c.jumlah)} ke ${x.nama} (${labelTanggal(c.minggu)})`,
        rincian: 'bentuk hukum pencairan belum punya dokumen bertanda tangan', rupiahDibuka: c.jumlah, tenggat: t(7),
      });
    }
    // 7. dari hasil kas: baris C besar, minggu merah, minggu lewat belum dikunci
    if (x.kas) {
      for (const bh of x.kas.baris) {
        if (bh.sintetis) continue;
        const nilaiC = bh.sel.reduce((s, c) => s + (c.keyakinan === 'C' && c.status !== 'aktual' ? c.nilai : 0), 0);
        if (nilaiC >= ambangKonf) {
          out.push({
            kunci: `konfirmasi_baris:${x.ptId}:${bh.baris.id}`, ptId: x.ptId, jenis: 'konfirmasi_baris', barisId: bh.baris.id,
            judul: `Konfirmasi angka "${bh.baris.nama}" — ${x.nama}`,
            rincian: `${rpRingkas(nilaiC)} rencana masih keyakinan C (tebakan)${bh.baris.pemilik ? `; pemilik baris ${bh.baris.pemilik}` : ''}`,
            rupiahDibuka: nilaiC, tenggat: t(5),
          });
        }
      }
      if (x.kas.warna === 'merah') {
        const butuh = injeksiMinimum(x.kas.mingguan.map((m) => m.saldoAkhir.dasar), x.kas.saldoMinimum).reduce((a, b) => a + b, 0);
        if (x.usulanPending < butuh) {
          const i = x.kas.mingguMerahPertama!;
          out.push({
            kunci: `minggu_merah:${x.ptId}`, ptId: x.ptId, jenis: 'minggu_merah',
            judul: `Susun penutup kas W${i + 1} ${x.nama}: usulan pencairan atau air terjun tunda`,
            rincian: `kurang ${rpRingkas(butuh - x.usulanPending)} terhadap minimum; usulan menunggu ${rpRingkas(x.usulanPending)}`,
            rupiahDibuka: butuh - x.usulanPending, tenggat: tambahHari(x.kas.minggu[i]!, -3) < p.hariIni ? p.hariIni : tambahHari(x.kas.minggu[i]!, -3),
          });
        }
      }
      x.kas.mingguan.forEach((m) => {
        if (m.status !== 'lewat') return;
        out.push({
          kunci: `kunci_minggu:${x.ptId}:${m.minggu}`, ptId: x.ptId, jenis: 'kunci_minggu', judul: `Kunci minggu ${labelTanggal(m.minggu)} dengan aktual — ${x.nama}`,
          rincian: 'minggu sudah lewat; impor rekening koran lalu kunci', rupiahDibuka: m.keluar.dasar + m.masuk.dasar, tenggat: t(1),
        });
      });
    }
  }
  // 8. antarperusahaan dua sisi
  for (const r of p.ic) {
    const selisih = r.saldoA + r.saldoB; // A piutang (+), B utang (-) -> harus 0
    if (selisih === 0) continue;
    out.push({
      kunci: `rekon_ic:${[r.ptA, r.ptB].sort().join('-')}`, ptId: null, jenis: 'rekon_ic',
      judul: `Rekon ${r.namaA}–${r.namaB}`,
      rincian: r.satuSisi ? `${r.namaB} belum mencatat saldo lawan ${r.namaA} (${rpRingkas(Math.abs(r.saldoA))} di sisi ${r.namaA})` : `dua sisi berselisih ${rpRingkas(Math.abs(selisih))}`,
      rupiahDibuka: Math.abs(selisih), tenggat: t(7),
    });
  }
  // kunci unik (jaga-jaga) + urut rupiah dibuka
  const seen = new Set<string>();
  return out.filter((x) => (seen.has(x.kunci) ? false : (seen.add(x.kunci), true))).sort((a, b) => b.rupiahDibuka - a.rupiahDibuka || a.kunci.localeCompare(b.kunci));
}
