/* ---------- news: cheers and nudges for the bell ---------- */
// When you're signed in, Padhai asks for your cheers and nudges when it starts, every 10 minutes
// while it's open, and when you come back to it. New ones count on the bell and show in the
// "Coming up soon" card; with notifications on, they also pop up while Padhai is in the
// background. What you've seen is about this device, so it lives in padhai-v2-news.
import { cloudReady, currentUser } from './cloud.js';
import { loadSocial, socialState } from './social.js';
import { groupsState, loadGroups } from './groups.js';
import { newestAt, newsItems } from '../notify.js';
import { showNotification } from './notify.js';

export const NEWS_KEY = 'padhai-v2-news';
const EVERY_MS = 10 * 60 * 1000;
const MAX_KEYS = 200;

let lastFetch = 0;

const readRecord = () => {
  const userId = currentUser()?.id ?? null;
  try {
    const record = JSON.parse(localStorage.getItem(NEWS_KEY));
    if (record?.userId === userId) {
      return {
        userId,
        seenAt: typeof record.seenAt === 'string' ? record.seenAt : null,
        popped: Array.isArray(record.popped) ? record.popped.filter(key => typeof key === 'string').slice(-MAX_KEYS) : [],
      };
    }
  } catch {
    // A damaged record means everything counts as new once
  }
  return { userId, seenAt: null, popped: [] };
};

const writeRecord = record => {
  try {
    localStorage.setItem(NEWS_KEY, JSON.stringify(record));
  } catch {
    // Storage blocked: the same news may count again next time
  }
};

/** Cheers and nudges you haven't seen on this device, newest first (none when signed out). */
export const unseenNews = () => {
  if (!currentUser()) return [];
  const social = socialState();
  const groups = groupsState();
  return newsItems({ cheers: social.userId === currentUser().id ? social.cheers ?? [] : [], pokes: groups.userId === currentUser().id ? groups.pokes ?? [] : [] }, readRecord().seenAt);
};

/** Count everything shown as seen (the card was opened and closed, or a link followed). */
export const markNewsSeen = items => {
  const newest = newestAt(items);
  if (!newest) return;
  const record = readRecord();
  if (record.seenAt && Date.parse(record.seenAt) >= Date.parse(newest)) return;
  writeRecord({ ...record, seenAt: newest });
  window.dispatchEvent(new Event('padhai:news'));
};

/** New news pops up as a notification while Padhai is in the background, once each. */
const popNew = items => {
  if (document.visibilityState === 'visible' && document.hasFocus()) return;
  const record = readRecord();
  const fresh = items.filter(item => !record.popped.includes(item.key));
  if (!fresh.length) return;
  writeRecord({ ...record, popped: [...record.popped, ...fresh.map(item => item.key)].slice(-MAX_KEYS) });
  for (const item of fresh.slice(0, 3)) showNotification({ title: 'Padhai', body: item.text, tag: item.key, url: item.url });
};

/** Ask the server for cheers and nudges. Exported for tests. */
export const refreshNews = async () => {
  if (!currentUser() || !cloudReady() || navigator.onLine === false) return;
  lastFetch = Date.now();
  await loadSocial({ force: true });
  if (socialState().profile) await loadGroups({ force: true });
  const items = unseenNews();
  popNew(items);
  window.dispatchEvent(new Event('padhai:news'));
};

/** Call once at start-up, after initSocial() and initGroups(). */
export const initNews = () => {
  const soon = () => setTimeout(() => refreshNews().catch(() => {}), 1500);
  soon();
  window.addEventListener('padhai:auth', () => {
    window.dispatchEvent(new Event('padhai:news'));
    soon();
  });
  setInterval(() => refreshNews().catch(() => {}), EVERY_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - lastFetch > EVERY_MS) refreshNews().catch(() => {});
  });
};
