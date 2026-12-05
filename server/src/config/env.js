import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const isProd = process.env.NODE_ENV === 'production';

function requireProdEnv(name, devFallback = '') {
  const val = (process.env[name] || '').trim();
  if (val) return val;
  if (isProd) {
    throw new Error(`[Config] ${name} must be configured in production.`);
  }
  return devFallback;
}

function parseOrigins(...values) {
  const set = new Set();
  for (const val of values) {
    if (!val) continue;
    for (const part of String(val).split(',')) {
      const trimmed = part.trim().replace(/\/+$/, '');
      if (trimmed) set.add(trimmed);
    }
  }
  return Array.from(set);
}

const publicAppUrl = (process.env.PUBLIC_APP_URL || '').trim().replace(/\/+$/, '');
const publicApiUrl = (process.env.PUBLIC_API_URL || publicAppUrl).trim().replace(/\/+$/, '');
const clientOrigin = (process.env.CLIENT_ORIGIN || publicAppUrl).trim().replace(/\/+$/, '');

const jwtSecret = requireProdEnv('JWT_SECRET', 'dev_only_jwt_secret_not_for_production_use_32ch');
const backupEncryptionKey = requireProdEnv(
  'BACKUP_ENCRYPTION_KEY',
  'dev_only_backup_key_not_for_production_use_32ch'
);

if (isProd && (jwtSecret.length < 32 || jwtSecret.includes('dev_only') || jwtSecret.includes('replace_with'))) {
  throw new Error('[Config] JWT_SECRET must be a strong 32+ character secret in production.');
}
if (
  isProd &&
  (backupEncryptionKey.length < 32 ||
    backupEncryptionKey.includes('dev_only') ||
    backupEncryptionKey.includes('replace_with'))
) {
  throw new Error('[Config] BACKUP_ENCRYPTION_KEY must be a strong 32+ character secret in production.');
}

const rawMongoUri = (process.env.MONGODB_URI || process.env.MONGO_URI || '').trim();
if (!rawMongoUri && isProd) {
  throw new Error('[Config] MONGODB_URI (or MONGO_URI) must be configured in production.');
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  port: Number(process.env.PORT || 5000),
  mongodbUri: rawMongoUri || 'mongodb://127.0.0.1:27017/multicompany_hr',
  jwtSecret,
  backupEncryptionKey,
  sessionTimeoutMinutes: Number(process.env.SESSION_TIMEOUT_MINUTES || 60),
  clientOrigin,
  publicAppUrl,
  publicApiUrl,
  corsOrigins: parseOrigins(process.env.CORS_ORIGINS, clientOrigin, publicAppUrl, publicApiUrl),
  chromePath: process.env.CHROME_PATH || process.env.PUPPETEER_EXECUTABLE_PATH || '',
  uploadMaxBytes: Number(process.env.UPLOAD_MAX_MB || 5) * 1024 * 1024,
  uploadsDir: path.resolve(__dirname, '../../uploads'),
  generatedPdfDir: path.resolve(__dirname, '../../storage/pdfs'),
};
