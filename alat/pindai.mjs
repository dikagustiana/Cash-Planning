#!/usr/bin/env node
// Pemindai rahasia & "angka asli". Gagal (exit 1) bila berkas yang dilacak git memuat:
//  - kunci/rahasia (JWT panjang, kunci Supabase, kunci privat, AWS),
//  - pola NPWP / NIK (15–16 digit, atau NPWP berformat),
//  - nomor rekening (kata "rekening/rek/a/c/acc" diikuti >= 8 digit) yang tidak tampak rekaan,
//  - nama dari daftar larangan: alat/larangan.txt (diisi Dika di laptop, TIDAK di-commit);
//    bila tidak ada, CI memakai alat/larangan.contoh.txt (nama karangan).
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const akar = new URL('..', import.meta.url).pathname;
const berkas = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: akar, encoding: 'utf8' })
  .split('\n').filter(Boolean)
  .filter((f) => !/(^|\/)(node_modules|\.next[^/]*)\//.test(f))
  .filter((f) => !/\.(png|jpe?g|gif|pdf|xlsx|ico|woff2?|lock)$/i.test(f) && f !== 'pnpm-lock.yaml');

const daftarLarangan = existsSync(`${akar}alat/larangan.txt`) ? `${akar}alat/larangan.txt` : `${akar}alat/larangan.contoh.txt`;
const nama = readFileSync(daftarLarangan, 'utf8').split('\n').map((s) => s.trim()).filter((s) => s && !s.startsWith('#'));
// docs/PROMPT-MULAI.md disahkan Dika untuk masuk repo (memuat nama entitas); dikecualikan dari cek nama saja.
const KECUALI_NAMA = new Set(['docs/PROMPT-MULAI.md', 'alat/larangan.contoh.txt']);

const tampakRekaan = (d) => /^0{5,}/.test(d) || new Set(d).size <= 2 || /^(1234567890?|0123456789)/.test(d);
const pola = [
  { nama: 'JWT/kunci panjang', re: /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/g },
  { nama: 'kunci Supabase', re: /\bsb_(secret|publishable)_[A-Za-z0-9_-]{16,}/g },
  { nama: 'kunci privat', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g },
  { nama: 'kunci AWS', re: /\bAKIA[0-9A-Z]{16}\b/g },
  { nama: 'NPWP berformat', re: /\b\d{2}\.\d{3}\.\d{3}\.\d-\d{3}\.\d{3}\b/g },
  { nama: 'NPWP/NIK 15-16 digit', re: /(?<![\d-])\d{15,16}(?![\d-])/g, cek: (m) => !tampakRekaan(m) },
  { nama: 'nomor rekening', re: /\b(?:no\.?\s*)?(?:rekening|rek|a\/c|acc(?:ount)?(?: no)?)\.?\s*[:#.]?\s*([\d][\d .-]{7,})/gi, cek: (_m, g) => { const d = g.replace(/\D/g, ''); return d.length >= 8 && !tampakRekaan(d); } },
];

const temuan = [];
for (const f of berkas) {
  let isi;
  try { isi = readFileSync(`${akar}${f}`, 'utf8'); } catch { continue; }
  const baris = isi.split('\n');
  baris.forEach((t, i) => {
    for (const p of pola) {
      for (const m of t.matchAll(p.re)) {
        if (p.cek && !p.cek(m[0], m[1] ?? '')) continue;
        // UUID / sidik hex bukan nomor rekening
        if (/[0-9a-f]{8}-[0-9a-f]{4}-/.test(t.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40)) && p.nama.includes('digit')) continue;
        temuan.push(`${f}:${i + 1}: ${p.nama}: ${m[0].slice(0, 40)}`);
      }
    }
    if (!KECUALI_NAMA.has(f)) {
      for (const n of nama) {
        const re = new RegExp(`(^|[^\\p{L}\\p{N}])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'iu');
        if (re.test(t)) temuan.push(`${f}:${i + 1}: nama terlarang "${n}"`);
      }
    }
  });
}
if (temuan.length) {
  console.error(`Pemindai menemukan ${temuan.length} masalah (daftar: ${daftarLarangan.replace(akar, '')}):\n` + temuan.slice(0, 50).join('\n'));
  process.exit(1);
}
console.log(`Pemindai bersih: ${berkas.length} berkas, ${nama.length} nama larangan (${daftarLarangan.replace(akar, '')}).`);
