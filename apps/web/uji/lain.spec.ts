import { test, expect } from '@playwright/test';
import { masuk } from './bantu';

// data demo segar untuk berkas ini (rute hanya hidup saat KAS_UJI=1)
test.beforeAll(async ({ request }) => { await request.post('/uji-reset'); });

/** PT contoh unik per jalannya uji (huruf saja) supaya uji bisa diulang di server yang sama. */
const huruf = (n: number) => Array.from({ length: 6 }, (_, i) => String.fromCharCode(65 + ((n >> (i * 2)) % 26))).join('');
const idUji = `T${huruf(Date.now() % 100000)}`;

const paketSah = () => ({
  versi: 1,
  pt: [{ id: idUji, nama: 'PT Uji (REKAAN)', saldoMinimum: 50_000_000 }],
  rekening: [{ kode: 'R1', ptId: idUji, bank: 'BCA', namaTampil: 'BCA uji (REKAAN)' }],
  saldoAwal: [{ rekening: 'R1', tanggal: '2026-12-07', saldo: 200_000_000, status: 'perkiraan' }],
  kategori: [
    { ptId: idUji, kode: 'JUAL', nama: 'Penjualan', arah: 'masuk', kelompok: 'penerimaan' },
    { ptId: idUji, kode: 'GAJI', nama: 'Gaji', arah: 'keluar', kelompok: 'gaji', prioritas: 10 },
  ],
  sel: [
    { ptId: idUji, kategori: 'JUAL', minggu: '2026-12-07', nilai: 100_000_000, keyakinan: 'B' },
    { ptId: idUji, kategori: 'GAJI', minggu: '2026-12-07', nilai: 40_000_000, keyakinan: 'A' },
  ],
});

test('Prioritas bayar: air terjun GASTRON terlihat untuk pemilik', async ({ page }) => {
  await masuk(page, 'masuk-pemilik');
  await page.goto('/pt/GASTRON/prioritas');
  await expect(page.getByTestId('air-terjun')).toBeVisible();
  await expect(page.getByTestId('tabel-air-terjun').locator('tbody tr')).toHaveCount(13);
  await expect(page.getByTestId('ringkas-tunda')).toBeVisible();
  await expect(page.getByTestId('ringkas-cairkan')).toContainText('Injeksi minimum');
  await expect(page.getByTestId('urutan-prioritas')).toContainText('gas', { ignoreCase: true });
});

test('Prioritas bayar: PT tak ada -> 404', async ({ page }) => {
  await masuk(page, 'masuk-pemilik');
  const r = await page.goto('/pt/TIDAKADA/prioritas');
  expect(r?.status()).toBe(404);
});

test('Ringkasan mingguan GJP memuat nama PT dan tombol cetak', async ({ page }) => {
  await masuk(page, 'masuk-pemilik');
  await page.goto('/ringkasan/GJP');
  await expect(page.getByTestId('ringkasan')).toContainText('GJP');
  await expect(page.getByTestId('ringkasan-tabel').locator('tbody tr')).toHaveCount(13);
  await expect(page.getByTestId('tombol-cetak')).toBeVisible();
});

test('Pengaturan: pemilik mengubah saldo minimum GJP; audit mencatat tabel pt', async ({ page }) => {
  await masuk(page, 'masuk-pemilik');
  await page.goto('/pengaturan');
  const form = page.getByTestId('form-saldo-GJP');
  await form.locator('input[name="nilai"]').fill('410.000.000');
  await form.getByRole('button', { name: 'Simpan' }).click();
  await expect(form.getByRole('status')).toContainText('disimpan');
  await expect(form.locator('[data-hasil="ok"]')).toBeVisible();
  await page.goto('/audit');
  await expect(page.getByTestId('tabel-audit').locator('td[data-tabel="pt"]').first()).toBeVisible();
});

test('Pengaturan: W1 bukan Senin ditolak', async ({ page }) => {
  await masuk(page, 'masuk-pemilik');
  await page.goto('/pengaturan');
  const form = page.getByTestId('form-w1');
  await form.locator('input[name="tanggal"]').fill('2026-12-08');
  await form.getByRole('button', { name: 'Simpan W1' }).click();
  await expect(form.locator('[data-hasil="gagal"]')).toContainText('Senin');
});

test('Pengaturan dan impor awal: keuangan GJP -> 404', async ({ page }) => {
  await masuk(page, 'masuk-keuangan_pt-GJP');
  expect((await page.goto('/pengaturan'))?.status()).toBe(404);
  expect((await page.goto('/impor-awal'))?.status()).toBe(404);
});

test('Impor awal: galat minggu bukan Senin tampil sebagai daftar jalur', async ({ page }) => {
  await masuk(page, 'masuk-pemilik');
  await page.goto('/impor-awal');
  const p = paketSah();
  p.sel[0]!.minggu = '2026-12-08';
  await page.getByTestId('berkas-paket').setInputFiles({ name: 'salah.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(p)) });
  await page.getByTestId('tombol-periksa').click();
  await expect(page.getByTestId('daftar-galat')).toContainText('minggu');
  await expect(page.getByTestId('daftar-galat')).toContainText('sel[0].minggu');
  await expect(page.getByTestId('tombol-muat')).toBeDisabled();
});

test('Impor awal: paket sah -> pratinjau -> Muat -> ringkasan ditambah', async ({ page }) => {
  await masuk(page, 'masuk-pemilik');
  await page.goto('/impor-awal');
  await page.getByTestId('berkas-paket').setInputFiles({ name: 'sah.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(paketSah())) });
  await page.getByTestId('tombol-periksa').click();
  await expect(page.getByTestId('pratinjau-paket')).toContainText('sel');
  await page.getByTestId('tombol-muat').click();
  await expect(page.getByTestId('hasil-impor')).toContainText('ditambah', { ignoreCase: true });
  await expect(page.getByTestId('ringkasan-impor')).toContainText('sel');
  // PT baru muncul di layar prioritas
  await page.goto(`/pt/${idUji}/prioritas`);
  await expect(page.getByTestId('air-terjun')).toBeVisible();
});

test('Templat impor: JSON dan XLSX bisa diunduh', async ({ page }) => {
  await masuk(page, 'masuk-pemilik');
  const j = await page.request.get('/impor-awal-templat/json');
  expect(j.status()).toBe(200);
  expect((await j.json()).versi).toBe(1);
  const x = await page.request.get('/impor-awal-templat/xlsx');
  expect(x.status()).toBe(200);
  expect((await x.body()).subarray(0, 2).toString()).toBe('PK');
});
