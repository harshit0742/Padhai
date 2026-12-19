/* ---------- marks-ui: mark inputs and results, shared by the subject and Exams pages ---------- */
import { S, edit } from '../store.js';
import { esc, toast } from '../ui.js';
import { today } from '../dates.js';
import { evaluate, formatNumber } from '../marks.js';

/** The subject's marking scheme (the first scheme if its own has gone missing). */
export const schemeOf = (subject, state = S) => state.schemes.find(scheme => scheme.id === subject.schemeId) ?? state.schemes[0];

/** evaluate() for one subject, against its own target. */
export const resultFor = (subject, state = S) => {
  const scheme = schemeOf(subject, state);
  if (!scheme) return { error: 'There is no marking scheme to use.' };
  return evaluate(scheme, subject.scores ?? {}, subject.target);
};

/** The percentage and grade that count for a subject right now: final if complete, else so far. */
export const standing = result => {
  if (!result || result.error) return null;
  if (result.final !== null) return { percent: result.final, grade: result.finalGrade, final: true };
  if (result.current !== null) return { percent: result.current, grade: result.grade, final: false };
  return null;
};

const pct = value => `${formatNumber(value)}%`;
const score = text => `<span class="score">${esc(text)}</span>`;

/** One plain sentence about the target: what's needed, or that it's secured or out of reach. */
export const neededText = (result, target) => {
  if (!result || result.error) return '';
  const { needed } = result;
  if (needed.status === 'secured') return `Your ${pct(target)} target is secured.`;
  if (needed.status === 'reachable') {
    const parts = needed.parts.map(({ part, marks }) => `${formatNumber(marks)} of ${formatNumber(part.max)} in ${part.name}`);
    return parts.length === 1 ? `${parts[0].replace(' in ', ' needed in ')} for ${pct(target)}.` : `For ${pct(target)}, you need ${parts.join(', ')}.`;
  }
  if (needed.status === 'out-of-reach') {
    return result.pending.length
      ? `${pct(target)} is out of reach now. Up to ${pct(result.best)} is still possible.`
      : `This subject finished below your ${pct(target)} target.`;
  }
  return '';
};

/** A short line for a subject card, like "Now 77.5% · A+". */
export const scoreLine = (subject, state = S) => {
  const result = resultFor(subject, state);
  if (result.error) return 'Check this subject’s marking scheme';
  const now = standing(result);
  if (now) return `${now.final ? 'Final' : 'Now'} ${pct(now.percent)}${now.grade ? ` · ${now.grade.letter}` : ''}`;
  if (result.entered.length) return `${pct(result.secured)} secured so far`;
  return 'No marks yet';
};

const scoreInput = (subject, part) => {
  const id = `score-${subject.id}-${part.id}`;
  const value = subject.scores?.[part.id];
  return `
    <div class="field score-field">
      <label for="${esc(id)}">${esc(part.name)}</label>
      <input class="score" id="${esc(id)}" type="number" inputmode="decimal" min="0" max="${esc(part.max)}" step="0.5"
        value="${esc(formatNumber(value))}" placeholder="–" data-score data-subject="${esc(subject.id)}" data-part="${esc(part.id)}"
        aria-describedby="${esc(id)}-max">
      <span class="field-hint" id="${esc(id)}-max">out of ${esc(formatNumber(part.max))}</span>
    </div>`;
};

const stat = (label, value, testId) => `
  <div class="stat" data-testid="${testId}">
    <span class="stat-label">${esc(label)}</span>
    <span class="stat-value">${value}</span>
  </div>`;

/** The results under the inputs: so far, secured, best possible, and what the target needs. */
const results = (subject, state) => {
  const result = resultFor(subject, state);
  if (result.error) return `<p class="dialog-error" role="alert">This scheme can’t be worked out: ${esc(result.error)}</p>`;
  const now = standing(result);
  const nowText = now ? `${pct(now.percent)}${now.grade ? ` · ${now.grade.letter}` : ''}` : '–';
  const needed = neededText(result, subject.target);
  return `
    <div class="stats">
      ${stat(now?.final ? 'Final' : 'So far', score(nowText), 'marks-now')}
      ${stat('Secured', score(pct(result.secured)), 'marks-secured')}
      ${stat('Best possible', score(pct(result.best)), 'marks-best')}
    </div>
    ${needed ? `<p class="needed needed-${esc(result.needed.status)}" data-testid="marks-needed">${score(needed)}</p>` : ''}`;
};

/**
 * The marks block for one subject: one input per exam and the results.
 * Leave an input blank for an exam that hasn't happened yet.
 */
export const marksBlock = (subject, state = S) => {
  const scheme = schemeOf(subject, state);
  if (!scheme) return '';
  return `
    <div class="marks score-zone" data-testid="marks-${esc(subject.id)}">
      <p class="marks-scheme">${esc(scheme.name)}${scheme.note ? `<span class="field-hint marks-note">${esc(scheme.note)}</span>` : ''}</p>
      <div class="score-grid">${scheme.parts.map(part => scoreInput(subject, part)).join('')}</div>
      <div aria-live="polite">${results(subject, state)}</div>
    </div>`;
};

/** Save a mark when an input changes: blank clears it, and a mark above the maximum is capped. */
const saveScore = input => {
  const subject = S.subjects.find(item => item.id === input.dataset.subject);
  const part = subject && schemeOf(subject)?.parts.find(item => item.id === input.dataset.part);
  if (!part) return;
  const raw = input.value.trim();
  if (raw === '' && input.validity.badInput !== true) {
    if (subject.scores[part.id] === undefined) return;
    edit(state => {
      const target = state.subjects.find(item => item.id === subject.id);
      delete target.scores[part.id];
      delete target.scoreDates?.[part.id];
    }, `Cleared ${part.name}`);
    return;
  }
  const value = Number(raw);
  if (raw === '' || !Number.isFinite(value) || value < 0) {
    toast(`Enter ${part.name} marks from 0 to ${formatNumber(part.max)}, or leave it blank.`);
    window.dispatchEvent(new Event('padhai:redraw'));
    return;
  }
  const capped = value > part.max;
  const mark = Math.round(Math.min(value, part.max) * 100) / 100;
  if (subject.scores[part.id] === mark && !capped) return;
  edit(
    state => {
      const target = state.subjects.find(item => item.id === subject.id);
      target.scores[part.id] = mark;
      target.scoreDates ??= {};
      target.scoreDates[part.id] = today();
    },
    capped ? `${part.name} is out of ${formatNumber(part.max)}, so it’s saved as ${formatNumber(mark)}` : `Saved ${part.name}`,
  );
};

/** Listen for mark changes inside a page root. */
export const bindMarks = root => {
  root.addEventListener('change', event => {
    if (event.target.matches('input[data-score]')) saveScore(event.target);
  });
  // Enter saves too, like in a spreadsheet
  root.addEventListener('keydown', event => {
    if (event.key === 'Enter' && event.target.matches('input[data-score]')) {
      event.preventDefault();
      saveScore(event.target);
    }
  });
};

/** <option>s for the marking scheme select in the subject dialog. */
export const schemeOptions = (state, chosenId) =>
  state.schemes.map(scheme => `<option value="${esc(scheme.id)}"${scheme.id === chosenId ? ' selected' : ''}>${esc(scheme.name)}</option>`).join('');
