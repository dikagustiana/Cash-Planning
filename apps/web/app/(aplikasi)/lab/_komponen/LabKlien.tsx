'use client';
import { useMemo, useState, useTransition } from 'react';
import { labelTanggal, rp, rpRingkas } from '@kas/engine';
import type { BentukDana } from '@kas/data';
import { Bagian, Kosong } from '@/komponen/Bagian';
import { Rp } from '@/komponen/Angka';
import { UnduhCsv } from '@/komponen/UnduhCsv';
import { bagiAlokasi, hitungLab, kebutuhanLab, optimalkanRinci, tuasUntuk, type DataLabPT, type Tuas } from '../hitungLab';
import { simpanSkenarioAksi, usulkanDariLab, type UsulanLab } from '../aksi';
import { PanelPT, LANGKAH_ALOKASI } from './PanelPT';
import { Perbandingan, ringkasanDari, type RingkasanLab, type SkenarioLab } from './Perbandingan';

type Bentuk = 'tepat' | 'sekaligus';
const MAKS_USULAN_MINGGU = 4;

function bentukBawaan(kode: string | undefined): { bentuk: BentukDana; bungaBps: number } {
  // docs/KEPUTUSAN.md butir 4: GJP pinjaman antarperusahaan 10%/th; Winata & Gastron pinjaman pemegang saham 0%.
  return kode === 'gjp_trip' ? { bentuk: 'pinjaman_antarperusahaan', bungaBps: 1000 } : { bentuk: 'pinjaman_pemegang_saham', bungaBps: 0 };
}

export function LabKlien({ data, tersedia, minggu, skenario }: { data: DataLabPT[]; tersedia: number; minggu: string[]; skenario: SkenarioLab[] }) {
  const defs = useMemo(() => Object.fromEntries(data.map((d) => [d.ptId, d.driver ? tuasUntuk(d.driver.kode, d.driver.parameter) : []])), [data]);
  const basis = useMemo(() => Object.fromEntries(data.map((d) => [d.ptId, Object.fromEntries((defs[d.ptId] ?? []).map((x) => [x.kunci, x.basis]))])) as Record<string, Record<string, number>>, [data, defs]);

  const [tuasNilai, setTuasNilai] = useState<Record<string, Record<string, number>>>(basis);
  const [total, setTotal] = useState<Record<string, number>>(() => Object.fromEntries(data.map((d) => [d.ptId, 0])));
  const [bentuk, setBentuk] = useState<Record<string, Bentuk>>(() => Object.fromEntries(data.map((d) => [d.ptId, 'tepat' as Bentuk])));
  const [eksplisit, setEksplisit] = useState<Record<string, number[] | null>>({});
  const [aktif, setAktif] = useState<{ id: string; nama: string } | null>(null);
  const [nama, setNama] = useState('');
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null);
  const [optimal, setOptimal] = useState<{ cukup: boolean; kurang: Record<string, number>; total: number } | null>(null);
  const [banding, setBanding] = useState<string[]>([]);
  const [sibuk, mulai] = useTransition();

  // Hanya tuas yang digeser dari basis yang diteruskan (sel driver tidak diganti bila tak ada perubahan).
  const tuasAktif: Tuas = useMemo(() => {
    const t: Tuas = {};
    for (const d of data) {
      const diff = Object.entries(tuasNilai[d.ptId] ?? {}).filter(([k, v]) => Math.abs(v - (basis[d.ptId]?.[k] ?? v)) > 1e-9);
      if (diff.length) t[d.ptId] = Object.fromEntries(diff);
    }
    return t;
  }, [data, tuasNilai, basis]);

  const kebutuhan = useMemo(() => kebutuhanLab(data, tuasAktif), [data, tuasAktif]);
  const alokasi = useMemo(() => Object.fromEntries(data.map((d) => [
    d.ptId, eksplisit[d.ptId] ?? bagiAlokasi(total[d.ptId] ?? 0, bentuk[d.ptId] ?? 'tepat', kebutuhan.find((k) => k.ptId === d.ptId)?.injeksi ?? []),
  ])) as Record<string, number[]>, [data, eksplisit, total, bentuk, kebutuhan]);
  const hasil = useMemo(() => hitungLab(data, tuasAktif, alokasi, tersedia), [data, tuasAktif, alokasi, tersedia]);
  const maks = Math.max(500_000_000, Math.ceil(Math.max(0, tersedia) / LANGKAH_ALOKASI) * LANGKAH_ALOKASI);
  const namaPT = useMemo(() => Object.fromEntries(data.map((d) => [d.ptId, d.nama])), [data]);

  const ubah = () => { setAktif(null); setOptimal(null); setPesan(null); };
  const ubahPT = (id: string) => setEksplisit((e) => ({ ...e, [id]: null }));

  const jalankanOptimal = () => {
    const h = optimalkanRinci(data, tuasAktif, tersedia);
    const baru: Record<string, number[]> = {};
    for (const [k, v] of Object.entries(h.perPT)) baru[k] = v.dialokasi;
    setEksplisit(baru);
    setTotal(Object.fromEntries(Object.entries(h.perPT).map(([k, v]) => [k, v.total])));
    setAktif(null); setPesan(null);
    setOptimal({ cukup: h.cukup, kurang: Object.fromEntries(Object.entries(h.perPT).map(([k, v]) => [k, v.kurang])), total: h.total });
  };

  const ringkasan = (): RingkasanLab => ({
    perPT: hasil.perPT.map((x) => ({ ptId: x.ptId, totalAlokasi: x.totalAlokasi, terendahPesimis: x.terendahPesimis, terendahDasar: x.terendahDasar, labaPerDana: x.labaPerDana })),
    sisaDana: hasil.sisaDana,
  });

  const simpan = () => mulai(async () => {
    const r = await simpanSkenarioAksi(nama, { tuas: tuasAktif, alokasi }, ringkasan());
    setPesan({ ok: r.ok, teks: r.pesan });
    if (r.ok && r.id) { setAktif({ id: r.id, nama: nama.trim() }); setNama(''); }
  });

  const muat = (s: SkenarioLab) => {
    const d = s.data as { tuas?: Tuas; alokasi?: Record<string, number[]> } | null;
    setTuasNilai(Object.fromEntries(data.map((x) => [x.ptId, { ...basis[x.ptId], ...(d?.tuas?.[x.ptId] ?? {}) }])));
    const al = d?.alokasi ?? {};
    setEksplisit(Object.fromEntries(data.map((x) => [x.ptId, Array.isArray(al[x.ptId]) ? al[x.ptId]! : null])));
    setTotal(Object.fromEntries(data.map((x) => [x.ptId, (al[x.ptId] ?? []).reduce((a, b) => a + b, 0)])));
    setOptimal(null);
    setAktif({ id: s.id, nama: s.nama });
    setPesan({ ok: true, teks: `Skenario "${s.nama}" dimuat.` });
  };

  const daftarUsulan = (): UsulanLab[] => {
    const alasan = `Dari Lab: ${aktif?.nama ?? (nama.trim() || 'tanpa nama')}`;
    const out: UsulanLab[] = [];
    for (const d of data) {
      const b = bentukBawaan(d.driver?.kode);
      (alokasi[d.ptId] ?? []).slice(0, MAKS_USULAN_MINGGU).forEach((v, i) => {
        if (v > 0) out.push({ ptId: d.ptId, jumlah: v, minggu: minggu[i]!, bentuk: b.bentuk, bungaBps: b.bungaBps, alasan, skenarioId: aktif?.id ?? null });
      });
    }
    return out;
  };
  const usulan = daftarUsulan();
  const terpotong = data.some((d) => (alokasi[d.ptId] ?? []).slice(MAKS_USULAN_MINGGU).some((v) => v > 0));

  const jadikanUsulan = () => mulai(async () => {
    const r = await usulkanDariLab(daftarUsulan());
    setPesan({ ok: r.ok, teks: r.pesan });
  });

  const dibanding = skenario.filter((s) => banding.includes(s.id));
  const csv = hasil.perPT.map((x) => [x.ptId, x.totalAlokasi, x.terendahPesimis, x.terendahDasar, x.labaPerDana === null ? null : Number(x.labaPerDana.toFixed(4))]);

  return (
    <div className="flex flex-col gap-3">
      <Bagian judul="Dana Pusat" kanan={<button type="button" className="tombol tombol-utama" onClick={jalankanOptimal} data-testid="tombol-optimal">Pengoptimal</button>}>
        <div className="flex flex-wrap gap-4 text-xs items-baseline">
          <span>Tersedia <b><Rp n={tersedia} ringkas /></b></span>
          <span>Teralokasi <b><Rp n={tersedia - hasil.sisaDana} ringkas /></b></span>
          <span data-testid="sisa-dana" className={hasil.cukup ? '' : 'negatif'}>Sisa <b><Rp n={hasil.sisaDana} ringkas /></b>{!hasil.cukup && ' (melebihi yang tersedia)'}</span>
        </div>
        {optimal && (
          <p className="text-xs mt-2" data-testid="hasil-optimal">
            {optimal.cukup
              ? `Dana cukup: alokasi ${rpRingkas(optimal.total)} menjaga saldo pesimis tiap minggu di atas minimum.`
              : `Dana tidak cukup. Kekurangan: ${data.filter((d) => (optimal.kurang[d.ptId] ?? 0) > 0).map((d) => `${d.nama} ${rpRingkas(optimal.kurang[d.ptId])}`).join('; ')}.`}
            {optimal.cukup && ' Kekurangan 0 untuk semua PT.'}
          </p>
        )}
      </Bagian>

      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))' }}>
        {data.map((d) => {
          const h = hasil.perPT.find((x) => x.ptId === d.ptId)!;
          return (
            <PanelPT key={d.ptId} ptId={d.ptId} nama={d.nama} saldoMinimum={d.saldoMinimum} defs={defs[d.ptId] ?? []} tuas={tuasNilai[d.ptId] ?? {}} hasil={h}
              total={total[d.ptId] ?? 0} bentuk={bentuk[d.ptId] ?? 'tepat'} maksAlokasi={Math.max(maks, total[d.ptId] ?? 0)}
              onTuas={(k, v) => { ubah(); setTuasNilai((t) => ({ ...t, [d.ptId]: { ...t[d.ptId], [k]: v } })); }}
              onTotal={(v) => { ubah(); ubahPT(d.ptId); setTotal((t) => ({ ...t, [d.ptId]: v })); }}
              onBentuk={(b) => { ubah(); ubahPT(d.ptId); setBentuk((t) => ({ ...t, [d.ptId]: b })); }} />
          );
        })}
      </div>

      <Bagian judul="Ringkasan alokasi" kanan={<UnduhCsv nama="lab-alokasi" kolom={['PT', 'Total alokasi', 'Terendah pesimis', 'Terendah dasar', 'Laba per dana']} baris={csv} />}>
        <div className="overflow-x-auto">
          <table className="tabel-uang text-xs" data-testid="tabel-lab">
            <thead><tr><th>PT</th><th className="angka">Total alokasi</th>{minggu.slice(0, MAKS_USULAN_MINGGU).map((m, i) => <th key={m} className="angka">W{i + 1} {labelTanggal(m)}</th>)}<th className="angka">Terendah pesimis</th><th className="angka">Terendah dasar</th></tr></thead>
            <tbody>
              {hasil.perPT.map((x) => (
                <tr key={x.ptId}>
                  <td>{namaPT[x.ptId]}</td><td className="angka"><Rp n={x.totalAlokasi} ringkas /></td>
                  {minggu.slice(0, MAKS_USULAN_MINGGU).map((m, i) => <td key={m} className="angka"><Rp n={x.injeksi[i] ?? 0} ringkas /></td>)}
                  <td className="angka"><Rp n={x.terendahPesimis} ringkas /></td><td className="angka"><Rp n={x.terendahDasar} ringkas /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {terpotong && <p className="redup text-xs mt-1">Alokasi sesudah W{MAKS_USULAN_MINGGU} tidak ikut menjadi usulan (maksimal {MAKS_USULAN_MINGGU} minggu pertama).</p>}
        <div className="flex flex-wrap items-end gap-2 mt-3">
          <label className="label">Nama skenario
            <input className="isian" value={nama} onChange={(e) => setNama(e.target.value)} placeholder="mis. Trip naik 6" data-testid="nama-skenario" />
          </label>
          <button type="button" className="tombol" disabled={sibuk || nama.trim().length < 2} onClick={simpan} data-testid="tombol-simpan">Simpan skenario</button>
          <button type="button" className="tombol tombol-utama" disabled={sibuk || usulan.length === 0} onClick={jadikanUsulan} data-testid="tombol-usulan">
            Jadikan usulan pencairan{usulan.length > 0 ? ` (${usulan.length})` : ''}
          </button>
        </div>
        {pesan && <div role="status" className={`text-xs mt-1 ${pesan.ok ? '' : 'negatif'}`} data-testid="pesan-lab">{pesan.teks}</div>}
      </Bagian>

      <Bagian judul="Skenario tersimpan">
        {skenario.length === 0 ? <Kosong>Belum ada skenario tersimpan.</Kosong> : (
          <ul className="flex flex-col gap-1 text-xs" data-testid="daftar-skenario">
            {skenario.map((s) => {
              const r = ringkasanDari(s.hasil);
              return (
                <li key={s.id} className="flex flex-wrap items-center gap-2" data-testid={`skenario-${s.id}`}>
                  <label className="inline-flex items-center gap-1">
                    <input type="checkbox" checked={banding.includes(s.id)} data-testid={`banding-${s.id}`}
                      disabled={!banding.includes(s.id) && banding.length >= 3}
                      onChange={(e) => setBanding((b) => e.target.checked ? [...b, s.id] : b.filter((x) => x !== s.id))} />
                    <b>{s.nama}</b>
                  </label>
                  <span className="redup">{s.dibuat.slice(0, 10)}{r ? ` · alokasi ${rp(r.perPT.reduce((t, p) => t + p.totalAlokasi, 0))}` : ''}</span>
                  <button type="button" className="tombol" onClick={() => muat(s)}>Muat</button>
                </li>
              );
            })}
          </ul>
        )}
        {dibanding.length >= 2 && <div className="mt-3"><Perbandingan daftar={dibanding} namaPT={namaPT} /></div>}
        {skenario.length > 0 && dibanding.length < 2 && <p className="redup text-xs mt-2">Centang 2–3 skenario untuk membandingkan berdampingan.</p>}
      </Bagian>
    </div>
  );
}
