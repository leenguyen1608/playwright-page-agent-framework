import { expect } from '@playwright/test';
import { test } from '../fixtures/auth.fixture';
import { fixtures } from '../utils/data';

test.describe('hand-written smoke', () => {
  test('login page is reachable without auth', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  });

  test('dashboard shows summary stats once authed', async ({ authedPage }) => {
    await expect(authedPage.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    await expect(authedPage.getByTestId('stat-products')).toHaveText(/\d+/);
    await expect(authedPage.getByTestId('stat-tasks')).toHaveText(/\d+/);
    await expect(authedPage.getByTestId('stat-users')).toHaveText(/\d+/);
  });

  test('can create and delete a product end-to-end', async ({ authedPage }) => {
    await authedPage.getByRole('link', { name: 'Products' }).click();
    const product = fixtures.product();
    await authedPage.getByLabel('Product name').fill(product.name);
    await authedPage.getByLabel('Price').fill(product.price);
    await authedPage.getByLabel('Stock').fill(product.stock);
    await authedPage.getByRole('button', { name: 'Create product' }).click();
    await expect(authedPage.getByRole('status')).toContainText(`Product "${product.name}" created`);
    await authedPage.getByRole('button', { name: `Delete product ${product.name}` }).click();
    await expect(authedPage.getByRole('status')).toContainText(`Product "${product.name}" deleted`);
  });
});
