/* ---------- add menu: v1's "Add something" window behind the + buttons ----------
   N still adds a task straight away; + asks what to add. Each choice opens the dialog it already has. */
import { S } from '../store.js';
import { esc, toast } from '../ui.js';
import { currentTerm } from './terms.js';
import { openTaskDialog, quickAddDefaults } from './tasks-ui.js';
import { openClassDialog } from './class-dialog.js';
import { openCardDialog, openNoteDialog, openResourceDialog } from './materials-ui.js';
import { openAddChapters } from './syllabus.js';
import { openSubjectDialog } from '../pages/subjects.js';

/** The subject the student is looking at, else the first one in the current term. */
const subjectHere = () => {
  const { subjectId } = quickAddDefaults();
  return subjectId ?? S.subjects.find(subject => subject.termId === currentTerm().id)?.id ?? null;
};

const CHOICES = [
  { id: 'task', label: 'Task', hint: 'Something to do today, this week or this month', run: () => openTaskDialog({ defaults: quickAddDefaults() }) },
  { id: 'exam', label: 'Exam', hint: 'A date to count down to', run: () => openTaskDialog({ defaults: { ...quickAddDefaults(), kind: 'exam' } }) },
  {
    id: 'topics',
    label: 'Chapters and topics',
    hint: 'Paste a syllabus into a subject',
    run: () => {
      const subjectId = subjectHere();
      if (!subjectId) {
        toast('Add a subject first, then its chapters.');
        openSubjectDialog();
        return;
      }
      openAddChapters(subjectId);
    },
  },
  { id: 'class', label: 'Class', hint: 'A weekly slot in your timetable', run: () => openClassDialog({ defaults: quickAddDefaults() }) },
  { id: 'note', label: 'Note', hint: 'A page to write on', run: () => openNoteDialog({ subjectId: quickAddDefaults().subjectId ?? null }) },
  { id: 'card', label: 'Flashcard', hint: 'A question and its answer', run: () => openCardDialog({ subjectId: quickAddDefaults().subjectId ?? null }) },
  { id: 'link', label: 'Link', hint: 'A video, PDF or website', run: () => openResourceDialog({ subjectId: quickAddDefaults().subjectId ?? null }) },
  { id: 'subject', label: 'Subject', hint: 'A new subject in this term', run: () => openSubjectDialog() },
];

export const openAddMenu = () => {
  document.getElementById('add-menu')?.remove();
  const opener = document.activeElement;
  const menu = document.createElement('dialog');
  menu.className = 'dialog add-menu';
  menu.id = 'add-menu';
  menu.setAttribute('aria-labelledby', 'add-menu-title');
  menu.innerHTML = `
    <div class="add-menu-head">
      <h2 class="dialog-title" id="add-menu-title">Add something</h2>
      <button type="button" class="icon-btn" id="add-menu-close" aria-label="Close">
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
      </button>
    </div>
    <div class="add-menu-grid">
      ${CHOICES.map(choice => `
        <button type="button" class="add-choice" id="add-menu-${choice.id}" data-choice="${choice.id}">
          <span class="add-choice-label">${esc(choice.label)}</span>
          <span class="add-choice-hint">${esc(choice.hint)}</span>
        </button>`).join('')}
    </div>`;
  document.body.append(menu);
  let chosen = null;
  menu.addEventListener('close', () => {
    menu.remove();
    // Open the chosen dialog only once the menu is gone, so the two never stack
    if (chosen) chosen.run();
    else opener?.focus?.();
  });
  menu.addEventListener('click', event => {
    if (event.target === menu || event.target.closest('#add-menu-close')) return menu.close();
    const button = event.target.closest('[data-choice]');
    if (!button) return;
    chosen = CHOICES.find(choice => choice.id === button.dataset.choice);
    menu.close();
  });
  menu.showModal();
};
