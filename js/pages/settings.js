/* ---------- settings: Settings page, laid out like v1's ---------- */
import { S, edit } from '../store.js';
import { WINDOWS } from '../reminders.js';
import { esc, field, pageLayout } from '../ui.js';
import { BREAK_LIMITS, STUDY_LIMITS, focusSettings } from '../focus.js';
import { accountSection, bindAccount } from '../features/account-ui.js';
import { applyFocusSettings } from '../features/focus.js';
import { TEXT_SIZES, bindData, dataSection } from '../features/data-ui.js';
import { installSection, promptInstall } from '../features/install.js';
import { notifySetting, setNotify } from '../features/notify.js';
import { bindSchemes, schemeItems } from '../features/scheme-editor.js';
import { openThemeDialog, themeName } from '../features/theme-ui.js';
import { downloadCalendar } from './calendar.js';
import { bindTrash, trashSection } from '../features/trash-ui.js';
import { openSetup } from '../features/setup-ui.js';

/** v1's You card: name and colour theme side by side, then the switches and text size. */
const you = prefs => `
  <section class="settings-section" aria-labelledby="profile-heading">
    <h2 class="section-label" id="profile-heading">You</h2>
    <div class="you-grid">
      <form class="settings-form" id="profile-form" novalidate>
        ${field({ id: 'profile-name', name: 'name', label: 'Your name', value: prefs.name ?? '', attrs: 'maxlength="40" autocomplete="given-name"' })}
      </form>
      <div class="field">
        <span class="field-label" id="colour-theme-label">Colour theme</span>
        <div><button type="button" class="btn" id="colour-theme" aria-describedby="colour-theme-label">${esc(themeName(prefs.theme))}</button></div>
      </div>
    </div>
    ${toggle('hide-scores', 'Hide scores', prefs.hideScores)}
    ${toggle('ambient', 'Slow light across the banner', prefs.ambient)}
    <div class="field settings-form">
      <label for="text-size">Text size</label>
      <select id="text-size">${TEXT_SIZES.map(size => `<option value="${size.id}"${size.id === (prefs.textSize ?? 'm') ? ' selected' : ''}>${size.label}</option>`).join('')}</select>
    </div>
    <div class="tt-actions"><button type="button" class="btn" id="open-setup">Guided setup</button><a href="#sharing">Sharing and account</a></div>
  </section>`;

/** A switch, as in v1: a checkbox drawn as a sliding pill. */
const toggle = (id, label, on, attrs = '') =>
  `<label class="switch-row"><input type="checkbox" class="switch" role="switch" id="${id}"${on ? ' checked' : ''}${attrs ? ` ${attrs}` : ''}> <span>${esc(label)}</span></label>`;

const saveName = value => {
  const name = value.trim().slice(0, 40);
  if (name === S.prefs.name) return;
  edit(state => {
    state.prefs.name = name;
  }, 'Saved your name');
};

const reminderSettings = prefs => {
  const settings = prefs.reminders ?? { on: true, days: 3, kinds: {} };
  const off = settings.on ? '' : ' disabled';
  return `
  <section class="settings-section" aria-labelledby="reminders-heading">
    <h2 class="section-label" id="reminders-heading">Reminders</h2>
    ${toggle('reminders-on', 'Pop-up reminders', settings.on)}
    <div class="remind-grid"${settings.on ? '' : ' hidden'}>
      <div class="field settings-form">
        <label for="reminder-days">Show things coming up in</label>
        <select id="reminder-days"${off}>
          ${WINDOWS.map(days => `<option value="${days}"${days === settings.days ? ' selected' : ''}>${days} day${days === 1 ? '' : 's'}</option>`).join('')}
        </select>
      </div>
      <fieldset class="field">
        <legend>Remind me about</legend>
        ${[['exams', 'Exams'], ['tasks', 'Tasks'], ['topics', 'Topic due dates']].map(([id, label]) => toggle(`remind-${id}`, label, settings.kinds?.[id] !== false, `data-remind-kind="${id}"${off}`)).join('')}
      </fieldset>
    </div>
    <p class="section-note">Exams and topic due dates show for all of those days. Tasks show when they're starred, overdue, or due today or tomorrow.</p>
    <div class="tt-actions">
      <button type="button" class="btn" id="show-reminders">Show reminders now</button>
      <button type="button" class="btn" id="reminders-calendar">Add to my calendar</button>
    </div>
    <p class="section-note">Pop-ups need Padhai open. Your calendar reminds you even when it's closed.</p>
    <h3 class="side-heading">Reminder times</h3>
    <p class="section-note">Give a task a time with Remind me at, and Padhai reminds you then.</p>
    ${notifySetting()}
  </section>`;
};

const grading = state => `
  <section class="settings-section" aria-labelledby="grading-heading">
    <h2 class="section-label" id="grading-heading">Grading system</h2>
    <p class="section-note">Set up how your college counts marks. Each subject uses one of these, so copy the numbers from your own exam rules.</p>
    ${schemeItems(state)}
    <div class="tt-actions"><button type="button" class="btn" id="new-scheme" data-action="new-scheme">Add a scheme</button></div>
  </section>`;

const focusSection = prefs => {
  const settings = focusSettings(prefs);
  return `
  <section class="settings-section" aria-labelledby="focus-heading">
    <h2 class="section-label" id="focus-heading">Focus timer</h2>
    <div class="field-row settings-form">
      ${field({ id: 'focus-study', name: 'study', label: 'Focus (minutes)', type: 'number', value: settings.study, attrs: `min="${STUDY_LIMITS[0]}" max="${STUDY_LIMITS[1]}" inputmode="numeric"` })}
      ${field({ id: 'focus-break', name: 'break', label: 'Break (minutes)', type: 'number', value: settings.break, attrs: `min="${BREAK_LIMITS[0]}" max="${BREAK_LIMITS[1]}" inputmode="numeric"` })}
    </div>
    ${toggle('focus-chime', 'Play a soft chime when a session or break ends', settings.chime)}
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
      { title: 'Settings', iconName: 'settings', help: 'Your account, name, colours, reminders, grading and backups. Bring back something you deleted in the last 30 days, or back up, restore or clear your data.' },
      accountSection() + you(state.prefs) + installSection() + reminderSettings(state.prefs) + grading(state) + focusSection(state.prefs) + trashSection(state) + dataSection(),
    ),
  mount: root => {
    bindAccount(root);
    bindData(root);
    bindTrash(root);
    bindSchemes(root);
    root.addEventListener('click', event => {
      if (event.target.closest('#colour-theme')) openThemeDialog();
      if (event.target.closest('#install-app')) promptInstall();
      if (event.target.closest('#open-setup')) openSetup();
      else if (event.target.closest('#show-reminders')) window.dispatchEvent(new CustomEvent('padhai:reminders'));
      else if (event.target.closest('#reminders-calendar')) downloadCalendar();
    });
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
      if (event.target.id === 'notify-device') {
        setNotify(event.target.checked).then(() => window.dispatchEvent(new Event('padhai:redraw')));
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
    });
  },
};
