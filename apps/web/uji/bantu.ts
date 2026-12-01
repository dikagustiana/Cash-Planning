import { expect, type Page } from '@playwright/test';

/** Masuk mode demo sebagai peran tertentu: 'masuk-pemilik', 'masuk-kontroler', 'masuk-keuangan_pt-GJP',
 *  'masuk-keuangan_pt-WINATA', 'masuk-keuangan_pt-GASTRON', 'masuk-pengamat-GJP'. */
export async function masuk(page: Page, peran: string) {
  await page.goto('/masuk');
  await page.getByTestId(peran).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/masuk'));
  await expect(page.getByTestId('pita-demo')).toBeVisible();
}
