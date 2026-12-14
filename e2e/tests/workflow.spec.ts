import { expect, test } from '@playwright/test';
import { createProduct, field, openAs, uniqueCode } from './helpers';

test('draft → submitted → rejected → fixed → approved, with two people at once', async ({ browser }) => {
  const analyst = await openAs(browser, 'Analyst');
  const reviewer = await openAs(browser, 'Reviewer');
  const sku = uniqueCode('E2E');

  // Analyst creates a draft and sends it for review.
  await createProduct(analyst, { sku, name: 'End-to-end bolt', price: '4.50' });
  await analyst.getByRole('button', { name: 'Submit for approval' }).click();
  await expect(analyst.getByText('Waiting for a reviewer')).toBeVisible();
  await expect(field(analyst, 'Unit price')).toBeDisabled();

  // Reviewer rejects it; a reason is required.
  await reviewer.goto('/approvals');
  await reviewer.getByRole('row', { name: new RegExp(sku) }).getByRole('button', { name: 'Reject' }).click();
  const rejectDialog = reviewer.getByRole('dialog');
  await expect(rejectDialog.getByRole('button', { name: 'Reject' })).toBeDisabled();
  await rejectDialog.getByLabel('Reason').fill('Price must match the supplier quote');
  await rejectDialog.getByRole('button', { name: 'Reject' }).click();
  await expect(reviewer.getByText(`${sku} rejected`)).toBeVisible();

  // Analyst sees why, fixes the price and submits again.
  await analyst.reload();
  await expect(analyst.getByText('Rejected by Demo Reviewer')).toBeVisible();
  await expect(analyst.getByText('Price must match the supplier quote').first()).toBeVisible();
  await field(analyst, 'Unit price').fill('5.25');
  await analyst.getByRole('button', { name: 'Save changes' }).click();
  const submit = analyst.getByRole('button', { name: 'Submit for approval' });
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(analyst.getByText('Waiting for a reviewer')).toBeVisible();

  // Reviewer approves.
  await reviewer.reload();
  await reviewer.getByRole('row', { name: new RegExp(sku) }).getByRole('button', { name: 'Approve' }).click();
  await reviewer.getByRole('dialog').getByRole('button', { name: 'Approve' }).click();
  await expect(reviewer.getByText(`${sku} approved`)).toBeVisible();

  // Analyst sees the approval and the whole story in the history.
  await analyst.reload();
  await expect(analyst.getByText('Approved. Saving a change sends it back to draft')).toBeVisible();
  // Newest first.
  const history = analyst.locator('.timeline-head > strong');
  await expect(history).toHaveText([
    'Approved',
    'Submitted for approval',
    'Edited',
    'Rejected',
    'Submitted for approval',
    'Created',
  ]);
});

test('a stale edit is refused instead of overwriting someone else’s change', async ({ browser }) => {
  const first = await openAs(browser, 'Analyst');
  const second = await openAs(browser, 'Analyst');
  const sku = uniqueCode('E2E');
  await createProduct(first, { sku, name: 'Conflict test bolt' });
  await second.goto(first.url());

  await field(first, 'Name').fill('Renamed by the first tab');
  await first.getByRole('button', { name: 'Save changes' }).click();
  await expect(first.getByText('version 2')).toBeVisible();

  await field(second, 'Unit price').fill('9.99');
  await second.getByRole('button', { name: 'Save changes' }).click();
  await expect(second.getByRole('alert')).toContainText('Someone else saved this product');

  await second.getByRole('button', { name: 'Load the latest version' }).click();
  await expect(field(second, 'Name')).toHaveValue('Renamed by the first tab');
});
