import { expect, test } from '@playwright/test';

test('user can author blocks via slash commands, format text, reorder blocks, and reload persisted content', async ({
  page,
}) => {
  const uniqueEmail = `editor-e2e-${Date.now()}@workspace.dev`;
  const password = 'Password123';

  await page.goto('/register');
  await page.getByLabel('Full name').fill('Editor Lead');
  await page.getByLabel('Email address').fill(uniqueEmail);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page).toHaveURL(/\/workspace$/);
  await page.getByRole('button', { name: /New workspace/i }).click();
  await page.getByLabel('Workspace name').fill('Engineering Handbook');
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await expect(page.getByRole('heading', { name: 'Engineering Handbook' })).toBeVisible();

  await page.getByRole('button', { name: 'New page' }).click();
  await expect(page).toHaveURL(/\/pages\/[0-9a-f-]+$/);

  const editor = page.locator('.ProseMirror');
  await expect(editor).toBeVisible();

  // Trigger slash command to insert Heading 1
  await editor.click();
  await page.keyboard.type('/heading 1');
  await expect(page.getByRole('listbox', { name: 'Insert block command menu' })).toBeVisible();
  await page.keyboard.press('Enter');
  await page.keyboard.type('System Specification');
  await page.keyboard.press('Enter');

  // Trigger slash command to insert Callout block
  await page.keyboard.type('/callout');
  await expect(page.getByRole('listbox', { name: 'Insert block command menu' })).toBeVisible();
  await page.keyboard.press('Enter');
  await page.keyboard.type('All endpoints enforce strict RBAC.');

  // Move to the trailing root paragraph before adding top-level Bookmark and Checklist blocks
  await page.locator('.ProseMirror > p').last().click();

  // Also insert a Bookmark block via Insert block toolbar menu
  await page.getByRole('button', { name: 'Insert block' }).click();
  await page.getByRole('menuitem', { name: /Web Bookmark/i }).click();
  await page.getByLabel('Bookmark URL').fill('https://www.postgresql.org');
  await page.getByLabel('Bookmark title').fill('PostgreSQL Docs');
  await page.getByRole('button', { name: 'Apply' }).click();

  // Insert a Checklist below the Bookmark, type text, apply Bold, and reorder up
  await page.locator('.ProseMirror > p').last().click();
  await page.getByRole('button', { name: 'Insert block' }).click();
  await page.getByRole('menuitem', { name: /Checklist/i }).click();
  const checklistParagraph = page.locator('.ProseMirror ul[data-type="taskList"] p');
  await expect(checklistParagraph).toBeVisible();
  await checklistParagraph.click();
  await page.getByRole('button', { name: 'Bold' }).click();
  await page.keyboard.type('Verified bold checklist');
  await expect(page.locator('.ProseMirror ul[data-type="taskList"] strong')).toContainText(
    'Verified bold checklist',
  );
  await page.getByRole('button', { name: 'Move block up' }).click();

  // Save explicitly and ensure no unsaved changes remain before reloading
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByTestId('save-status')).toContainText(/^Saved · v/);

  // Full page reload confirms PostgreSQL block persistence
  await page.reload();
  await expect(page.locator('.ProseMirror h1')).toContainText('System Specification');
  await expect(page.locator('[data-type="callout"]')).toContainText(
    'All endpoints enforce strict RBAC.',
  );
  await expect(page.locator('[data-type="bookmark"]')).toContainText('PostgreSQL Docs');
  await expect(page.locator('.ProseMirror ul[data-type="taskList"] strong')).toContainText(
    'Verified bold checklist',
  );
});
