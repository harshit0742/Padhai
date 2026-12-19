/* ---------- example: sample data for first-time visitors ---------- */
// A first visit shows a realistic TCET first-year semester plus an IIT Madras BS term,
// so the app never looks empty. It isn't saved until the student changes something.
// The ids are fixed, so a link to an example subject still works after a reload.
import { edit, migrate, newId } from '../store.js';

const topicsOf = (prefix, list) =>
  list.map(([title, status], index) => ({ id: `${prefix}-t${index + 1}`, title, status, due: null, difficulty: null, notes: '' }));

const chapter = (subjectId, index, title, topics = [], done = false) => {
  const id = `${subjectId}-c${index}`;
  return { id, title, done, topics: topicsOf(id, topics) };
};

const subject = (id, termId, name, hue, credits, target, chapters = []) => ({
  id, termId, schemeId: null, name, hue, credits, target, scores: {}, chapters,
});

export const exampleState = () =>
  migrate({
    example: true,
    prefs: { theme: 'dusk', termId: 'ex-sem1' },
    terms: [
      { id: 'ex-sem1', name: 'Semester 1', kind: 'gpa', target: 8.5 },
      { id: 'ex-iitm', name: 'Online degree', kind: 'gpa', target: 8 },
    ],
    subjects: [
      subject('ex-maths', 'ex-sem1', 'Engineering Mathematics-I', 0, 3, 80, [
        chapter('ex-maths', 1, 'Complex Numbers', [
          ["De Moivre's theorem and roots", 'done'],
          ['Circular and hyperbolic functions', 'done'],
          ['Logarithm of complex numbers', 'doing'],
        ]),
        chapter('ex-maths', 2, 'Partial Differentiation', [
          ['Partial derivatives of first and higher order', 'done'],
          ["Euler's theorem on homogeneous functions", 'revise'],
          ['Maxima and minima of two variables', 'todo'],
        ]),
        chapter('ex-maths', 3, 'Matrices', [
          ['Rank of a matrix', 'todo'],
          ['Systems of linear equations', 'todo'],
        ]),
        chapter('ex-maths', 4, 'Numerical Methods', [
          ['Newton-Raphson method', 'todo'],
          ['Gauss-Seidel method', 'todo'],
        ]),
      ]),
      subject('ex-physics', 'ex-sem1', 'Engineering Physics-I', 3, 2, 75, [
        chapter('ex-physics', 1, 'Quantum Physics', [
          ['de Broglie hypothesis', 'done'],
          ['Heisenberg uncertainty principle', 'done'],
          ["Schrodinger's wave equation", 'doing'],
        ]),
        chapter('ex-physics', 2, 'Crystallography', [
          ['Miller indices', 'done'],
          ['X-ray diffraction and Bragg’s law', 'todo'],
        ]),
        chapter('ex-physics', 3, 'Semiconductor Physics', [
          ['Fermi level', 'todo'],
          ['Hall effect', 'todo'],
        ]),
      ]),
      subject('ex-chem', 'ex-sem1', 'Engineering Chemistry-I', 2, 2, 75, [
        chapter('ex-chem', 1, 'Atomic and Molecular Structure', [], true),
        chapter('ex-chem', 2, 'Aromatic Systems', [], true),
        chapter('ex-chem', 3, 'Water Treatment'),
        chapter('ex-chem', 4, 'Phase Rule'),
      ]),
      subject('ex-mech', 'ex-sem1', 'Engineering Mechanics', 1, 3, 70, [
        chapter('ex-mech', 1, 'System of Coplanar Forces', [], true),
        chapter('ex-mech', 2, 'Equilibrium'),
        chapter('ex-mech', 3, 'Friction'),
        chapter('ex-mech', 4, 'Kinematics of Particles'),
      ]),
      subject('ex-bee', 'ex-sem1', 'Basic Electrical Engineering', 4, 3, 75, [
        chapter('ex-bee', 1, 'DC Circuits', [], true),
        chapter('ex-bee', 2, 'AC Circuits', [], true),
        chapter('ex-bee', 3, 'Three-phase Circuits'),
        chapter('ex-bee', 4, 'Transformers'),
      ]),
      subject('ex-mds', 'ex-iitm', 'Mathematics for Data Science I', 5, 4, 80),
      subject('ex-sds', 'ex-iitm', 'Statistics for Data Science I', 3, 4, 80),
      subject('ex-eng', 'ex-iitm', 'English I', 1, 4, 85),
      subject('ex-ct', 'ex-iitm', 'Computational Thinking', 2, 4, 80),
    ],
  });

/** The strip shown above every page while the example data is in use. */
export const exampleStrip = state =>
  state.example
    ? `<div class="example-strip" role="note" data-testid="example-strip">
        <p>These are example subjects. Try anything.</p>
        <button type="button" class="btn" id="example-start">Start with my own</button>
        <button type="button" class="link-btn" id="example-keep">Keep these as mine</button>
      </div>`
    : '';

/** Clear the example data and start with one empty term. Undo brings the examples back. */
export const startWithMyOwn = () =>
  edit(state => {
    const termId = newId();
    state.terms = [{ id: termId, name: 'Semester 1', kind: 'pct', target: 75 }];
    state.subjects = [];
    state.prefs.termId = termId;
    state.example = false;
  }, 'Cleared the example data');

export const keepExamples = () =>
  edit(state => {
    state.example = false;
  });

/** Wire up the strip's buttons inside a freshly rendered page. */
export const bindExampleStrip = root =>
  root.addEventListener('click', event => {
    if (event.target.closest('#example-start')) startWithMyOwn();
    else if (event.target.closest('#example-keep')) keepExamples();
  });
