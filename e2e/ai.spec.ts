import crypto from 'node:crypto';
import { PrismaClient } from '../backend/node_modules/@prisma/client';
import { expect, test } from '@playwright/test';

const TEST_DB_URL =
  process.env.DATABASE_URL_TEST ||
  process.env.DATABASE_URL ||
  'postgresql://workspace:workspace_dev_password@localhost:5433/workspace_test';

test('AI Assistant summarizes, extracts tasks, and enforces RESTRICTED ACLs in pgvector RAG search', async ({
  browser,
}) => {
  const prisma = new PrismaClient({ datasources: { db: { url: TEST_DB_URL } } });
  await prisma.$connect();

  const suffix = Date.now();
  const ownerEmail = `ai-owner-${suffix}@workspace.dev`;
  const viewerEmail = `ai-viewer-${suffix}@workspace.dev`;
  const password = 'Password123';

  const ownerCtx = await browser.newContext();
  const viewerCtx = await browser.newContext();
  const ownerPage = await ownerCtx.newPage();
  const viewerPage = await viewerCtx.newPage();

  try {
    // 1. Owner registers & creates workspace
    await ownerPage.goto('/register');
    await ownerPage.getByLabel('Full name').fill('AI Owner');
    await ownerPage.getByLabel('Email address').fill(ownerEmail);
    await ownerPage.getByLabel('Password').fill(password);
    await ownerPage.getByRole('button', { name: 'Create account' }).click();
    await expect(ownerPage).toHaveURL(/\/workspace$/);

    await ownerPage.getByRole('button', { name: /New workspace/i }).click();
    await ownerPage.getByLabel('Workspace name').fill(`AI RAG Studio ${suffix}`);
    await ownerPage.getByRole('button', { name: 'Create workspace' }).click();
    await expect(ownerPage.getByRole('heading', { name: `AI RAG Studio ${suffix}` })).toBeVisible();

    // 2. Owner creates public page with decisions & tasks
    await ownerPage.getByRole('button', { name: 'New page' }).click();
    await expect(ownerPage).toHaveURL(/\/pages\/[0-9a-f-]+$/);
    const publicUrl = ownerPage.url();
    const workspaceId = publicUrl.match(/\/workspace\/([0-9a-f-]+)\/pages\//)![1]!;

    const pubTitle = ownerPage.getByLabel('Page title');
    const pubTitleSavePromise = ownerPage.waitForResponse(
      (res) =>
        /\/api\/v1\/pages\/[0-9a-f-]+$/.test(res.url()) &&
        res.request().method() === 'PATCH' &&
        res.status() === 200,
    );
    await pubTitle.clear();
    await pubTitle.fill('Q3 Kubernetes Release Sync');
    await pubTitle.press('Enter');
    await pubTitleSavePromise;

    const editor = ownerPage.locator('.ProseMirror');
    await expect(editor).toBeVisible();
    await expect(ownerPage.getByTestId('save-status')).toBeVisible();
    await editor.click();
    await editor.type(
      'Decision: Confirmed Kubernetes rollout runs pre-deploy pgvector migrations. TODO: Finalize TLS proxy check @devops by Friday',
    );
    await expect(editor).toContainText('pre-deploy pgvector migrations');

    const pubSavePromise = ownerPage.waitForResponse(
      (res) =>
        res.url().includes('/content') &&
        res.request().method() === 'PATCH' &&
        res.status() === 200,
    );
    await ownerPage.getByRole('button', { name: 'Save' }).click();
    await pubSavePromise;
    await expect(ownerPage.getByTestId('save-status')).toContainText(/^Saved · v/);

    // Open AI Assistant drawer -> Meeting Notes Summary + Task Extraction
    await ownerPage.getByRole('button', { name: 'AI Assistant' }).click();
    const drawer = ownerPage.getByLabel('Page collaboration drawer');
    await expect(drawer).toBeVisible();
    await drawer.getByRole('button', { name: /Meeting Notes/i }).click();
    await drawer.getByRole('button', { name: /Summarize Meeting/i }).click();
    await expect(drawer.getByText(/pre-deploy pgvector migrations/i).first()).toBeVisible();

    await drawer.getByRole('button', { name: /^Tasks$/i }).click();
    await drawer.getByRole('button', { name: /Extract Action Tasks/i }).click();
    await expect(drawer.getByText(/Finalize TLS proxy check/i).first()).toBeVisible();

    // 3. Owner creates a RESTRICTED secret page
    await ownerPage.goto(`/workspace/${workspaceId}`);
    await ownerPage.getByRole('button', { name: 'New page' }).click();
    await expect(ownerPage).toHaveURL(/\/pages\/[0-9a-f-]+$/);
    const secretTitle = ownerPage.getByLabel('Page title');
    const secretTitleSavePromise = ownerPage.waitForResponse(
      (res) =>
        /\/api\/v1\/pages\/[0-9a-f-]+$/.test(res.url()) &&
        res.request().method() === 'PATCH' &&
        res.status() === 200,
    );
    await secretTitle.clear();
    await secretTitle.fill('Confidential Payroll Allocation');
    await secretTitle.press('Enter');
    await secretTitleSavePromise;

    const secretEditor = ownerPage.locator('.ProseMirror');
    await expect(secretEditor).toBeVisible();
    await expect(ownerPage.getByTestId('save-status')).toBeVisible();
    await secretEditor.click();
    await secretEditor.type('RestrictedVectorSecret884 executive pool.');
    await expect(secretEditor).toContainText('RestrictedVectorSecret884');

    const secretSavePromise = ownerPage.waitForResponse(
      (res) =>
        res.url().includes('/content') &&
        res.request().method() === 'PATCH' &&
        res.status() === 200,
    );
    await ownerPage.getByRole('button', { name: 'Save' }).click();
    await secretSavePromise;
    await expect(ownerPage.getByTestId('save-status')).toContainText(/^Saved · v/);

    await ownerPage.getByRole('button', { name: 'Share' }).click();
    const shareSavePromise = ownerPage.waitForResponse(
      (res) =>
        res.url().includes('/share') &&
        res.request().method() === 'PATCH' &&
        res.status() === 200,
    );
    await ownerPage.getByRole('button', { name: /Restricted/i }).click();
    await shareSavePromise;
    await ownerPage.getByRole('button', { name: 'Close sharing dialog' }).click();

    // Invite second user as VIEWER
    const ownerUser = await prisma.user.findUniqueOrThrow({ where: { email: ownerEmail } });
    const rawToken = crypto.randomBytes(32).toString('hex');
    await prisma.invitation.create({
      data: {
        workspaceId,
        inviterId: ownerUser.id,
        email: viewerEmail,
        role: 'VIEWER',
        tokenHash: crypto.createHash('sha256').update(rawToken).digest('hex'),
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    });

    // 4. Viewer registers, accepts invite, and queries Ask AI (RAG)
    await viewerPage.goto('/register');
    await viewerPage.getByLabel('Full name').fill('AI Viewer');
    await viewerPage.getByLabel('Email address').fill(viewerEmail);
    await viewerPage.getByLabel('Password').fill(password);
    await viewerPage.getByRole('button', { name: 'Create account' }).click();
    await expect(viewerPage).toHaveURL(/\/workspace$/);

    await viewerPage.goto(`/invite/${rawToken}`);
    await viewerPage.getByRole('button', { name: 'Accept invitation' }).click();
    await expect(viewerPage).toHaveURL(new RegExp(`/workspace/${workspaceId}`));

    await viewerPage.goto(`/workspace/${workspaceId}/search`);
    await viewerPage.getByRole('tab', { name: /Ask AI \(RAG\)/i }).click();

    // Public knowledge question returns grounded answer & citation
    await viewerPage
      .getByLabel(/Ask AI question across workspace/i)
      .fill('How does Kubernetes rollout handle migrations?');
    await viewerPage.getByRole('button', { name: /^Ask AI$/i }).click();
    await expect(viewerPage.getByText(/pre-deploy pgvector migrations/i).first()).toBeVisible();
    await expect(viewerPage.getByText(/\[1\] Q3 Kubernetes Release Sync/i).first()).toBeVisible();

    // Secret RESTRICTED question MUST NOT reveal secret vector chunk
    await viewerPage
      .getByLabel(/Ask AI question across workspace/i)
      .fill('RestrictedVectorSecret884 executive pool');
    await viewerPage.getByRole('button', { name: /^Ask AI$/i }).click();
    await expect(viewerPage.getByText(/No matching authorized pages/i)).toBeVisible();
  } finally {
    await ownerCtx.close();
    await viewerCtx.close();
    await prisma.$disconnect();
  }
});
