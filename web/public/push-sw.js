/*
 * Nearby-food alerts, imported by the service worker that Workbox builds
 * (vite.config.ts, workbox.importScripts). Shows the alert; a tap opens the
 * listing in the open app window, or a new one. Only our own pages are
 * opened: the address comes from our server, but is checked anyway.
 */
function ownPage(raw) {
  return typeof raw === 'string' && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/discover';
}

self.addEventListener('push', function (event) {
  var message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch (e) {
    message = {};
  }
  event.waitUntil(
    self.registration.showNotification(message.title || 'Annapurna', {
      body: message.body || '',
      icon: '/pwa-192.png',
      badge: '/favicon-64.png',
      tag: message.tag || 'annapurna',
      data: { url: ownPage(message.url) },
    })
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var url = new URL(ownPage(event.notification.data && event.notification.data.url), self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (windows) {
      for (var i = 0; i < windows.length; i += 1) {
        var client = windows[i];
        if (new URL(client.url).origin === self.location.origin && 'focus' in client) {
          return client
            .focus()
            .then(function (focused) {
              return focused && 'navigate' in focused ? focused.navigate(url) : focused;
            })
            .catch(function () {
              // A window this worker does not control yet cannot be steered: open one.
              return self.clients.openWindow(url);
            });
        }
      }
      return self.clients.openWindow(url);
    })
  );
});
