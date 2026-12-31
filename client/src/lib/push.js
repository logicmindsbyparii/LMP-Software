import { api } from '../api/client';

const WANTED = 'push_on'; // turned on for this device; signing out keeps it, so signing in switches it back on
const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;

/** 'on' | 'off' | 'ask' | 'blocked' | 'install' (iPhone: only from the Home Screen app) | 'unsupported' */
export async function pushState() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return isIos && !installed ? 'install' : 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  if (Notification.permission === 'default') return 'ask';
  const reg = await navigator.serviceWorker.getRegistration('/');
  return (await reg?.pushManager.getSubscription()) ? 'on' : 'off';
}

const bytes = (key) => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const same = (a, b) => a && a.byteLength === b.byteLength && new Uint8Array(a).every((x, i) => x === b[i]);

async function subscribe() {
  await navigator.serviceWorker.register('/sw.js');
  const reg = await navigator.serviceWorker.ready;
  const key = bytes((await api.get('/push/key')).data.key);
  let sub = await reg.pushManager.getSubscription();
  if (sub && !same(sub.options?.applicationServerKey, key)) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await api.post('/push/subscribe', sub.toJSON());
}

/** Ask the browser (must follow a click) and turn notifications on for this device. */
export async function turnOnPush() {
  if ((await Notification.requestPermission()) !== 'granted') return pushState();
  await subscribe();
  localStorage.setItem(WANTED, '1');
  return 'on';
}

/** After signing in: this device now belongs to the person signed in. */
export async function syncPush() {
  if (localStorage.getItem(WANTED) && ['on', 'off'].includes(await pushState())) await subscribe();
}

/** Stop on this device. Called before signing out, so the next person does not get these. */
export async function turnOffPush({ forGood = false } = {}) {
  if (forGood) localStorage.removeItem(WANTED);
  const reg = await navigator.serviceWorker?.getRegistration('/');
  const sub = await reg?.pushManager?.getSubscription();
  if (!sub) return;
  await Promise.allSettled([api.post('/push/unsubscribe', { endpoint: sub.endpoint }), sub.unsubscribe()]);
}
