import { Router } from 'express';
import { upload } from '../middleware/upload.js';
import { ApiError } from '../middleware/error.js';

const router = Router();

router.post('/', upload.array('files', 10), (req, res) => {
  if (!req.files?.length) throw new ApiError(400, 'No file received');
  res.status(201).json(
    req.files.map((f) => ({ name: f.originalname, url: `/uploads/${f.filename}`, size: f.size, mime: f.mimetype, uploadedBy: req.user._id }))
  );
});

export default router;
