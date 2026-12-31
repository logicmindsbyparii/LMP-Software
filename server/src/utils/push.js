import mongoose from 'mongoose';
import * as webpush from 'web-push';
import { PushDevice } from '../models/index.js';

const SUBJECT = 'https://lmp-software.logicmindsbyparii.com';
let keys = null;

/** This app's push identity. Made once and kept in the database, so it is never in the code. */
async function pushKeys() {
  if (keys) return keys;
  const settings = mongoose.connection.db.collection('app_settings');
  let doc = await settings.findOne({ _id: 'push-keys' });
  if (!doc) {
    await settings.updateOne({ _id: 'push-keys' }, { $setOnInsert: webpush.generateVAPIDKeys() }, { upsert: true }).catch((e) => {
      if (e.code !== 11000) throw e; // another server made them at the same moment
    });
    doc = await settings.findOne({ _id: 'push-keys' });
  }
  keys = { publicKey: doc.publicKey, privateKey: doc.privateKey };
  return keys;
}

export const publicKey = async () => (await pushKeys()).publicKey;

// Only the browsers' own push services: the server must never call an address someone made up.
const SERVICES = [/^fcm\.googleapis\.com$/, /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/, /^([a-z0-9-]+\.)*notify\.windows\.com$/, /^([a-z0-9-]+\.)*push\.apple\.com$/];
export function validEndpoint(endpoint) {
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && !u.port && SERVICES.some((s) => s.test(u.hostname));
  } catch {
    return false;
  }
}

/** Show a notification on every device where this person turned them on. Never throws. Returns how many were reached. */
export async function pushToUser(userId, { title, message, link, tag }) {
  try {
    const devices = await PushDevice.find({ user: userId }).lean();
    if (!devices.length) return 0;
    const vapidDetails = { subject: SUBJECT, ...(await pushKeys()) };
    const payload = JSON.stringify({ title, body: message || '', link: link || '/notifications', tag });
    const sent = await Promise.all(devices.map(async (d) => {
      try {
        await webpush.sendNotification({ endpoint: d.endpoint, keys: d.keys }, payload, { vapidDetails, TTL: 12 * 3600, urgency: 'high', timeout: 8000 });
        return 1;
      } catch (e) {
        if ([404, 410].includes(e.statusCode)) await PushDevice.deleteOne({ _id: d._id }); // turned off or uninstalled
        else console.error('[push]', e.statusCode || '', e.message);
        return 0;
      }
    }));
    return sent.reduce((a, b) => a + b, 0);
  } catch (e) {
    console.error('[push]', e.message);
    return 0;
  }
}
