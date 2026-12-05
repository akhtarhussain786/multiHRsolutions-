import crypto from 'crypto';
import { env } from '../config/env.js';

function deriveKey(passphrase, salt = 'multicompany-hr-salt-v1') {
  return crypto.scryptSync(passphrase, salt, 32);
}

/**
 * Encrypts a UTF-8 string or JSON-serializable payload using AES-256-GCM.
 */
export function encryptSecret(plainText, customSecret = env.backupEncryptionKey) {
  if (!plainText) return '';
  const iv = crypto.randomBytes(12);
  const key = deriveKey(customSecret);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(String(plainText), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypts a payload produced by encryptSecret.
 */
export function decryptSecret(cipherText, customSecret = env.backupEncryptionKey) {
  if (!cipherText || !cipherText.includes(':')) return '';
  const parts = cipherText.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted payload format');
  }
  const [ivHex, tagHex, dataHex] = parts;
  const iv = Buffer.from(ivHex, 'hex');
  const tag = Buffer.from(tagHex, 'hex');
  const data = Buffer.from(dataHex, 'hex');
  const key = deriveKey(customSecret);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

/**
 * Generates a cryptographically secure, unpredictable URL-safe token for ID verification.
 */
export function generateVerificationToken() {
  return crypto.randomBytes(24).toString('base64url');
}

/**
 * Masks sensitive identifiers on public QR verification pages.
 */
export function maskIdentifier(value, visibleEnd = 3) {
  if (!value) return 'N/A';
  const str = String(value).trim();
  if (str.length <= visibleEnd + 1) {
    return `${str[0] || '*'}***`;
  }
  const prefix = str.slice(0, 2);
  const suffix = str.slice(-visibleEnd);
  return `${prefix}${'*'.repeat(Math.max(3, str.length - prefix.length - suffix.length))}${suffix}`;
}

export function maskEmail(email) {
  if (!email || !email.includes('@')) return 'Hidden';
  const [local, domain] = email.split('@');
  const maskedLocal = local.length <= 2 ? `${local[0] || '*'}*` : `${local.slice(0, 2)}***`;
  return `${maskedLocal}@${domain}`;
}
