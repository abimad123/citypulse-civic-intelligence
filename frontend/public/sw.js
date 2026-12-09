self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data?.text() || '' }; }
  event.waitUntil(self.registration.showNotification(data.title || 'CityPulse update', {
    body: data.body || 'A ticket has a new update.',
    icon: '/citypulse-192.svg',
    badge: '/citypulse-192.svg',
    data: { url: data.url || '/' },
    tag: data.tag || 'citypulse-update',
    renotify: true
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
    const client = clients.find((item) => item.url.startsWith(self.location.origin));
    return client ? client.navigate(url).then(() => client.focus()) : self.clients.openWindow(url);
  }));
});
