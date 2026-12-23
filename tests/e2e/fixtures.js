// Shared set-up for every browser test:
// - fails the test if the page throws or logs a console error;
// - blocks the real internet (Google Fonts get an empty stylesheet instead);
// - skips onboarding and keeps the reminder card closed, as tests/CLAUDE.md asks
//   (a reminder spec calls showReminders(page) to see it).
import { test as base, expect } from '@playwright/test';

export const APP = 'http://localhost:8300';

/**
 * Serve js/config.js with the Supabase settings empty, so no test can reach the real project
 * once it's filled in. The Google Client ID stays. A spec that needs accounts calls
 * server.attach(page), whose later route wins and points config.js at the fake Supabase.
 */
const accountsOff = page =>
  page.route('**/js/config.js', async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace(/SUPABASE_URL = '[^']*'/, "SUPABASE_URL = ''").replace(/SUPABASE_KEY = '[^']*'/, "SUPABASE_KEY = ''");
    await route.fulfill({ response, body });
  });

export const test = base.extend({
  // A spec that tests failing network calls can allow the browser's own
  // "Failed to load resource" lines with test.use({ allowedConsoleErrors: [/.../] })
  allowedConsoleErrors: [[], { option: true }],
  page: async ({ page, allowedConsoleErrors }, use) => {
    const problems = [];
    page.on('pageerror', error => problems.push(`pageerror: ${error.message}`));
    page.on('console', message => {
      if (message.type() === 'error' && !allowedConsoleErrors.some(pattern => pattern.test(message.text()))) problems.push(`console: ${message.text()}`);
    });
    // Later routes win, so the catch-all goes first
    await page.route('**/*', route => (route.request().url().startsWith(APP) ? route.continue() : route.abort()));
    await page.route(/fonts\.(googleapis|gstatic)\.com/, route =>
      route.fulfill({ status: 200, contentType: 'text/css', body: '' }),
    );
    await accountsOff(page);
    await page.addInitScript(() => {
      localStorage.setItem('padhai-v2-onboarded', '1');
      // Snoozed far into the future, unless a test already chose reminder state
      if (!localStorage.getItem('padhai-v2-reminders')) localStorage.setItem('padhai-v2-reminders', JSON.stringify({ snoozedUntil: 8.64e15 }));
    });
    await use(page);
    expect(problems, 'the page should run without errors').toEqual([]);
  },
});

/** Put a save on the device before the app starts (only on the first load, so reloads keep real changes). */
export const seed = (page, state) =>
  page.addInitScript(saved => {
    if (sessionStorage.getItem('padhai-test-seeded')) return;
    localStorage.setItem('padhai-v2', typeof saved === 'string' ? saved : JSON.stringify(saved));
    sessionStorage.setItem('padhai-test-seeded', '1');
  }, state);

/** Let the reminder card open by itself on the first load (later reloads keep what the test did). */
export const showReminders = page =>
  page.addInitScript(() => {
    if (sessionStorage.getItem('padhai-test-reminders')) return;
    localStorage.setItem('padhai-v2-reminders', '{}');
    sessionStorage.setItem('padhai-test-reminders', '1');
  });

export const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('padhai-v2')));

/**
 * A second device (or a friend's phone): its own browser storage, the same rules as the `page`
 * fixture, attached to the same fake Supabase. Check `problems` is empty at the end.
 */
export const secondDevice = async (browser, server, state) => {
  const context = await browser.newContext({ baseURL: APP, serviceWorkers: 'block' });
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', error => problems.push(error.message));
  page.on('console', message => message.type() === 'error' && !/^Failed to load resource/.test(message.text()) && problems.push(message.text()));
  await page.route('**/*', route => (route.request().url().startsWith(APP) ? route.continue() : route.abort()));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, route => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await accountsOff(page);
  await page.addInitScript(() => {
    localStorage.setItem('padhai-v2-onboarded', '1');
    if (!localStorage.getItem('padhai-v2-reminders')) localStorage.setItem('padhai-v2-reminders', JSON.stringify({ snoozedUntil: 8.64e15 }));
  });
  if (state) await seed(page, state);
  await server.attach(page);
  return { page, context, problems };
};

export { expect };
