import { expect, test } from '@playwright/test';
import ExcelJS from 'exceljs';
import { api, signIn, uniqueCode } from './helpers';

const HEADERS = ['SKU', 'Name', 'Category', 'Unit', 'Unit price'];

async function writeXlsx(path: string, rows: (string | number)[][]): Promise<string> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Products');
  sheet.addRow(HEADERS);
  rows.forEach((row) => sheet.addRow(row));
  await workbook.xlsx.writeFile(path);
  return path;
}

test('import lists problems by row and saves nothing, then imports the fixed file', async ({ page }, info) => {
  await signIn(page, 'Analyst');
  const prefix = uniqueCode('IMP');
  const good = [
    [`${prefix}-1`, 'Imported gloves', 'Safety', 'BOX', 12.4],
    [`${prefix}-2`, 'Imported tape', 'Packaging', 'EA', 3],
  ];

  await page.goto('/products/import');
  await page
    .locator('input[type=file]')
    .setInputFiles(
      await writeXlsx(info.outputPath('with-errors.xlsx'), [
        ...good,
        [`${prefix}-1`, 'Same SKU again', 'Safety', 'EA', 1],
        ['?', 'B', 'Safety', 'LITRE', 1],
      ]),
    );

  await expect(page.getByText('rows need fixing')).toBeVisible();
  await expect(page.getByRole('cell', { name: 'SKU is also on row 2' })).toBeVisible();
  await expect(page.getByRole('cell', { name: /Unit must be one of/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /as drafts/ })).toHaveCount(0);

  await page.locator('input[type=file]').setInputFiles(await writeXlsx(info.outputPath('fixed.xlsx'), good));
  await expect(page.getByText('Every row is valid.')).toBeVisible();
  await page.getByRole('button', { name: 'Import 2 products as drafts' }).click();

  await expect(page.getByText('Imported 2 products as drafts.')).toBeVisible();
  await expect(page).toHaveURL(/\/products$/);
  await page.getByRole('searchbox', { name: 'Search' }).fill(prefix);
  await expect(page.getByText('2 records')).toBeVisible();
});

test('export downloads exactly the rows the grid shows', async ({ page }, info) => {
  await signIn(page, 'Analyst');
  const prefix = uniqueCode('EXP');
  for (const [n, price] of [[1, 5], [2, 7.5], [3, 1.25]] as const) {
    await api(page, 'POST', '/products', {
      sku: `${prefix}-${n}`,
      name: `Export test item ${n}`,
      category: 'Office',
      uom: 'PACK',
      unitPrice: price,
    });
  }

  await page.getByRole('searchbox', { name: 'Search' }).fill(prefix);
  await expect(page.getByText('3 records')).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^products-\d{4}-\d{2}-\d{2}\.xlsx$/);
  await expect(page.getByText('Export ready: 3 rows')).toBeVisible();

  const file = info.outputPath('export.xlsx');
  await download.saveAs(file);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(file);
  const sheet = workbook.worksheets[0]!;
  expect(sheet.getRow(1).getCell(1).value).toBe('SKU');
  const skus = [2, 3, 4].map((r) => sheet.getRow(r).getCell(1).value);
  // Newest first, like the grid.
  expect(skus).toEqual([`${prefix}-3`, `${prefix}-2`, `${prefix}-1`]);
  expect(sheet.rowCount).toBe(4);
});
