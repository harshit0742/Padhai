/* ---------- install: Padhai as an app on the home screen, and working offline ---------- */
// Registers the service worker (sw.js in the site root), which keeps a copy of every app file.
// Chrome and Edge offer "Install" through a beforeinstallprompt event, which we keep for the
// Settings button; iPhones have no such event, so Settings explains Share → Add to Home Screen.
import { esc, section, toast } from '../ui.js';

// The browser's install offer, kept until the student presses Install (it can be used once)
let offer = null;

/** Pure: how this device installs apps. `env` = { standalone, canPrompt, userAgent, maxTouchPoints }. */
export const installMode = ({ standalone = false, canPrompt = false, userAgent = '', maxTouchPoints = 0 } = {}) => {
  if (standalone) return 'installed';
  if (canPrompt) return 'ready';
  // iPads say they're Macs, but Macs have no touch screen
  const apple = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  if (apple) return 'ios';
  return 'manual';
};

const HINTS = {
  installed: 'Padhai is installed on this device. It opens from your home screen and works offline.',
  ready: 'Open Padhai from your home screen or desktop like any other app. It works offline too.',
  ios: 'In Safari, tap the Share button, then Add to Home Screen.',
  manual: 'In your browser’s menu, choose Install app or Add to Home screen. Padhai works offline once it has loaded here.',
};

const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;

const currentMode = () =>
  installMode({ standalone: isStandalone(), canPrompt: Boolean(offer), userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints ?? 0 });

/** Settings → Install Padhai. */
export const installSection = () => {
  const mode = currentMode();
  return section(
    { title: 'Install Padhai', id: 'install-heading', testId: 'install' },
    `<p class="section-note" data-testid="install-hint" data-mode="${esc(mode)}">${esc(HINTS[mode])}</p>
     ${mode === 'ready' ? '<div class="tt-actions"><button type="button" class="btn" id="install-app">Install Padhai</button></div>' : ''}`,
  );
};

/** Show the browser's own Install window. */
export const promptInstall = async () => {
  if (!offer) return;
  const shown = offer;
  offer = null;
  try {
    await shown.prompt();
    const { outcome } = await shown.userChoice;
    if (outcome !== 'accepted') toast('Not installed. You can install Padhai from here any time.');
  } catch {
    // The offer had expired; the browser's own menu still works
  }
  window.dispatchEvent(new Event('padhai:redraw'));
};

const redrawSettings = () => {
  if (location.hash.startsWith('#settings')) window.dispatchEvent(new Event('padhai:redraw'));
};

/** Call once at start-up. */
export const initInstall = () => {
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    offer = event;
    redrawSettings();
  });
  window.addEventListener('appinstalled', () => {
    offer = null;
    toast('Installed. Open Padhai from your home screen.');
    redrawSettings();
  });
  if (!('serviceWorker' in navigator)) return;
  // A click on a Padhai notification while the app is open moves it to that page
  navigator.serviceWorker.addEventListener('message', event => {
    const hash = event.data?.type === 'padhai-open' ? String(event.data.hash ?? '') : '';
    if (/^#[a-z][\w/-]*$/i.test(hash)) location.hash = hash;
  });
  const firstTime = !navigator.serviceWorker.controller;
  // After the page has loaded, so the first visit isn't slowed down by saving every file
  const register = () =>
    navigator.serviceWorker
      .register('sw.js')
      .then(registration => {
        const worker = registration.installing;
        if (!firstTime || !worker) return;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'activated') toast('Padhai now works offline on this device.');
        });
      })
      // Private windows and some browsers refuse service workers; Padhai still works online
      .catch(() => {});
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
};
