import { test, expect } from '@playwright/test';
import path from 'node:path';
import { masuk } from './bantu';

// data demo segar untuk berkas ini (rute hanya hidup saat KAS_UJI=1)
test.beforeAll(async ({ request }) => { await request.post('/uji-reset'); });

// Data demo REKAAN hidup di memori server dan berubah sepanjang uji: uji di bawah berurutan & saling bergantung.
test.describe.serial('Dana Pusat', () => {
  const kartuGastron = (page: import('@playwright/test').Page) =>
    page.locator('[data-testid^="pencairan-"]').filter({ hasText: 'Gastron (REKAAN)' });

  test('pemilik: ringkasan Pusat dan usulan Gastron 600 jt', async ({ page }) => {
    await masuk(page, 'masuk-pemilik');
    await page.goto('/dana-pusat');
    await expect(page.getByTestId('ringkas-pusat')).toContainText('Tersedia');
    const k = kartuGastron(page);
    await expect(k).toHaveCount(1);
    await expect(k).toHaveAttribute('data-status', 'diusulkan');
    await expect(k).toContainText('600.000.000');
  });

  test('pemilik: setujui Gastron butuh alasan menimpa gerbang yang gagal', async ({ page }) => {
    await masuk(page, 'masuk-pemilik');
    await page.goto('/dana-pusat');
    const k = kartuGastron(page);
    await k.getByRole('button', { name: 'Setujui', exact: true }).click();
    await expect(k.getByRole('status')).toContainText('gerbang gagal');
    await expect(k).toHaveAttribute('data-status', 'diusulkan');
    await k.locator('textarea[name="alasan"]').fill('Kas Gastron tidak cukup untuk cicilan bank Januari');
    await k.getByRole('button', { name: 'Setujui', exact: true }).click();
    await expect(k).toHaveAttribute('data-status', 'disetujui');
  });

  test('pemilik: catat keluar wajib bukti transfer', async ({ page }) => {
    await masuk(page, 'masuk-pemilik');
    await page.goto('/dana-pusat');
    const k = kartuGastron(page);
    await k.getByRole('button', { name: 'Catat keluar' }).click();
    await expect(k.getByRole('status')).toContainText(/bukti transfer wajib/i);
    await expect(k).toHaveAttribute('data-status', 'disetujui');
    await k.locator('input[name="transfer"]').setInputFiles(path.join(process.cwd(), 'uji', 'berkas', 'bukti-rekaan.pdf'));
    await k.getByRole('button', { name: 'Catat keluar' }).click();
    await expect(k).toHaveAttribute('data-status', 'dicatat_keluar');
  });

  test('keuangan Gastron: terima di PT, tanpa buku Pusat, tanpa PT lain', async ({ page }) => {
    await masuk(page, 'masuk-keuangan_pt-GASTRON');
    await page.goto('/dana-pusat');
    await expect(page.getByTestId('ringkas-pusat')).toHaveCount(0);
    await expect(page.locator('[data-testid^="pencairan-"]')).toHaveCount(1);
    await expect(page.locator('body')).not.toContainText('Winata (REKAAN)');
    await expect(page.locator('body')).not.toContainText('GJP (REKAAN)');
    const k = kartuGastron(page);
    await k.getByRole('button', { name: 'Terima di PT' }).click();
    await expect(k).toHaveAttribute('data-status', 'diterima_pt');
  });

  test('keuangan GJP: tanpa tombol Setujui, mengajukan usulan 100 jt', async ({ page }) => {
    await masuk(page, 'masuk-keuangan_pt-GJP');
    await page.goto('/dana-pusat');
    await expect(page.getByRole('button', { name: 'Setujui', exact: true })).toHaveCount(0);
    const f = page.getByTestId('form-usulan');
    await f.locator('input[name="jumlah"]').fill('100 jt');
    await f.locator('textarea[name="alasan"]').fill('Menutup pembelian ayam minggu depan');
    await f.getByRole('button', { name: 'Ajukan usulan' }).click();
    await expect(page.locator('[data-testid^="pencairan-"][data-status="diusulkan"]').filter({ hasText: '100.000.000' })).toHaveCount(1);
  });

  test('pemilik: setujui pengajuan keluar ke pihak terkait Winata', async ({ page }) => {
    await masuk(page, 'masuk-pemilik');
    await page.goto('/dana-pusat');
    const baris = page.locator('[data-testid^="terkait-"][data-status="diajukan"]').filter({ hasText: 'Winata (REKAAN)' });
    await expect(baris).toHaveCount(1);
    await baris.getByRole('button', { name: 'Setujui', exact: true }).click();
    await expect(page.locator('[data-testid^="terkait-"][data-status="disetujui"]').filter({ hasText: 'Winata (REKAAN)' })).toHaveCount(1);
  });

  test('pemilik: lepas cadangan dengan alasan pendek ditolak', async ({ page }) => {
    await masuk(page, 'masuk-pemilik');
    await page.goto('/dana-pusat');
    const f = page.getByTestId('form-lepas-cadangan');
    await f.locator('input[name="jumlah"]').fill('100 jt');
    await f.locator('input[name="alasan"]').fill('pendek');
    await f.getByRole('button', { name: 'Lepas cadangan' }).click();
    await expect(f.getByRole('status')).toContainText(/10 huruf/);
  });
});
