import { test, expect } from '@playwright/test';
import { masuk } from './bantu';

// data demo segar untuk berkas ini (rute hanya hidup saat KAS_UJI=1)
test.beforeAll(async ({ request }) => { await request.post('/uji-reset'); });

test('Menara: pemilik melihat tiga PT, Dana Pusat, keputusan menunggu', async ({ page }) => {
  await masuk(page, 'masuk-pemilik');
  for (const pt of ['GJP', 'WINATA', 'GASTRON']) await expect(page.getByTestId(`kartu-${pt}`)).toBeVisible();
  await expect(page.getByTestId('putusan-GASTRON')).toContainText('merah');
  await expect(page.getByTestId('ringkas-pusat')).toContainText('Tersedia');
  await expect(page.getByTestId('keputusan-menunggu')).toContainText('usulan');
  await expect(page.getByTestId('pekerjaan-teratas')).toBeVisible();
});

test('Menara: keuangan GJP hanya melihat GJP, tanpa buku Pusat', async ({ page }) => {
  await masuk(page, 'masuk-keuangan_pt-GJP');
  await expect(page.getByTestId('kartu-GJP')).toBeVisible();
  await expect(page.getByTestId('kartu-WINATA')).toHaveCount(0);
  await expect(page.getByTestId('kartu-GASTRON')).toHaveCount(0);
  await expect(page.getByTestId('ringkas-pusat')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText('Winata (REKAAN)');
});

test('Menara: pemilik memperbarui pekerjaan otomatis tanpa menggandakan', async ({ page }) => {
  await masuk(page, 'masuk-pemilik');
  await page.getByTestId('tombol-sinkron').click();
  await expect(page.getByRole('status')).toContainText(/baru/);
  await page.getByTestId('tombol-sinkron').click();
  await expect(page.getByRole('status')).toContainText(/^0 baru/);
});
