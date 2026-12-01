import { test, expect, type Page } from '@playwright/test';
import { masuk } from './bantu';

// data demo segar untuk berkas ini (rute hanya hidup saat KAS_UJI=1)
test.beforeAll(async ({ request }) => { await request.post('/uji-reset'); });

/** Urai teks rupiah penuh: "1.234.567" -> 1234567, "(1.234.567)" -> -1234567, "-" -> 0. */
function urai(t: string): number {
  const s = t.trim();
  const digit = s.replace(/[^\d]/g, '');
  if (!digit) return 0;
  const n = Number(digit);
  return s.includes('(') || s.startsWith('-') ? -n : n;
}

async function angkaPenuh(page: Page) {
  const t = page.getByTestId('toggle-penuh');
  if (!(await t.isChecked())) await t.check();
}

test('Grid: pemilik membuka GJP, 13 minggu dan baris saldo dasar', async ({ page }) => {
  await masuk(page, 'masuk-pemilik');
  await page.goto('/pt/GJP');
  await expect(page.getByTestId('grid')).toBeVisible();
  for (let i = 1; i <= 13; i++) await expect(page.getByTestId('grid').locator('thead')).toContainText(`W${i}`);
  await expect(page.getByTestId('saldo-dasar').locator('td[data-testid^="saldo-dasar-"]')).toHaveCount(13);
});

test('Grid: pemilik mengubah sel W3 BIAYA_TETAP, saldo dasar W3 turun tepat sebesar kenaikan', async ({ page }) => {
  await masuk(page, 'masuk-pemilik');
  await page.goto('/pt/GJP');
  await angkaPenuh(page);
  const sel = page.getByTestId('sel-BIAYA_TETAP-2');
  const lama = urai(await sel.innerText());
  const saldoLama = urai(await page.getByTestId('saldo-dasar-2').innerText());
  await sel.click();
  const laci = page.getByTestId('laci');
  await expect(laci).toBeVisible();
  await laci.getByTestId('isi-nilai').fill(String(lama + 100_000_000));
  await laci.getByTestId('simpan-sel').click();
  await expect(laci.getByRole('status')).toContainText(/tersimpan/i);
  await expect(laci.getByRole('status')).toHaveAttribute('data-hasil', 'ok');
  // Hitungan tangan: biaya tetap keluar +100.000.000 -> saldo akhir dasar W3 turun 100.000.000.
  await expect.poll(async () => urai(await page.getByTestId('saldo-dasar-2').innerText())).toBe(saldoLama - 100_000_000);
  expect(urai(await page.getByTestId('sel-BIAYA_TETAP-2').innerText())).toBe(lama + 100_000_000);
});

test('Grid: keuangan GJP tidak bisa membuka PT lain (404)', async ({ page }) => {
  await masuk(page, 'masuk-keuangan_pt-GJP');
  await page.goto('/pt/WINATA');
  await expect(page.locator('body')).toContainText(/404|could not be found|tidak ditemukan/i);
  await expect(page.locator('body')).not.toContainText('Winata (REKAAN)');
});

test('Grid: pengamat hanya baca, tanpa form ubah', async ({ page }) => {
  await masuk(page, 'masuk-pengamat-GJP');
  await page.goto('/pt/GJP');
  await page.getByTestId('sel-BIAYA_TETAP-2').click();
  const laci = page.getByTestId('laci');
  await expect(laci).toBeVisible();
  await expect(page.getByTestId('form-ubah')).toHaveCount(0);
  await expect(laci).toContainText('hanya baca');
});

test('Grid: baris Dana Pusat tidak bisa diubah', async ({ page }) => {
  await masuk(page, 'masuk-pemilik');
  await page.goto('/pt/GJP');
  await page.getByTestId('sel-DANA_PUSAT_MASUK-0').click();
  await expect(page.getByTestId('laci')).toBeVisible();
  await expect(page.getByTestId('form-ubah')).toHaveCount(0);
  await expect(page.getByTestId('laci')).toContainText('diturunkan dari pencairan');
});

test('Grid: keluar ke pihak terkait tanpa persetujuan ditolak', async ({ page }) => {
  await masuk(page, 'masuk-keuangan_pt-GJP');
  await page.goto('/pt/GJP');
  await page.getByTestId('sel-IC_SINAR_KENARI-0').click();
  const laci = page.getByTestId('laci');
  await laci.getByTestId('isi-nilai').fill('10000000');
  await laci.getByTestId('simpan-sel').click();
  await expect(laci.getByRole('status')).toContainText(/persetujuan/i);
  await expect(laci.getByRole('status')).toHaveAttribute('data-hasil', 'gagal');
});

test('Grid: sel berstatus aktual tidak punya form ubah (dilewati bila tidak ada)', async ({ page }) => {
  await masuk(page, 'masuk-pemilik');
  await page.goto('/pt/GJP');
  const aktual = page.locator('[data-testid^="sel-"].sel-aktual');
  test.skip((await aktual.count()) === 0, 'tidak ada sel aktual di data demo');
  await aktual.first().click();
  await expect(page.getByTestId('form-ubah')).toHaveCount(0);
});

test('Grid: panel driver tampil dan tersimpan oleh pemilik', async ({ page }) => {
  await masuk(page, 'masuk-pemilik');
  await page.goto('/pt/GASTRON');
  await expect(page.getByTestId('panel-driver')).toBeVisible();
  await expect(page.getByTestId('pratinjau-driver')).toBeVisible();
  await expect(page.getByTestId('tabel-customer')).toBeVisible();
  await page.getByTestId('simpan-driver').click();
  await expect(page.getByTestId('form-driver').getByRole('status')).toContainText(/tersimpan/i);
});
