/* ---------- setup: Guided setup's answers, turned into a change to the save ---------- */
// No DOM. features/setup-ui.js asks the questions; this checks the answers and applies them.
// It never deletes anything: example data is cleared by the caller (dropExample), and a
// student with their own data gets a new term beside what they already have.
import { parseChapters } from './chapters.js';
import { DEFAULT_SCHEME, adoptScheme, libraryScheme } from './marks.js';
import { THEMES } from './theme.js';

export const SETUP_STEPS = ['name', 'term', 'scheme', 'subjects', 'chapters', 'theme'];
export const MAX_SETUP_SUBJECTS = 12;
const MAX_NAME = 40;
const MAX_TERM = 40;
const MAX_SUBJECT = 80;
const MAX_CHAPTER_TEXT = 5000;
const HUE_COUNT = 6;

/** Answers to start from: the student's name if known, then defaults that suit any course. */
export const freshAnswers = (state = { prefs: {} }) => ({
  name: String(state.prefs?.name ?? ''),
  termName: 'Semester 1',
  termKind: 'pct',
  target: 75,
  schemeId: DEFAULT_SCHEME,
  subjects: '',
  chapters: [],
  theme: state.prefs?.theme ?? 'auto',
  // The steps answered with Continue. A skipped step changes nothing.
  answered: [],
});

/** The subject names typed one per line: trimmed, no repeats, at most 12. */
export const subjectNames = text => {
  const seen = new Set();
  const names = [];
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const name = line.replace(/^[-–•*]\s*/, '').replace(/\s+/g, ' ').trim().slice(0, MAX_SUBJECT);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    names.push(name);
  }
  return names.slice(0, MAX_SETUP_SUBJECTS);
};

/** A target that fits the term: 0–100 for per cent, 0–10 for GPA, or null. */
export const checkTarget = (kind, value) => {
  const number = Number(value);
  if (String(value ?? '').trim() === '' || !Number.isFinite(number)) return null;
  const top = kind === 'gpa' ? 10 : 100;
  return number >= 0 && number <= top ? number : null;
};

const answered = (answers, step) => (answers.answered ?? []).includes(step);

/**
 * Apply the answers to a state (pure apart from the ids makeId gives). Returns what was
 * added: { termName, subjects, chapters }.
 */
export const applySetup = (state, answers, makeId) => {
  const added = { termName: null, subjects: 0, chapters: 0 };
  const name = String(answers.name ?? '').trim().slice(0, MAX_NAME);
  if (answered(answers, 'name') && name) state.prefs.name = name;
  if (answered(answers, 'theme') && (answers.theme === 'auto' || THEMES.some(theme => theme.id === answers.theme))) state.prefs.theme = answers.theme;

  const names = answered(answers, 'subjects') ? subjectNames(answers.subjects) : [];
  if (!answered(answers, 'term') && !names.length) return added;

  // The term: an empty only term (a fresh save, or just after the example data) is reused
  const kind = answers.termKind === 'gpa' ? 'gpa' : 'pct';
  const target = answered(answers, 'term') ? checkTarget(kind, answers.target) ?? (kind === 'gpa' ? 8 : 75) : 75;
  const termName = (answered(answers, 'term') ? String(answers.termName ?? '').trim().slice(0, MAX_TERM) : '') || 'Semester 1';
  const reusable = state.terms.length === 1 && !state.subjects.some(subject => subject.termId === state.terms[0].id) ? state.terms[0] : null;
  const term = reusable ?? { id: makeId() };
  Object.assign(term, { name: termName, kind: answered(answers, 'term') ? kind : 'pct', target: answered(answers, 'term') ? target : 75 });
  if (!reusable) state.terms.push(term);
  state.prefs.termId = term.id;
  added.termName = termName;

  // The scheme: the one picked (copied in from the library if needed), else one exam out of 100
  const wanted = answered(answers, 'scheme') && libraryScheme(answers.schemeId) ? answers.schemeId : DEFAULT_SCHEME;
  const schemeId = adoptScheme(state, wanted) ?? state.schemes[0].id;

  const subjectTarget = term.kind === 'pct' ? term.target : 75;
  const firstHue = state.subjects.length;
  names.forEach((subjectName, index) => {
    const text = answered(answers, 'chapters') ? String(answers.chapters?.[index] ?? '').slice(0, MAX_CHAPTER_TEXT) : '';
    const { chapters } = parseChapters(text, makeId);
    added.chapters += chapters.length;
    state.subjects.push({
      id: makeId(), termId: term.id, schemeId, name: subjectName, hue: (firstHue + index) % HUE_COUNT,
      credits: null, target: subjectTarget, scores: {}, scoreDates: {}, chapters, from: null,
    });
  });
  added.subjects = names.length;
  return added;
};

/** The toast after Finish, e.g. "Set up Semester 1 with 3 subjects". */
export const setupSummary = added => {
  if (!added.termName) return 'Saved your choices';
  if (!added.subjects) return `Set up ${added.termName}`;
  return `Set up ${added.termName} with ${added.subjects} subject${added.subjects === 1 ? '' : 's'}`;
};
