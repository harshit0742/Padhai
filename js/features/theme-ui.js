/* ---------- theme-ui: v1's "Choose your colours" window ---------- */
// Opened from Change theme in the sidebar and the Colour theme button in Settings.
// Each card is painted in its own theme: data-theme on the card makes the CSS variables
// inside it resolve to that theme, so no colour is written here.
// Picking a card shows the theme straight away; Done keeps it, Cancel or Esc goes back.
import { S, edit } from '../store.js';
import { AUTO, THEMES, applyTheme } from '../theme.js';
import { dialog, esc } from '../ui.js';

export const AUTO_NAME = 'Auto, matches your device';

/** The name of the saved choice, for the Colour theme button. */
export const themeName = choice => (choice === 'auto' ? AUTO_NAME : THEMES.find(theme => theme.id === choice)?.name ?? 'Dusk Copper');

const card = (id, name, paintedAs, chosen) => `
  <label class="swatch" data-theme="${esc(paintedAs)}" data-testid="theme-${esc(id)}">
    <input class="sr-only" type="radio" name="theme" id="theme-${esc(id)}" value="${esc(id)}"${chosen === id ? ' checked autofocus' : ''}>
    <span class="swatch-dots" aria-hidden="true"><i></i><i></i><i></i></span>
    <span class="swatch-name">${esc(name)}</span>
  </label>`;

/** Every theme as a card to pick, Auto last; `chosen` is checked. Also used by Guided setup. */
export const themeCards = chosen =>
  `<fieldset class="swatches"><legend class="sr-only">Colour theme</legend>${THEMES.map(theme => card(theme.id, theme.name, theme.id, chosen)).join('')}${card('auto', AUTO_NAME, AUTO.light, chosen)}</fieldset>`;

export const openThemeDialog = () => {
  const before = S.prefs.theme ?? 'dusk';
  let kept = false;
  const api = dialog({
    title: 'Choose your colours',
    body: themeCards(before),
    submitLabel: 'Done',
    onSubmit: form => {
      kept = true;
      const choice = form.elements.theme.value;
      if (choice && choice !== S.prefs.theme) {
        edit(state => {
          state.prefs.theme = choice;
        });
      }
    },
    mount: form => {
      form.addEventListener('change', event => {
        if (event.target.name === 'theme') applyTheme(event.target.value);
      });
    },
  });
  api.element.classList.add('theme-dialog');
  // Cancel, Esc or closing any other way puts the saved theme back
  api.element.addEventListener('close', () => {
    if (!kept) applyTheme(S.prefs.theme ?? before);
  });
  return api;
};
