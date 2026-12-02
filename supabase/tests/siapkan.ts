// Membuat basis data uji RLS dari nol (shim Supabase + semua migrasi) sebelum uji.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export default function () {
  const dir = dirname(fileURLToPath(import.meta.url));
  execFileSync('bash', [join(dir, 'terapkan.sh')], {
    stdio: 'inherit',
    env: { ...process.env, KAS_DB: process.env.KAS_DB ?? 'kas_rls' },
  });
}
