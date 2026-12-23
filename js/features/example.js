/* ---------- example: sample data for first-time visitors ---------- */
// A first visit shows a realistic TCET first-year semester plus an IIT Madras BS term,
// so the app never looks empty. It isn't saved until the student changes something.
// The ids are fixed, so a link to an example subject still works after a reload.
import { edit, migrate, newId } from '../store.js';
import { addDays, today, weekStart } from '../dates.js';
import { makeTask } from '../tasks.js';

const topicsOf = (prefix, list) =>
  list.map(([title, status], index) => ({ id: `${prefix}-t${index + 1}`, title, status, due: null, difficulty: null, notes: '' }));

const chapter = (subjectId, index, title, topics = [], done = false) => {
  const id = `${subjectId}-c${index}`;
  return { id, title, done, topics: topicsOf(id, topics) };
};

// Marks were entered on these dates, for the trend chart in Phase 2 step C
const DATES = ['2026-08-28', '2026-09-25', '2026-10-30', '2026-11-20'];
const subject = (id, termId, schemeId, name, hue, credits, target, scores = {}, chapters = []) => ({
  id, termId, schemeId, name, hue, credits, target, scores, chapters,
  scoreDates: Object.fromEntries(Object.keys(scores).map((part, index) => [part, DATES[index % DATES.length]])),
});

// Example tasks are dated from today, so a first visit always has something due soon
const exampleTasks = day => {
  const task = (index, values) => makeTask(values, `ex-task-${index}`);
  return [
    task(1, { title: 'Solve 10 problems on maxima and minima', subjectId: 'ex-maths', date: day, star: 1 }),
    task(2, { title: 'Revise De Moivre’s theorem', subjectId: 'ex-maths', date: day, done: true, doneAt: day }),
    task(3, { title: 'Submit BEE assignment 2', subjectId: 'ex-bee', date: addDays(day, -1), star: 2 }),
    task(4, { title: 'Practise Python for 30 minutes', subjectId: 'ex-ct', date: day, repeat: 'daily' }),
    task(5, { title: 'Engineering Mechanics IE', subjectId: 'ex-mech', kind: 'exam', date: addDays(day, 3), remind: '09:00' }),
    task(6, { title: 'Engineering Mathematics-I End sem', subjectId: 'ex-maths', kind: 'exam', date: addDays(day, 24) }),
    task(7, { title: 'Finish the chemistry numericals sheet', subjectId: 'ex-chem', scope: 'week', date: weekStart(day) }),
    task(8, { title: 'Finish Matrices before the End sem', subjectId: 'ex-maths', scope: 'month', date: day }),
    task(9, { title: 'Sleep by 11 on weeknights', scope: 'month', date: day }),
  ];
};

// A first-year week: 9 am lectures, a short break at 11, labs after lunch
const exampleSlots = () => {
  const rows = [
    [0, '09:00', '10:00', 'ex-maths', 'Room 402'], [0, '10:00', '11:00', 'ex-physics', 'Room 402'], [0, '11:15', '12:15', 'ex-mech', 'Room 402'], [0, '13:45', '15:45', null, 'Workshop', 'Workshop'],
    [1, '09:00', '10:00', 'ex-chem', 'Room 402'], [1, '10:00', '11:00', 'ex-maths', 'Room 402'], [1, '11:15', '12:15', 'ex-bee', 'Room 402'], [1, '13:45', '15:45', 'ex-bee', 'BEE lab'],
    [2, '09:00', '10:00', 'ex-mech', 'Room 402'], [2, '10:00', '11:00', 'ex-physics', 'Room 402'], [2, '11:15', '12:15', 'ex-maths', 'Room 402'],
    [3, '09:00', '10:00', 'ex-bee', 'Room 402'], [3, '10:00', '11:00', 'ex-chem', 'Room 402'], [3, '13:45', '15:45', 'ex-physics', 'Physics lab'],
    [4, '09:00', '10:00', 'ex-maths', 'Room 402'], [4, '10:00', '11:00', 'ex-mech', 'Room 402'], [4, '11:15', '13:15', 'ex-chem', 'Chemistry lab'],
    [5, '10:00', '11:30', null, 'Online', 'IITM live session'],
  ];
  return rows.map(([day, start, end, subjectId, room, name = ''], index) => ({ id: `ex-slot-${index + 1}`, day, start, end, subjectId, name, room, uid: null }));
};

const exampleEvents = day => [
  { uid: 'ex-ev-1', title: 'Department orientation talk', date: addDays(day, 1), start: '15:00', end: '16:00', allDay: false, location: 'Seminar hall' },
  { uid: 'ex-ev-2', title: 'Sports day', date: addDays(day, 6), start: '', end: '', allDay: true, location: 'College ground' },
];

// Habits with a few days ticked, two journal entries, and a week of focus sessions
const exampleHabits = day => [
  { id: 'ex-habit-1', name: 'Revise 30 min', done: [-4, -3, -2, -1].map(offset => addDays(day, offset)) },
  { id: 'ex-habit-2', name: 'No phone for the first hour', done: [-6, -5, -2, -1, 0].map(offset => addDays(day, offset)) },
  { id: 'ex-habit-3', name: 'Sleep by 11', done: [-3, -1].map(offset => addDays(day, offset)) },
];

const exampleJournal = day => ({
  [addDays(day, -1)]: { intent: 'Finish the partial differentiation problems', grateful: 'A friend explained Euler’s theorem in the canteen', example: true },
  [addDays(day, -2)]: { intent: 'Start the BEE assignment early', grateful: 'A quiet library seat by the window', example: true },
});

const exampleFocus = day =>
  [
    [-6, 50, 'ex-maths'], [-5, 25, 'ex-physics'], [-4, 75, 'ex-maths'], [-3, 25, 'ex-bee'],
    [-2, 50, 'ex-chem'], [-1, 25, 'ex-maths'], [-1, 25, 'ex-ct'], [0, 25, 'ex-maths'],
  ].map(([offset, minutes, subjectId], index) => ({ id: `ex-focus-${index + 1}`, date: addDays(day, offset), minutes, taskId: null, subjectId }));

// Flashcards (three due today), two notes, three links and three books
const exampleCards = day =>
  [
    ['ex-maths', 'De Moivre’s theorem', '(cos θ + i sin θ)ⁿ = cos nθ + i sin nθ', 0, 0],
    ['ex-maths', 'When is a square matrix singular?', 'When its determinant is 0, so it has no inverse.', 1, 0],
    ['ex-maths', 'Euler’s theorem for a homogeneous function of degree n', 'x ∂u/∂x + y ∂u/∂y = n·u', 2, 3],
    ['ex-physics', 'de Broglie wavelength', 'λ = h / p = h / mv', 0, 0],
    ['ex-physics', 'Packing fraction of a BCC lattice', 'About 68% (√3π / 8)', 2, 5],
    ['ex-chem', 'Hardness of water is caused by…', 'Dissolved calcium and magnesium salts.', 1, 2],
    ['ex-bee', 'Ohm’s law', 'V = I × R', 3, 9],
    ['ex-ct', 'What does a flowchart diamond mean?', 'A decision: one way out for yes, one for no.', 1, 1],
  ].map(([subjectId, front, back, box, inDays], index) => ({ id: `ex-card-${index + 1}`, subjectId, front, back, box, due: addDays(day, inDays) }));

const exampleNotes = day => [
  {
    id: 'ex-note-1',
    subjectId: 'ex-maths',
    title: 'Rank of a matrix: quick method',
    body: 'Reduce to echelon form with row operations.\nRank = number of non-zero rows.\n\nFor AX = B: consistent when rank(A) = rank([A|B]). Unique solution when that rank equals the number of unknowns.',
    updated: addDays(day, -1),
  },
  {
    id: 'ex-note-2',
    subjectId: 'ex-physics',
    title: 'Crystallography formulas',
    body: 'Number of atoms per unit cell: SC 1, BCC 2, FCC 4.\nCoordination number: SC 6, BCC 8, FCC 12.\nd = a / √(h² + k² + l²)',
    updated: addDays(day, -3),
  },
];

const exampleResources = () => [
  { id: 'ex-res-1', subjectId: 'ex-maths', url: 'https://ocw.mit.edu/courses/18-06-linear-algebra-spring-2010/', title: 'MIT 18.06 Linear Algebra lectures', kind: 'video' },
  { id: 'ex-res-2', subjectId: 'ex-physics', url: 'https://en.wikipedia.org/wiki/Crystal_structure', title: 'Crystal structure overview', kind: 'site' },
  { id: 'ex-res-3', subjectId: 'ex-ct', url: 'https://study.iitm.ac.in/ds/', title: 'IIT Madras BS course page', kind: 'site' },
];

const exampleBooks = () => [
  { id: 'ex-book-1', subjectId: 'ex-maths', title: 'Higher Engineering Mathematics', author: 'B. S. Grewal', status: 'reading', pages: 1240, page: 412 },
  { id: 'ex-book-2', subjectId: 'ex-bee', title: 'Basic Electrical Engineering', author: 'V. K. Mehta', status: 'want', pages: 680, page: 0 },
  { id: 'ex-book-3', subjectId: null, title: 'Atomic Habits', author: 'James Clear', status: 'done', pages: 320, page: 320 },
];

export const exampleState = (now = new Date()) => {
  const day = today(now);
  const state = migrate({
    example: true,
    tasks: exampleTasks(day),
    slots: exampleSlots(),
    ev: exampleEvents(day),
    habits: exampleHabits(day),
    journal: exampleJournal(day),
    focus: exampleFocus(day),
    cards: exampleCards(day),
    notes: exampleNotes(day),
    res: exampleResources(),
    books: exampleBooks(),
    prefs: { theme: 'dusk', termId: 'ex-sem1' },
    terms: [
      { id: 'ex-sem1', name: 'Semester 1', kind: 'gpa', target: 8.5 },
      { id: 'ex-iitm', name: 'Online degree', kind: 'gpa', target: 8 },
    ],
    subjects: [
      subject('ex-maths', 'ex-sem1', 'eng-theory', 'Engineering Mathematics-I', 0, 3, 80, { ise: 16, ie: 15 }, [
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
      subject('ex-physics', 'ex-sem1', 'eng-theory', 'Engineering Physics-I', 3, 2, 75, { ise: 14 }, [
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
      subject('ex-chem', 'ex-sem1', 'eng-theory', 'Engineering Chemistry-I', 2, 2, 75, { ise: 17, ie: 16 }, [
        chapter('ex-chem', 1, 'Atomic and Molecular Structure', [], true),
        chapter('ex-chem', 2, 'Aromatic Systems', [], true),
        chapter('ex-chem', 3, 'Water Treatment'),
        chapter('ex-chem', 4, 'Phase Rule'),
      ]),
      subject('ex-mech', 'ex-sem1', 'eng-theory', 'Engineering Mechanics', 1, 3, 70, { ise: 9, ie: 11 }, [
        chapter('ex-mech', 1, 'System of Coplanar Forces', [], true),
        chapter('ex-mech', 2, 'Equilibrium'),
        chapter('ex-mech', 3, 'Friction'),
        chapter('ex-mech', 4, 'Kinematics of Particles'),
      ]),
      subject('ex-bee', 'ex-sem1', 'eng-150', 'Basic Electrical Engineering', 4, 3, 75, { ise: 18, ie: 17, prac: 21, tw: 22 }, [
        chapter('ex-bee', 1, 'DC Circuits', [], true),
        chapter('ex-bee', 2, 'AC Circuits', [], true),
        chapter('ex-bee', 3, 'Three-phase Circuits'),
        chapter('ex-bee', 4, 'Transformers'),
      ]),
      subject('ex-mds', 'ex-iitm', 'iitm-foundation', 'Mathematics for Data Science I', 5, 4, 80, { gaa: 85, qz1: 72 }),
      subject('ex-sds', 'ex-iitm', 'iitm-foundation', 'Statistics for Data Science I', 3, 4, 80, { gaa: 90, qz1: 64, qz2: 70 }),
      subject('ex-eng', 'ex-iitm', 'iitm-foundation', 'English I', 1, 4, 85, { gaa: 95, qz1: 88 }),
      subject('ex-ct', 'ex-iitm', 'iitm-foundation', 'Computational Thinking', 2, 4, 80),
    ],
  });
  // Two topics due soon, for Home's "Coming up"
  const topicAt = (subjectId, chapterIndex, topicIndex) =>
    state.subjects.find(item => item.id === subjectId).chapters[chapterIndex].topics[topicIndex];
  topicAt('ex-maths', 2, 0).due = addDays(day, 2);
  topicAt('ex-physics', 0, 2).due = addDays(day, 5);
  // Finished topics and ticked chapters get dates over the last two weeks, for Reports
  const finished = state.subjects.flatMap(item =>
    item.chapters.flatMap(chapter => (chapter.topics.length ? chapter.topics.filter(topic => topic.status === 'done') : chapter.done ? [chapter] : [])),
  );
  const DAYS_AGO = [0, 1, 2, 4, 6, 8, 9, 11, 13];
  finished.forEach((item, index) => {
    item.doneAt = addDays(day, -DAYS_AGO[index % DAYS_AGO.length]);
  });
  return state;
};

/** The strip shown above every page while the example data is in use. */
export const exampleStrip = state =>
  state.example
    ? `<div class="example-strip" role="note" data-testid="example-strip">
        <p>These are example subjects and marks. Try anything.</p>
        <button type="button" class="link-btn" id="example-keep">Keep these as mine</button>
        <button type="button" class="link-btn" id="example-sign-in">Sign in</button>
        <button type="button" class="btn" id="example-start">Start with my own</button>
      </div>`
    : '';

/**
 * Take the example data out of a state (pure: no saving), leaving one empty term and
 * anything the student added. Start with my own and Guided setup both use it.
 */
export const dropExample = (state, makeId) => {
  const termId = makeId();
  state.terms = [{ id: termId, name: 'Semester 1', kind: 'pct', target: 75 }];
  state.subjects = [];
  // Example items have ids starting 'ex-'; anything the student added stays
  const own = item => !String(item.id ?? item.uid ?? '').startsWith('ex-');
  // The student's own items lose a link to an example subject, but are kept
  const unlink = item => (String(item.subjectId).startsWith('ex-') ? { ...item, subjectId: null } : item);
  state.tasks = state.tasks.filter(own).map(unlink);
  for (const key of ['cards', 'notes', 'res', 'books']) state[key] = state[key].filter(own).map(unlink);
  state.slots = state.slots.filter(own);
  state.ev = state.ev.filter(own);
  state.habits = state.habits.filter(own);
  state.focus = state.focus.filter(own);
  state.journal = Object.fromEntries(Object.entries(state.journal).filter(([, entry]) => !entry.example));
  state.prefs.termId = termId;
  state.example = false;
};

/** Clear the example data and start with one empty term. Undo brings the examples back. */
export const startWithMyOwn = () => edit(state => dropExample(state, newId), 'Cleared the example data');

export const keepExamples = () =>
  edit(state => {
    state.example = false;
  });

/** Wire up the strip's buttons inside a freshly rendered page. */
export const bindExampleStrip = root =>
  root.addEventListener('click', event => {
    if (event.target.closest('#example-start')) startWithMyOwn();
    else if (event.target.closest('#example-keep')) keepExamples();
    // The same as the Sign in button in the top bar
    else if (event.target.closest('#example-sign-in')) document.getElementById('sign-in')?.click();
  });
