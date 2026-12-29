import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { env, UPLOAD_DIR } from '../config/env.js';
import { ApiError } from './error.js';

const ALLOWED = /\.(png|jpe?g|gif|webp|svg|pdf|docx?|xlsx?|csv|pptx?|txt|zip|rar|fig|psd|ai|mp4|mov)$/i;

// With a Vercel Blob token, files are held in memory and then sent to Blob (Vercel's disk is read-only).
// Otherwise they are written to server/uploads as before.
export const useBlob = Boolean(env.blobToken);

export const newFileName = (originalname) =>
  `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${path.extname(originalname).toLowerCase()}`;

let storage;
if (useBlob) {
  storage = multer.memoryStorage();
} else {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
    filename: (_req, file, cb) => cb(null, newFileName(file.originalname)),
  });
}

export const upload = multer({
  storage,
  // Vercel functions accept request bodies up to 4.5 MB
  limits: { fileSize: (useBlob ? 4 : 15) * 1024 * 1024, files: 10 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED.test(file.originalname)) return cb(new ApiError(400, `File type not allowed: ${file.originalname}`));
    cb(null, true);
  },
});
