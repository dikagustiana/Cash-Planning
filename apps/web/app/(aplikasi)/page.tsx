import Link from 'next/link';
import { alokasiGrup, labelTanggal, rpRingkas, persen } from '@kas/engine';
import { muatSemua } from '@/lib/muat';
import { isGrup } from '@/lib/sumber/akses';
import { Rp } from '@/komponen/Angka';
import { LencanaWarna, Lencana } from '@/komponen/Lencana';
import { StripMinggu } from '@/komponen/StripMinggu';
import { GrafikSaldo } from '@/komponen/GrafikSaldo';
import { Bagian, Kosong } from '@/komponen/Bagian';
import { SinkronPekerjaan } from './SinkronPekerjaan';

export default async function Menara() {
  const { p, sesi, isi } = await muatSemua();
  const grup = isGrup(sesi.anggota);
  const labaPerDana: Record<string, number> = { GJP: 0.5 };
  const alokasi = alokasiGrup(
    p.pt.map((x, i) => ({ ptId: x.pt.id, injeksi: x.injeksiPesimis, labaPerDana: labaPerDana[x.pt.id] ?? 0, urutan: i })),
    p.pusat?.sekarang.tersedia ?? 0,
  );
  const butuhMingguIni = p.pt.map((x) => ({ x, dasar: x.injeksiDasar[0] ?? 0, pesimis: x.injeksiPesimis[0] ?? 0, total: x.injeksiPesimis.reduce((a, b) => a + b, 0) }));
  const pekerjaanTeratas = [
    ...p.pekerjaanBaru.map((k) => ({ judul: k.judul, rupiah: k.rupiahDibuka, pt: k.ptId, tenggat: k.tenggat, asal: 'otomatis' })),
    ...isi.pekerjaan.filter((k) => (k.status === 'terbuka' || k.status === 'proses') && k.asal !== 'otomatis').map((k) => ({ judul: k.judul, rupiah: k.rupiahDibuka, pt: k.ptId, tenggat: k.tenggat, asal: k.asal })),
  ].sort((a, b) => b.rupiah - a.rupiah).slice(0, 5);
  const merah = p.pt.filter((x) => x.kas.warna === 'merah');

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="text-lg font-bold">Menara Kontrol</h1>
        <span className="redup text-xs">W1 {labelTanggal(p.w1)} · 13 minggu sampai {labelTanggal(p.minggu[12]!)}</span>
        <span className="text-sm" data-testid="putusan-grup">
          {merah.length === 0 ? 'Tidak ada PT yang merah di rencana dasar.' : `${merah.map((x) => `${x.pt.nama} merah mulai W${(x.kas.mingguMerahPertama ?? 0) + 1}`).join('; ')}.`}
        </span>
        {grup && <span className="ml-auto"><SinkronPekerjaan /></span>}
      </div>

      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(340px, 100%), 1fr))' }}>
        {p.pt.map((x) => {
          const basi = x.kas.saldoAwalRinci.filter((r) => r.basi);
          return (
            <Link key={x.pt.id} href={`/pt/${x.pt.id}`} className="panel p-3 flex flex-col gap-2 min-w-0" style={{ color: 'inherit', textDecoration: 'none' }} data-testid={`kartu-${x.pt.id}`}>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-bold text-sm">{x.pt.nama}</h2>
                <LencanaWarna warna={x.kas.warna} />
                {basi.length > 0 && <Lencana nada="kuning">saldo basi {basi.length}/{x.kas.saldoAwalRinci.length}</Lencana>}
                {x.temuan.some((t) => t.includes('pihak terkait')) && <Lencana nada="merah">keluar terkait tanpa izin</Lencana>}
              </div>
              <StripMinggu mingguan={x.kas.mingguan} />
              <p className="text-xs" data-testid={`putusan-${x.pt.id}`}>{x.putusan}</p>
              <div className="overflow-x-auto"><table className="tabel-uang text-xs">
                <thead><tr><th>Saldo terendah</th><th className="angka">Pesimis</th><th className="angka">Dasar</th><th className="angka">Optimis</th><th className="angka">Minimum</th></tr></thead>
                <tbody><tr>
                  <td className="redup">13 minggu</td>
                  <td className="angka"><Rp n={x.kas.terendah.pesimis.nilai} ringkas /> <span className="redup">W{x.kas.terendah.pesimis.indeks + 1}</span></td>
                  <td className="angka"><Rp n={x.kas.terendah.dasar.nilai} ringkas /></td>
                  <td className="angka"><Rp n={x.kas.terendah.optimis.nilai} ringkas /></td>
                  <td className="angka"><Rp n={x.pt.saldoMinimum} ringkas /></td>
                </tr></tbody>
              </table></div>
              <GrafikSaldo titik={x.kas.mingguan.map((m) => ({ minggu: m.minggu, ...m.saldoAkhir }))} minimum={x.pt.saldoMinimum} tinggi={110} label={x.pt.nama} />
            </Link>
          );
        })}
      </div>

      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(420px, 100%), 1fr))' }}>
        <Bagian judul="Dana Pusat — berapa dicairkan minggu ini, ke mana" kanan={<Link href="/dana-pusat" className="tombol">Buka Dana Pusat</Link>}>
          {p.pusat && (
            <div className="flex flex-wrap gap-4 text-xs mb-2" data-testid="ringkas-pusat">
              <span>Saldo <Rp n={p.pusat.sekarang.saldoBank} ringkas /></span>
              <span>Tersedia <b><Rp n={p.pusat.sekarang.tersedia} ringkas /></b></span>
              <span>Cadangan <Rp n={p.pusat.sekarang.cadangan} ringkas /></span>
              <span>Terikat <Rp n={p.pusat.sekarang.terikat} ringkas /></span>
            </div>
          )}
          <div className="overflow-x-auto"><table className="tabel-uang text-xs" data-testid="tabel-kebutuhan">
            <thead><tr><th>PT</th><th className="angka">Minggu ini (dasar)</th><th className="angka">Minggu ini (pesimis)</th><th className="angka">13 minggu (pesimis)</th>{p.pusat && <th className="angka">Teralokasi</th>}<th className="angka">Usulan menunggu</th></tr></thead>
            <tbody>
              {butuhMingguIni.map(({ x, dasar, pesimis, total }) => (
                <tr key={x.pt.id}>
                  <td>{x.pt.nama}</td>
                  <td className="angka"><Rp n={dasar} ringkas /></td>
                  <td className="angka"><Rp n={pesimis} ringkas /></td>
                  <td className="angka"><Rp n={total} ringkas /></td>
                  {p.pusat && <td className="angka"><Rp n={alokasi.perPT[x.pt.id]?.total ?? 0} ringkas /></td>}
                  <td className="angka"><Rp n={x.usulanPending} ringkas /></td>
                </tr>
              ))}
              <tr className="jumlah">
                <td>Jumlah</td>
                <td className="angka"><Rp n={butuhMingguIni.reduce((s, b) => s + b.dasar, 0)} ringkas /></td>
                <td className="angka"><Rp n={butuhMingguIni.reduce((s, b) => s + b.pesimis, 0)} ringkas /></td>
                <td className="angka"><Rp n={butuhMingguIni.reduce((s, b) => s + b.total, 0)} ringkas /></td>
                {p.pusat && <td className="angka"><Rp n={alokasi.total} ringkas /></td>}
                <td className="angka"><Rp n={p.pt.reduce((s, x) => s + x.usulanPending, 0)} ringkas /></td>
              </tr>
            </tbody>
          </table></div>
          <p className="redup text-xs mt-1">Injeksi minimum agar saldo tidak di bawah minimum (pengoptimal tertutup). {p.pusat && !alokasi.cukup && <b className="negatif">Dana Pusat tersedia tidak cukup untuk versi pesimis.</b>}</p>
        </Bagian>

        <Bagian judul="Keputusan menunggu Pemilik" kanan={<Link href="/dana-pusat" className="tombol">Putuskan</Link>}>
          {p.menunggu.pencairan.length + p.menunggu.persetujuan.length === 0 ? <Kosong>Tidak ada.</Kosong> : (
            <ul className="text-xs flex flex-col gap-2" data-testid="keputusan-menunggu">
              {p.menunggu.pencairan.map((c) => (
                <li key={c.id} className="flex flex-wrap gap-x-2 items-center">
                  <Lencana nada={c.status === 'diusulkan' ? 'kuning' : 'aksen'}>{c.status === 'diusulkan' ? 'usulan' : 'disetujui, belum keluar'}</Lencana>
                  <span>{isi.pt.find((x) => x.id === c.ptId)?.nama}</span>
                  <Rp n={c.jumlah} ringkas /> <span className="redup">minggu {labelTanggal(c.minggu)} · {c.bentuk.replace(/_/g, ' ')}</span>
                </li>
              ))}
              {p.menunggu.persetujuan.map((x) => (
                <li key={x.id} className="flex flex-wrap gap-x-2 items-center">
                  <Lencana nada="kuning">keluar ke pihak terkait</Lencana>
                  <span>{isi.pt.find((y) => y.id === x.ptId)?.nama}</span>
                  <span>→ {isi.lawan.find((l) => l.id === x.lawanId)?.nama}</span>
                  <Rp n={x.jumlahMaks} ringkas />
                </li>
              ))}
            </ul>
          )}
        </Bagian>

        <Bagian judul="5 pekerjaan teratas menurut rupiah dibuka" kanan={<Link href="/pekerjaan" className="tombol">Semua</Link>}>
          {pekerjaanTeratas.length === 0 ? <Kosong>Tidak ada pekerjaan terbuka.</Kosong> : (
            <div className="overflow-x-auto"><table className="tabel-uang text-xs" data-testid="pekerjaan-teratas">
              <thead><tr><th>Pekerjaan</th><th>PT</th><th>Tenggat</th><th className="angka">Rupiah dibuka</th></tr></thead>
              <tbody>{pekerjaanTeratas.map((k, i) => (
                <tr key={i}><td style={{ whiteSpace: 'normal' }}>{k.judul}</td><td>{k.pt ?? 'Grup'}</td><td>{k.tenggat ? labelTanggal(k.tenggat) : '-'}</td><td className="angka"><Rp n={k.rupiah} ringkas /></td></tr>
              ))}</tbody>
            </table></div>
          )}
        </Bagian>

        <Bagian judul="Bisakah proyeksi minggu lalu dipercaya?" kanan={<Link href="/akurasi" className="tombol">Akurasi</Link>}>
          <div className="overflow-x-auto"><table className="tabel-uang text-xs" data-testid="akurasi-ringkas">
            <thead><tr><th>PT</th><th className="angka">Skor minggu lalu</th><th className="angka">MAPE</th><th className="angka">Bias optimis</th><th className="angka">Skor semua minggu</th></tr></thead>
            <tbody>{p.pt.map((x) => {
              const s = p.akurasi.mingguLalu[x.pt.id];
              const t = p.akurasi.perPT[x.pt.id];
              return (
                <tr key={x.pt.id}><td>{x.pt.nama}</td>
                  <td className="angka">{s?.skor ?? '-'}</td><td className="angka">{persen(s?.mape)}</td><td className="angka">{persen(s?.biasOptimis)}</td><td className="angka">{t?.skor ?? '-'}</td></tr>
              );
            })}</tbody>
          </table></div>
          {p.akurasi.pola.slice(0, 3).map((x) => <p key={x.kunci} className="text-xs mt-1">⚠ {x.kalimat}</p>)}
        </Bagian>
      </div>

      {p.konsolidasi && grup && (
        <Bagian judul="Konsolidasi grup (PT + Dana Pusat, arus internal saling hapus)">
          <GrafikSaldo titik={p.konsolidasi.minggu.map((m, i) => ({ minggu: m, ...p.konsolidasi!.saldoAkhir[i]! }))} minimum={p.pt.reduce((s, x) => s + x.pt.saldoMinimum, 0)} tinggi={160} lebar={1400} label="konsolidasi" />
          {p.konsolidasi.selisihAntarperusahaan.some((x) => x !== 0) && (
            <p className="text-xs negatif">Arus antarperusahaan tidak saling hapus: {p.konsolidasi.selisihAntarperusahaan.map((x, i) => (x ? `W${i + 1} ${rpRingkas(x)}` : null)).filter(Boolean).join(', ')}</p>
          )}
        </Bagian>
      )}
    </div>
  );
}
