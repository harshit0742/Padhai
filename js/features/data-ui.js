/* ---------- data-ui: Settings → Text and banner, and Your data (Back up, Restore, Clear everything) ---------- */
import { S, edit } from '../store.js';
import { dialog, esc, field, fieldError, toast } from '../ui.js';
import { today } from '../dates.js';
import { backupFile, backupSummary, clearedState, readBackup } from '../backup.js';

export const TEXT_SIZES = [
  { id: 's', label: 'Small' },
  { id: 'm', label: 'Normal' },
  { id: 'l', label: 'Large' },
  { id: 'xl', label: 'Extra large' },
];

/** Put the text size and banner light on the page. Called on every refresh. */
export const applyLook = state => {
  document.documentElement.dataset.text = TEXT_SIZES.some(size => size.id === state.prefs.textSize) ? state.prefs.textSize : 'm';
  document.body.classList.toggle('ambient', state.prefs.ambient === true);
};

export const lookSection = prefs => `
  <section class="settings-section" aria-labelledby="look-heading">
    <h2 class="section-label" id="look-heading">Text and banner</h2>
    <div class="field settings-form">
      <label for="text-size">Text size</label>
      <select id="text-size">${TEXT_SIZES.map(size => `<option value="${size.id}"${size.id === (prefs.textSize ?? 'm') ? ' selected' : ''}>${size.label}</option>`).join('')}</select>
    </div>
    <label class="choice"><input type="checkbox" id="ambient"${prefs.ambient ? ' checked' : ''}> Slow light across the banner</label>
    <p class="section-note">The light drifts gently across the picture at the top of each page. It stays still if your device asks for less motion.</p>
  </section>`;

export const dataSection = () => `
  <section class="settings-section" aria-labelledby="data-heading" data-testid="your-data">
    <h2 class="section-label" id="data-heading">Your data</h2>
    <p class="section-note">Padhai keeps everything in this browser, and in your account when you’re signed in. Back up now and then, and before you clear your browser or change phones.</p>
    <div class="tt-actions">
      <button type="button" class="btn" id="backup" data-action="backup">Back up</button>
      <button type="button" class="btn" id="restore" data-action="restore">Restore</button>
      <input type="file" id="restore-file" accept=".json,application/json" hidden>
      <button type="button" class="btn danger" id="clear-all" data-action="clear-all">Clear everything</button>
    </div>
  </section>`;

const download = ({ name, text }) => {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const backUp = () => {
  download(backupFile(S, today()));
  toast('Backed up. The file is in your downloads.');
};

/** Swap the whole saved state inside an edit(), so Undo brings the old one back. */
const swapAll = (next, label) =>
  edit(state => {
    for (const key of Object.keys(state)) delete state[key];
    Object.assign(state, structuredClone(next));
  }, label);

const askRestore = restored =>
  dialog({
    title: 'Restore this backup?',
    submitLabel: 'Restore',
    body: `
      <p>This backup holds ${esc(backupSummary(restored))}.</p>
      <p class="field-hint">It replaces everything Padhai has now. Undo is there straight after if you change your mind, and Back up first keeps a copy of what you have.</p>`,
    onSubmit: () => {
      swapAll(restored, 'Restored your backup');
    },
  });

const readFile = async file => {
  if (!file) return;
  const { state, error } = readBackup(await file.text());
  if (error) {
    toast(error);
    return;
  }
  askRestore(state);
};

const askClear = () =>
  dialog({
    title: 'Clear everything?',
    submitLabel: 'Clear everything',
    body: `
      <p>This removes every subject, mark, task, note and flashcard from Padhai on this device. If you’re signed in, your account’s copy is cleared too when it syncs. Your theme and banner stay.</p>
      <p class="field-hint">Back up first if you might want any of it. Undo works straight after.</p>
      ${field({ id: 'clear-confirm', name: 'confirm', label: 'Type clear to confirm', attrs: 'autocomplete="off" spellcheck="false"' })}`,
    onSubmit: form => {
      const typed = form.elements.confirm.value.trim().toLowerCase();
      if (!fieldError(form, 'confirm', typed === 'clear' ? '' : 'Type the word clear to confirm.')) return false;
      swapAll(clearedState(S), 'Cleared everything');
    },
  });

export const bindData = root => {
  root.addEventListener('click', event => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action === 'backup') backUp();
    if (action === 'restore') root.querySelector('#restore-file').click();
    if (action === 'clear-all') askClear();
  });
  root.addEventListener('change', event => {
    if (event.target.id === 'restore-file') {
      readFile(event.target.files?.[0]);
      event.target.value = '';
    }
    if (event.target.id === 'text-size') {
      const size = event.target.value;
      if (!TEXT_SIZES.some(item => item.id === size)) return;
      edit(state => {
        state.prefs.textSize = size;
      }, 'Saved');
    }
    if (event.target.id === 'ambient') {
      const on = event.target.checked;
      edit(state => {
        state.prefs.ambient = on;
      }, on ? 'Banner light on' : 'Banner light off');
    }
  });
};
