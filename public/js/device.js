export const pushSupported = Boolean(
  window.isSecureContext &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window,
);
export const onIOS =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const needsInstall =
  onIOS && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches;

export async function worker() {
  await navigator.serviceWorker.register('/sw.js');
  return navigator.serviceWorker.ready;
}
export async function subscribe(api, user, key) {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted')
    throw Error('Allow notifications in your browser’s site settings, then try again.');
  const registration = await worker();
  const manager = registration.pushManager;
  const bytes = Uint8Array.from(atob(key.replaceAll('-', '+').replaceAll('_', '/') + '='), (c) =>
    c.charCodeAt(0),
  );
  let sub = await manager.getSubscription();
  if (sub && String(new Uint8Array(sub.options.applicationServerKey)) !== String(bytes)) {
    await sub.unsubscribe();
    sub = null;
  }
  if (!sub) {
    let timer;
    try {
      sub = await Promise.race([
        manager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes }),
        new Promise((_, reject) => {
          timer = setTimeout(
            () =>
              reject(
                Error(
                  'Push registration timed out. Check your connection and browser settings, then try again.',
                ),
              ),
            60000,
          );
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }
  await api('push', { user, subscription: sub.toJSON() });
}
export async function unsubscribe(api, user) {
  await api('push', { user, disable: true });
  if (!pushSupported) return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  await sub?.unsubscribe();
}

export function locate() {
  if (!navigator.geolocation || !window.isSecureContext)
    throw Error('GPS needs HTTPS or a local preview and a device with location support.');
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const { latitude, longitude, accuracy } = coords;
        resolve({ latitude, longitude, accuracy });
      },
      (e) => {
        const message =
          e.code === 1
            ? 'Location access is blocked. Allow it in your device and browser settings or choose a landmark.'
            : 'Couldn’t get a location fix. Try again outdoors or choose a landmark.';
        reject(Object.assign(Error(message), { denied: e.code === 1 }));
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  });
}
