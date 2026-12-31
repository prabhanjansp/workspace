import { expect, test } from '@playwright/test';

test('editor automatically saves via debounced autosave, protects unsaved navigation, and renders attachments panel', async ({
  page,
}) => {
  const uniqueEmail = `autosave-e2e-${Date.now()}@workspace.dev`;
  const password = 'Password123';

  await page.goto('/register');
  await page.getByLabel('Full name').fill('Concurrency Tester');
  await page.getByLabel('Email address').fill(uniqueEmail);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page).toHaveURL(/\/workspace$/);
  await page.getByRole('button', { name: /New workspace/i }).click();
  await page.getByLabel('Workspace name').fill('Persistence Lab');
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await expect(page.getByRole('heading', { name: 'Persistence Lab' })).toBeVisible();

  await page.getByRole('button', { name: 'New page' }).click();
  await expect(page).toHaveURL(/\/pages\/[0-9a-f-]+$/);

  await expect(page.getByRole('heading', { name: 'Page Attachments' })).toBeVisible();

  // Type without clicking Save -> wait for debounced autosave (800ms) -> verify persisted after reload
  const editor = page.locator('.ProseMirror');
  await editor.click();
  await page.keyboard.type('Autosaved without manual click');
  await expect(page.getByTestId('save-status')).toHaveText('Unsaved changes');
  await expect(page.getByTestId('save-status')).toContainText(/Saved · v[2-9]/, { timeout: 5000 });

  await page.reload();
  await expect(editor).toContainText('Autosaved without manual click');

  // Edit again and click Trash immediately BEFORE debounce fires -> triggers useBlocker dialog
  await editor.click();
  await page.keyboard.type(' plus buffered line');
  await expect(page.getByTestId('save-status')).toHaveText('Unsaved changes');

  await page.getByRole('link', { name: 'Trash' }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await expect(page.getByText('Unsaved changes on this page')).toBeVisible();

  await page.getByRole('button', { name: 'Save & leave' }).click();
  await expect(page).toHaveURL(/\/trash$/);
});
