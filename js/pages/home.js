/* ---------- home: your day at a glance, laid out like v1's dashboard ---------- */
import { esc, pageLayout, section } from '../ui.js';
import { today } from '../dates.js';
import { progress } from '../chapters.js';
import { currentTerm, termSelect } from '../features/terms.js';
import { bindTasks, openTaskDialog, quickAddDefaults } from '../features/tasks-ui.js';
import { subjectTile } from '../features/subject-card.js';
import { hueOf } from './subjects.js';
import { headline, planFor } from './goals.js';
import { focusCard } from '../features/focus.js';
import { bindHabits } from '../features/habits-ui.js';
import { bindHomeCards, examsCard, moreCards, tasksCard, timetableCard } from '../features/home-cards.js';

/** 'Good morning', 'Good afternoon' or 'Good evening', with the name if there is one. */
export const greeting = (name, now = new Date()) => {
  const hour = now.getHours();
  const part = hour < 5 ? 'Good evening' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const clean = String(name ?? '').trim();
  return clean ? `${part}, ${clean}` : part;
};

const longDate = (now = new Date()) => now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });

const subjectsCard = (state, term) => {
  const subjects = state.subjects.filter(subject => subject.termId === term.id);
  return section(
    { title: 'Subjects', id: 'home-subjects', right: '<a href="#subjects">All subjects</a>', className: 'home-subjects' },
    subjects.length
      ? `<div class="tile-grid">${subjects.map(subject => subjectTile(subject, state, { hue: hueOf(subject) })).join('')}</div>`
      : '<p class="empty-note home-empty">A fresh page. Add your subjects on the Subjects page to see their progress here.</p>',
  );
};

const targetCard = (state, term) => {
  const { subjects, plan } = planFor(state, term);
  const text = subjects.length ? headline(term, plan) : 'Add subjects with credits to this term to plan a goal.';
  return section(
    { title: 'Target tracker', id: 'home-target', right: '<a href="#goals">Explore what-ifs</a>' },
    `<p class="home-big score-zone" data-testid="home-target"><span class="score">${esc(text)}</span></p>`,
  );
};

/** The subject you're furthest through (and not finished), for a kind word under the greeting. */
const paceLine = (state, term) => {
  const best = state.subjects
    .filter(subject => subject.termId === term.id)
    .map(subject => ({ subject, percent: progress(subject).percent }))
    .filter(item => item.percent > 0 && item.percent < 100)
    .sort((a, b) => b.percent - a.percent)[0];
  return best ? ` You’re ${best.percent}% through ${best.subject.name}. Nice steady pace.` : '';
};

export default {
  title: 'Home',
  iconName: 'home',
  render: state => {
    const day = today();
    const term = currentTerm(state);
    return pageLayout(
      {
        title: 'Home',
        help: 'Your day at a glance: subject rings, your timetable, upcoming exams, tasks, your target and a focus timer. Press Show habits and notes for the rest. Press N, or tap +, anywhere to add something.',
        action: { label: 'New task', id: 'add-task' },
      },
      `<div class="home-hi">
         <div class="home-hi-text">
           <h2 class="home-greeting" data-testid="greeting">${esc(greeting(state.prefs.name))}. Here’s a calm look at today.</h2>
           <p class="page-lead">${esc(longDate())}.${esc(paceLine(state, term))}</p>
         </div>
         ${termSelect(state)}
       </div>
       <div class="dash">
         <div class="dash-main">
           ${subjectsCard(state, term)}
           ${timetableCard(state)}
           ${examsCard(state, day)}
           ${tasksCard(state, day)}
           ${targetCard(state, term)}
         </div>
         <div class="dash-side">${focusCard(state)}</div>
       </div>
       ${moreCards(state)}`,
    );
  },
  mount: root => {
    bindTasks(root);
    bindHabits(root);
    bindHomeCards(root);
    root.addEventListener('click', event => {
      if (event.target.closest('[data-action=add-task]')) openTaskDialog({ defaults: quickAddDefaults() });
    });
  },
};
