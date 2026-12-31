import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: new URL('../../../.env', import.meta.url).pathname });
dotenv.config();

const DEFAULT_DEV_SECRET_PREFIXES = ['dev-only-', 'replace-with-'];

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  CORS_ORIGIN: z.string().url().default('http://localhost:5173'),
  APP_BASE_URL: z.string().url().default('http://localhost:5173'),
  DATABASE_URL: z.string().min(1).optional(),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(20),
  DATABASE_POOL_TIMEOUT_SEC: z.coerce.number().int().min(1).max(60).default(15),
  REDIS_URL: z.string().url().optional(),
  SESSION_SECRET: z
    .string()
    .min(32, 'SESSION_SECRET must be at least 32 characters')
    .default('dev-only-session-secret-change-in-production-32chars'),
  SESSION_COOKIE_NAME: z.string().min(1).default('ws_session'),
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(30).default(7),
  SMTP_HOST: z.string().min(1).optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
  SMTP_FROM: z.string().min(1).default('WorkSpace <no-reply@workspace.local>'),
  S3_ENDPOINT: z.string().url().optional(),
  S3_REGION: z.string().min(1).default('us-east-1'),
  S3_BUCKET: z.string().min(1).default('workspace-attachments'),
  S3_ACCESS_KEY_ID: z.string().min(1).optional(),
  S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  AI_PROVIDER: z.enum(['auto', 'openai', 'anthropic', 'deterministic']).default('auto'),
  AI_API_KEY: z.string().min(1).optional(),
  AI_BASE_URL: z.string().url().optional(),
  AI_CHAT_MODEL: z.string().min(1).default('gpt-4o-mini'),
  AI_EMBEDDING_MODEL: z.string().min(1).default('text-embedding-3-small'),
  AI_DAILY_TOKEN_LIMIT: z.coerce.number().int().min(1000).max(50_000_000).default(250_000),
});

export type AppEnv = z.infer<typeof envSchema>;

/**
 * Validates environment configuration at startup so invalid or missing settings fail fast.
 */
export function loadEnv(rawEnv: Record<string, string | undefined> = process.env): AppEnv {
  const parsed = envSchema.safeParse(rawEnv);

  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }

  if (
    parsed.data.NODE_ENV === 'production' &&
    DEFAULT_DEV_SECRET_PREFIXES.some((prefix) => parsed.data.SESSION_SECRET.startsWith(prefix))
  ) {
    throw new Error(
      'Invalid environment configuration: SESSION_SECRET must not use a development placeholder in production',
    );
  }

  return parsed.data;
}

export const env: AppEnv = loadEnv();
