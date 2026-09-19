import { expect, test } from '@playwright/test';

test('the page loads and names itself', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Sweeple' })).toBeVisible();
});
