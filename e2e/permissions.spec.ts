import crypto from 'node:crypto';
import { PrismaClient } from '../backend/node_modules/@prisma/client';
import { expect, test } from '@playwright/test';

const TEST_DB_URL =
  process.env.DATABASE_URL_TEST ||
  process.env.DATABASE_URL ||
  'postgresql://workspace:workspace_dev_password@localhost:5433/workspace_test';

test('enforces VIEWER read-only UI and RESTRICTED page denial in browser until explicitly shared', async ({
  browser,
}) => {
  const prisma = new PrismaClient({ datasources: { db: { url: TEST_DB_URL } } });
  await prisma.$connect();

  const ts = Date.now();
  const ownerEmail = `perm-owner-${ts}@workspace.dev`;
  const viewerEmail = `perm-viewer-${ts}@workspace.dev`;
  const password = 'Password123';

  const ownerCtx = await browser.newContext();
  const viewerCtx = await browser.newContext();
  const ownerPage = await ownerCtx.newPage();
  const viewerPage = await viewerCtx.newPage();

  try {
    // 1. Owner sets up workspace, public workspace page, and a RESTRICTED secret page
    await ownerPage.goto('/register');
    await ownerPage.getByLabel('Full name').fill('Owner Guard');
    await ownerPage.getByLabel('Email address').fill(ownerEmail);
    await ownerPage.getByLabel('Password').fill(password);
    await ownerPage.getByRole('button', { name: 'Create account' }).click();
    await expect(ownerPage).toHaveURL(/\/workspace$/);

    await ownerPage.getByRole('button', { name: /New workspace/i }).click();
    await ownerPage.getByLabel('Workspace name').fill('RBAC Guard Studio');
    await ownerPage.getByRole('button', { name: 'Create workspace' }).click();
    await expect(ownerPage.getByRole('heading', { name: 'RBAC Guard Studio' })).toBeVisible();

    await ownerPage.getByRole('button', { name: 'New page' }).click();
    await expect(ownerPage).toHaveURL(/\/pages\/[0-9a-f-]+$/);
    const titleInput = ownerPage.getByLabel('Page title');
    await titleInput.clear();
    await titleInput.fill('Secret Executive Plan');
    await titleInput.press('Enter');

    const secretUrl = ownerPage.url();
    const wsId = secretUrl.match(/\/workspace\/([0-9a-f-]+)\/pages\//)![1]!;

    await ownerPage.getByRole('button', { name: 'Share' }).click();
    await ownerPage.getByRole('button', { name: /Restricted/i }).click();
    await expect(ownerPage.getByText(/Restricted/i).first()).toBeVisible();

    // Invite Viewer into workspace
    const ownerUser = await prisma.user.findUniqueOrThrow({ where: { email: ownerEmail } });
    const rawToken = crypto.randomBytes(32).toString('hex');
    await prisma.invitation.create({
      data: {
        workspaceId: wsId,
        inviterId: ownerUser.id,
        email: viewerEmail,
        role: 'VIEWER',
        tokenHash: crypto.createHash('sha256').update(rawToken).digest('hex'),
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    });

    // 2. Viewer registers and accepts invite
    await viewerPage.goto('/register');
    await viewerPage.getByLabel('Full name').fill('Viewer Guard');
    await viewerPage.getByLabel('Email address').fill(viewerEmail);
    await viewerPage.getByLabel('Password').fill(password);
    await viewerPage.getByRole('button', { name: 'Create account' }).click();
    await expect(viewerPage).toHaveURL(/\/workspace$/);

    await viewerPage.goto(`/invite/${rawToken}`);
    await viewerPage.getByRole('button', { name: 'Accept invitation' }).click();
    await expect(viewerPage).toHaveURL(new RegExp(`/workspace/${wsId}`));

    // 3. Viewer does NOT see "New page" create action nor "Secret Executive Plan" in sidebar
    await expect(viewerPage.getByRole('button', { name: 'New page' })).not.toBeVisible();
    await expect(viewerPage.getByText('Secret Executive Plan')).not.toBeVisible();

    // Direct navigation to RESTRICTED page displays denial fallback
    await viewerPage.goto(secretUrl);
    await expect(
      viewerPage.getByText('Page not found or you do not have permission to view it.'),
    ).toBeVisible();

    // 4. Owner creates an open workspace page -> Viewer sees read-only view without editor toolbar or Archive
    await ownerPage.goto(`/workspace/${wsId}`);
    await ownerPage.getByRole('button', { name: 'New page' }).click();
    await expect(ownerPage).toHaveURL(/\/pages\/[0-9a-f-]+$/);
    const openUrl = ownerPage.url();
    const openTitle = ownerPage.getByLabel('Page title');
    await openTitle.clear();
    await openTitle.fill('Team Handbook');
    await openTitle.press('Enter');

    await viewerPage.goto(openUrl);
    await expect(viewerPage.getByRole('heading', { name: 'Team Handbook' })).toBeVisible();
    await expect(viewerPage.getByRole('button', { name: 'Archive' })).not.toBeVisible();
    await expect(viewerPage.getByRole('button', { name: 'Bold' })).not.toBeVisible();

    // 5. Owner explicitly shares "Secret Executive Plan" with Viewer -> Viewer can now read it!
    await ownerPage.goto(secretUrl);
    await ownerPage.getByRole('button', { name: 'Share' }).click();
    const viewerUser = await prisma.user.findUniqueOrThrow({ where: { email: viewerEmail } });
    await ownerPage.getByLabel('Select workspace member').selectOption(viewerUser.id);
    await ownerPage.getByLabel('Permission level').selectOption('VIEWER');
    await ownerPage.getByRole('dialog').getByRole('button', { name: 'Share', exact: true }).click();
    await expect(ownerPage.getByText('Viewer Guard')).toBeVisible();
    await ownerPage.getByRole('button', { name: 'Close sharing dialog' }).click();

    await viewerPage.goto(secretUrl);
    await expect(viewerPage.getByRole('heading', { name: 'Secret Executive Plan' })).toBeVisible();
    await expect(viewerPage.getByRole('button', { name: 'Archive' })).not.toBeVisible();
  } finally {
    await ownerCtx.close();
    await viewerCtx.close();
    await prisma.$disconnect();
  }
});
