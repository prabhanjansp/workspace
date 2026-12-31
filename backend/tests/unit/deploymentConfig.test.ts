import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadEnv } from '../../src/config/env.js';

const ROOT_DIR = path.resolve(import.meta.dirname, '../../..');

describe('Phase 12 Production Configuration & Container Artifacts', () => {
  describe('loadEnv production strictness', () => {
    it('rejects development placeholder secrets when NODE_ENV is production', () => {
      expect(() =>
        loadEnv({
          NODE_ENV: 'production',
          SESSION_SECRET: 'dev-only-session-secret-change-in-production-32chars',
        }),
      ).toThrow(/SESSION_SECRET must not use a development placeholder/i);

      expect(() =>
        loadEnv({
          NODE_ENV: 'production',
          SESSION_SECRET: 'replace-with-at-least-32-character-random-secret',
        }),
      ).toThrow(/SESSION_SECRET must not use a development placeholder/i);
    });

    it('accepts strong production configuration with TRUST_PROXY=1 and pooling bounds', () => {
      const parsed = loadEnv({
        NODE_ENV: 'production',
        PORT: '4000',
        TRUST_PROXY: '1',
        CORS_ORIGIN: 'https://app.workspace.example.com',
        APP_BASE_URL: 'https://app.workspace.example.com',
        DATABASE_URL: 'postgresql://workspace:secret@db.internal:5432/workspace?sslmode=require',
        DATABASE_POOL_MAX: '25',
        DATABASE_POOL_TIMEOUT_SEC: '15',
        SESSION_SECRET: '9c6f8e2b7a1d4f3c8e5a2b9d7c4f1a8e3b6d9c2f5a8e1b4d7c0a3f6e9b2d5a8c',
      });

      expect(parsed.NODE_ENV).toBe('production');
      expect(parsed.TRUST_PROXY).toBe(1);
      expect(parsed.DATABASE_POOL_MAX).toBe(25);
    });
  });

  describe('Docker, Nginx, Compose & Backup Artifacts', () => {
    it('provides multi-stage non-root backend & frontend Dockerfiles with healthchecks', () => {
      const backendDocker = fs.readFileSync(path.join(ROOT_DIR, 'backend/Dockerfile'), 'utf8');
      expect(backendDocker).toContain('AS migrator');
      expect(backendDocker).toContain('AS runner');
      expect(backendDocker).toContain('USER node');
      expect(backendDocker).toContain('HEALTHCHECK');
      expect(backendDocker).toContain('prisma migrate');

      const frontendDocker = fs.readFileSync(path.join(ROOT_DIR, 'frontend/Dockerfile'), 'utf8');
      expect(frontendDocker).toContain('nginx-unprivileged');
      expect(frontendDocker).toContain('HEALTHCHECK');
      expect(frontendDocker).toContain('/nginx-health');
    });

    it('configures Nginx reverse proxying for /api/, /socket.io/, and SPA fallback', () => {
      const nginxConf = fs.readFileSync(path.join(ROOT_DIR, 'frontend/nginx.conf'), 'utf8');
      expect(nginxConf).toContain('location /api/');
      expect(nginxConf).toContain('location /socket.io/');
      expect(nginxConf).toContain('Upgrade $http_upgrade');
      expect(nginxConf).toContain('try_files $uri $uri/ /index.html');
    });

    it('enforces explicit secrets in docker-compose.prod.yml and ignores secret files in .dockerignore', () => {
      const composeProd = fs.readFileSync(path.join(ROOT_DIR, 'docker-compose.prod.yml'), 'utf8');
      expect(composeProd).toContain('${SESSION_SECRET:?');
      expect(composeProd).toContain('${POSTGRES_PASSWORD:?');
      expect(composeProd).toContain('service_completed_successfully');

      const dockerIgnore = fs.readFileSync(path.join(ROOT_DIR, '.dockerignore'), 'utf8');
      expect(dockerIgnore).toContain('.env');
      expect(dockerIgnore).toContain('node_modules');

      expect(fs.existsSync(path.join(ROOT_DIR, '.env.production.example'))).toBe(true);
      expect(fs.existsSync(path.join(ROOT_DIR, 'deploy/Caddyfile'))).toBe(true);
      expect(fs.existsSync(path.join(ROOT_DIR, 'scripts/backup-db.sh'))).toBe(true);
      expect(fs.existsSync(path.join(ROOT_DIR, 'scripts/restore-db.sh'))).toBe(true);
    });
  });
});
