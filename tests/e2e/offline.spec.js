import { test, expect, saved } from './fixtures.js';

// Padhai as an installed app: the service worker (sw.js) keeps every file, so the app opens
// with no internet. Service workers are off in the other specs; this one turns them on.
test.describe('offline', () => {
  test.use({ serviceWorkers: 'allow', allowedConsoleErrors: [/^Failed to load resource/] });

  test('after one visit, Padhai opens and saves with no internet', async ({ page }) => {
    test.slow();
    // The worker fetches fonts itself, past page.route, so answer them at the browser level
    await page.context().route(/fonts\.(googleapis|gstatic)\.com/, route => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    await page.goto('/#home');
    await expect(page.locator('.toast', { hasText: 'Padhai now works offline on this device.' })).toBeVisible({ timeout: 15000 });
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

    await page.context().setOffline(true);
    await page.reload();
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('#sidebar-nav')).toBeVisible();
    // Every page's code was kept, not only the ones visited
    for (const hash of ['#tasks', '#timetable', '#flashcards', '#reports', '#help']) {
      await page.goto(`/${hash}`);
      await expect(page.locator('h1')).toBeVisible();
    }
    // Saving works offline: it's all on this device
    await page.goto('/#tasks');
    await page.locator('#task-quick-title').fill('Revise Unit 2 offline');
    await page.locator('#task-quick-title').press('Enter');
    await expect(page.getByText('Revise Unit 2 offline')).toBeVisible();
    expect((await saved(page)).tasks.some(task => task.title === 'Revise Unit 2 offline')).toBe(true);

    // A click on a Padhai notification moves the open app to that page; odd addresses are ignored
    await page.evaluate(() => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'padhai-open', hash: '#calendar' } })));
    await expect(page).toHaveURL(/#calendar$/);
    await page.evaluate(() => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'padhai-open', hash: 'javascript:alert(1)' } })));
    await page.evaluate(() => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'other', hash: '#tasks' } })));
    await expect(page).toHaveURL(/#calendar$/);
    await page.context().setOffline(false);
  });
});

test('Settings offers Install Padhai when the browser can install it, and explains it otherwise', async ({ page }) => {
  await page.goto('/#settings');
  await expect(page.getByTestId('install-hint')).toHaveAttribute('data-mode', 'manual');
  await expect(page.getByTestId('install-hint')).toContainText('In your browser’s menu, choose Install app');
  await expect(page.locator('#install-app')).toHaveCount(0);

  // What Chrome does when Padhai can be installed: a beforeinstallprompt event
  await page.evaluate(() => {
    const offer = new Event('beforeinstallprompt', { cancelable: true });
    offer.prompt = async () => {
      window.promptShown = true;
    };
    offer.userChoice = Promise.resolve({ outcome: 'dismissed' });
    window.dispatchEvent(offer);
  });
  await expect(page.locator('#install-app')).toBeVisible();
  await page.locator('#install-app').click();
  expect(await page.evaluate(() => window.promptShown)).toBe(true);
  await expect(page.locator('.toast', { hasText: 'Not installed. You can install Padhai from here any time.' })).toBeVisible();
  // The offer can be used once; the button goes until the browser offers again
  await expect(page.locator('#install-app')).toHaveCount(0);

  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  await expect(page.locator('.toast', { hasText: 'Installed. Open Padhai from your home screen.' })).toBeVisible();
});

test('the page links the manifest and the icons', async ({ page, request }) => {
  await page.goto('/#home');
  await expect(page.locator('link[rel=manifest]')).toHaveAttribute('href', 'manifest.webmanifest');
  for (const file of ['manifest.webmanifest', 'sw.js', 'icons/icon.svg', 'icons/icon-192.png', 'icons/apple-touch-icon.png']) {
    expect((await request.get(`/${file}`)).ok(), file).toBe(true);
  }
});
