/* ---------- settings: Settings page (Phase 0: theme) ---------- */
import { S, edit } from '../store.js';
import { THEMES, AUTO } from '../theme.js';
import { WINDOWS } from '../reminders.js';
import { esc, field, pageLayout } from '../ui.js';
import { icon } from '../icons.js';
import { BREAK_LIMITS, STUDY_LIMITS, focusSettings } from '../focus.js';
import { accountSection, bindAccount } from '../features/account-ui.js';
import { applyFocusSettings } from '../features/focus.js';
import { bindData, dataSection, lookSection } from '../features/data-ui.js';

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

const profile = prefs => `
  <section class="settings-section" aria-labelledby="profile-heading">
    <h2 class="section-label" id="profile-heading">You</h2>
    <form class="settings-form" id="profile-form" novalidate>
      ${field({ id: 'profile-name', name: 'name', label: 'Your name', value: prefs.name ?? '', attrs: 'maxlength="40" autocomplete="given-name" placeholder="Harshit"' })}
    </form>
    <p class="section-note">Home greets you by this name.</p>
  </section>`;

const privacy = prefs => `
  <section class="settings-section" aria-labelledby="privacy-heading">
    <h2 class="section-label" id="privacy-heading">Privacy</h2>
    <label class="choice">
      <input type="checkbox" id="hide-scores" name="hideScores"${prefs.hideScores ? ' checked' : ''}>
      Hide scores
    </label>
    <p class="section-note">Blurs your marks, grades and SGPA until you point at them or move into them with the keyboard. Handy in class or on a shared screen.</p>
  </section>`;

const saveName = value => {
  const name = value.trim().slice(0, 40);
  if (name === S.prefs.name) return;
  edit(state => {
    state.prefs.name = name;
  }, 'Saved your name');
};

const reminderSettings = prefs => {
  const settings = prefs.reminders ?? { on: true, days: 3, kinds: {} };
  const kind = (id, label) => `
    <label class="choice"><input type="checkbox" id="remind-${id}" data-remind-kind="${id}"${settings.kinds?.[id] !== false ? ' checked' : ''}${settings.on ? '' : ' disabled'}> ${label}</label>`;
  return `
  <section class="settings-section" aria-labelledby="reminders-heading">
    <h2 class="section-label" id="reminders-heading">Reminders</h2>
    <label class="choice"><input type="checkbox" id="reminders-on"${settings.on ? ' checked' : ''}> Remind me about what's coming up when I open Padhai</label>
    <div class="field settings-form">
      <label for="reminder-days">Look ahead</label>
      <select id="reminder-days"${settings.on ? '' : ' disabled'}>
        ${WINDOWS.map(days => `<option value="${days}"${days === settings.days ? ' selected' : ''}>${days === 1 ? 'Until tomorrow' : `${days} days`}</option>`).join('')}
      </select>
    </div>
    <fieldset class="field">
      <legend>Include</legend>
      <div class="choice-row">${kind('exams', 'Exams')}${kind('tasks', 'Tasks')}${kind('topics', 'Topic due dates')}</div>
    </fieldset>
    <p class="section-note">Tasks are included when they're starred, overdue, or due today or tomorrow. The bell in the top bar opens the list any time.</p>
  </section>`;
};

const focusSection = prefs => {
  const settings = focusSettings(prefs);
  return `
  <section class="settings-section" aria-labelledby="focus-heading">
    <h2 class="section-label" id="focus-heading">Focus timer</h2>
    <div class="field-row settings-form">
      ${field({ id: 'focus-study', name: 'study', label: 'Focus (minutes)', type: 'number', value: settings.study, attrs: `min="${STUDY_LIMITS[0]}" max="${STUDY_LIMITS[1]}" inputmode="numeric"` })}
      ${field({ id: 'focus-break', name: 'break', label: 'Break (minutes)', type: 'number', value: settings.break, attrs: `min="${BREAK_LIMITS[0]}" max="${BREAK_LIMITS[1]}" inputmode="numeric"` })}
    </div>
    <label class="choice"><input type="checkbox" id="focus-chime"${settings.chime ? ' checked' : ''}> Play a soft chime when a session or break ends</label>
    <p class="section-note">The classic is 25 minutes of focus and a 5-minute break. Focus can be ${STUDY_LIMITS[0]} to ${STUDY_LIMITS[1]} minutes, a break ${BREAK_LIMITS[0]} to ${BREAK_LIMITS[1]}.</p>
  </section>`;
};

const saveFocus = (key, value) => {
  const next = focusSettings({ focus: { ...S.prefs.focus, [key]: value } });
  // Nothing changed (say 500 typed when it's already 120): redraw so the box shows the real value
  if (next[key] === S.prefs.focus?.[key]) return window.dispatchEvent(new Event('padhai:redraw'));
  edit(state => {
    state.prefs.focus = next;
  }, 'Saved');
  applyFocusSettings();
};

const saveReminders = change => {
  edit(state => {
    change(state.prefs.reminders);
  }, 'Saved');
};

export default {
  title: 'Settings',
  iconName: 'settings',
  render: state =>
    pageLayout(
      { title: 'Settings', iconName: 'settings', help: 'Choose how Padhai looks and what it shows, and back up, restore or clear your data.' },
      accountSection() + profile(state.prefs) + themePicker(state.prefs.theme) + lookSection(state.prefs) + reminderSettings(state.prefs) + focusSection(state.prefs) + privacy(state.prefs) + dataSection(),
    ),
  mount: root => {
    bindAccount(root);
    bindData(root);
    root.addEventListener('submit', event => {
      if (event.target.id !== 'profile-form') return;
      event.preventDefault();
      saveName(event.target.elements.name.value);
    });
    root.addEventListener('change', event => {
      if (event.target.id === 'reminders-on') {
        const on = event.target.checked;
        saveReminders(settings => {
          settings.on = on;
        });
        return;
      }
      if (event.target.id === 'reminder-days') {
        const days = Number(event.target.value);
        if (WINDOWS.includes(days)) {
          saveReminders(settings => {
            settings.days = days;
          });
        }
        return;
      }
      if (event.target.dataset.remindKind) {
        const { remindKind } = event.target.dataset;
        const checked = event.target.checked;
        saveReminders(settings => {
          settings.kinds = { ...settings.kinds, [remindKind]: checked };
        });
        return;
      }
      if (event.target.id === 'profile-name') {
        saveName(event.target.value);
        return;
      }
      if (event.target.id === 'focus-study' || event.target.id === 'focus-break') {
        // A number outside the limits is saved as the nearest allowed one, and the redraw shows it
        saveFocus(event.target.name, event.target.value);
        return;
      }
      if (event.target.id === 'focus-chime') {
        saveFocus('chime', event.target.checked);
        return;
      }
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
