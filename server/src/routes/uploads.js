import { Router } from 'express';
import { upload, useBlob, newFileName } from '../middleware/upload.js';
import { ApiError } from '../middleware/error.js';

const router = Router();

router.post('/', upload.array('files', 10), async (req, res) => {
  if (!req.files?.length) throw new ApiError(400, 'No file received');
  let urls;
  if (useBlob) {
    const { put } = await import('@vercel/blob');
    // The type follows from the checked file ending, not from what the sender claims.
    urls = await Promise.all(
      req.files.map((f) => put(`uploads/${newFileName(f.originalname)}`, f.buffer, { access: 'public' }).then((b) => b.url))
    );
  } else {
    urls = req.files.map((f) => `/uploads/${f.filename}`);
  }
  res.status(201).json(
    req.files.map((f, i) => ({ name: f.originalname, url: urls[i], size: f.size, mime: f.mimetype, uploadedBy: req.user._id }))
  );
});

export default router;
