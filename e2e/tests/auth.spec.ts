import { expect, test } from '@playwright/test';
import { signIn } from './helpers';

test.describe('signing in', () => {
  test('a wrong password shows a clear message', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill('analyst@example.com');
    await page.getByLabel('Password').fill('not-the-password');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();

    await expect(page.getByRole('alert')).toHaveText('Invalid email or password');
    await expect(page).toHaveURL(/\/login/);
  });

  test('a deep link is kept through the login', async ({ page }) => {
    await page.goto('/approvals');
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Fapprovals/);

    await page.getByRole('button', { name: /^Reviewer/ }).click();
    await expect(page).toHaveURL(/\/approvals$/);
    await expect(page.getByRole('heading', { name: 'Approvals' })).toBeVisible();
  });

  test('signing out returns to the login page and protects the app again', async ({ page }) => {
    await signIn(page, 'Analyst');
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login/);

    await page.goto('/products');
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Fproducts/);
  });
});

test.describe('roles', () => {
  test('a reviewer cannot create or import records', async ({ page }) => {
    await signIn(page, 'Reviewer');
    await expect(page.getByRole('link', { name: /New product/ })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Import from Excel' })).toHaveCount(0);

    await page.goto('/products/new');
    await expect(page).toHaveURL(/\/products$/);
  });

  test('an analyst does not get approve buttons', async ({ page }) => {
    await signIn(page, 'Analyst');
    await page.goto('/approvals');
    await expect(page.getByRole('heading', { name: 'Approvals' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Approve' })).toHaveCount(0);
  });
});
