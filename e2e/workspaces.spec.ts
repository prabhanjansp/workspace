import { expect, test } from '@playwright/test';

test('user can create workspaces, switch between them, edit settings, invite a member, and delete workspace', async ({
  page,
}) => {
  const uniqueEmail = `ws-e2e-${Date.now()}@workspace.dev`;
  const password = 'Password123';

  await page.goto('/register');
  await page.getByLabel('Full name').fill('Workspace Owner');
  await page.getByLabel('Email address').fill(uniqueEmail);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page).toHaveURL(/\/workspace$/);
  await page.getByRole('button', { name: /New workspace/i }).click();

  await page.getByLabel('Workspace name').fill('Design Studio');
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await expect(page.getByRole('heading', { name: 'Design Studio' })).toBeVisible();

  // Create second workspace via Switcher
  await page.getByRole('button', { name: /Design Studio/i }).click();
  await page.getByRole('button', { name: /Create workspace/i }).click();
  await page.getByLabel('Workspace name').fill('Engineering Ops');
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await expect(page.getByRole('heading', { name: 'Engineering Ops' })).toBeVisible();

  // Switch back to Design Studio
  await page.getByRole('button', { name: /Engineering Ops/i }).click();
  await page.getByRole('option', { name: /Design Studio/i }).click();
  await expect(page.getByRole('heading', { name: 'Design Studio' })).toBeVisible();

  // Open Members & Settings, update name, invite teammate, revoke invite, delete workspace
  await page
    .getByRole('navigation', { name: 'Workspace sidebar' })
    .getByRole('link', { name: /Members & Settings/i })
    .click();
  await expect(page).toHaveURL(/\/settings$/);

  const wsNameInput = page.getByLabel('Workspace name');
  await wsNameInput.clear();
  await wsNameInput.fill('Design Studio Pro');
  await page.getByRole('button', { name: 'Save workspace settings' }).click();
  await expect(page.getByText('Workspace settings updated.')).toBeVisible();

  await page.getByLabel('Teammate email').fill('teammate@workspace.dev');
  await page.getByRole('button', { name: 'Send invite' }).click();
  await expect(page.getByText('Invitation sent to teammate@workspace.dev.')).toBeVisible();
  await expect(page.getByText('teammate@workspace.dev', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Revoke' }).click();
  await expect(page.getByText('teammate@workspace.dev', { exact: true })).not.toBeVisible();

  // Delete workspace via Danger Zone confirmation
  await page.getByLabel('Type "Design Studio Pro" to confirm').fill('Design Studio Pro');
  await page.getByRole('button', { name: 'Delete workspace' }).click();
  await expect(page).toHaveURL(/\/workspace/);
});
