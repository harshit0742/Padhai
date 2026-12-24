/* ---------- gcal: connect Google Calendar (read-only) ---------- */
// Google's sign-in script loads only when the student presses Connect. The access token
// lives in this tab's sessionStorage and is gone when the tab closes; it is never saved
// with the student's data or synced. The events read last time are kept on this device
// only (padhai-v2-gcal), so the week still shows them after a reload or offline.
import { GOOGLE_CLIENT_ID } from '../config.js';
import { esc, toast } from '../ui.js';
import { niceTime } from '../timetable.js';
import { SCOPE, calendarListUrl, errorMessage, eventsUrl, fetchRange, readCache, readCalendars, readEvents, shownEvents } from '../gcal.js';
import { today, ymd } from '../dates.js';

export const CACHE_KEY = 'padhai-v2-gcal';
export const TOKEN_KEY = 'padhai-v2-gcal-token';
const SCRIPT_URL = 'https://accounts.google.com/gsi/client';

let busy = false;
let lastError = '';
let scriptLoading = null;

const readStore = () => readCache(localStorage.getItem(CACHE_KEY));
const writeStore = cache => {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Storage full: the events still show until the page reloads
  }
};
const redraw = () => window.dispatchEvent(new Event('padhai:redraw'));

/** Google events from the ticked calendars, for the week view and the Calendar page. */
export const googleEvents = () => shownEvents(readStore());

const savedToken = () => {
  try {
    const value = JSON.parse(sessionStorage.getItem(TOKEN_KEY));
    // A minute's margin, so a request never starts with a token about to run out
    return value && typeof value.token === 'string' && value.expiresAt > Date.now() + 60_000 ? value.token : null;
  } catch {
    return null;
  }
};
const forgetToken = () => sessionStorage.removeItem(TOKEN_KEY);

const loadScript = () => {
  if (globalThis.google?.accounts?.oauth2) return Promise.resolve();
  scriptLoading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => (globalThis.google?.accounts?.oauth2 ? resolve() : reject({ kind: 'script' }));
    script.onerror = () => {
      script.remove();
      scriptLoading = null; // allow another try
      reject({ kind: 'script' });
    };
    document.head.append(script);
  });
  return scriptLoading;
};

/** Ask Google for a read-only token. Opens Google's window; prompt '' skips it when already allowed. */
const requestToken = prompt =>
  new Promise((resolve, reject) => {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: SCOPE,
      callback: response => {
        if (response?.error || !response?.access_token) return reject({ kind: 'denied' });
        // The student can untick the calendar permission on Google's screen
        const granted = google.accounts.oauth2.hasGrantedAllScopes;
        if (granted && !granted(response, SCOPE)) return reject({ kind: 'denied' });
        const expiresAt = Date.now() + (Number(response.expires_in) || 3600) * 1000;
        sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ token: response.access_token, expiresAt }));
        resolve(response.access_token);
      },
      error_callback: error => reject({ kind: 'popup', type: error?.type }),
    });
    client.requestAccessToken({ prompt });
  });

const getJson = async (url, token) => {
  let response;
  try {
    response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  } catch {
    throw { kind: 'network' };
  }
  if (!response.ok) {
    let reason = '';
    try {
      const body = await response.json();
      reason = [body?.error?.status, ...(body?.error?.errors ?? []).map(item => item.reason), ...(body?.error?.details ?? []).map(item => item.reason)].filter(Boolean).join(' ');
    } catch {
      // No JSON body: the status code is enough
    }
    throw { kind: 'http', status: response.status, reason };
  }
  return response.json();
};

/** Read the calendar list and the ticked calendars' events, and keep them on this device. */
const readGoogle = async token => {
  const previous = readStore();
  const calendars = readCalendars(await getJson(calendarListUrl(), token), previous.calendars);
  const range = fetchRange(today());
  const answers = [];
  for (const calendar of calendars.filter(item => item.on)) {
    answers.push({ calendarId: calendar.id, body: await getJson(eventsUrl(calendar.id, range), token) });
  }
  const cache = { connected: true, calendars, events: readEvents(answers), fetchedAt: Date.now() };
  writeStore(cache);
  return cache;
};

/** Connect or refresh. Pressing a button is what lets Google's window open. */
const run = async ({ interactive }) => {
  if (busy) return;
  if (!navigator.onLine) {
    lastError = errorMessage({ kind: 'offline' });
    redraw();
    return;
  }
  busy = true;
  lastError = '';
  redraw();
  const wasConnected = readStore().connected;
  try {
    let token = savedToken();
    if (!token) {
      await loadScript();
      token = await requestToken(interactive && !wasConnected ? 'consent' : '');
    }
    const cache = await readGoogle(token);
    const shown = shownEvents(cache).length;
    toast(wasConnected ? `Refreshed: ${shown} event${shown === 1 ? '' : 's'} from Google` : `Connected Google Calendar: ${shown} event${shown === 1 ? '' : 's'}`);
  } catch (problem) {
    if (problem?.kind === 'http' && problem.status === 401) forgetToken();
    lastError = errorMessage(problem);
  } finally {
    busy = false;
    redraw();
  }
};

/** Forget everything from Google on this device, and tell Google to cancel the token. */
export const forgetGoogle = () => {
  const token = savedToken();
  if (token && globalThis.google?.accounts?.oauth2?.revoke) google.accounts.oauth2.revoke(token, () => {});
  else if (token && navigator.onLine) fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, { method: 'POST' }).catch(() => {});
  forgetToken();
  localStorage.removeItem(CACHE_KEY);
  lastError = '';
};

const disconnect = () => {
  forgetGoogle();
  toast('Disconnected Google Calendar');
  redraw();
};

const updatedText = time => {
  if (!time) return '';
  const date = new Date(time);
  const hhmm = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  return ymd(date) === today() ? `today at ${niceTime(hhmm)}` : `on ${ymd(date)}`;
};

/** The Google Calendar panel for the Timetable page. */
export const gcalSection = () => {
  const heading = '<h2 class="section-label" id="gcal-heading">Google Calendar</h2>';
  if (!GOOGLE_CLIENT_ID) {
    return `
      <section class="settings-section tt-files" aria-labelledby="gcal-heading" data-testid="gcal">
        ${heading}
        <p class="section-note">Connecting Google Calendar isn’t set up on this copy of Padhai yet. You can still bring your Google timetable in: export it from Google Calendar and use Import a calendar file below.</p>
      </section>`;
  }
  const cache = readStore();
  const error = lastError ? `<p class="dialog-error" role="alert" id="gcal-error">${esc(lastError)}</p>` : '';
  if (!cache.connected) {
    return `
      <section class="settings-section tt-files" aria-labelledby="gcal-heading" data-testid="gcal">
        ${heading}
        <p class="section-note">See your Google Calendar events on your week and on the Calendar page. Padhai only reads your calendar, never changes it, and keeps the events on this device only.</p>
        ${error}
        <button type="button" class="btn" id="gcal-connect" data-gcal="connect"${busy ? ' disabled aria-busy="true"' : ''}>${busy ? 'Connecting…' : 'Connect Google Calendar'}</button>
      </section>`;
  }
  const count = shownEvents(cache).length;
  return `
    <section class="settings-section tt-files" aria-labelledby="gcal-heading" data-testid="gcal">
      ${heading}
      <p class="section-note" id="gcal-status">Showing ${count} event${count === 1 ? '' : 's'} from Google, from two weeks ago to three months ahead${cache.fetchedAt ? `, updated ${esc(updatedText(cache.fetchedAt))}` : ''}.</p>
      ${error}
      ${cache.calendars.length
        ? `<fieldset class="field gcal-calendars">
            <legend>Calendars to show</legend>
            ${cache.calendars.map((calendar, index) => `<label class="choice"><input type="checkbox" id="gcal-cal-${index}" data-gcal-calendar="${esc(calendar.id)}"${calendar.on ? ' checked' : ''}${busy ? ' disabled' : ''}> ${esc(calendar.name)}</label>`).join('')}
          </fieldset>`
        : ''}
      <div class="tt-actions">
        <button type="button" class="btn" id="gcal-refresh" data-gcal="refresh"${busy ? ' disabled aria-busy="true"' : ''}>${busy ? 'Refreshing…' : 'Refresh'}</button>
        <button type="button" class="link-btn" id="gcal-disconnect" data-gcal="disconnect"${busy ? ' disabled' : ''}>Disconnect</button>
      </div>
    </section>`;
};

/** Buttons and calendar ticks inside a page root. */
export const bindGcal = root => {
  root.addEventListener('click', event => {
    const action = event.target.closest('[data-gcal]')?.dataset.gcal;
    if (action === 'connect' || action === 'refresh') run({ interactive: true });
    if (action === 'disconnect') disconnect();
  });
  root.addEventListener('change', event => {
    const id = event.target.dataset?.gcalCalendar;
    if (id === undefined) return;
    const cache = readStore();
    const calendar = cache.calendars.find(item => item.id === id);
    if (!calendar) return;
    calendar.on = event.target.checked;
    writeStore(cache);
    // A newly ticked calendar's events haven't been read yet
    if (calendar.on && !cache.events.some(item => item.calendarId === id)) run({ interactive: true });
    else redraw();
  });
};
