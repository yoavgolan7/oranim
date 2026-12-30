// Runs in the background on the phone and shows the notifications.
// The message that wakes it is empty, so it asks the server what to show.
const API_URL = new URL(location).searchParams.get('api');

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('push', event => event.waitUntil(notify()));

async function notify() {
  let fresh = true;
  let notices = [];
  try {
    const { endpoint } = await self.registration.pushManager.getSubscription();
    const reply = await fetch(API_URL, { method: 'POST', body: JSON.stringify({ name: 'notices', args: [endpoint] }), signal: AbortSignal.timeout(15000) });
    ({ fresh, notices } = (await reply.json()).result);
  } catch (e) {} // no connection: the general text below
  if (!notices.length) notices = [{ kind: 'general', text: 'יש עדכון חדש ב־Oranim' }];
  // The same kind replaces the one already on screen, and makes a sound again only when it is new.
  await Promise.all(notices.map(({ kind, text }) =>
    self.registration.showNotification(text, { tag: kind, renotify: fresh, icon: 'icon-192.png', lang: 'he', dir: 'rtl' })));
}

// Someone left the app while a change was being saved. The same change is sent again with the same id, so it still counts
// once, and a notification says how it ended. General texts only, because phones show them while locked.
self.addEventListener('message', event => event.waitUntil(finishSaving(event.data)));

async function finishSaving({ token, action, args, id }) {
  let text = 'לא ברור אם השינוי האחרון נשמר. צריך לפתוח את Oranim.';
  for (let turn = 0; turn < 2; turn++) {
    try {
      const reply = await fetch(API_URL, { method: 'POST', body: JSON.stringify({ name: 'api', args: [token, action, args, id] }), signal: AbortSignal.timeout(45000) });
      text = (await reply.json()).error ? 'השינוי האחרון לא נשמר. כדאי לפתוח את Oranim ולבדוק.' : 'השינוי האחרון ב־Oranim נשמר';
      break;
    } catch (e) {}
  }
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  if (windows.some(w => w.visibilityState === 'visible')) return; // back in the app, which shows it there
  await self.registration.showNotification(text, { tag: 'save', renotify: true, icon: 'icon-192.png', lang: 'he', dir: 'rtl' });
}

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(event.notification.tag === 'save' ? openApp() : openChores());
});

async function openApp() {
  const [open] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  return open ? open.focus() : self.clients.openWindow('./');
}

async function openChores() {
  const [open] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  if (!open) return self.clients.openWindow('./#chores');
  open.postMessage('chores');
  return open.focus();
}
