import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { UPLOAD_DIR } from '../config/env.js';
import { ApiError } from './error.js';

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED = /\.(png|jpe?g|gif|webp|svg|pdf|docx?|xlsx?|csv|pptx?|txt|zip|rar|fig|psd|ai|mp4|mov)$/i;

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`);
  },
});

export const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024, files: 10 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED.test(file.originalname)) return cb(new ApiError(400, `File type not allowed: ${file.originalname}`));
    cb(null, true);
  },
});
