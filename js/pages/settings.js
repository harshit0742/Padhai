/* ---------- settings: Settings page (Phase 0: theme) ---------- */
import { edit } from '../store.js';
import { THEMES, AUTO } from '../theme.js';
import { esc, pageLayout } from '../ui.js';
import { icon } from '../icons.js';

const GROUPS = [
  { id: 'signature', label: 'Signature' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

// A tiny drawing of the app (sidebar, title, card, button) in the theme's own colours.
// data-theme on the drawing makes the CSS variables inside it resolve to that theme.
const miniApp = themeId => `
  <span class="tp-face" data-theme="${esc(themeId)}">
    <span class="tp-side"></span>
    <span class="tp-main"><span class="tp-title"></span><span class="tp-card"></span><span class="tp-btn"></span></span>
  </span>`;

const option = ({ id, name, mode, preview }, chosen) => `
  <label class="theme-option" data-testid="theme-${esc(id)}">
    <input class="sr-only" type="radio" name="theme" id="theme-${esc(id)}" value="${esc(id)}" ${chosen === id ? 'checked' : ''}>
    <span class="theme-preview${id === 'auto' ? ' auto' : ''}" aria-hidden="true">${preview}</span>
    <span class="theme-meta"><span class="theme-name">${esc(name)}</span><span class="theme-mode">${esc(mode)}</span></span>
    <span class="theme-check" aria-hidden="true">${icon('check')}</span>
  </label>`;

const themePicker = chosen => {
  const auto = option(
    { id: 'auto', name: 'Automatic', mode: 'Follows your device', preview: miniApp(AUTO.dark) + miniApp(AUTO.light) },
    chosen,
  );
  const groups = GROUPS.map(group => {
    const options = THEMES.filter(theme => theme.group === group.id)
      .map(theme =>
        option(
          { id: theme.id, name: theme.name, mode: `${theme.dark ? 'Dark' : 'Light'}${theme.id === 'dusk' ? ' · default' : ''}`, preview: miniApp(theme.id) },
          chosen,
        ),
      )
      .join('');
    return `<h3 class="theme-group">${esc(group.label)}</h3><div class="theme-grid">${options}</div>`;
  }).join('');
  return `
    <section class="settings-section" aria-labelledby="theme-heading">
      <h2 class="section-label" id="theme-heading">Theme</h2>
      <p class="section-note">Your choice applies straight away. Automatic uses Dusk Copper when your device is dark and Plum &amp; Cream when it's light.</p>
      <fieldset class="theme-picker">
        <legend class="sr-only">Theme</legend>
        <div class="theme-grid">${auto}</div>
        ${groups}
      </fieldset>
    </section>`;
};

const privacy = prefs => `
  <section class="settings-section" aria-labelledby="privacy-heading">
    <h2 class="section-label" id="privacy-heading">Privacy</h2>
    <label class="choice">
      <input type="checkbox" id="hide-scores" name="hideScores"${prefs.hideScores ? ' checked' : ''}>
      Hide scores
    </label>
    <p class="section-note">Blurs your marks, grades and SGPA until you point at them or move into them with the keyboard. Handy in class or on a shared screen.</p>
  </section>`;

export default {
  title: 'Settings',
  iconName: 'settings',
  render: state =>
    pageLayout(
      { title: 'Settings', iconName: 'settings', help: 'Choose how Padhai looks and what it shows. More settings arrive as Padhai grows.' },
      themePicker(state.prefs.theme) + privacy(state.prefs),
    ),
  mount: root => {
    root.addEventListener('change', event => {
      if (event.target.id === 'hide-scores') {
        const hide = event.target.checked;
        edit(state => {
          state.prefs.hideScores = hide;
        }, hide ? 'Scores hidden' : 'Scores shown');
        return;
      }
      if (event.target.name !== 'theme') return;
      const choice = event.target.value;
      edit(state => {
        state.prefs.theme = choice;
      });
    });
  },
};
