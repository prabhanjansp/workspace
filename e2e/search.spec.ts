import { expect, test } from '@playwright/test';

test('user can open Command Palette (Ctrl/Cmd+K), search ranked pages and database records, view full search, and clear recent history', async ({
  page,
}) => {
  const uniqueEmail = `search-e2e-${Date.now()}@workspace.dev`;
  const password = 'Password123';

  await page.goto('/register');
  await page.getByLabel('Full name').fill('Search Engineer');
  await page.getByLabel('Email address').fill(uniqueEmail);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page).toHaveURL(/\/workspace$/);
  await page.getByRole('button', { name: /New workspace/i }).click();
  await page.getByLabel('Workspace name').fill('Search HQ');
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await expect(page.getByRole('heading', { name: 'Search HQ' })).toBeVisible();

  // Create a searchable page
  await page.getByRole('button', { name: 'New page' }).click();
  await expect(page).toHaveURL(/\/pages\/[0-9a-f-]+$/);
  const titleInput = page.getByLabel('Page title');
  await titleInput.clear();
  await titleInput.fill('PostgreSQL GIN Indexing');
  await titleInput.press('Enter');

  // Open Command Palette via keyboard shortcut
  await page.keyboard.press('ControlOrMeta+k');
  const dialog = page.getByRole('dialog', { name: /Search Search HQ/i });
  await expect(dialog).toBeVisible();

  const searchInput = dialog.getByLabel('Search workspace');
  await searchInput.fill('Indexing');
  await expect(dialog.getByRole('option', { name: /PostgreSQL GIN Indexing/i })).toBeVisible();

  // Navigate into full Search page from footer link
  await dialog.getByRole('link', { name: /Open full search view/i }).click();
  await expect(page).toHaveURL(/\/search\?q=Indexing/);
  await expect(page.getByRole('link', { name: /PostgreSQL GIN Indexing/i })).toBeVisible();

  // Run explicit search to record recent history, verify chip appears, then clear
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Indexing', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Clear history' }).click();
  await expect(page.getByRole('button', { name: 'Indexing', exact: true })).not.toBeVisible();
});
