import { expect, test } from '@playwright/test';

test('user can register, update profile, persist session across reload, log out, and log back in', async ({
  page,
}) => {
  const uniqueEmail = `e2e-${Date.now()}@workspace.dev`;
  const password = 'Password123';

  await page.goto('/register');

  await page.getByLabel('Full name').fill('Playwright User');
  await page.getByLabel('Email address').fill(uniqueEmail);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page).toHaveURL(/\/workspace$/);
  await expect(page.getByRole('heading', { name: /Create your first workspace/i })).toBeVisible();

  // Cookie session survives full browser reload
  await page.reload();
  await expect(page).toHaveURL(/\/workspace$/);

  // Navigate to Account Settings, update display name, verify active session
  await page.getByRole('link', { name: 'Account Settings' }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByText('Current')).toBeVisible();

  const nameInput = page.getByLabel('Display name');
  await nameInput.clear();
  await nameInput.fill('Updated E2E User');
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.getByText('Profile changes saved.')).toBeVisible();

  // Logout & verify protected route redirects back to /login
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);

  await page.goto('/workspace');
  await expect(page).toHaveURL(/\/login$/);

  // Log back in and verify updated profile persists in Settings
  await page.getByLabel('Email address').fill(uniqueEmail);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page).toHaveURL(/\/workspace$/);
  await page.getByRole('link', { name: 'Account Settings' }).click();
  await expect(page.getByLabel('Display name')).toHaveValue('Updated E2E User');
});
