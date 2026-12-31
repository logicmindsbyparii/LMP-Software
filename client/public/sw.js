// Shows notifications on the computer or phone, also when the app is closed. It does not store pages.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let n = {};
  try {
    n = e.data.json();
  } catch {
    // show the plain version below
  }
  // Pages that are open refresh right away, so a new task shows at once.
  const refresh = self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((tabs) => tabs.forEach((t) => t.postMessage({ refresh: true })));
  e.waitUntil(Promise.all([
    refresh,
    self.registration.showNotification(n.title || 'Logic Minds', {
      body: n.body || '',
      icon: '/icon-192.png',
      tag: n.tag,
      renotify: !!n.tag,
      data: { link: n.link || '/notifications' },
    }),
  ]));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.link || '/', self.location.origin);
  if (url.origin !== self.location.origin) return;
  e.waitUntil(
    (async () => {
      const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const tab = tabs[0];
      if (!tab) return self.clients.openWindow(url.href);
      await tab.focus();
      tab.postMessage({ open: url.pathname + url.search });
    })()
  );
});
