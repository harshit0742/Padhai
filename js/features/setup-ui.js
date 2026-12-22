/* ---------- setup-ui: v1's Guided setup, six short steps ---------- */
// Opens by itself on a first visit, and again from Settings → You, the ? panel and Help.
// Every step can be skipped. Finish applies the answers in one edit (with Undo): see js/setup.js.
import { S, edit, newId, undo } from '../store.js';
import { esc, field, fieldError, toast } from '../ui.js';
import { applyTheme } from '../theme.js';
import { libraryScheme } from '../marks.js';
import { SETUP_STEPS, applySetup, checkTarget, freshAnswers, setupSummary, subjectNames } from '../setup.js';
import { libraryOptions } from './marks-ui.js';
import { themeCards } from './theme-ui.js';
import { dropExample } from './example.js';
import { startTour } from './tour.js';

export const ONBOARDED_KEY = 'padhai-v2-onboarded';

/** Remember on this device that setup was finished, skipped or closed. */
export const markOnboarded = () => {
  try {
    localStorage.setItem(ONBOARDED_KEY, '1');
  } catch {
    // Storage blocked: setup may open again next time, which is harmless
  }
};

export const isOnboarded = () => {
  try {
    return localStorage.getItem(ONBOARDED_KEY) === '1';
  } catch {
    return true;
  }
};

const schemeParts = id => {
  const scheme = libraryScheme(id);
  if (!scheme) return '';
  const counted = scheme.parts.filter(item => item.weight > 0 || scheme.mode === 'formula');
  return `${counted.map(item => `${item.name} ${item.max}`).join(' · ')}${scheme.grades.length ? '' : '. Marks and % only, no grades.'}`;
};

const STEPS = {
  name: {
    title: 'Welcome to Padhai',
    lead: 'A calm place to plan your studies. It takes about two minutes, and you can skip any step.',
    body: answers => field({ id: 'setup-name', name: 'name', label: 'What should we call you?', value: answers.name, attrs: 'maxlength="40" autocomplete="given-name"' }),
  },
  term: {
    title: 'Your term',
    lead: 'What are you studying right now? A semester, a school year, or the exam you’re preparing for.',
    body: answers => `
      ${field({ id: 'setup-term', name: 'termName', label: 'Name it', value: answers.termName, attrs: 'maxlength="40" placeholder="Semester 1, Class 12 or JEE 2027"' })}
      <fieldset class="field">
        <legend>How is it measured?</legend>
        <div class="choice-row">
          <label class="choice"><input type="radio" name="termKind" value="pct"${answers.termKind !== 'gpa' ? ' checked' : ''}> Percentage</label>
          <label class="choice"><input type="radio" name="termKind" value="gpa"${answers.termKind === 'gpa' ? ' checked' : ''}> GPA (out of 10)</label>
        </div>
      </fieldset>
      ${field({ id: 'setup-target', name: 'target', label: 'What would you be happy with?', value: answers.target, type: 'number', attrs: 'min="0" max="100" step="0.1" inputmode="decimal"' })}`,
  },
  scheme: {
    title: 'How marks work',
    lead: 'Pick the closest one: your college, your school board, or an exam like JEE, NEET, CAT, GATE, CA or UPSC. You can change every number later.',
    body: answers => `
      <div class="field">
        <label for="setup-scheme">Marking scheme</label>
        <select id="setup-scheme" name="schemeId" aria-describedby="setup-scheme-parts">${libraryOptions(answers.schemeId)}</select>
        <p class="field-hint" id="setup-scheme-parts" aria-live="polite">${esc(schemeParts(answers.schemeId))}</p>
      </div>`,
  },
  subjects: {
    title: 'Your subjects',
    lead: 'One on each line. Preparing for an entrance exam? Add each subject or paper you’re studying.',
    body: answers => `
      <div class="field">
        <label for="setup-subjects">Subjects</label>
        <textarea id="setup-subjects" name="subjects" rows="6" maxlength="1200" placeholder="Engineering Mathematics-I&#10;Engineering Physics-I">${esc(answers.subjects)}</textarea>
      </div>`,
  },
  chapters: {
    title: 'Chapters',
    lead: 'Paste each subject’s chapters, one on each line. Start a line with - for a topic in the chapter above. Leave any empty.',
    body: answers => {
      const names = subjectNames(answers.subjects);
      if (!names.length) return '<p class="setup-note">Add your subjects in the step before to paste their chapters here. You can always add them later on each subject’s page.</p>';
      return names
        .map(
          (name, index) => `
          <div class="field">
            <label for="setup-chapters-${index}">Chapters in ${esc(name)}</label>
            <textarea id="setup-chapters-${index}" name="chapters-${index}" rows="3" maxlength="5000" placeholder="Unit 1&#10;- A topic in Unit 1&#10;Unit 2">${esc(answers.chapters[index] ?? '')}</textarea>
          </div>`,
        )
        .join('');
    },
  },
  theme: {
    title: 'Your colours',
    lead: 'Pick the one that feels calm to you. You can change it any time.',
    body: answers => themeCards(answers.theme),
  },
};

/** Open Guided setup at the first step. */
export const openSetup = () => {
  document.getElementById('setup')?.remove();
  const answers = freshAnswers(S);
  const hasOwn = !S.example && S.subjects.length > 0;
  let index = 0;
  let finished = false;

  const box = document.createElement('dialog');
  box.className = 'dialog setup-dialog';
  box.id = 'setup';
  box.setAttribute('aria-labelledby', 'setup-title');
  box.setAttribute('aria-describedby', 'setup-lead');
  document.body.append(box);
  const openerId = document.activeElement?.id;

  const draw = () => {
    const step = SETUP_STEPS[index];
    const last = index === SETUP_STEPS.length - 1;
    box.innerHTML = `
      <form class="dialog-form" novalidate data-step="${step}">
        <div class="setup-progress" role="img" aria-label="Step ${index + 1} of ${SETUP_STEPS.length}">
          ${SETUP_STEPS.map((_, k) => `<i${k <= index ? ' class="on"' : ''}></i>`).join('')}
        </div>
        <h2 class="dialog-title" id="setup-title">${STEPS[step].title}</h2>
        <p class="setup-lead" id="setup-lead">${STEPS[step].lead}</p>
        ${index === 0 && hasOwn ? '<p class="setup-note" data-testid="setup-adds">You already have subjects. Setup adds a new term beside them and changes nothing else.</p>' : ''}
        <div class="dialog-body">${STEPS[step].body(answers)}</div>
        <div class="setup-actions">
          <button type="button" class="link-btn" id="setup-skip" data-setup="skip">Skip for now</button>
          <span class="setup-moves">
            ${index ? '<button type="button" class="btn" id="setup-back" data-setup="back">Back</button>' : ''}
            <button type="submit" class="btn primary" id="setup-next">${last ? 'Finish' : 'Continue'}</button>
          </span>
        </div>
        ${
          index === 0 && !hasOwn
            ? `<div class="setup-other">
                ${S.example ? '<button type="button" class="link-btn" id="setup-example" data-setup="example">Explore with example data instead</button>' : ''}
                <button type="button" class="link-btn" id="setup-account" data-setup="account">I already have an account</button>
              </div>`
            : ''
        }
      </form>`;
    // The first field, or the chosen theme card
    const first = box.querySelector('input[name=theme]:checked, .dialog-body input:not([type=radio]), .dialog-body select, .dialog-body textarea, .dialog-body input');
    (first ?? box.querySelector('#setup-next')).focus();
  };

  /** Read the step's fields into the answers. False if something needs fixing. */
  const keep = form => {
    const step = SETUP_STEPS[index];
    const values = form.elements;
    if (step === 'name') answers.name = values.name.value;
    if (step === 'term') {
      answers.termName = values.termName.value;
      answers.termKind = values.termKind.value === 'gpa' ? 'gpa' : 'pct';
      answers.target = values.target.value;
    }
    if (step === 'scheme') answers.schemeId = values.schemeId.value;
    if (step === 'subjects') answers.subjects = values.subjects.value;
    if (step === 'chapters') subjectNames(answers.subjects).forEach((_, i) => { answers.chapters[i] = values[`chapters-${i}`]?.value ?? ''; });
    if (step === 'theme') answers.theme = values.theme?.value ?? answers.theme;
    return true;
  };

  const check = form => {
    if (SETUP_STEPS[index] !== 'term') return true;
    const kind = answers.termKind;
    const ok = checkTarget(kind, answers.target) !== null;
    return fieldError(form, 'target', ok ? '' : kind === 'gpa' ? 'Enter a GPA from 0 to 10.' : 'Enter a percentage from 0 to 100.');
  };

  const close = () => {
    markOnboarded();
    box.close();
  };

  const finish = () => {
    finished = true;
    let added = null;
    edit(state => {
      const changesTerm = answers.answered.includes('term') || (answers.answered.includes('subjects') && subjectNames(answers.subjects).length);
      if (state.example && changesTerm) dropExample(state, newId);
      added = applySetup(state, answers, newId);
    });
    toast(setupSummary(added), { undo });
    close();
    location.hash = '#home';
    // Once Home is drawn, show where things are
    setTimeout(startTour, 350);
  };

  const next = () => {
    if (index < SETUP_STEPS.length - 1) {
      index += 1;
      draw();
    } else finish();
  };

  box.addEventListener('submit', event => {
    event.preventDefault();
    const form = event.target;
    keep(form);
    if (!check(form)) {
      form.querySelector('[aria-invalid="true"]')?.focus();
      return;
    }
    const step = SETUP_STEPS[index];
    if (!answers.answered.includes(step)) answers.answered.push(step);
    next();
  });

  box.addEventListener('click', event => {
    const action = event.target.closest('[data-setup]')?.dataset.setup;
    if (!action) return;
    const form = box.querySelector('form');
    if (action === 'skip') {
      // A skipped step keeps nothing from it
      answers.answered = answers.answered.filter(step => step !== SETUP_STEPS[index]);
      next();
    } else if (action === 'back') {
      keep(form);
      index -= 1;
      draw();
    } else if (action === 'example') {
      close();
      setTimeout(startTour, 100);
    } else if (action === 'account') {
      close();
      document.getElementById('sign-in')?.click();
    }
  });

  box.addEventListener('change', event => {
    if (event.target.name === 'theme') applyTheme(event.target.value);
    if (event.target.name === 'schemeId') box.querySelector('#setup-scheme-parts').textContent = schemeParts(event.target.value);
    if (event.target.name === 'termKind') {
      const target = box.querySelector('#setup-target');
      const gpa = event.target.value === 'gpa';
      Object.assign(target, { max: gpa ? 10 : 100 });
      if (gpa && Number(target.value) > 10) target.value = 8;
      if (!gpa && Number(target.value) <= 10) target.value = 75;
    }
  });

  box.addEventListener('close', () => {
    markOnboarded();
    // A theme only tried out goes back to the saved one
    if (!finished) applyTheme(S.prefs.theme ?? 'dusk');
    box.remove();
    if (!finished && openerId) document.getElementById(openerId)?.focus();
  });

  box.showModal();
  draw();
};
