import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '../..');

dotenv.config({ path: path.join(backendRoot, '.env') });

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  CLIENT_URL: z.string().default('http://localhost:5173'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters').default('railconnect_dev_jwt_secret_change_in_prod'),
  JWT_EXPIRES_IN: z.string().default('24h'),

  DB_HOST: z.string().min(1).default('localhost'),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(3306),
  DB_USER: z.string().min(1).default('railconnect_user'),
  DB_PASSWORD: z.string().default(''),
  DB_NAME: z.string().min(1).default('railconnect_db'),
  DB_CONNECTION_LIMIT: z.coerce.number().int().min(1).max(100).default(10),
  DB_CONNECT_TIMEOUT_MS: z.coerce.number().int().min(1000).default(10000),
  DB_QUERY_TIMEOUT_MS: z.coerce.number().int().min(1000).default(15000),

  DB_ADMIN_USER: z.string().optional(),
  DB_ADMIN_PASSWORD: z.string().optional(),

  SQL_MAX_ROWS: z.coerce.number().int().min(1).max(1000).default(200),
  SQL_QUERY_TIMEOUT_MS: z.coerce.number().int().min(500).max(30000).default(5000),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const formatted = parsed.error.issues
    .map((i) => `${i.path.join('.')}: ${i.message}`)
    .join('; ');
  throw new Error(`Environment configuration invalid: ${formatted}`);
}

export const env = {
  ...parsed.data,
  backendRoot,
};
