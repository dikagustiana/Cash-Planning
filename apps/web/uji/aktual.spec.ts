import { test, expect } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { masuk } from './bantu';

// data demo segar untuk berkas ini (rute hanya hidup saat KAS_UJI=1)
test.beforeAll(async ({ request }) => { await request.post('/uji-reset'); });

const BCA = path.join(path.dirname(fileURLToPath(import.meta.url)), 'berkas', 'bca-rekaan.csv');
const OCBC = path.join(path.dirname(fileURLToPath(import.meta.url)), 'berkas', 'ocbc-rekaan.csv');

async function impor(page: import('@playwright/test').Page, berkas: string, rekening: string) {
  await page.goto('/pt/GJP/aktual');
  await page.getByTestId('impor-rekening').selectOption({ label: rekening });
  await page.getByTestId('impor-berkas').setInputFiles(berkas);
  await page.getByTestId('impor-kirim').click();
  return page.getByTestId('form-impor').getByRole('status');
}

test.describe.configure({ mode: 'serial' });

test('Aktual: keuangan GJP mengimpor rekening koran BCA rekaan', async ({ page }) => {
  await masuk(page, 'masuk-keuangan_pt-GJP');
  const pesan = await impor(page, BCA, 'BCA operasional GJP (REKAAN)');
  await expect(pesan).toContainText('mutasi baru');
  await expect(pesan).toContainText('5 mutasi baru');
  await expect(pesan).toContainText('2 cocok otomatis');
  await expect(page.getByTestId('tabel-mutasi')).toContainText('LISTRIK PLN REKAAN');
});

test('Aktual: impor ulang berkas yang sama dilewati sebagai ganda', async ({ page }) => {
  await masuk(page, 'masuk-keuangan_pt-GJP');
  const pesan = await impor(page, BCA, 'BCA operasional GJP (REKAAN)');
  await expect(pesan).toContainText('0 mutasi baru');
  await expect(pesan).toContainText('ganda');
  await expect(pesan).toContainText('5 ganda');
});

test('Aktual: kategorikan mutasi belum cocok menjadi manual dan menambah aturan', async ({ page }) => {
  await masuk(page, 'masuk-keuangan_pt-GJP');
  await page.goto('/pt/GJP/aktual?f=belum&m=2026-12-07');
  const baris = page.locator('tr[data-testid^="mutasi-"]').filter({ hasText: 'LISTRIK PLN REKAAN' });
  await expect(baris).toHaveCount(1);
  const id = (await baris.getAttribute('data-testid'))!;
  const sebelum = await page.getByTestId('baris-aturan').count();
  await baris.getByTestId('pilih-kategori').selectOption({ label: 'Biaya tetap' });
  await expect(baris).toHaveCount(0); // keluar dari daftar "belum cocok" setelah tersimpan
  await page.goto('/pt/GJP/aktual?m=2026-12-07');
  const sesudahBaris = page.getByTestId(id);
  await expect(sesudahBaris).toContainText('Biaya tetap');
  await expect(sesudahBaris.getByTestId('cara-cocok')).toContainText('manual');
  expect(await page.getByTestId('baris-aturan').count()).toBe(sebelum + 1);
});

test('Aktual: keuangan WINATA tidak dapat membuka GJP (404)', async ({ page }) => {
  await masuk(page, 'masuk-keuangan_pt-WINATA');
  const r = await page.goto('/pt/GJP/aktual');
  expect(r?.status()).toBe(404);
});

test('Aktual: pengamat GJP tidak melihat form impor, hanya membaca', async ({ page }) => {
  await masuk(page, 'masuk-pengamat-GJP');
  await page.goto('/pt/GJP/aktual');
  await expect(page.getByTestId('tabel-mutasi')).toBeVisible();
  await expect(page.getByTestId('form-impor')).toHaveCount(0);
  await expect(page.getByTestId('form-aging')).toHaveCount(0);
  await expect(page.getByTestId('form-saldo')).toHaveCount(0);
  await expect(page.getByTestId('tombol-gulir')).toHaveCount(0);
  await expect(page.getByTestId('pilih-kategori')).toHaveCount(0);
});

test('Aktual: berkas OCBC ke rekening BCA ditolak', async ({ page }) => {
  await masuk(page, 'masuk-keuangan_pt-GJP');
  const pesan = await impor(page, OCBC, 'BCA operasional GJP (REKAAN)');
  await expect(pesan).toContainText(/tidak cocok/i);
  await expect(pesan).toContainText('OCBC');
});
