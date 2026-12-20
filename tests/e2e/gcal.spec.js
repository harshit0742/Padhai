import { test, expect, seed, saved } from './fixtures.js';
import { exampleState } from '../../js/features/example.js';

// Google is never contacted: config.js gets a pretend Client ID, Google's sign-in script is
// replaced by a stand-in, and the Calendar API answers come from these routes.
const NOW = new Date('2026-12-16T10:00:00+05:30');
// Failed and refused requests make Chromium log "Failed to load resource"; the app's own errors still fail
test.use({ timezoneId: 'Asia/Kolkata', allowedConsoleErrors: [/^Failed to load resource/] });

const FAKE_GIS = `
  window.google = { accounts: { oauth2: {
    initTokenClient(config) {
      window.gisConfig = { client_id: config.client_id, scope: config.scope };
      return { requestAccessToken(options) {
        window.gisPrompts = [...(window.gisPrompts || []), options.prompt];
        const mode = window.gisMode || 'ok';
        setTimeout(() => {
          if (mode === 'ok') config.callback({ access_token: 'token-' + window.gisPrompts.length, expires_in: 3599 });
          else if (mode === 'denied') config.callback({ error: 'access_denied' });
          else config.error_callback({ type: mode });
        }, 10);
      } };
    },
    hasGrantedAllScopes: () => true,
    revoke(token, done) { window.gisRevoked = token; done(); },
  } } };`;

const CALENDARS = { items: [{ id: 'me@example.com', summary: 'My calendar', primary: true }, { id: 'holidays', summary: 'Holidays in India' }] };
const EVENTS = {
  'me@example.com': {
    items: [
      { id: 'e1', summary: 'DSA extra class', location: 'Lab 4', start: { dateTime: '2026-12-17T08:00:00+05:30' }, end: { dateTime: '2026-12-17T08:45:00+05:30' } },
      { id: 'e2', summary: '<img src=x onerror=alert(1)>Birthday', start: { date: '2026-12-18' }, end: { date: '2026-12-19' } },
      { id: 'e3', summary: 'Cancelled', status: 'cancelled', start: { date: '2026-12-18' } },
    ],
  },
  holidays: { items: [{ id: 'h1', summary: 'Christmas', start: { date: '2026-12-25' }, end: { date: '2026-12-26' } }] },
};

/** Set up the fake Google. `api` can replace the Calendar API's answer with { status, body }. */
const fakeGoogle = async (page, { api, script = true } = {}) => {
  const calls = { api: [], tokens: [], revoked: [] };
  await page.route('**/js/config.js', route =>
    route.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = '';\nexport const SUPABASE_KEY = '';\nexport const GOOGLE_CLIENT_ID = 'test-client.apps.googleusercontent.com';\n" }),
  );
  await page.route('https://accounts.google.com/gsi/client', route => (script ? route.fulfill({ contentType: 'text/javascript', body: FAKE_GIS }) : route.abort()));
  await page.route('https://oauth2.googleapis.com/revoke**', route => {
    calls.revoked.push(new URL(route.request().url()).searchParams.get('token'));
    return route.fulfill({ status: 200, body: '' });
  });
  await page.route('https://www.googleapis.com/calendar/v3/**', route => {
    const url = new URL(route.request().url());
    calls.api.push(url.pathname);
    calls.tokens.push(route.request().headers().authorization);
    if (api) return route.fulfill({ status: api.status, contentType: 'application/json', body: JSON.stringify(api.body) });
    if (url.pathname.endsWith('/calendarList')) return route.fulfill({ json: CALENDARS });
    const id = decodeURIComponent(url.pathname.split('/calendars/')[1].split('/')[0]);
    return route.fulfill({ json: EVENTS[id] ?? { items: [] } });
  });
  return calls;
};

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await seed(page, { ...exampleState(new Date('2026-12-16T10:00:00')), example: false, ev: [] });
});

test('without a Client ID the page explains the other way in, and never loads Google', async ({ page }) => {
  await page.route('**/js/config.js', route =>
    route.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = '';\nexport const SUPABASE_KEY = '';\nexport const GOOGLE_CLIENT_ID = '';\n" }),
  );
  const google = [];
  page.on('request', request => request.url().includes('google.com/gsi') && google.push(request.url()));
  await page.goto('/#timetable');
  await expect(page.getByTestId('gcal')).toContainText('isn’t set up on this copy of Padhai yet');
  await expect(page.locator('#gcal-connect')).toHaveCount(0);
  expect(google).toEqual([]);
});

test('connect reads Google events into the week and the Calendar, on this device only', async ({ page }) => {
  const calls = await fakeGoogle(page);
  await page.goto('/#timetable');
  // Google's script isn't loaded until Connect is pressed
  expect(await page.evaluate(() => typeof window.google)).toBe('undefined');
  await page.locator('#gcal-connect').click();
  await expect(page.locator('.toast', { hasText: 'Connected Google Calendar: 2 events' })).toBeVisible();
  expect(await page.evaluate(() => window.gisConfig)).toEqual({ client_id: 'test-client.apps.googleusercontent.com', scope: 'https://www.googleapis.com/auth/calendar.readonly' });
  expect(await page.evaluate(() => window.gisPrompts)).toEqual(['consent']);
  expect(calls.tokens.every(header => header === 'Bearer token-1')).toBe(true);
  // Only the ticked calendar was read
  expect(calls.api).toEqual(['/calendar/v3/users/me/calendarList', '/calendar/v3/calendars/me%40example.com/events']);

  await expect(page.locator('#gcal-status')).toContainText('Showing 2 events from Google');
  const thursday = page.getByTestId('week-day').nth(3);
  await expect(thursday.locator('.tt-event').first()).toContainText('DSA extra class');
  await expect(thursday.locator('.tt-event').first()).toContainText('8 am–8:45 am');
  // Outside text stays text
  await expect(page.getByTestId('week-day').nth(4).locator('.tt-event')).toContainText('<img src=x onerror=alert(1)>Birthday');
  await expect(page.locator('.tt-event img')).toHaveCount(0);

  // The token stays in this tab, the events on this device, and neither goes in the saved data
  const stored = await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }));
  expect(JSON.stringify(stored.local)).not.toContain('token-1');
  expect(stored.session['padhai-v2-gcal-token']).toContain('token-1');
  expect(JSON.parse(stored.local['padhai-v2-gcal']).events).toHaveLength(2);
  expect(JSON.stringify(await saved(page))).not.toContain('DSA extra class');

  await page.goto('/#calendar');
  await page.locator('#day-2026-12-17').click();
  await expect(page.getByTestId('day-events')).toContainText('DSA extra class');
});

test('choosing calendars, refreshing after a reload, and disconnecting', async ({ page }) => {
  const calls = await fakeGoogle(page);
  await page.goto('/#timetable');
  await page.locator('#gcal-connect').click();
  await expect(page.locator('#gcal-status')).toContainText('2 events');

  // Ticking a calendar reads it straight away, with the token already given
  await page.getByLabel('Holidays in India').check();
  await expect(page.locator('#gcal-status')).toContainText('3 events');
  expect(await page.evaluate(() => window.gisPrompts)).toEqual(['consent']);
  await page.getByLabel('My calendar').uncheck();
  await expect(page.locator('#gcal-status')).toContainText('1 event');
  await expect(page.locator('.tt-event', { hasText: 'DSA extra class' })).toHaveCount(0);

  // After a reload the events are still there, and Refresh reuses this tab's token without Google's window
  await page.reload();
  await expect(page.locator('#gcal-status')).toContainText('1 event');
  calls.api.length = 0;
  await page.locator('#gcal-refresh').click();
  await expect(page.locator('.toast', { hasText: 'Refreshed: 1 event from Google' })).toBeVisible();
  expect(calls.api).toEqual(['/calendar/v3/users/me/calendarList', '/calendar/v3/calendars/holidays/events']);
  expect(await page.evaluate(() => typeof window.google)).toBe('undefined');

  // Disconnect forgets everything here and cancels the token with Google
  await page.locator('#gcal-disconnect').click();
  await expect(page.locator('.toast', { hasText: 'Disconnected Google Calendar' })).toBeVisible();
  await expect.poll(() => calls.revoked).toEqual(['token-1']);
  expect(await page.evaluate(() => [localStorage.getItem('padhai-v2-gcal'), sessionStorage.getItem('padhai-v2-gcal-token')])).toEqual([null, null]);
  await expect(page.locator('#gcal-connect')).toBeVisible();
});

test('a refused, closed or blocked Google window says what to do', async ({ page }) => {
  await fakeGoogle(page);
  await page.goto('/#timetable');
  await page.evaluate(() => (window.gisMode = 'denied'));
  await page.locator('#gcal-connect').click();
  // The fake script loads on the first press; set the mode on it again for the next tries
  await expect(page.locator('#gcal-error')).toContainText('Google didn’t give Padhai access');
  await page.evaluate(() => (window.gisMode = 'popup_failed_to_open'));
  await page.locator('#gcal-connect').click();
  await expect(page.locator('#gcal-error')).toContainText('Allow pop-ups for this site');
  await page.evaluate(() => (window.gisMode = 'popup_closed'));
  await page.locator('#gcal-connect').click();
  await expect(page.locator('#gcal-error')).toContainText('closed before you finished');
  expect(await page.evaluate(() => localStorage.getItem('padhai-v2-gcal'))).toBeNull();
});

test('an expired sign-in and a switched-off API get clear messages', async ({ page }) => {
  await fakeGoogle(page, { api: { status: 401, body: { error: { code: 401, status: 'UNAUTHENTICATED' } } } });
  await page.goto('/#timetable');
  await page.locator('#gcal-connect').click();
  await expect(page.locator('#gcal-error')).toHaveText('Your Google sign-in has expired. Press Refresh to sign in again.');
  // The bad token is forgotten, so the next try asks Google for a new one
  expect(await page.evaluate(() => sessionStorage.getItem('padhai-v2-gcal-token'))).toBeNull();
});

test('a switched-off Calendar API is explained', async ({ page }) => {
  await fakeGoogle(page, { api: { status: 403, body: { error: { code: 403, status: 'PERMISSION_DENIED', errors: [{ reason: 'accessNotConfigured' }] } } } });
  await page.goto('/#timetable');
  await page.locator('#gcal-connect').click();
  await expect(page.locator('#gcal-error')).toContainText('The Google Calendar API isn’t switched on');
});

test('when Google can’t be reached, or the device is offline, nothing breaks', async ({ page, context }) => {
  await fakeGoogle(page, { script: false });
  await page.goto('/#timetable');
  await page.locator('#gcal-connect').click();
  await expect(page.locator('#gcal-error')).toContainText('Padhai couldn’t reach Google');
  await context.setOffline(true);
  await page.locator('#gcal-connect').click();
  await expect(page.locator('#gcal-error')).toContainText('You’re offline');
  await context.setOffline(false);
});
