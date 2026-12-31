import crypto from 'crypto';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { ApiError } from '../middleware/error.js';

/**
 * Stops password guessing. Counts are kept in the database, because on Vercel several copies of
 * the server run at once. IP addresses are stored only as a keyed hash, and entries delete themselves.
 */
const MIN = 60_000;
const DAY = 24 * 60 * MIN;
export const LIMITS = {
  address: { max: 40, ms: 15 * MIN }, // one internet connection, all accounts together
  pair: { max: 8, ms: 15 * MIN }, // one connection on one account
  account: { max: 30, ms: DAY }, // one account from connections it never signed in from
  password: { max: 10, ms: 60 * MIN }, // "current password" while changing it
};

let indexed = false;
function table() {
  const c = mongoose.connection.db.collection('login_guard');
  if (!indexed) {
    indexed = true;
    c.createIndex({ expireAt: 1 }, { expireAfterSeconds: 0 }).catch(() => { indexed = false; });
  }
  return c;
}
const id = (kind, ...parts) => `${kind}:${crypto.createHmac('sha256', env.jwtSecret).update(parts.map(String).join('|')).digest('hex').slice(0, 40)}`;

/** Count one attempt and return the total. Counted before the password is checked, so many attempts at once do not slip through. */
async function count(_id, ms) {
  const now = new Date();
  const live = { $gt: ['$expireAt', now] };
  const doc = await table().findOneAndUpdate(
    { _id },
    [{ $set: { n: { $cond: [live, { $add: ['$n', 1] }, 1] }, expireAt: { $cond: [live, '$expireAt', new Date(now.getTime() + ms)] } } }],
    { upsert: true, returnDocument: 'after' }
  );
  return doc.n;
}

/** Call before checking a password. `account` is the user id, or what was typed when there is no such user. */
export async function beforeLogin(ip, account, { onLocked } = {}) {
  const known = await table().findOne({ _id: id('known', account, ip), expireAt: { $gt: new Date() } });
  const [address, pair, total] = await Promise.all([
    count(id('address', ip), LIMITS.address.ms),
    count(id('pair', account, ip), LIMITS.pair.ms),
    known ? 0 : count(id('account', account), LIMITS.account.ms),
  ]);
  if (pair === LIMITS.pair.max + 1 || total === LIMITS.account.max + 1) onLocked?.();
  if (address > LIMITS.address.max || pair > LIMITS.pair.max) throw new ApiError(429, 'Too many sign-in attempts. Try again in 15 minutes.');
  // The real owner still gets in from a connection they used before.
  if (total > LIMITS.account.max) throw new ApiError(429, 'This account is locked for a while because of too many wrong passwords. Use your usual internet connection, or try again tomorrow.');
}

/** The password was right: forget the failed attempts and remember this connection for 90 days. */
export async function afterLogin(ip, account) {
  const known = id('known', account, ip);
  const wasKnown = await table().findOne({ _id: known });
  await Promise.all([
    table().deleteOne({ _id: id('pair', account, ip) }),
    table().updateOne({ _id: id('address', ip) }, { $inc: { n: -1 } }),
    wasKnown ? null : table().updateOne({ _id: id('account', account), n: { $gt: 0 } }, { $inc: { n: -1 } }),
    table().updateOne({ _id: known }, { $set: { expireAt: new Date(Date.now() + 90 * DAY) } }, { upsert: true }),
  ]);
}

export async function beforePasswordChange(userId) {
  if ((await count(id('password', userId), LIMITS.password.ms)) > LIMITS.password.max) throw new ApiError(429, 'Too many attempts. Try again in an hour.');
}
