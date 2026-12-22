/* ---------- theme: the 11 themes, Automatic mode, applying a theme ---------- */
// The colours live in design/themes.css; this file only knows each theme's id,
// name and mode. tests/unit/theme.test.js checks this list against
// design/themes.json and design/themes.css so they can't drift apart.
// Nothing here touches the page until a function is called, so Node can import it.

export const DEFAULT_THEME = 'dusk';
export const AUTO = { dark: 'dusk', light: 'plum' };

export const THEMES = [
  { id: 'dusk', name: 'Dusk Copper', dark: true, group: 'signature' },
  { id: 'plum', name: 'Plum & Cream', dark: false, group: 'signature' },
  { id: 'glass', name: 'Slate Glass', dark: true, group: 'signature' },
  { id: 'light', name: 'Calm Cream', dark: false, group: 'light' },
  { id: 'sage', name: 'Sage Garden', dark: false, group: 'light' },
  { id: 'ocean', name: 'Ocean Mist', dark: false, group: 'light' },
  { id: 'lav', name: 'Lavender Morning', dark: false, group: 'light' },
  { id: 'rose', name: 'Rose Tea', dark: false, group: 'light' },
  { id: 'dark', name: 'Cocoa Night', dark: true, group: 'dark' },
  { id: 'slate', name: 'Slate Night', dark: true, group: 'dark' },
  { id: 'forest', name: 'Forest Night', dark: true, group: 'dark' },
];

/** Which theme to show for a saved choice ('auto' or a theme id). Unknown choices fall back to the default. */
export const resolveTheme = (choice, deviceIsDark) => {
  if (choice === 'auto') return deviceIsDark ? AUTO.dark : AUTO.light;
  return THEMES.some(theme => theme.id === choice) ? choice : DEFAULT_THEME;
};

const darkQuery = () => globalThis.matchMedia?.('(prefers-color-scheme: dark)');
let currentChoice = DEFAULT_THEME;

/** Show a theme now. `choice` is what the student picked: a theme id or 'auto'. */
export const applyTheme = choice => {
  currentChoice = choice;
  const root = document.documentElement;
  root.dataset.theme = resolveTheme(choice, Boolean(darkQuery()?.matches));
  // Light or dark, for the few rules that care (like dimming a bright banner photo at night)
  root.dataset.mode = THEMES.find(theme => theme.id === root.dataset.theme)?.dark ? 'dark' : 'light';
  // Colour the phone's status bar to match the page background
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = getComputedStyle(root).getPropertyValue('--bg').trim();
};

/** In Automatic mode, follow the device when it switches between light and dark. Call once. */
export const watchDeviceTheme = () => {
  darkQuery()?.addEventListener('change', () => {
    if (currentChoice === 'auto') applyTheme('auto');
  });
};
