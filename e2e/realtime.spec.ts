import crypto from 'node:crypto';
import { PrismaClient } from '../backend/node_modules/@prisma/client';
import { expect, test } from '@playwright/test';

const TEST_DB_URL =
  process.env.DATABASE_URL_TEST ||
  process.env.DATABASE_URL ||
  'postgresql://workspace:workspace_dev_password@localhost:5433/workspace_test';

test('two authenticated browsers collaborate live with presence, Yjs sync & push comments', async ({
  browser,
}) => {
  const prisma = new PrismaClient({
    datasources: { db: { url: TEST_DB_URL } },
  });
  await prisma.$connect();

  const timestamp = Date.now();
  const ownerEmail = `rt-owner-${timestamp}@workspace.dev`;
  const editorEmail = `rt-editor-${timestamp}@workspace.dev`;
  const password = 'Password123';

  const ownerContext = await browser.newContext();
  const editorContext = await browser.newContext();
  const ownerPage = await ownerContext.newPage();
  const editorPage = await editorContext.newPage();

  try {
    // 1. Register Owner and create a shared Workspace + Page
    await ownerPage.goto('/register');
    await ownerPage.getByLabel('Full name').fill('Alice Owner');
    await ownerPage.getByLabel('Email address').fill(ownerEmail);
    await ownerPage.getByLabel('Password').fill(password);
    await ownerPage.getByRole('button', { name: 'Create account' }).click();
    await expect(ownerPage).toHaveURL(/\/workspace$/);

    await ownerPage.getByRole('button', { name: /New workspace/i }).click();
    await ownerPage.getByLabel('Workspace name').fill('Realtime Studio');
    await ownerPage.getByRole('button', { name: 'Create workspace' }).click();
    await expect(ownerPage.getByRole('heading', { name: 'Realtime Studio' })).toBeVisible();

    await ownerPage.getByRole('button', { name: 'New page' }).click();
    await expect(ownerPage).toHaveURL(/\/pages\/[0-9a-f-]+$/);
    const sharedPageUrl = ownerPage.url();
    const workspaceIdMatch = sharedPageUrl.match(/\/workspace\/([0-9a-f-]+)\/pages\//);
    expect(workspaceIdMatch).not.toBeNull();
    const workspaceId = workspaceIdMatch![1]!;

    // Seed an invitation row with a known token so the CI & local E2E flow requires no external SMTP inbox
    const ownerRecord = await prisma.user.findUniqueOrThrow({ where: { email: ownerEmail } });
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    await prisma.invitation.create({
      data: {
        workspaceId,
        inviterId: ownerRecord.id,
        email: editorEmail,
        role: 'EDITOR',
        tokenHash,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });

    // 2. Register Editor in second independent browser context & accept workspace invite in UI
    await editorPage.goto('/register');
    await editorPage.getByLabel('Full name').fill('Bob Editor');
    await editorPage.getByLabel('Email address').fill(editorEmail);
    await editorPage.getByLabel('Password').fill(password);
    await editorPage.getByRole('button', { name: 'Create account' }).click();
    await expect(editorPage).toHaveURL(/\/workspace$/);

    await editorPage.goto(`/invite/${rawToken}`);
    await expect(editorPage.getByRole('button', { name: 'Accept invitation' })).toBeVisible();
    await editorPage.getByRole('button', { name: 'Accept invitation' }).click();
    await expect(editorPage).toHaveURL(new RegExp(`/workspace/${workspaceId}`));

    // 3. Both open the SAME page concurrently -> verify Live Presence ("Live · 2 online")
    await editorPage.goto(sharedPageUrl);

    await expect(ownerPage.getByTestId('realtime-status')).toContainText('Live · 2 online', {
      timeout: 10000,
    });
    await expect(editorPage.getByTestId('realtime-status')).toContainText('Live · 2 online', {
      timeout: 10000,
    });

    // 4. Owner types in ProseMirror -> text streams live to Editor WITHOUT reload
    const ownerEditor = ownerPage.locator('.ProseMirror');
    const editorProseMirror = editorPage.locator('.ProseMirror');

    await ownerEditor.click();
    await ownerPage.keyboard.type('Realtime CRDT sync across tabs.');

    await expect(editorProseMirror).toContainText('Realtime CRDT sync across tabs.', {
      timeout: 10000,
    });

    // Editor replies concurrently in ProseMirror -> syncs back live to Owner
    await editorProseMirror.click();
    await editorPage.keyboard.press('Enter');
    await editorPage.keyboard.type('Verified by Bob!');

    await expect(ownerEditor).toContainText('Verified by Bob!', {
      timeout: 10000,
    });

    // Wait for Owner's debounced save -> Editor status updates cleanly to Saved · v2+
    await expect(ownerPage.getByTestId('save-status')).toContainText(/Saved · v\d+/, {
      timeout: 10000,
    });

    // 5. Real-time Comment push: Editor posts comment -> appears live in Owner's panel without reload
    await ownerPage.getByRole('button', { name: 'Comments' }).click();
    await editorPage.getByRole('button', { name: 'Comments' }).click();

    await editorPage.getByLabel('New comment').fill('Ping from Bob over Socket.IO!');
    await editorPage.getByRole('button', { name: 'Post comment' }).click();

    await expect(ownerPage.getByText('Ping from Bob over Socket.IO!')).toBeVisible({
      timeout: 10000,
    });
  } finally {
    await ownerContext.close();
    await editorContext.close();
    await prisma.$disconnect();
  }
});
