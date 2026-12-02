import { expect, test } from '@playwright/test';
import { masuk } from './bantu';

// Semua layar utama di lebar ponsel (390 px): halaman tidak boleh bergulir horizontal.
// Tabel lebar boleh bergulir di dalam wadahnya sendiri.
const HALAMAN = ['/', '/pt/GJP', '/pt/GJP/aktual', '/pt/GJP/prioritas', '/dana-pusat', '/lab', '/pekerjaan',
  '/antarperusahaan', '/utang', '/akurasi', '/ringkasan/GJP', '/pengaturan', '/impor-awal', '/audit'];

test.beforeAll(async ({ request }) => { await request.post('/uji-reset'); });

test('Ponsel 390 px: tidak ada halaman yang bergulir horizontal', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await masuk(page, 'masuk-pemilik');
  const luap: string[] = [];
  for (const h of HALAMAN) {
    await page.goto(h);
    await page.waitForLoadState('networkidle');
    const lebih = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (lebih > 0) luap.push(`${h} +${lebih}px`);
  }
  expect(luap).toEqual([]);
});
