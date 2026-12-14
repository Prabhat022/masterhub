import { Browser, Locator, Page, expect } from '@playwright/test';

export type DemoRole = 'Analyst' | 'Reviewer' | 'Admin';

/**
 * A form field by its visible label, the way a screen reader names it
 * (the required "*" is aria-hidden, so it is not part of the name).
 */
export function field(page: Page, name: string): Locator {
  return page
    .getByRole('textbox', { name, exact: true })
    .or(page.getByRole('combobox', { name, exact: true }))
    .or(page.getByRole('spinbutton', { name, exact: true }));
}

/** Signs in with one of the demo account buttons on the login page. */
export async function signIn(page: Page, role: DemoRole): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(`^${role}`) }).click();
  await expect(page.getByRole('heading', { name: 'Products', exact: true })).toBeVisible();
}

/** A separate signed-in browser session, so two people can work at the same time. */
export async function openAs(browser: Browser, role: DemoRole): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, role);
  return page;
}

/** A code no other run has used, e.g. E2E-LZ3K9Q-417. */
export function uniqueCode(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 1000)}`;
}

export async function createProduct(
  page: Page,
  product: { sku: string; name: string; price?: string },
): Promise<void> {
  await page.goto('/products/new');
  await field(page, 'SKU').fill(product.sku);
  await field(page, 'Name').fill(product.name);
  await field(page, 'Category').fill('Hardware');
  await field(page, 'Unit').selectOption('BOX');
  await field(page, 'Unit price').fill(product.price ?? '4.50');
  await page.getByRole('button', { name: 'Create draft' }).click();
  await expect(page.getByRole('heading', { name: `Product ${product.sku}` })).toBeVisible();
}

/** Calls the API with the signed-in user's token, for quick test setup. */
export async function api(page: Page, method: 'GET' | 'POST', path: string, data?: unknown) {
  const token = await page.evaluate(() => localStorage.getItem('masterhub.token'));
  const response = await page.request.fetch(`/api${path}`, {
    method,
    data,
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(response.ok(), `${method} ${path} -> ${response.status()}`).toBe(true);
  return response.json();
}
