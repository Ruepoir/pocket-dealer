/* Only for notifications: nothing is cached, so the app always loads fresh. */
self.addEventListener('push', e => {
  let m = {};
  try { m = e.data.json(); } catch (err) { /* empty */ }
  e.waitUntil(self.registration.showNotification(m.title || 'Emerald Table', { body: m.body || '', icon: 'icon.png', tag: m.tag || 'emerald' }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(open => open.length ? open[0].focus() : clients.openWindow('index.html')));
});
