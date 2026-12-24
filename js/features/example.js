/* ---------- example: sample data for first-time visitors ---------- */
// A first visit shows a term of subjects anyone would recognise (Mathematics, Science,
// English, History, Computer Basics) and two things learned for fun, so Padhai looks at home
// whether you're at school, at college or learning on your own.
// It isn't saved until the student changes something. The ids are fixed, so a link to an
// example subject still works after a reload.
import { edit, migrate, newId } from '../store.js';
import { addDays, today, weekStart } from '../dates.js';
import { libraryScheme } from '../marks.js';
import { makeTask } from '../tasks.js';

const topicsOf = (prefix, list) =>
  list.map(([title, status], index) => ({ id: `${prefix}-t${index + 1}`, title, status, due: null, difficulty: null, notes: '' }));

const chapter = (subjectId, index, title, topics = [], done = false) => {
  const id = `${subjectId}-c${index}`;
  return { id, title, done, topics: topicsOf(id, topics) };
};

// How many days ago each mark was entered, for the trend chart
const MARKED_DAYS_AGO = [70, 24];
const subject = (day, id, termId, schemeId, name, hue, credits, target, scores = {}, chapters = []) => ({
  id, termId, schemeId, name, hue, credits, target, scores, chapters,
  scoreDates: Object.fromEntries(Object.keys(scores).map((part, index) => [part, addDays(day, -MARKED_DAYS_AGO[index % MARKED_DAYS_AGO.length])])),
});

// Example tasks are dated from today, so a first visit always has something due soon
const exampleTasks = day => {
  const task = (index, values) => makeTask(values, `ex-task-${index}`);
  return [
    task(1, { title: 'Solve 10 percentage problems', subjectId: 'ex-maths', date: day, star: 1 }),
    task(2, { title: 'Revise fractions and decimals', subjectId: 'ex-maths', date: day, done: true, doneAt: day }),
    task(3, { title: 'Hand in the history essay', subjectId: 'ex-history', date: addDays(day, -1), star: 2 }),
    task(4, { title: 'Practise Spanish for 15 minutes', subjectId: 'ex-spanish', date: day, repeat: 'daily' }),
    task(5, { title: 'Science midterm', subjectId: 'ex-science', kind: 'exam', date: addDays(day, 3), remind: '09:00' }),
    task(6, { title: 'Mathematics final', subjectId: 'ex-maths', kind: 'exam', date: addDays(day, 24) }),
    task(7, { title: 'Read chapter 3 of the history book', subjectId: 'ex-history', scope: 'week', date: weekStart(day) }),
    task(8, { title: 'Finish Geometry before the final', subjectId: 'ex-maths', scope: 'month', date: day }),
    task(9, { title: 'Sleep by 11 on weeknights', scope: 'month', date: day }),
  ];
};

// An ordinary week: classes in the morning, something practical after lunch
const exampleSlots = () => {
  const rows = [
    [0, '09:00', '10:00', 'ex-maths', 'Room 12'], [0, '10:00', '11:00', 'ex-english', 'Room 12'], [0, '11:15', '12:15', 'ex-history', 'Room 12'], [0, '13:45', '15:00', null, 'Library', 'Reading hour'],
    [1, '09:00', '10:00', 'ex-science', 'Room 12'], [1, '10:00', '11:00', 'ex-maths', 'Room 12'], [1, '11:15', '12:15', 'ex-computer', 'Computer room'],
    [2, '09:00', '10:00', 'ex-english', 'Room 12'], [2, '10:00', '11:00', 'ex-history', 'Room 12'], [2, '11:15', '12:15', 'ex-maths', 'Room 12'], [2, '13:45', '15:00', 'ex-science', 'Science lab'],
    [3, '09:00', '10:00', 'ex-science', 'Room 12'], [3, '10:00', '11:00', 'ex-english', 'Room 12'], [3, '13:45', '15:00', 'ex-computer', 'Computer room'],
    [4, '09:00', '10:00', 'ex-maths', 'Room 12'], [4, '10:00', '11:00', 'ex-science', 'Room 12'], [4, '11:15', '12:15', 'ex-history', 'Room 12'],
    [5, '10:00', '11:00', null, 'Online', 'Spanish class'],
  ];
  return rows.map(([day, start, end, subjectId, room, name = ''], index) => ({ id: `ex-slot-${index + 1}`, day, start, end, subjectId, name, room, uid: null }));
};

const exampleEvents = day => [
  { uid: 'ex-ev-1', title: 'Study skills workshop', date: addDays(day, 1), start: '15:00', end: '16:00', allDay: false, location: 'Main hall' },
  { uid: 'ex-ev-2', title: 'Sports day', date: addDays(day, 6), start: '', end: '', allDay: true, location: 'Playing field' },
];

// Habits with a few days ticked, two journal entries, and a week of focus sessions
const exampleHabits = day => [
  { id: 'ex-habit-1', name: 'Revise 30 min', done: [-4, -3, -2, -1].map(offset => addDays(day, offset)) },
  { id: 'ex-habit-2', name: 'No phone for the first hour', done: [-6, -5, -2, -1, 0].map(offset => addDays(day, offset)) },
  { id: 'ex-habit-3', name: 'Sleep by 11', done: [-3, -1].map(offset => addDays(day, offset)) },
];

const exampleJournal = day => ({
  [addDays(day, -1)]: { intent: 'Finish the percentage problems', grateful: 'A friend explained photosynthesis over lunch', example: true },
  [addDays(day, -2)]: { intent: 'Start the history essay early', grateful: 'A quiet library seat by the window', example: true },
});

const exampleFocus = day =>
  [
    [-6, 50, 'ex-maths'], [-5, 25, 'ex-science'], [-4, 75, 'ex-maths'], [-3, 25, 'ex-history'],
    [-2, 50, 'ex-english'], [-1, 25, 'ex-maths'], [-1, 25, 'ex-spanish'], [0, 25, 'ex-maths'],
  ].map(([offset, minutes, subjectId], index) => ({ id: `ex-focus-${index + 1}`, date: addDays(day, offset), minutes, taskId: null, subjectId }));

// Flashcards (three due today), two notes, three links and three books
const exampleCards = day =>
  [
    ['ex-maths', 'How do you find 15% of a number?', 'Multiply it by 0.15. For example, 15% of 80 is 12.', 0, 0],
    ['ex-maths', 'Pythagoras’ theorem', 'a² + b² = c², where c is the longest side of a right-angled triangle.', 1, 0],
    ['ex-maths', 'Area of a circle', 'π × r²', 2, 3],
    ['ex-science', 'What do plants need for photosynthesis?', 'Sunlight, water and carbon dioxide.', 0, 0],
    ['ex-science', 'Speed formula', 'Speed = distance ÷ time', 2, 5],
    ['ex-history', 'When did the Second World War end?', '1945', 1, 2],
    ['ex-computer', 'What does CPU stand for?', 'Central processing unit: the part that carries out instructions.', 3, 9],
    ['ex-spanish', 'Good morning', 'Buenos días', 1, 1],
  ].map(([subjectId, front, back, box, inDays], index) => ({ id: `ex-card-${index + 1}`, subjectId, front, back, box, due: addDays(day, inDays) }));

const exampleNotes = day => [
  {
    id: 'ex-note-1',
    subjectId: 'ex-maths',
    title: 'Percentages: quick method',
    body: 'Find 10% first by moving the decimal point one place left.\n5% is half of that, and 1% is a tenth of it.\n\n- 10% of 240 = 24\n- 5% of 240 = 12\n- 15% of 240 = 24 + 12 = 36',
    updated: addDays(day, -1),
  },
  {
    id: 'ex-note-2',
    subjectId: 'ex-english',
    title: 'Essay plan',
    body: 'Introduction: say what you think in one sentence.\nThree paragraphs: one point each, with an example.\nConclusion: answer the question again in new words.',
    updated: addDays(day, -3),
  },
];

const exampleResources = () => [
  { id: 'ex-res-1', subjectId: 'ex-maths', url: 'https://www.khanacademy.org/math', title: 'Khan Academy maths lessons', kind: 'video' },
  { id: 'ex-res-2', subjectId: 'ex-science', url: 'https://science.nasa.gov/', title: 'NASA Science', kind: 'site' },
  { id: 'ex-res-3', subjectId: 'ex-photo', url: 'https://en.wikipedia.org/wiki/Rule_of_thirds', title: 'The rule of thirds', kind: 'site' },
];

const exampleBooks = () => [
  { id: 'ex-book-1', subjectId: 'ex-history', title: 'Sapiens', author: 'Yuval Noah Harari', status: 'reading', pages: 464, page: 154 },
  { id: 'ex-book-2', subjectId: 'ex-english', title: 'The Elements of Style', author: 'William Strunk Jr. and E. B. White', status: 'want', pages: 105, page: 0 },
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
    prefs: { theme: 'dusk', termId: 'ex-term' },
    // Only general schemes here. College, board and entrance exam schemes wait in the library
    // (marks.js) and are copied in when someone picks one.
    schemes: ['general', 'school', 'blank'].map(libraryScheme),
    terms: [
      { id: 'ex-term', name: 'This term', kind: 'pct', target: 80 },
      { id: 'ex-own', name: 'Learning on my own', kind: 'pct', target: 75 },
    ],
    subjects: [
      subject(day, 'ex-maths', 'ex-term', 'general', 'Mathematics', 0, 3, 80, { work: 17, mid: 22 }, [
        chapter('ex-maths', 1, 'Numbers', [
          ['Fractions and decimals', 'done'],
          ['Percentages', 'done'],
          ['Ratios and proportion', 'doing'],
        ]),
        chapter('ex-maths', 2, 'Algebra', [
          ['Simple equations', 'done'],
          ['Factorising', 'revise'],
          ['Quadratic equations', 'todo'],
        ]),
        chapter('ex-maths', 3, 'Geometry', [
          ['Angles and triangles', 'todo'],
          ['Pythagoras’ theorem', 'todo'],
        ]),
        chapter('ex-maths', 4, 'Statistics', [
          ['Mean, median and mode', 'todo'],
          ['Reading charts', 'todo'],
        ]),
      ]),
      subject(day, 'ex-science', 'ex-term', 'general', 'Science', 3, 3, 75, { work: 17 }, [
        chapter('ex-science', 1, 'The human body', [
          ['Cells', 'done'],
          ['Heart and blood', 'done'],
          ['Digestion', 'doing'],
        ]),
        chapter('ex-science', 2, 'Forces and motion', [
          ['Speed and distance', 'done'],
          ['Gravity', 'todo'],
        ]),
        chapter('ex-science', 3, 'Plants', [
          ['Photosynthesis', 'todo'],
          ['Pollination', 'todo'],
        ]),
      ]),
      subject(day, 'ex-english', 'ex-term', 'general', 'English', 2, 2, 75, { work: 17, mid: 26 }, [
        chapter('ex-english', 1, 'Grammar and punctuation', [], true),
        chapter('ex-english', 2, 'Essay writing', [], true),
        chapter('ex-english', 3, 'Poetry'),
        chapter('ex-english', 4, 'Writing a letter'),
      ]),
      subject(day, 'ex-history', 'ex-term', 'general', 'History', 1, 2, 70, { work: 11, mid: 15 }, [
        chapter('ex-history', 1, 'Ancient civilisations', [], true),
        chapter('ex-history', 2, 'The Industrial Revolution'),
        chapter('ex-history', 3, 'The First World War'),
        chapter('ex-history', 4, 'The Second World War'),
      ]),
      subject(day, 'ex-computer', 'ex-term', 'general', 'Computer Basics', 4, 2, 75, { work: 18, mid: 27 }, [
        chapter('ex-computer', 1, 'Files and folders', [], true),
        chapter('ex-computer', 2, 'Spreadsheets', [], true),
        chapter('ex-computer', 3, 'Staying safe online'),
        chapter('ex-computer', 4, 'A first program'),
      ]),
      subject(day, 'ex-spanish', 'ex-own', 'blank', 'Spanish for beginners', 5, 1, 75, { exam: 78 }, [
        chapter('ex-spanish', 1, 'Greetings', [], true),
        chapter('ex-spanish', 2, 'Numbers and time'),
        chapter('ex-spanish', 3, 'Ordering food'),
      ]),
      subject(day, 'ex-photo', 'ex-own', 'blank', 'Photography', 1, 1, 70, {}, [
        chapter('ex-photo', 1, 'Light and exposure'),
        chapter('ex-photo', 2, 'The rule of thirds'),
      ]),
    ],
  });
  // Two topics due soon, for Home's "Coming up"
  const topicAt = (subjectId, chapterIndex, topicIndex) =>
    state.subjects.find(item => item.id === subjectId).chapters[chapterIndex].topics[topicIndex];
  topicAt('ex-maths', 2, 0).due = addDays(day, 2);
  topicAt('ex-science', 0, 2).due = addDays(day, 5);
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
