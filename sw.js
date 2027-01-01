/* ---------- sw: Padhai's service worker (works offline, opens the app from a notification) ---------- */
// The browser keeps this script and runs it beside the app. It keeps a copy of every app file,
// so Padhai opens with no internet. It always asks the network first, so a new version arrives
// as soon as you're online; the saved copy is only used when the network fails or is very slow.
// Only Padhai's own files and Google Fonts go through here: Supabase and Google calls never do.

// Change VERSION when this list changes. tests/unit/offline.test.js checks the list is complete.
const VERSION = '2027-01-05-1';
const APP_CACHE = `padhai-v2-app-${VERSION}`;
const FONT_CACHE = 'padhai-v2-fonts';
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'design/themes.css',
  'css/base.css',
  'css/components.css',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon.svg',
  'icons/maskable-512.png',
  'js/app.js',
  'js/auth.js',
  'js/backup.js',
  'js/blocks.js',
  'js/calendar.js',
  'js/cards.js',
  'js/chapters.js',
  'js/config.js',
  'js/dates.js',
  'js/features/account-ui.js',
  'js/features/add-menu.js',
  'js/features/banner.js',
  'js/features/block-editor.js',
  'js/features/breathe.js',
  'js/features/class-dialog.js',
  'js/features/cloud.js',
  'js/features/data-ui.js',
  'js/features/example.js',
  'js/features/explore-ui.js',
  'js/features/explore.js',
  'js/features/feedback.js',
  'js/features/focus-length.js',
  'js/features/focus.js',
  'js/features/gcal.js',
  'js/features/groups-ui.js',
  'js/features/groups.js',
  'js/features/habits-ui.js',
  'js/features/help-panel.js',
  'js/features/home-cards.js',
  'js/features/inline-edit.js',
  'js/features/install.js',
  'js/features/invite.js',
  'js/features/drafts.js',
  'js/features/whatsnew-ui.js',
  'js/features/library.js',
  'js/features/marks-ui.js',
  'js/features/news.js',
  'js/features/notify.js',
  'js/features/like-button.js',
  'js/features/materials-ui.js',
  'js/features/people-ui.js',
  'js/features/publish-ui.js',
  'js/features/reminders.js',
  'js/features/reorder.js',
  'js/features/scheme-editor.js',
  'js/features/search-ui.js',
  'js/features/setup-ui.js',
  'js/features/social-ui.js',
  'js/features/social.js',
  'js/features/sounds.js',
  'js/features/subject-card.js',
  'js/features/syllabus.js',
  'js/features/sync.js',
  'js/features/tasks-ui.js',
  'js/features/template-picker.js',
  'js/features/template-updates.js',
  'js/features/templates-ui.js',
  'js/features/terms.js',
  'js/features/theme-ui.js',
  'js/features/tour.js',
  'js/features/trash-ui.js',
  'js/features/trend-chart.js',
  'js/focus.js',
  'js/gcal.js',
  'js/groups.js',
  'js/invite.js',
  'js/drafts.js',
  'js/whatsnew.js',
  'js/habits.js',
  'js/icons.js',
  'js/ics.js',
  'js/marks.js',
  'js/materials.js',
  'js/notify.js',
  'js/order.js',
  'js/pages/books.js',
  'js/pages/calendar.js',
  'js/pages/coming.js',
  'js/pages/exams.js',
  'js/pages/flashcards.js',
  'js/pages/friend.js',
  'js/pages/friends.js',
  'js/pages/goals.js',
  'js/pages/group.js',
  'js/pages/groups.js',
  'js/pages/help.js',
  'js/pages/home.js',
  'js/pages/journal.js',
  'js/pages/note.js',
  'js/pages/notes.js',
  'js/pages/reports.js',
  'js/pages/resources.js',
  'js/pages/settings.js',
  'js/pages/sharing.js',
  'js/pages/subject.js',
  'js/pages/subjects.js',
  'js/pages/syllabus.js',
  'js/pages/tasks.js',
  'js/pages/templates.js',
  'js/pages/timetable.js',
  'js/pages/topic.js',
  'js/redraw.js',
  'js/reminders.js',
  'js/reports.js',
  'js/search.js',
  'js/setup.js',
  'js/shell.js',
  'js/social.js',
  'js/starter-ca.js',
  'js/starter-cbse.js',
  'js/starter-gate.js',
  'js/starter-templates.js',
  'js/store.js',
  'js/sync.js',
  'js/tasks.js',
  'js/template-updates.js',
  'js/templates.js',
  'js/theme.js',
  'js/timetable.js',
  'js/trash.js',
  'js/ui.js',
];
// A slow network (one bar of signal) falls back to the saved copy after this long
const SLOW_MS = 5000;

self.addEventListener('install', event => {
  event.waitUntil(
    caches
      .open(APP_CACHE)
      // 'reload' skips the browser's own cache, so the saved copy is the newest
      .then(cache => cache.addAll(FILES.map(file => new Request(file, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches
      .keys()
      .then(names => Promise.all(names.filter(name => name.startsWith('padhai-v2-app-') && name !== APP_CACHE).map(name => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

const isFont = url => url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';

/** Network first; keep a copy of what came back; the saved copy if the network fails or stalls. */
const networkFirst = async (request, fallbackUrl) => {
  const cache = await caches.open(APP_CACHE);
  const saved = () => cache.match(request, { ignoreSearch: true }).then(hit => hit ?? (fallbackUrl ? cache.match(fallbackUrl) : undefined));
  const fromNetwork = fetch(request).then(response => {
    if (response.ok && response.type === 'basic') cache.put(request, response.clone()).catch(() => {});
    return response;
  });
  const stalled = new Promise(resolve => setTimeout(resolve, SLOW_MS)).then(saved);
  try {
    // Whichever comes first: the network, or (after SLOW_MS) a saved copy if there is one
    const first = await Promise.race([fromNetwork, stalled.then(hit => hit ?? fromNetwork)]);
    return first;
  } catch {
    const hit = await saved();
    if (hit) return hit;
    throw new Error('offline and not saved');
  }
};

/** Fonts never change at an address, so a saved copy is used first. */
const cacheFirst = async request => {
  const cache = await caches.open(FONT_CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok || response.type === 'opaque') cache.put(request, response.clone()).catch(() => {});
  return response;
};

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (isFont(url)) return event.respondWith(cacheFirst(request));
  if (url.origin !== self.location.origin) return;
  // Pages (the address bar) fall back to the saved app page, whatever the path
  event.respondWith(networkFirst(request, request.mode === 'navigate' ? 'index.html' : null));
});

// A notification from Padhai opens it (or brings an open window forward) at the right page
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url ?? './', self.registration.scope).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windows => {
      const open = windows.find(client => client.url.startsWith(self.registration.scope));
      if (!open) return self.clients.openWindow(target);
      // An open Padhai changes page itself (js/features/install.js), without reloading
      open.postMessage({ type: 'padhai-open', hash: new URL(target).hash });
      return open.focus();
    }),
  );
});
