self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data?.json() || {};
  } catch {}
  const request = Number.isSafeInteger(message.request) ? message.request : null;
  const planId = Number.isSafeInteger(message.planId) ? message.planId : null;
  const listingId = Number.isSafeInteger(message.listingId) ? message.listingId : null;
  const academicId = Number.isSafeInteger(message.academicId) ? message.academicId : null;
  const lifeId = Number.isSafeInteger(message.lifeId) ? message.lifeId : null;
  event.waitUntil(
    self.registration.showNotification(message.title || 'CampusHelp', {
      body: message.body || 'You have a new campus update.',
      icon: '/assets/icon192.png',
      tag: lifeId
        ? 'campus-life-' + lifeId
        : academicId
          ? 'campus-study-' + academicId
          : listingId
            ? 'campus-listing-' + listingId
            : planId
              ? 'campus-group-' + planId
              : request
                ? 'campus-request-' + request
                : 'campus-test',
      renotify: true,
      data: { request, planId, listingId, academicId, lifeId },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const request = event.notification.data?.request;
  const planId = event.notification.data?.planId;
  const listingId = event.notification.data?.listingId;
  const academicId = event.notification.data?.academicId;
  const lifeId = event.notification.data?.lifeId;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const page = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (page) {
        await page.focus();
        page.postMessage({ request, planId, listingId, academicId, lifeId });
      } else {
        await self.clients.openWindow(
          lifeId
            ? '/?life=' + lifeId
            : academicId
              ? '/?academic=' + academicId
              : listingId
                ? '/?listing=' + listingId
                : planId
                  ? '/?group=' + planId
                  : request
                    ? '/?request=' + request
                    : '/',
        );
      }
    })(),
  );
});
