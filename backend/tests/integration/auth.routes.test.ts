import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import type {
  Mailer,
  PasswordResetEmailPayload,
  WorkspaceInvitationEmailPayload,
} from '../../src/shared/email/mailer.js';
import type { StorageService } from '../../src/shared/storage/s3.js';

const TEST_DB_URL =
  process.env.DATABASE_URL_TEST ||
  process.env.DATABASE_URL ||
  'postgresql://workspace:workspace_dev_password@localhost:5433/workspace_test';

class InMemoryMailer implements Mailer {
  public sentEmails: PasswordResetEmailPayload[] = [];
  public sentInvitations: WorkspaceInvitationEmailPayload[] = [];

  async sendPasswordResetEmail(payload: PasswordResetEmailPayload): Promise<void> {
    this.sentEmails.push(payload);
  }

  async sendWorkspaceInvitationEmail(payload: WorkspaceInvitationEmailPayload): Promise<void> {
    this.sentInvitations.push(payload);
  }
}

class StubStorageService implements StorageService {
  public existingKeys = new Set<string>();

  isConfigured(): boolean {
    return true;
  }

  async createPresignedPutUrl(objectKey: string): Promise<string> {
    return `http://localhost:9000/workspace-attachments/${objectKey}?signature=put`;
  }

  async createPresignedGetUrl(objectKey: string): Promise<string> {
    return `http://localhost:9000/workspace-attachments/${objectKey}?signature=get`;
  }

  async verifyObjectExists(objectKey: string): Promise<boolean> {
    return this.existingKeys.has(objectKey);
  }

  async deleteObject(objectKey: string): Promise<void> {
    this.existingKeys.delete(objectKey);
  }
}

describe('Auth & Users API integration (PostgreSQL)', () => {
  const prisma = new PrismaClient({
    datasources: { db: { url: TEST_DB_URL } },
  });
  const mailer = new InMemoryMailer();
  const storage = new StubStorageService();
  const app = createApp({
    getPrisma: () => prisma,
    mailer,
    storage,
  });

  async function cleanTestDb() {
    await prisma.attachment.deleteMany();
    await prisma.block.deleteMany();
    await prisma.favorite.deleteMany();
    await prisma.activityLog.deleteMany();
    await prisma.page.deleteMany();
    await prisma.invitation.deleteMany();
    await prisma.workspaceMember.deleteMany();
    await prisma.workspace.deleteMany();
    await prisma.passwordResetToken.deleteMany();
    await prisma.session.deleteMany();
    await prisma.user.deleteMany();
  }

  beforeAll(async () => {
    await prisma.$connect();
  });

  beforeEach(async () => {
    mailer.sentEmails = [];
    storage.existingKeys.clear();
    await cleanTestDb();
  });

  afterAll(async () => {
    await cleanTestDb();
    await prisma.$disconnect();
  });

  it('registers a user, issues HttpOnly cookie, and blocks case-insensitive duplicate emails', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      email: 'Ada@Workspace.dev',
      password: 'Password123',
      displayName: 'Ada Lovelace',
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.email).toBe('ada@workspace.dev');
    expect(res.body.data.user.passwordHash).toBeUndefined();

    const setCookie = res.headers['set-cookie'] as unknown as string[] | undefined;
    expect(setCookie?.[0]).toContain('ws_session=');
    expect(setCookie?.[0]).toContain('HttpOnly');
    expect(setCookie?.[0]).toContain('SameSite=Lax');

    const storedUser = await prisma.user.findUnique({ where: { email: 'ada@workspace.dev' } });
    expect(storedUser?.passwordHash.startsWith('$argon2id$')).toBe(true);

    const duplicate = await request(app).post('/api/v1/auth/register').send({
      email: 'ada@workspace.dev',
      password: 'Password123',
      displayName: 'Duplicate Ada',
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('CONFLICT');
  });

  it('supports login, profile fetch/update, and rejects invalid credentials', async () => {
    const agent = request.agent(app);

    await agent.post('/api/v1/auth/register').send({
      email: 'grace@workspace.dev',
      password: 'Password123',
      displayName: 'Grace Hopper',
    });

    const badLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'grace@workspace.dev',
      password: 'WrongPassword1',
    });
    expect(badLogin.status).toBe(401);

    const meRes = await agent.get('/api/v1/users/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.displayName).toBe('Grace Hopper');

    const updateRes = await agent.patch('/api/v1/users/me').send({
      displayName: 'Rear Admiral Grace',
      themePreference: 'dark',
    });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.user.displayName).toBe('Rear Admiral Grace');
    expect(updateRes.body.data.user.themePreference).toBe('dark');
  });

  it('supports multi-session listing/revocation and blocks cross-user IDOR revocation', async () => {
    const aliceA = request.agent(app);
    const aliceB = request.agent(app);
    const bob = request.agent(app);

    await aliceA.post('/api/v1/auth/register').send({
      email: 'alice@workspace.dev',
      password: 'Password123',
      displayName: 'Alice',
    });
    await aliceB
      .post('/api/v1/auth/login')
      .set('User-Agent', 'WorkSpace-Tablet')
      .send({ email: 'alice@workspace.dev', password: 'Password123' });

    await bob.post('/api/v1/auth/register').send({
      email: 'bob@workspace.dev',
      password: 'Password123',
      displayName: 'Bob',
    });

    const listRes = await aliceA.get('/api/v1/auth/sessions');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.sessions).toHaveLength(2);

    const otherSession = listRes.body.data.sessions.find(
      (s: { isCurrent: boolean; id: string }) => !s.isCurrent,
    );
    expect(otherSession).toBeDefined();

    // Cross-user IDOR attempt by Bob targeting Alice's session must fail
    const idorRes = await bob.delete(`/api/v1/auth/sessions/${otherSession.id}`);
    expect(idorRes.status).toBe(404);

    // Alice revokes her second session
    const revokeRes = await aliceA.delete(`/api/v1/auth/sessions/${otherSession.id}`);
    expect(revokeRes.status).toBe(200);

    // Revoked session is immediately rejected
    const deniedRes = await aliceB.get('/api/v1/users/me');
    expect(deniedRes.status).toBe(401);
  });

  it('revokes session on logout and enforces CSRF origin checks on mutations', async () => {
    const agent = request.agent(app);
    await agent.post('/api/v1/auth/register').send({
      email: 'linus@workspace.dev',
      password: 'Password123',
      displayName: 'Linus',
    });

    const csrfBlocked = await agent
      .post('/api/v1/auth/logout')
      .set('Origin', 'https://attacker.example');
    expect(csrfBlocked.status).toBe(403);

    const logoutRes = await agent.post('/api/v1/auth/logout');
    expect(logoutRes.status).toBe(200);

    const afterLogout = await agent.get('/api/v1/users/me');
    expect(afterLogout.status).toBe(401);
  });

  it('resets password via single-use token and invalidates all active sessions atomically', async () => {
    const activeAgent = request.agent(app);
    await activeAgent.post('/api/v1/auth/register').send({
      email: 'alan@workspace.dev',
      password: 'OldPassword123',
      displayName: 'Alan Turing',
    });

    const resetReq = await request(app)
      .post('/api/v1/auth/password-reset/request')
      .send({ email: 'alan@workspace.dev' });
    expect(resetReq.status).toBe(200);
    expect(mailer.sentEmails).toHaveLength(1);

    const firstToken = new URL(mailer.sentEmails[0]!.resetUrl).searchParams.get('token');

    // Requesting a second reset invalidates the earlier unused token
    await request(app)
      .post('/api/v1/auth/password-reset/request')
      .send({ email: 'alan@workspace.dev' });
    expect(mailer.sentEmails).toHaveLength(2);

    const staleAttempt = await request(app).post('/api/v1/auth/password-reset/confirm').send({
      token: firstToken,
      newPassword: 'StalePassword123',
    });
    expect(staleAttempt.status).toBe(401);

    const resetUrl = new URL(mailer.sentEmails[1]!.resetUrl);
    const token = resetUrl.searchParams.get('token');
    expect(token).toBeTruthy();

    const confirmRes = await request(app).post('/api/v1/auth/password-reset/confirm').send({
      token,
      newPassword: 'NewPassword456',
    });
    expect(confirmRes.status).toBe(200);

    // Existing session was revoked inside the reset transaction
    const oldSessionCheck = await activeAgent.get('/api/v1/users/me');
    expect(oldSessionCheck.status).toBe(401);

    // Reusing the same token must fail
    const reuseRes = await request(app).post('/api/v1/auth/password-reset/confirm').send({
      token,
      newPassword: 'AnotherPassword789',
    });
    expect(reuseRes.status).toBe(401);

    // Logging in with new password succeeds
    const loginNew = await request(app).post('/api/v1/auth/login').send({
      email: 'alan@workspace.dev',
      password: 'NewPassword456',
    });
    expect(loginNew.status).toBe(200);
  });

  it('presigns and confirms profile avatar upload while blocking cross-user object keys', async () => {
    const agent = request.agent(app);
    await agent.post('/api/v1/auth/register').send({
      email: 'avatar@workspace.dev',
      password: 'Password123',
      displayName: 'Avatar User',
    });

    const presignRes = await agent.post('/api/v1/users/me/avatar/presign').send({
      mimeType: 'image/png',
      sizeBytes: 2048,
    });
    expect(presignRes.status).toBe(201);
    const { objectKey } = presignRes.body.data as { objectKey: string };

    // Cross-user prefix attack rejected
    const crossUserConfirm = await agent.post('/api/v1/users/me/avatar/confirm').send({
      objectKey: 'avatars/someone-else/hack.png',
    });
    expect(crossUserConfirm.status).toBe(403);

    // Confirm fails if file wasn't uploaded to S3
    const missingFile = await agent.post('/api/v1/users/me/avatar/confirm').send({ objectKey });
    expect(missingFile.status).toBe(400);

    // Simulate S3 upload present -> confirm succeeds and GET /me/avatar redirects
    storage.existingKeys.add(objectKey);
    const confirmOk = await agent.post('/api/v1/users/me/avatar/confirm').send({ objectKey });
    expect(confirmOk.status).toBe(200);
    expect(confirmOk.body.data.user.avatarUrl).toMatch(/^\/api\/v1\/users\/me\/avatar\?v=\d+$/);

    const avatarGet = await agent.get('/api/v1/users/me/avatar');
    expect(avatarGet.status).toBe(302);
    expect(avatarGet.headers.location).toContain(objectKey);
  });
});
