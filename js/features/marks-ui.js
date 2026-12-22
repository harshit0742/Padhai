/* ---------- marks-ui: mark inputs and results, shared by the subject and Exams pages ---------- */
import { S, edit } from '../store.js';
import { esc, toast } from '../ui.js';
import { today } from '../dates.js';
import { SCHEME_GROUPS, evaluate, formatNumber, libraryScheme, neededForGrades } from '../marks.js';
import { icon } from '../icons.js';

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
      <div class="marks-scheme-row">
        <p class="marks-scheme">${esc(scheme.name)}${scheme.note ? `<span class="field-hint marks-note">${esc(scheme.note)}</span>` : ''}</p>
        <button type="button" class="icon-btn" id="scheme-of-${esc(subject.id)}" data-action="edit-scheme" data-scheme="${esc(scheme.id)}" data-subject="${esc(subject.id)}" aria-label="Edit marking scheme for ${esc(subject.name)}">${icon('edit')}</button>
      </div>
      <div class="score-grid">${scheme.parts.map(part => scoreInput(subject, part)).join('')}</div>
      <div aria-live="polite">${results(subject, state)}</div>
    </div>`;
};

// ---------- planning: what-if sliders and marks for each grade ----------

const neededParts = needed => needed.parts.map(({ part, marks }) => `${formatNumber(marks)} of ${formatNumber(part.max)} in ${part.name}`).join(', ');

/** What if: one slider per exam still to come, and the final % they'd give. Nothing is saved. */
const whatIf = (subject, scheme, result) => {
  const reachable = result.needed.status === 'reachable' ? new Map(result.needed.parts.map(({ part, marks }) => [part.id, marks])) : new Map();
  const startAt = part => reachable.get(part.id) ?? Math.round(((result.current ?? 50) / 100) * part.max);
  return `
    <div class="what-if" data-whatif-for="${esc(subject.id)}">
      <h3 class="plan-heading">What if</h3>
      <p class="field-hint">Slide to try marks for the exams still to come. Nothing is saved.</p>
      ${result.pending
        .map(part => {
          const id = `whatif-${subject.id}-${part.id}`;
          const value = startAt(part);
          return `
          <div class="slider-row">
            <label for="${esc(id)}">${esc(part.name)}</label>
            <input type="range" id="${esc(id)}" min="0" max="${esc(part.max)}" step="1" value="${esc(value)}" data-whatif data-part="${esc(part.id)}">
            <output class="slider-value score" for="${esc(id)}" data-whatif-value="${esc(part.id)}">${esc(formatNumber(value))} of ${esc(formatNumber(part.max))}</output>
          </div>`;
        })
        .join('')}
      <p class="what-if-result" data-testid="what-if-result" aria-live="polite"><span class="score" data-whatif-result>${esc(whatIfText(scheme, subject, readSliders(subject, result.pending, startAt)))}</span></p>
    </div>`;
};

const readSliders = (subject, pending, valueOf) => Object.fromEntries(pending.map(part => [part.id, valueOf(part)]));

const whatIfText = (scheme, subject, tried) => {
  const outcome = evaluate(scheme, { ...subject.scores, ...tried }, subject.target);
  if (outcome.final === null) return '';
  const grade = outcome.finalGrade ? ` · ${outcome.finalGrade.letter}` : '';
  const hit = Number.isFinite(subject.target) ? (outcome.final >= subject.target - 1e-9 ? `, meeting your ${pct(subject.target)} target` : `, short of your ${pct(subject.target)} target`) : '';
  return `Final ${pct(outcome.final)}${grade}${hit}.`;
};

/** For each grade: the marks it needs, or that it's secured or out of reach. */
const gradeList = (scheme, subject) => !scheme.grades.length ? '' : `
  <div class="grade-plan">
    <h3 class="plan-heading">Marks for each grade</h3>
    <ul class="grade-list" data-testid="grade-list">
      ${neededForGrades(scheme, subject.scores)
        .map(({ grade, needed }) => {
          const text = needed.status === 'secured' ? 'Secured' : needed.status === 'out-of-reach' ? 'Out of reach' : neededParts(needed);
          return `<li class="grade-row grade-${esc(needed.status)}"><span class="grade-letter">${esc(grade.letter)}</span><span class="grade-min">${esc(pct(grade.min))}</span><span class="grade-needed score">${esc(text)}</span></li>`;
        })
        .join('')}
    </ul>
  </div>`;

/** The subject page's planning card. Empty once every exam has a mark. */
export const planBlock = (subject, state = S, tools = '') => {
  const scheme = schemeOf(subject, state);
  const result = resultFor(subject, state);
  if (!scheme || result.error || !result.pending.length) return '';
  return `
    <section class="card plan-card score-zone" aria-labelledby="plan-heading">
      <div class="section-head"><h2 class="section-label" id="plan-heading">Plan your marks</h2>${tools}</div>
      <div class="plan-grid">${whatIf(subject, scheme, result)}${gradeList(scheme, subject)}</div>
    </section>`;
};

/** Move a what-if slider: update its label and the final % without redrawing the page. */
const updateWhatIf = slider => {
  const box = slider.closest('[data-whatif-for]');
  const subject = S.subjects.find(item => item.id === box?.dataset.whatifFor);
  const scheme = subject && schemeOf(subject);
  if (!scheme) return;
  const part = scheme.parts.find(item => item.id === slider.dataset.part);
  box.querySelector(`[data-whatif-value="${CSS.escape(slider.dataset.part)}"]`).textContent = `${formatNumber(Number(slider.value))} of ${formatNumber(part?.max)}`;
  const tried = Object.fromEntries([...box.querySelectorAll('input[data-whatif]')].map(input => [input.dataset.part, Number(input.value)]));
  box.querySelector('[data-whatif-result]').textContent = whatIfText(scheme, subject, tried);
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
  root.addEventListener('input', event => {
    if (event.target.matches('input[data-whatif]')) updateWhatIf(event.target);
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
export const schemeOptions = (state, chosenId, { library = false } = {}) => {
  const own = state.schemes.map(scheme => `<option value="${esc(scheme.id)}"${scheme.id === chosenId ? ' selected' : ''}>${esc(scheme.name)}</option>`).join('');
  if (!library) return own;
  // The rest of the library, for school boards and entrance exams; picking one copies it in
  const owned = new Set(state.schemes.map(scheme => scheme.id));
  return `<optgroup label="Your schemes">${own}</optgroup>${libraryOptions(chosenId, owned)}`;
};

/** The scheme library as <optgroup>s, leaving out the ids in `skip`. */
export const libraryOptions = (chosenId, skip = new Set()) =>
  SCHEME_GROUPS.map(group => {
    const options = group.ids
      .filter(id => !skip.has(id))
      .map(id => `<option value="${esc(id)}"${id === chosenId ? ' selected' : ''}>${esc(libraryScheme(id).name)}</option>`)
      .join('');
    return options ? `<optgroup label="${esc(group.label)}">${options}</optgroup>` : '';
  }).join('');
