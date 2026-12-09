import 'dotenv/config';
import { z } from 'zod';

const bool = z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1');

const optionalUrl = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() !== '' ? v.trim() : undefined))
  .pipe(z.string().url().optional());

const secret = z.string().min(32, 'must be at least 32 characters');

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  API_VERSION: z.string().default('v1'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(process.env.NODE_ENV === 'production' ? 1 : 0),
  BODY_LIMIT: z.string().default('100kb'),

  DATABASE_URL: z.string().min(1),
  DIRECT_DATABASE_URL: optionalUrl,
  CORS_ORIGIN: z
    .string()
    .default('http://localhost:5173,http://localhost:5174,http://localhost:8080,http://127.0.0.1:5173,http://127.0.0.1:5174,http://127.0.0.1:8080')
    .transform((v) =>
      v
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),

  JWT_ACCESS_SECRET: secret,
  JWT_REFRESH_SECRET: secret,
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),

  EMAIL_PROVIDER: z.enum(['console', 'resend']).default('console'),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default('CityPulse <onboarding@resend.dev>'),
  CONTACT_EMAIL: z.string().trim().optional().transform((v) => (v ? v : undefined)).pipe(z.string().email().optional()),
  VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  VAPID_SUBJECT: z.string().default('mailto:security@citypulse.ai'),

  STORAGE_PROVIDER: z.enum(['local', 'supabase']).default('local'),
  LOCAL_UPLOAD_DIR: z.string().default('./uploads'),
  SUPABASE_URL: optionalUrl,
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  SUPABASE_STORAGE_BUCKET: z.string().default('citypulse-evidence'),
  MEDIA_URL_SECRET: secret,
  MEDIA_URL_TTL_SECONDS: z.coerce.number().int().min(30).max(86_400).default(900),
  MAX_IMAGE_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .default(8 * 1024 * 1024),
  MAX_AUDIO_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .default(10 * 1024 * 1024),
  MAX_FILES_PER_REQUEST: z.coerce.number().int().min(1).max(10).default(5),
  STRIP_IMAGE_METADATA: bool.default(true),

  AI_PROVIDER: z.enum(['disabled', 'fixture', 'http']).default('disabled'),
  AI_SERVICE_URL: optionalUrl,
  AI_SERVICE_API_KEY: z.string().optional(),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(100).max(120_000).default(15_000),
  AI_MAX_RETRIES: z.coerce.number().int().min(0).max(3).default(1),
  AI_LOW_CONFIDENCE_THRESHOLD: z.coerce.number().min(0).max(1).default(0.6),

  DUPLICATE_RADIUS_METRES: z.coerce.number().min(1).max(5_000).default(100),
  DUPLICATE_WINDOW_DAYS: z.coerce.number().int().min(1).max(365).default(30),
});

export type Env = z.infer<typeof EnvSchema>;

function loadEnv(): Env {
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    // Never print values: they may be secrets.
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  const env = parsed.data;
  if (env.AI_PROVIDER === 'http' && !env.AI_SERVICE_URL) {
    throw new Error('Invalid environment configuration: AI_SERVICE_URL is required when AI_PROVIDER=http');
  }
  if (env.STORAGE_PROVIDER === 'supabase' && (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY)) {
    throw new Error('Invalid environment configuration: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required when STORAGE_PROVIDER=supabase');
  }
  if (env.EMAIL_PROVIDER === 'resend' && !env.RESEND_API_KEY) {
    throw new Error('Invalid environment configuration: RESEND_API_KEY is required when EMAIL_PROVIDER=resend');
  }
  if (env.NODE_ENV === 'production' && env.CORS_ORIGIN.includes('*')) {
    throw new Error('Invalid environment configuration: wildcard CORS_ORIGIN is not allowed in production');
  }
  if (env.NODE_ENV === 'production' && env.TRUST_PROXY === 0) {
    throw new Error('Invalid environment configuration: set TRUST_PROXY to the exact reverse-proxy hop count in production');
  }
  return env;
}

export const env: Env = loadEnv();
export const isProduction = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';
