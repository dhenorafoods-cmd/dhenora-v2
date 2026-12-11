/* DHENORA service worker: browser push notifications only (no caching, so it can never serve stale pages). */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { title: 'Dhenora', body: event.data ? event.data.text() : '' }; }
  const title = d.title || 'Dhenora';
  event.waitUntil(self.registration.showNotification(title, {
    body: d.body || '',
    icon: '/assets/pwa-icon-192.png',
    badge: '/assets/favicon-32.png',
    tag: d.id || undefined,
    data: { url: d.url || '/' }
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) {
      if (c.url.startsWith(self.location.origin) && 'focus' in c) { if ('navigate' in c) c.navigate(target); return c.focus(); }
    }
    return self.clients.openWindow(target);
  }));
});
