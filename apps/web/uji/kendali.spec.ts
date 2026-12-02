import { test, expect } from '@playwright/test';
import path from 'node:path';
import { masuk } from './bantu';

// data demo segar untuk berkas ini (rute hanya hidup saat KAS_UJI=1)
test.beforeAll(async ({ request }) => { await request.post('/uji-reset'); });

const PDF = path.join(process.cwd(), 'uji', 'berkas', 'bukti-kerja-rekaan.pdf');

test('Pekerjaan: pemilik melihat register; keuangan GJP tidak melihat PT Winata', async ({ page }) => {
  await masuk(page, 'masuk-pemilik');
  await page.goto('/pekerjaan');
  await expect(page.getByTestId('tabel-kerja')).toContainText('Rekening koran');
  await masuk(page, 'masuk-keuangan_pt-GJP');
  await page.goto('/pekerjaan');
  await expect(page.getByTestId('tabel-kerja')).toContainText('Rekening koran');
  await expect(page.locator('td[data-kolom="pt"]').filter({ hasText: /winata/i })).toHaveCount(0);
  await expect(page.locator('td[data-kolom="pt"]').filter({ hasText: /GJP/ }).first()).toBeVisible();
});

test('Pekerjaan: keuangan GJP tutup tanpa berkas ditolak, dengan berkas selesai', async ({ page }) => {
  const judul = `Uji REKAAN tutup ${Date.now()}`;
  await masuk(page, 'masuk-keuangan_pt-GJP');
  await page.goto('/pekerjaan');
  const tambah = page.getByTestId('form-tambah-kerja');
  await tambah.locator('input[name="judul"]').fill(judul);
  await tambah.getByRole('button', { name: 'Tambah pekerjaan' }).click();
  const baris = page.getByTestId('tabel-kerja').locator('tr', { hasText: judul });
  await expect(baris).toHaveCount(1);
  await baris.locator('summary').click();
  await baris.getByRole('button', { name: 'Tutup dengan bukti' }).click();
  await expect(baris.getByRole('status')).toContainText('bukti');
  await baris.locator('input[type="file"]').setInputFiles(PDF);
  await baris.getByRole('button', { name: 'Tutup dengan bukti' }).click();
  await page.goto('/pekerjaan?status=semua');
  const tutup = page.getByTestId('tabel-kerja').locator('tr', { hasText: judul });
  await expect(tutup).toContainText('selesai');
  await expect(tutup).toContainText('bukti-kerja-rekaan.pdf');
});

test('Pekerjaan: pemilik menambah pekerjaan manual Grup', async ({ page }) => {
  const judul = `Uji REKAAN grup ${Date.now()}`;
  await masuk(page, 'masuk-pemilik');
  await page.goto('/pekerjaan');
  const tambah = page.getByTestId('form-tambah-kerja');
  await tambah.locator('select[name="ptId"]').selectOption('');
  await tambah.locator('input[name="judul"]').fill(judul);
  await tambah.getByRole('button', { name: 'Tambah pekerjaan' }).click();
  await expect(page.getByTestId('tabel-kerja')).toContainText(judul);
});

test('Antarperusahaan: matriks memuat selisih tidak nol', async ({ page }) => {
  await masuk(page, 'masuk-pemilik');
  await page.goto('/antarperusahaan');
  const m = page.getByTestId('matriks-ic');
  await expect(m).toBeVisible();
  const sel = m.locator('td[data-kolom="selisih"]').first();
  await expect(sel).toBeVisible();
  await expect(sel).not.toHaveText('-');
});

test('Utang: DSCR Gastron dengan covenant', async ({ page }) => {
  await masuk(page, 'masuk-pemilik');
  await page.goto('/utang');
  await expect(page.getByTestId('dscr-GASTRON')).toBeVisible();
  await expect(page.getByTestId('dscr-GASTRON')).toContainText(/covenant/i);
});

test('Akurasi: pola meleset terlalu optimis', async ({ page }) => {
  await masuk(page, 'masuk-pemilik');
  await page.goto('/akurasi');
  await expect(page.getByTestId('pola-meleset')).toContainText('terlalu optimis');
});

test('Utang: keuangan Winata tidak melihat data GJP', async ({ page }) => {
  await masuk(page, 'masuk-keuangan_pt-WINATA');
  await page.goto('/utang');
  await expect(page.getByTestId('dscr-WINATA')).toBeVisible();
  await expect(page.locator('body')).not.toContainText('GJP (REKAAN)');
});
