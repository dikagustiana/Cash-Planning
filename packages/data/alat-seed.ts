/**
 * Menulis supabase/seed.sql dari data REKAAN.
 * Jalankan lewat `pnpm seed` (vitest test/seed.test.ts menulis berkas yang sama dan memeriksanya).
 * Berkas ini memakai fungsi yang sama dengan uji supaya hasil tunggal.
 */
import { writeFileSync } from 'node:fs';
import { buatRekaan, keSeedSql } from './src/index';

export const JALUR_SEED = new URL('../../supabase/seed.sql', import.meta.url);

export function tulisSeed(): string {
  const sql = keSeedSql(buatRekaan());
  writeFileSync(JALUR_SEED, sql, 'utf8');
  return sql;
}
