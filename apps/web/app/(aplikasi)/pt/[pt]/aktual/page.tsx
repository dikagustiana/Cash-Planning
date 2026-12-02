import Link from 'next/link';
import { notFound } from 'next/navigation';
import { labelTanggal, persen, seninDari, tambahHari } from '@kas/engine';
import { muatSemua } from '@/lib/muat';
import { keluarTerkaitTanpaIzin } from '@/lib/pandangan';
import { bolehTulisPt } from '@/lib/sumber/akses';
import { Rp } from '@/komponen/Angka';
import { Bagian, Kosong } from '@/komponen/Bagian';
import { Lencana } from '@/komponen/Lencana';
import { UnduhCsv } from '@/komponen/UnduhCsv';
import { FormSaldo } from './_komponen/FormSaldo';
import { FormImpor } from './_komponen/FormImpor';
import { FormAging } from './_komponen/FormAging';
import { TombolGulir, TombolKunci } from './_komponen/TombolMinggu';
import { BarisMutasi, PenyediaMutasi, type OpsiKategori, type OpsiPersetujuan } from './_komponen/BarisMutasi';

const LABEL_STATUS: Record<string, string> = { rekening_koran: 'rekening koran', tb: 'TB', perkiraan: 'perkiraan' };
const LABEL_MINGGU: Record<string, string> = { terkunci: 'terkunci', lewat: 'lewat', berjalan: 'berjalan', depan: 'depan' };

export default async function Aktual({ params, searchParams }: { params: Promise<{ pt: string }>; searchParams: Promise<{ f?: string; m?: string }> }) {
  const { pt } = await params;
  const { f, m: mingguFilter } = await searchParams;
  const { p, isi, sesi, hariIni } = await muatSemua();
  const px = p.pt.find((x) => x.pt.id === pt);
  if (!px || !isi.pt.some((x) => x.id === pt)) notFound();
  const tulis = bolehTulisPt(sesi.anggota, pt);

  const rekening = isi.rekening.filter((r) => r.ptId === pt && r.aktif);
  const rekeningKoran = rekening.filter((r) => r.bank !== 'KAS');
  const namaRek = new Map(rekening.map((r) => [r.id, r.namaTampil]));
  const kategoriPt = isi.kategori.filter((k) => k.ptId === pt && k.aktif);
  const lawan = new Map(isi.lawan.map((l) => [l.id, l]));
  const opsiKategori: OpsiKategori[] = kategoriPt.map((k) => {
    const l = k.lawanId ? lawan.get(k.lawanId) : undefined;
    return { id: k.id, nama: k.nama, arah: k.arah, lawanId: k.lawanId, terkait: !!l && (l.jenis === 'pihak_terkait' || l.jenis === 'pt_grup') };
  });
  const opsiIzin: OpsiPersetujuan[] = isi.persetujuanTerkait
    .filter((x) => x.ptId === pt && x.status === 'disetujui')
    .map((x) => ({ id: x.id, lawanId: x.lawanId, mulai: x.berlakuMulai, sampai: x.berlakuSampai, label: `${lawan.get(x.lawanId)?.nama ?? 'pihak terkait'} sd Rp ${x.jumlahMaks.toLocaleString('id-ID')} (${x.berlakuMulai}..${x.berlakuSampai})` }));

  // ---- saldo ----
  const rinci = new Map(px.kas.saldoAwalRinci.map((r) => [r.rekeningId, r]));

  // ---- minggu & mutasi ----
  const terkunciSet = new Set(isi.kunciMinggu.filter((k) => k.ptId === pt).map((k) => k.minggu));
  const mutasiPt = isi.mutasi.filter((x) => x.ptId === pt);
  const tanpaIzin = new Set(keluarTerkaitTanpaIzin(isi, pt).map((x) => x.id));
  const statusMinggu = new Map(px.kas.mingguan.map((x) => [x.minggu, x.status as string]));
  const semuaMinggu = [...new Set([...terkunciSet, ...px.kas.mingguan.map((x) => x.minggu)])].sort();
  const statusDari = (w: string) => (terkunciSet.has(w) ? 'terkunci' : (statusMinggu.get(w) ?? 'lewat'));
  const perMinggu = new Map<string, typeof mutasiPt>();
  for (const x of mutasiPt) {
    const w = seninDari(x.tanggal);
    perMinggu.set(w, [...(perMinggu.get(w) ?? []), x]);
  }

  const belumSaja = f === 'belum';
  const tampil = mutasiPt
    .filter((x) => (belumSaja ? !x.kategoriId : true) && (mingguFilter ? seninDari(x.tanggal) === mingguFilter : true))
    .sort((a, b) => (a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : 0));
  const kelompok = new Map<string, typeof tampil>();
  for (const x of tampil) {
    const w = seninDari(x.tanggal);
    kelompok.set(w, [...(kelompok.get(w) ?? []), x]);
  }
  const href = (ff: string | null, mm: string | null) => {
    const q = new URLSearchParams();
    if (ff) q.set('f', ff);
    if (mm) q.set('m', mm);
    const s = q.toString();
    return `/pt/${pt}/aktual${s ? `?${s}` : ''}`;
  };
  const belumTotal = mutasiPt.filter((x) => !x.kategoriId).length;
  const aturan = isi.aturanCocok.filter((a) => a.ptId === pt);
  const namaKat = new Map(kategoriPt.map((k) => [k.id, k.nama]));

  // ---- aging ----
  const tglAging = isi.aging.filter((a) => a.ptId === pt).reduce<string | null>((t, a) => (t === null || a.tanggalLaporan > t ? a.tanggalLaporan : t), null);
  const aging = tglAging ? isi.aging.filter((a) => a.ptId === pt && a.tanggalLaporan === tglAging).sort((a, b) => b.umurTertua - a.umurTertua) : [];
  const ambangNilai = isi.pengaturan.find((x) => x.kunci === 'ambang_aging_hari' && x.ptId === pt)?.nilai;
  const ambang = typeof ambangNilai === 'number' ? ambangNilai : 21;

  const w1Aktif = px.versi?.w1 ?? p.w1;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="text-lg font-bold">Aktual — {px.pt.nama}</h1>
        <span className="redup text-xs">{mutasiPt.length} mutasi · {belumTotal} belum cocok · hari ini {labelTanggal(hariIni)}</span>
        <Link href={`/pt/${pt}`} className="tombol ml-auto">Kembali ke {px.pt.nama}</Link>
      </div>

      <Bagian judul="Saldo per rekening">
        <div className="overflow-x-auto">
          <table className="tabel-uang text-xs" data-testid="tabel-saldo">
            <thead><tr><th>Bank</th><th>Rekening</th><th>Akhiran</th><th className="angka">Saldo jangkar</th><th>Tanggal</th><th>Status</th><th>Catatan</th></tr></thead>
            <tbody>
              {rekening.map((r) => {
                const x = rinci.get(r.id);
                return (
                  <tr key={r.id} data-testid={`saldo-${r.id}`}>
                    <td>{r.bank}</td><td>{r.namaTampil}</td><td>{r.akhiran ?? '-'}</td>
                    <td className="angka">{x ? <Rp n={x.saldoJangkar} /> : <span className="redup">-</span>}</td>
                    <td>{x ? x.tanggalJangkar : '-'}</td>
                    <td>{x ? LABEL_STATUS[x.status] ?? x.status : '-'}</td>
                    <td>
                      {!x ? <Lencana nada="kuning">belum ada saldo</Lencana> : x.basi ? <Lencana nada="kuning">{x.status !== 'rekening_koran' ? 'bukan rekening koran' : `basi ${x.umurHari} hari`}</Lencana> : <span className="redup">segar</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {tulis && rekening.length > 0 && (
          <div className="mt-2"><div className="text-xs font-semibold mb-1">Saldo manual</div>
            <FormSaldo pt={pt} rekening={rekening.map((r) => ({ id: r.id, nama: r.namaTampil }))} hariIni={hariIni} />
          </div>
        )}
      </Bagian>

      {tulis && (
        <Bagian judul="Impor rekening koran">
          {rekeningKoran.length === 0 ? <Kosong>Tidak ada rekening bank untuk PT ini.</Kosong>
            : <FormImpor pt={pt} rekening={rekeningKoran.map((r) => ({ id: r.id, nama: r.namaTampil, bank: r.bank }))} />}
        </Bagian>
      )}

      <Bagian
        judul="Mutasi"
        kanan={<UnduhCsv nama={`mutasi-${pt}`} kolom={['Tanggal', 'Rekening', 'Keterangan', 'Jumlah', 'Kategori', 'Cara cocok', 'Alasan']}
          baris={tampil.map((x) => [x.tanggal, namaRek.get(x.rekeningId) ?? '', x.keterangan, x.jumlah, x.kategoriId ? (namaKat.get(x.kategoriId) ?? '') : '', x.caraCocok ?? '', x.alasanCocok ?? ''])} />}
      >
        <div className="flex flex-wrap gap-1 mb-2 text-xs items-center" data-testid="filter-mutasi">
          <Link href={href(null, null)} className={`tombol ${!belumSaja && !mingguFilter ? 'tombol-utama' : ''}`}>Semua</Link>
          <Link href={href('belum', mingguFilter ?? null)} className={`tombol ${belumSaja ? 'tombol-utama' : ''}`}>Belum cocok ({belumTotal})</Link>
          <span className="redup ml-2">Minggu:</span>
          {[...perMinggu.keys()].sort().reverse().map((w) => (
            <Link key={w} href={href(belumSaja ? 'belum' : null, w)} className={`tombol ${mingguFilter === w ? 'tombol-utama' : ''}`}>{labelTanggal(w)}</Link>
          ))}
        </div>
        {tampil.length === 0 ? <Kosong>Tidak ada mutasi untuk filter ini.</Kosong> : (
          <PenyediaMutasi pt={pt} kategori={opsiKategori} persetujuan={opsiIzin}>
            <div className="overflow-x-auto">
              <table className="tabel-uang text-xs" data-testid="tabel-mutasi">
                <thead><tr><th>Tanggal</th><th>Rekening</th><th>Keterangan</th><th className="angka">Jumlah</th><th>Kategori</th><th>Cara cocok</th><th>Persetujuan</th><th>Temuan</th></tr></thead>
                {[...kelompok.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([w, daftar]) => (
                  <tbody key={w}>
                    <tr className="jumlah"><td colSpan={8}>Minggu {labelTanggal(w)} – {labelTanggal(tambahHari(w, 6))} · {terkunciSet.has(w) ? 'terkunci (hanya baca)' : 'terbuka'} · {daftar.length} mutasi</td></tr>
                    {daftar.map((x) => (
                      <BarisMutasi key={x.id} terkunci={terkunciSet.has(w)} bolehTulis={tulis} tanpaIzin={tanpaIzin.has(x.id)}
                        m={{ id: x.id, tanggal: x.tanggal, rekeningNama: namaRek.get(x.rekeningId) ?? '-', keterangan: x.keterangan, jumlah: x.jumlah, kategoriId: x.kategoriId, caraCocok: x.caraCocok, alasanCocok: x.alasanCocok, persetujuanId: x.persetujuanId }} />
                    ))}
                  </tbody>
                ))}
              </table>
            </div>
          </PenyediaMutasi>
        )}
      </Bagian>

      <Bagian judul="Aturan cocok yang dipelajari" kanan={<span className="redup text-xs" data-testid="jumlah-aturan">{aturan.length} aturan</span>}>
        {aturan.length === 0 ? <Kosong>Belum ada aturan.</Kosong> : (
          <div className="overflow-x-auto">
            <table className="tabel-uang text-xs" data-testid="tabel-aturan">
              <thead><tr><th>Pola</th><th>Arah</th><th>Kategori</th><th className="angka">Bobot</th></tr></thead>
              <tbody>
                {aturan.map((a) => (
                  <tr key={a.id} data-testid="baris-aturan"><td>{a.pola}</td><td>{a.arah}</td><td>{namaKat.get(a.kategoriId) ?? '-'}</td><td className="angka">{a.bobot}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Bagian>

      <Bagian judul="Aging piutang (AR)" kanan={tglAging ? <span className="redup text-xs">laporan {labelTanggal(tglAging)} · ambang {ambang} hari</span> : undefined}>
        {tulis && <div className="mb-2"><FormAging pt={pt} /></div>}
        {aging.length === 0 ? <Kosong>Belum ada aging diimpor.</Kosong> : (
          <div className="overflow-x-auto">
            <table className="tabel-uang text-xs" data-testid="tabel-aging">
              <thead><tr><th>Customer</th><th className="angka">Belum JT</th><th className="angka">1–30</th><th className="angka">31–60</th><th className="angka">61–90</th><th className="angka">&gt; 90</th><th className="angka">Umur tertua (hari)</th></tr></thead>
              <tbody>
                {aging.map((a) => (
                  <tr key={a.id}>
                    <td>{a.namaCustomer}</td>
                    <td className="angka"><Rp n={a.belumJt} /></td><td className="angka"><Rp n={a.h1_30} /></td><td className="angka"><Rp n={a.h31_60} /></td>
                    <td className="angka"><Rp n={a.h61_90} /></td><td className="angka"><Rp n={a.h90Lebih} /></td>
                    <td className="angka">{a.umurTertua > ambang ? <Lencana nada="merah">{a.umurTertua}</Lencana> : a.umurTertua}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Bagian>

      <Bagian judul="Minggu" kanan={tulis ? <TombolGulir pt={pt} /> : undefined}>
        <p className="redup text-xs mb-1">W1 aktif {labelTanggal(w1Aktif)}; gulir berikutnya ke {labelTanggal(tambahHari(w1Aktif, 7))}.</p>
        <div className="overflow-x-auto">
          <table className="tabel-uang text-xs" data-testid="tabel-minggu">
            <thead><tr><th>Minggu</th><th>Status</th><th className="angka">Mutasi</th><th className="angka">% cocok</th><th></th></tr></thead>
            <tbody>
              {semuaMinggu.map((w) => {
                const st = statusDari(w);
                const daftar = perMinggu.get(w) ?? [];
                const cocok = daftar.filter((x) => x.kategoriId).length;
                return (
                  <tr key={w} data-testid={`minggu-${w}`}>
                    <td>{labelTanggal(w)} – {labelTanggal(tambahHari(w, 6))}</td>
                    <td>{LABEL_MINGGU[st] ?? st}</td>
                    <td className="angka">{daftar.length}</td>
                    <td className="angka">{daftar.length ? persen(cocok / daftar.length, 0) : '-'}</td>
                    <td>{tulis && (st === 'lewat' || st === 'berjalan') && !terkunciSet.has(w) && <TombolKunci pt={pt} minggu={w} />}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Bagian>
    </div>
  );
}
