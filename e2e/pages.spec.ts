import { expect, test } from '@playwright/test';

test('user can create nested pages, navigate breadcrumbs, favorite, archive to trash, and restore', async ({
  page,
}) => {
  const uniqueEmail = `pages-e2e-${Date.now()}@workspace.dev`;
  const password = 'Password123';

  await page.goto('/register');
  await page.getByLabel('Full name').fill('Knowledge Architect');
  await page.getByLabel('Email address').fill(uniqueEmail);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page).toHaveURL(/\/workspace$/);
  await page.getByRole('button', { name: /New workspace/i }).click();
  await page.getByLabel('Workspace name').fill('Knowledge Vault');
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await expect(page.getByRole('heading', { name: 'Knowledge Vault' })).toBeVisible();

  // Create root page
  await page.getByRole('button', { name: 'New page' }).click();
  await expect(page).toHaveURL(/\/pages\/[0-9a-f-]+$/);

  const titleInput = page.getByLabel('Page title');
  await titleInput.clear();
  await titleInput.fill('System Architecture');
  await titleInput.press('Enter');
  await expect(page.getByRole('navigation', { name: 'Page breadcrumbs' })).toContainText(
    'System Architecture',
  );

  // Add nested subpage
  const parentUrl = page.url();
  await page.getByRole('button', { name: 'Add subpage', exact: true }).click();
  await expect(page).not.toHaveURL(parentUrl);

  const subTitleInput = page.getByLabel('Page title');
  await expect(subTitleInput).toHaveValue('Untitled');
  await subTitleInput.clear();
  await subTitleInput.fill('Database Indexing');
  await subTitleInput.press('Enter');

  const breadcrumbs = page.getByRole('navigation', { name: 'Page breadcrumbs' });
  await expect(breadcrumbs).toContainText('System Architecture');
  await expect(breadcrumbs).toContainText('Database Indexing');

  // Star favorite and confirm Favorites section appears in sidebar
  await page.getByRole('button', { name: 'Add to favorites' }).click();
  await expect(page.getByText('Favorites')).toBeVisible();

  // Archive subpage -> redirects to workspace overview
  await page.getByRole('button', { name: 'Move page to Trash' }).click();
  await expect(page).toHaveURL(/\/workspace\/[0-9a-f-]+$/);

  // Open Trash and restore
  await page.getByRole('link', { name: 'Trash' }).click();
  await expect(page).toHaveURL(/\/trash$/);
  await expect(page.getByText('Database Indexing')).toBeVisible();

  await page.getByRole('button', { name: 'Restore' }).click();
  await expect(page).toHaveURL(/\/pages\/[0-9a-f-]+$/);
  await expect(page.getByLabel('Page title')).toHaveValue('Database Indexing');
});
