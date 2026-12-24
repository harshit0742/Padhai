/* ---------- notify: reminder times and notifications on this device ---------- */
// While Padhai is open (even in a background tab, or installed and minimised), it checks every
// 15 seconds whether a task's reminder time has come. It always shows a toast when you're
// looking at Padhai, and a system notification when you turned them on in Settings.
// Notifications can't reach a phone where Padhai is fully closed: that would need a push server.
// Everything here is about this device, so it lives in its own localStorage keys.
import { S, onSave, subscribe } from '../store.js';
import { esc, toast } from '../ui.js';
import { dueReminders, passedOnSave, readNotified, reminderKey, reminderKeys, reminderText } from '../notify.js';
import { installMode } from './install.js';

export const NOTIFY_KEY = 'padhai-v2-notify';
export const NOTIFIED_KEY = 'padhai-v2-notified';
const CHECK_MS = 15_000;

const readJson = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const writeJson = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: at worst a reminder shows twice
  }
};

const supported = () => typeof window !== 'undefined' && 'Notification' in window;
const wantsOn = () => readJson(NOTIFY_KEY, {})?.on === true;

/** 'unsupported', 'ios' (add to Home Screen first), 'denied', 'on' or 'off'. */
export const notifyStatus = () => {
  if (!supported()) return installMode({ userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints ?? 0 }) === 'ios' ? 'ios' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return wantsOn() && Notification.permission === 'granted' ? 'on' : 'off';
};

const HINTS = {
  on: 'Reminder times on your tasks pop up on this device, even when Padhai is in the background.',
  off: 'Turn on to get a task’s reminder time as a notification when Padhai is in the background. Padhai needs to be open or installed; it can’t reach a phone where it’s fully closed.',
  denied: 'Your browser blocked notifications for Padhai. Allow them in the site settings (the icon next to the address), then turn this on.',
  ios: 'On iPhone and iPad, add Padhai to your Home Screen first (Share, then Add to Home Screen), then turn this on from there.',
  unsupported: 'This browser can’t show notifications. Reminders still show inside Padhai.',
};

/** Settings → Reminders: the switch and what it means. */
export const notifySetting = () => {
  const status = notifyStatus();
  const usable = status === 'on' || status === 'off';
  return `
    <label class="switch-row"><input type="checkbox" class="switch" role="switch" id="notify-device"${status === 'on' ? ' checked' : ''}${usable ? '' : ' disabled'} aria-describedby="notify-hint"> <span>Notify me on this device</span></label>
    <p class="field-hint" id="notify-hint" data-status="${esc(status)}">${esc(HINTS[status])}</p>`;
};

/** Turn notifications on (asks the browser first) or off. */
export const setNotify = async on => {
  if (!on) {
    writeJson(NOTIFY_KEY, { on: false });
    toast('Notifications off on this device');
    return;
  }
  if (!supported()) return;
  let permission = Notification.permission;
  if (permission === 'default') {
    try {
      permission = await Notification.requestPermission();
    } catch {
      permission = 'denied';
    }
  }
  writeJson(NOTIFY_KEY, { on: permission === 'granted' });
  // 'default' means the question was closed without an answer; the browser will ask again next time
  if (permission === 'granted') toast('Notifications on. You’ll get your reminder times here.');
  else if (permission === 'default') toast('Notifications are still off. Turn the switch on again and choose Allow.');
  else toast('Notifications are blocked for Padhai. Settings explains how to allow them.');
};

/** Show a system notification; through the service worker when it's running (Android needs that). */
export const showNotification = async ({ title, body, tag, url }) => {
  if (notifyStatus() !== 'on') return false;
  const options = { body, tag, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url } };
  try {
    const registration = navigator.serviceWorker?.controller ? await navigator.serviceWorker.getRegistration() : null;
    if (registration) {
      await registration.showNotification(title, options);
      return true;
    }
    const shown = new Notification(title, options);
    shown.onclick = () => {
      window.focus();
      if (/^#[a-z][\w/-]*$/i.test(url ?? '')) location.hash = url;
      shown.close();
    };
    return true;
  } catch {
    // Some browsers refuse notifications outside the service worker; the toast still shows
    return false;
  }
};

/** Show every reminder whose time has come, once each. Exported for tests. */
export const checkReminders = (now = new Date()) => {
  const notified = readNotified(readJson(NOTIFIED_KEY, []), now);
  const due = dueReminders(S, now, notified);
  if (!due.length) return;
  writeJson(NOTIFIED_KEY, [...notified, ...due.map(task => ({ key: reminderKey(task), at: now.getTime() }))]);
  for (const task of due) {
    const text = reminderText(task, S);
    if (document.visibilityState === 'visible') toast(text.line);
    if (document.visibilityState !== 'visible' || !document.hasFocus()) showNotification(text);
  }
};

// The reminder keys after the last save, so a save can tell which reminders it just set
let known = new Set();

/**
 * After a save made here: reminders it set for a time already past are marked shown. A copy that
 * syncs in from another device isn't a save, so a reminder it brings a little late still shows.
 */
const quietPassed = () => {
  const now = new Date();
  const passed = passedOnSave(S, now, known);
  if (passed.length) {
    const notified = readNotified(readJson(NOTIFIED_KEY, []), now);
    writeJson(NOTIFIED_KEY, [...notified, ...passed.map(task => ({ key: reminderKey(task), at: now.getTime() }))]);
  }
};

/** After any change, saved here or synced in. The store runs the save listeners first. */
const afterChange = () => {
  known = reminderKeys(S);
  checkReminders();
};

/** Call once at start-up. Reminders missed while Padhai was closed (up to 2 hours) show now. */
export const initNotify = () => {
  checkReminders();
  known = reminderKeys(S);
  setInterval(() => checkReminders(), CHECK_MS);
  // A new reminder time, or coming back to the tab, is checked at once
  onSave(quietPassed);
  subscribe(afterChange);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkReminders();
  });
};
