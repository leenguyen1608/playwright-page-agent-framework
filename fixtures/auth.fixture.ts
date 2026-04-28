import { test as base, expect, type Page } from '@playwright/test';

type AuthFixtures = {
  /** A page that has already signed in as the seeded test user. */
  authedPage: Page;
  /** Test user credentials — override per-test by using `test.use({ credentials: ... })`. */
  credentials: { email: string; password: string };
};

export const test = base.extend<AuthFixtures>({
  credentials: [{ email: 'tester@acme.test', password: 'password123' }, { option: true }],

  authedPage: async ({ page, credentials }, use) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill(credentials.email);
    await page.getByLabel('Password').fill(credentials.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await use(page);
  },
});

export { expect };
