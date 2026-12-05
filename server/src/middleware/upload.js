import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { env } from '../config/env.js';

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

const imageStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const folder = path.join(env.uploadsDir, req.uploadSubdir || 'misc');
    ensureDir(folder);
    cb(null, folder);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.png';
    const unique = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
    cb(null, unique);
  },
});

const allowedImageMimes = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/svg+xml',
]);

export const uploadImage = multer({
  storage: imageStorage,
  limits: { fileSize: env.uploadMaxBytes },
  fileFilter: (req, file, cb) => {
    if (!allowedImageMimes.has(file.mimetype)) {
      return cb(new Error('Only PNG, JPG, WEBP, or SVG images are allowed.'));
    }
    cb(null, true);
  },
});

export const uploadSpreadsheet = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.uploadMaxBytes },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!['.csv', '.xlsx', '.xls'].includes(ext)) {
      return cb(new Error('Only .csv, .xlsx, or .xls attendance export files are allowed.'));
    }
    cb(null, true);
  },
});
