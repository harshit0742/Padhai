/* ---------- focus-length: change the focus and break lengths, from Home, focus mode or Settings ---------- */
// The button is drawn in all three places; features/focus.js hears the click (data-focus="length").
import { S, edit } from '../store.js';
import { dialog, esc, field, fieldError } from '../ui.js';
import { icon } from '../icons.js';
import { BREAK_LIMITS, STUDY_LIMITS, focusSettings, lengthText, studySeconds } from '../focus.js';

const PRESETS = [[25, 5], [50, 10], [90, 15]];
const MAX_STUDY = STUDY_LIMITS[1];

/** "25 min focus · 5 min break", as a button that opens the window below. */
export const lengthButton = (id, prefs = S.prefs) => {
  const settings = focusSettings(prefs);
  return `
    <button type="button" class="link-btn focus-length" data-focus="length" id="${esc(id)}">
      <span class="sr-only">Change timer length: </span>${esc(lengthText(studySeconds(settings)))} focus · ${esc(settings.break)} min break ${icon('edit')}
    </button>`;
};

/** A whole number from a box: 0 when it's empty, NaN when it isn't a whole number. */
const whole = input => {
  if (input.validity.badInput) return NaN;
  const text = input.value.trim();
  return text === '' ? 0 : /^\d+$/.test(text) ? Number(text) : NaN;
};

/** waiting: no session has started, so the new length shows at once. onSaved: run after saving. */
export const openLengths = ({ waiting, onSaved }) => {
  const now = focusSettings(S.prefs);
  dialog({
    title: 'Timer length',
    submitLabel: 'Set timer',
    body: `
      <div class="length-presets" role="group" aria-label="Quick choices">
        ${PRESETS.map(([study, rest]) => `<button type="button" class="btn" data-preset="${study},${rest}">${study} / ${rest}<span class="sr-only"> (${study} minutes of focus, ${rest} minutes of break)</span></button>`).join('')}
      </div>
      <div class="field-row">
        ${field({ id: 'length-study', name: 'study', label: 'Focus minutes', type: 'number', value: now.study, attrs: `min="0" max="${MAX_STUDY}" step="1" inputmode="numeric"` })}
        ${field({ id: 'length-seconds', name: 'seconds', label: 'Focus seconds', type: 'number', value: now.studySec, attrs: 'min="0" max="59" step="1" inputmode="numeric"' })}
      </div>
      ${field({ id: 'length-break', name: 'break', label: 'Break minutes', type: 'number', value: now.break, attrs: `min="${BREAK_LIMITS[0]}" max="${BREAK_LIMITS[1]}" step="1" inputmode="numeric"` })}
      <p class="field-hint">Focus can be anything up to ${MAX_STUDY} minutes. Sessions under a minute aren’t added to your focus time.</p>
      ${waiting ? '' : '<p class="field-hint" data-testid="length-later">The session you’re in keeps its length. The new one starts with your next session.</p>'}`,
    mount: form => {
      form.addEventListener('click', event => {
        const preset = event.target.closest('[data-preset]')?.dataset.preset;
        if (!preset) return;
        const [study, rest] = preset.split(',');
        form.elements.study.value = study;
        form.elements.seconds.value = 0;
        form.elements.break.value = rest;
        for (const name of ['study', 'seconds', 'break']) fieldError(form, name, '');
      });
    },
    onSubmit: form => {
      const study = whole(form.elements.study);
      const seconds = whole(form.elements.seconds);
      const rest = whole(form.elements.break);
      const secondsOk = seconds >= 0 && seconds <= 59;
      const total = study * 60 + (secondsOk ? seconds : 0);
      const checks = [
        fieldError(form, 'study', !(total <= MAX_STUDY * 60) ? `Enter whole minutes, up to ${MAX_STUDY} in all.` : total === 0 && secondsOk ? 'Set at least 1 second.' : ''),
        fieldError(form, 'seconds', secondsOk ? '' : 'Enter seconds from 0 to 59.'),
        fieldError(form, 'break', rest >= BREAK_LIMITS[0] && rest <= BREAK_LIMITS[1] ? '' : `Enter ${BREAK_LIMITS[0]} to ${BREAK_LIMITS[1]} minutes.`),
      ];
      if (checks.includes(false)) return false;
      edit(state => {
        state.prefs.focus = { ...state.prefs.focus, study, studySec: seconds, break: rest };
      }, 'Timer set');
      onSaved?.();
    },
  });
};
