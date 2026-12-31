import { Router } from 'express';
import { PushDevice } from '../models/index.js';
import { ApiError } from '../middleware/error.js';
import { publicKey, pushToUser, validEndpoint } from '../utils/push.js';

const router = Router();

router.get('/key', async (_req, res) => res.json({ key: await publicKey() }));

// A device belongs to whoever is signed in on it now.
router.post('/subscribe', async (req, res) => {
  const { endpoint, keys } = req.body;
  if (typeof endpoint !== 'string' || endpoint.length > 2000 || !validEndpoint(endpoint) || typeof keys?.p256dh !== 'string' || typeof keys?.auth !== 'string') {
    throw new ApiError(400, 'This browser sent an unknown notification address');
  }
  await PushDevice.updateOne({ endpoint }, { $set: { user: req.user._id, keys: { p256dh: keys.p256dh, auth: keys.auth } } }, { upsert: true });
  res.status(201).json({ message: 'Notifications are on' });
});

router.post('/unsubscribe', async (req, res) => {
  await PushDevice.deleteOne({ endpoint: String(req.body.endpoint || ''), user: req.user._id });
  res.json({ message: 'Notifications are off' });
});

router.post('/test', async (req, res) => {
  const reached = await pushToUser(req.user._id, { title: 'Notifications are working', message: 'You will see check-ins, tasks and updates here.', link: '/notifications', tag: 'test' });
  if (!reached) throw new ApiError(400, 'No device could be reached. Turn notifications off and on again.');
  res.json({ reached });
});

export default router;
