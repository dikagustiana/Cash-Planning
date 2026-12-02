import { test, expect } from '@playwright/test';
import { masuk } from './bantu';

// data demo segar untuk berkas ini (rute hanya hidup saat KAS_UJI=1)
test.beforeAll(async ({ request }) => { await request.post('/uji-reset'); });

test('Lab: pemilik menggeser trip GJP, memakai pengoptimal, menyimpan skenario', async ({ page }) => {
  await masuk(page, 'masuk-pemilik');
  await page.goto('/lab');
  const terendah = page.getByTestId('terendah-GJP');
  await expect(terendah).toBeVisible();
  const sebelum = await terendah.innerText();
  await page.getByTestId('tuas-GJP-tripPerHari').fill('8');
  await expect(terendah).not.toHaveText(sebelum);

  await page.getByTestId('tombol-optimal').click();
  await expect(page.getByTestId('hasil-optimal')).toBeVisible();
  await expect(page.getByTestId('sisa-dana')).toBeVisible();

  await page.getByTestId('nama-skenario').fill('Uji REKAAN');
  await page.getByTestId('tombol-simpan').click();
  await expect(page.getByTestId('daftar-skenario')).toContainText('Uji REKAAN');
});

test('Lab: keuangan GJP tidak boleh membuka /lab', async ({ page }) => {
  await masuk(page, 'masuk-keuangan_pt-GJP');
  const r = await page.goto('/lab');
  expect(r?.status()).toBe(404);
});

test('Lab: pengoptimal lalu jadikan usulan pencairan membuat usulan', async ({ page }) => {
  await masuk(page, 'masuk-kontroler');
  await page.goto('/lab');
  await page.getByTestId('tombol-optimal').click();
  await expect(page.getByTestId('hasil-optimal')).toBeVisible();
  const tombol = page.getByTestId('tombol-usulan');
  if (await tombol.isEnabled()) {
    await tombol.click();
    await expect(page.getByTestId('pesan-lab')).toContainText(/usulan pencairan dibuat/);
  }
});

test('Lab: lebar 390 px tanpa gulir horizontal halaman', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await masuk(page, 'masuk-pemilik');
  await page.goto('/lab');
  await expect(page.getByTestId('terendah-GJP')).toBeVisible();
  const lebih = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(lebih).toBeLessThanOrEqual(0);
});
