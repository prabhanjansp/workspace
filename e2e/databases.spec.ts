import { expect, test } from '@playwright/test';

test('user can create a database, edit rows and properties in Table view, move card in Kanban, and reload persisted state', async ({
  page,
}) => {
  const uniqueEmail = `db-e2e-${Date.now()}@workspace.dev`;
  const password = 'Password123';

  await page.goto('/register');
  await page.getByLabel('Full name').fill('Database Architect');
  await page.getByLabel('Email address').fill(uniqueEmail);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page).toHaveURL(/\/workspace$/);
  await page.getByRole('button', { name: /New workspace/i }).click();
  await page.getByLabel('Workspace name').fill('Product Ops');
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await expect(page.getByRole('heading', { name: 'Product Ops' })).toBeVisible();

  // Create database from dashboard button
  await page.getByRole('main').getByRole('button', { name: 'New database' }).click();
  await page.getByLabel('Database title').fill('Release Tracker');
  await page.getByLabel('Description (optional)').fill('Sprint deliverables');
  await page.getByRole('dialog').getByRole('button', { name: 'Create database' }).click();

  await expect(page).toHaveURL(/\/databases\/[0-9a-f-]+$/);
  await expect(page.getByLabel('Database title')).toHaveValue('Release Tracker');

  // Add a row and edit its primary Name cell
  await page.getByRole('button', { name: 'New row' }).click();
  const nameInput = page.locator('input[aria-label^="Name ("]').first();
  await nameInput.clear();
  await nameInput.fill('Ship v0.7.0 Database Views');
  await nameInput.press('Enter');

  // Add custom Points NUMBER property
  await page.getByRole('button', { name: 'Property', exact: true }).click();
  await page.getByLabel('Property name').fill('Points');
  await page.getByLabel('Type').selectOption('NUMBER');
  await page.getByRole('button', { name: 'Add column' }).click();
  await expect(page.getByRole('columnheader', { name: /Points/i })).toBeVisible();

  // Switch to Kanban view and move card to Done column
  await page.getByRole('tab', { name: 'Kanban' }).click();
  const todoColumn = page.getByRole('region', { name: 'Kanban column To Do' });
  await expect(todoColumn).toBeVisible();

  const moveSelect = page.getByLabel('Move Ship v0.7.0 Database Views column');
  await moveSelect.selectOption('done');

  const doneColumn = page.getByRole('region', { name: 'Kanban column Done' });
  await expect(doneColumn.getByText('Ship v0.7.0 Database Views')).toBeVisible();

  // Reload page and confirm Kanban layout + moved card persisted in PostgreSQL
  await page.reload();
  const doneColumnAfterReload = page.getByRole('region', { name: 'Kanban column Done' });
  await expect(doneColumnAfterReload.getByText('Ship v0.7.0 Database Views')).toBeVisible();
});
