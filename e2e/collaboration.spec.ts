import { expect, test } from '@playwright/test';

test('user can save/restore page versions, post & resolve comments, and enable public read sharing', async ({
  page,
  context,
}) => {
  const uniqueEmail = `collab-e2e-${Date.now()}@workspace.dev`;
  const password = 'Password123';

  await page.goto('/register');
  await page.getByLabel('Full name').fill('Collaboration Owner');
  await page.getByLabel('Email address').fill(uniqueEmail);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page).toHaveURL(/\/workspace$/);
  await page.getByRole('button', { name: /New workspace/i }).click();
  await page.getByLabel('Workspace name').fill('Collaboration Lab');
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await expect(page.getByRole('heading', { name: 'Collaboration Lab' })).toBeVisible();

  // Create page and save an initial version
  await page.getByRole('button', { name: 'New page' }).click();
  await expect(page).toHaveURL(/\/pages\/[0-9a-f-]+$/);

  const titleInput = page.getByLabel('Page title');
  await titleInput.clear();
  await titleInput.fill('Architecture Runbook v1');
  await titleInput.press('Enter');

  const proseMirror = page.locator('.ProseMirror');
  await proseMirror.click();
  await page.keyboard.type('Checkpoint one body copy.');
  await page.keyboard.press('ControlOrMeta+s');
  await expect(page.getByText('Saved')).toBeVisible();

  // Open History drawer -> Save checkpoint -> update title -> Compare & Restore checkpoint
  await page.getByRole('button', { name: 'History' }).click();
  await page.getByRole('button', { name: 'Save version' }).click();
  await expect(page.getByText('Architecture Runbook v1').first()).toBeVisible();

  await titleInput.clear();
  await titleInput.fill('Experimental Draft');
  await titleInput.press('Enter');
  await expect(page.getByLabel('Page title')).toHaveValue('Experimental Draft');

  await page.getByRole('button', { name: 'Compare' }).first().click();
  await page.getByRole('button', { name: 'Restore version' }).click();
  await expect(page.getByLabel('Page title')).toHaveValue('Architecture Runbook v1');

  // Open Comments tab -> post & resolve comment
  await page.getByRole('button', { name: 'Comments' }).click();
  await page.getByLabel('New comment').fill('Verified runbook rollback flow.');
  await page.getByRole('button', { name: 'Post comment' }).click();
  await expect(page.getByText('Verified runbook rollback flow.')).toBeVisible();
  await page.getByRole('button', { name: 'Resolve thread' }).click();
  await expect(page.getByText('Resolved')).toBeVisible();

  // Share as Public web link and open unauthenticated reader page
  await page.getByRole('button', { name: 'Share' }).click();
  await page.getByRole('button', { name: /Public web link/i }).click();
  const publicUrlValue = await page.getByLabel('Public page URL').inputValue();
  const publicPath = new URL(publicUrlValue).pathname;

  const anonContext = await context.browser()!.newContext();
  const anonPage = await anonContext.newPage();
  await anonPage.goto(publicPath);
  await expect(anonPage.getByRole('heading', { name: 'Architecture Runbook v1' })).toBeVisible();
  await expect(anonPage.getByText('Public read-only snapshot')).toBeVisible();
  await anonContext.close();
});
