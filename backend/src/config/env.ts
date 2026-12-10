import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';

function requireSecretInProd(name: string, devFallback: string): string {
  const val = process.env[name];
  if (val && val.trim()) return val.trim();
  if (isProd) {
    throw new Error(`Missing required production environment variable: ${name}`);
  }
  return devFallback;
}

export const env = {
  nodeEnv,
  isProd,
  port: Number(process.env.PORT || 4000),
  apiBaseUrl: process.env.API_BASE_URL || 'http://localhost:4000',

  dbDriver: (process.env.DB_DRIVER || (process.env.DATABASE_URL ? 'pg' : 'pglite')) as 'pg' | 'pglite',
  databaseUrl: process.env.DATABASE_URL || '',
  databaseSsl: process.env.DATABASE_SSL === 'true',
  pgliteDataDir: process.env.PGLITE_DATA_DIR || path.resolve(__dirname, '../../data/pglite'),

  sessionSecret: requireSecretInProd('SESSION_SECRET', 'dev-gurukulsetu-session-secret'),
  signedUrlSecret: requireSecretInProd('SIGNED_URL_SECRET', 'dev-gurukulsetu-signed-url-secret'),
  cookieDomain: process.env.COOKIE_DOMAIN || '',
  cookieSameSite: (process.env.COOKIE_SAME_SITE || 'lax') as 'lax' | 'strict' | 'none',
  secureCookies: process.env.SECURE_COOKIES === 'true',

  adminInitialUsername: process.env.ADMIN_INITIAL_USERNAME || '',
  adminInitialPassword: process.env.ADMIN_INITIAL_PASSWORD || '',
  adminInitialEmail: process.env.ADMIN_INITIAL_EMAIL || 'admin@gurukulsetu.com',
  adminInitialName: process.env.ADMIN_INITIAL_NAME || 'GurukulSetu Super Admin',

  adminAppUrl: process.env.ADMIN_APP_URL || 'http://localhost:5174',
  studentAppUrl: process.env.STUDENT_APP_URL || 'http://localhost:5173',
  publicVerifyBaseUrl: process.env.PUBLIC_VERIFY_BASE_URL || 'http://localhost:5173',

  storageDriver: (process.env.STORAGE_DRIVER || 'local') as 'local' | 's3',
  localStorageDir: process.env.LOCAL_STORAGE_DIR || path.resolve(__dirname, '../../storage'),
  s3Bucket: process.env.S3_BUCKET || 'gurukulsetu-media',
  s3Region: process.env.S3_REGION || 'ap-south-1',
  s3Endpoint: process.env.S3_ENDPOINT || '',
  s3AccessKeyId: process.env.S3_ACCESS_KEY_ID || '',
  s3SecretAccessKey: process.env.S3_SECRET_ACCESS_KEY || '',
  s3ForcePathStyle: process.env.S3_FORCE_PATH_STYLE !== 'false',

  emailDriver: (process.env.EMAIL_DRIVER || 'console') as 'console' | 'smtp',
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: Number(process.env.SMTP_PORT || 587),
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  smtpFrom: process.env.SMTP_FROM || 'GurukulSetu <no-reply@gurukulsetu.com>',
};
